import { BudgetGuard } from "../lib/budget";
import { Db, audit, scanEvent } from "../lib/db";
import { Exa, decisionsConfig } from "../lib/exa";
import { makeLlm } from "../lib/llm";
import { LlmMeter } from "../lib/meter";
import { runDesk, type DeskOutput, type Subject } from "../agents/desk";
import { FREE_SCAN_DESKS, PARALLEL_DESKS } from "../agents/desks";
import { qualityGateAndBrief } from "../agents/quality";
import { buildStrategy } from "../agents/strategy";
import { EVENTS, getRuntimeEnv, inngest } from "./client";
import { sendReadyEmail } from "../lib/notify";

interface ScanRow { id: string; state: string; engine?: string; input_kind: "url" | "name" | "work"; input_normalized: string; input_raw: string; subject_id: string | null; trace_id: string; deadline_at: string }
const TERMINAL = new Set(["succeeded", "partial", "failed", "cancelled", "expired"]);

function deps(scanId: string, attempt: number, traceId: string) {
  const env = getRuntimeEnv(); const db = new Db(env);
  const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, "exa:free_scan", scanId), env.EXA_BASE_URL || undefined, decisionsConfig(env)) : null;
  return { db, exa, llm: makeLlm(env, new LlmMeter(db, scanId, "agent")), attempt, traceId };
}
async function killed(db: Db): Promise<string | null> {
  const k = await db.select<{ scope: string; key: string }>("kill_switches", "active=is.true&or=(scope.eq.global,and(scope.eq.provider,key.in.(free_scan,exa)))&select=scope,key");
  return k.length ? `${k[0].scope}:${k[0].key}` : null;
}
async function setState(db: Db, id: string, state: string, reason: string | null, extra: Record<string, unknown> = {}) {
  await db.update("scans", `id=eq.${id}`, { state, state_reason: reason, ...extra });
  await scanEvent(db, id, "state", "pipeline", reason ?? state, { state });
}

/** Free scan: intake -> identity -> parallel desks -> quality gate -> result. Each step is persisted and replay-safe. */
export const freeScan = inngest.createFunction(
  {
    id: "free-scan", name: "Free press scan", retries: 3,
    idempotency: "event.data.scan_id",
    concurrency: [{ limit: 5 }],
    timeouts: { finish: "20m" },
    cancelOn: [{ event: EVENTS.scanCancelled, if: "async.data.scan_id == event.data.scan_id" }],
    triggers: [{ event: EVENTS.scanRequested }],
    onFailure: async ({ event, error }) => {
      const env = getRuntimeEnv(); const db = new Db(env);
      const scanId = (event.data as { event?: { data?: { scan_id?: string } } }).event?.data?.scan_id;
      if (!scanId) return;
      const [s] = await db.select<{ state: string }>("scans", `id=eq.${scanId}&select=state`);
      if (s && !TERMINAL.has(s.state)) await setState(db, scanId, "failed", "The scan stopped after repeated errors. Nothing was charged beyond what ran.", { pause_reason: String(error?.message ?? "").slice(0, 300) });
    },
  },
  async ({ event, step, attempt }) => {
    const scanId = (event.data as { scan_id: string }).scan_id;

    const subject = await step.run("intake", async () => {
      const { db } = deps(scanId, attempt, "");
      const [scan] = await db.select<ScanRow>("scans", `id=eq.${scanId}&select=id,state,engine,input_kind,input_normalized,input_raw,subject_id,trace_id,deadline_at`);
      if (!scan) return null;
      if (scan.engine === "firm") return null; // run by the agent firm (firm.ts)
      if (TERMINAL.has(scan.state)) return null;
      const k = await killed(db);
      if (k) { await setState(db, scanId, "paused", "Scans are paused by an operator switch.", { pause_reason: `kill_switch:${k}` }); return null; }
      let subjectId = scan.subject_id;
      if (!subjectId) {
        const host = scan.input_kind === "url" ? new URL(scan.input_normalized).hostname.replace(/^www\./, "") : null;
        const [subj] = await db.insert<{ id: string }>("subjects", { primary_url: scan.input_kind === "url" ? scan.input_normalized : null, display_name: scan.input_kind === "url" ? host : scan.input_raw });
        subjectId = subj.id; await db.update("scans", `id=eq.${scanId}`, { subject_id: subjectId });
      }
      await setState(db, scanId, "running", "Research started", { lease_owner: "inngest:free-scan", lease_until: new Date(Date.now() + 20 * 60_000).toISOString() });
      const s: Subject = { scanId, subjectId, inputKind: scan.input_kind, input: scan.input_normalized,
        host: scan.input_kind === "url" ? new URL(scan.input_normalized).hostname.replace(/^www\./, "") : undefined,
        name: scan.input_kind === "url" ? undefined : scan.input_raw, aliases: [], themes: [] };
      return { subject: s, traceId: scan.trace_id };
    });
    if (!subject) return { skipped: true };
    const traceId = subject.traceId;
    let s: Subject = subject.subject;

    const ident = await step.run("desk-identity", async () => {
      const d = deps(scanId, attempt, traceId);
      await scanEvent(d.db, scanId, "progress", "identity", "Checking who this is");
      const out = await runDesk(FREE_SCAN_DESKS.identity, s, d);
      await scanEvent(d.db, scanId, "progress", "identity", out.summary, { state: out.state });
      if (out.subjectPatch && s.subjectId) await d.db.update("subjects", `id=eq.${s.subjectId}`, {
        ...(out.subjectPatch.displayName ? { display_name: out.subjectPatch.displayName } : {}), ...(out.subjectPatch.kind ? { kind: out.subjectPatch.kind } : {}) });
      return slim(out);
    });
    s = { ...s, name: s.name ?? ident.patch?.displayName ?? undefined, themes: ident.patch?.themes ?? [] };
    let ambiguous = ident.gaps.some((g) => g.startsWith("Identity ambiguous") || g.startsWith("Several different"));

    if (ambiguous) {
      await step.run("await-identity", async () => { const { db } = deps(scanId, attempt, traceId);
        await scanEvent(db, scanId, "finding", "identity_candidates", "Several matches found", { candidates: ident.candidates ?? [] });
        await setState(db, scanId, "awaiting_information", "Several matches found. Pick the one that is you."); });
      const reply = await step.waitForEvent("identity-reply", { event: EVENTS.identityProvided, timeout: "30m", if: `async.data.scan_id == "${scanId}"` });
      const rd = (reply?.data ?? {}) as { url?: string; picked?: boolean };
      const url = rd.url;
      if (url) {
        const host = new URL(url).hostname.replace(/^www\./, "");
        // A picked result on a platform (LinkedIn, X, a news site) anchors the name; a personal site becomes the subject's own site.
        const platform = rd.picked && /(^|\.)(linkedin|x|twitter|github|instagram|facebook|youtube|tiktok|medium|substack|crunchbase|wikipedia|imdb|researchgate|orcid|scholar\.google|behance|dribbble|soundcloud|spotify|goodreads|amazon)\./i.test(host + ".");
        s = platform || (rd.picked && s.inputKind === "name" && !/^[^/]+\/?$/.test(url.replace(/^https?:\/\//, "")) )
          ? { ...s, anchor: url }
          : { ...s, inputKind: "url", input: url, host };
        const again = await step.run("desk-identity-2", async () => { const d = deps(scanId, attempt, traceId);
          await setState(d.db, scanId, "running", "Thanks. Continuing with that link.");
          return slim(await runDesk(FREE_SCAN_DESKS.identity, s, d)); });
        s = { ...s, themes: again.patch?.themes ?? s.themes }; ambiguous = false;
      } else {
        await step.run("identity-timeout", async () => { const { db } = deps(scanId, attempt, traceId);
          await setState(db, scanId, "running", "No link received. Continuing, and keeping uncertain matches separate."); });
      }
    }

    const results = await Promise.all(PARALLEL_DESKS.map((desk) => step.run(`desk-${desk.id}`, async () => {
      const d = deps(scanId, attempt, traceId);
      await scanEvent(d.db, scanId, "progress", desk.id, `${desk.id.replace("_", " ")} desk started`);
      const out = await runDesk(desk, s, d);
      await scanEvent(d.db, scanId, "progress", desk.id, out.summary, { state: out.state });
      return { id: desk.id, ...slim(out) };
    })));

    const brief = await step.run("quality-gate", async () => {
      const { db } = deps(scanId, attempt, traceId);
      await scanEvent(db, scanId, "progress", "quality", "Checking sources and removing duplicates");
      const deskStates: Record<string, string> = { identity: ident.state, ...Object.fromEntries(results.map((r) => [r.id, r.state])) };
      return qualityGateAndBrief(db, scanId, { gaps: [ident, ...results].flatMap((r) => r.gaps), deskStates, ambiguous, subjectName: s.name ?? s.host ?? null });
    });

    await step.run("strategy", async () => {
      const { db, llm } = deps(scanId, attempt, traceId);
      await scanEvent(db, scanId, "progress", "strategy", "Matching your work to destinations");
      return buildStrategy(db, llm, brief.briefId);
    });

    await step.run("result", async () => {
      const { db } = deps(scanId, attempt, traceId);
      const final = brief.state === "complete" ? "succeeded" : brief.state === "failed" ? "failed" : "partial";
      await scanEvent(db, scanId, "result", "result", "Results ready", { brief_id: brief.briefId, brief_state: brief.state, counts: brief.counts });
      await setState(db, scanId, final, brief.state === "complete" ? "Results ready" : `Results ready (${brief.state})`, { lease_owner: null, lease_until: null });
      await audit(db, { actor: "role:chief_of_staff", action: "scan.completed", entity: "scan", entity_id: scanId, scan_id: scanId, trace_id: traceId, detail: { state: final, counts: brief.counts } });
    });
    await step.run("notify", async () => { const env = getRuntimeEnv();
      try { return await sendReadyEmail(env, new Db(env), scanId); } catch (e) { console.error("notify_failed", String(e).slice(0, 200)); return { sent: false }; } });
    return { scanId, brief };
  },
);

/** Outbox sweeper: dispatches accepted scans whose event never went out, and expires overdue ones. Single owner, idempotent by scan id. */
export const scanSweeper = inngest.createFunction(
  { id: "scan-sweeper", name: "Scan outbox sweeper", retries: 1, triggers: [{ cron: "*/10 * * * *" }] },
  async ({ step }) => {
    const pending = await step.run("find", async () => {
      const db = new Db(getRuntimeEnv());
      const cutoff = new Date(Date.now() - 60_000).toISOString();
      const rows = await db.select<{ id: string }>("scans", `state=in.(accepted,queued)&created_at=lt.${cutoff}&select=id&limit=50`);
      const overdue = await db.select<{ id: string }>("scans", `state=in.(running,awaiting_information)&deadline_at=lt.${new Date(Date.now() - 60 * 60_000).toISOString()}&select=id&limit=50`);
      for (const o of overdue) await setState(db, o.id, "expired", "The scan ran past its time limit.", {});
      return rows.map((r) => r.id);
    });
    if (pending.length) await step.sendEvent("dispatch", pending.map((id) => ({ name: EVENTS.scanRequested, data: { scan_id: id }, id: `scan-${id}` })));
    return { dispatched: pending.length };
  },
);

function slim(o: DeskOutput) { return { state: o.state, summary: o.summary, gaps: o.gaps, patch: o.subjectPatch ?? null, candidates: o.candidates ?? [] }; }
export const functions = [freeScan, scanSweeper];
