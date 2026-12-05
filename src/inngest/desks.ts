/**
 * Phase 2 desks on Inngest (docs/plans/34-phase2-plan.md §2, §4). All subject-scoped functions cancel on the stop switch.
 *   match-plan       on prmonster/brief.updated (after scan, rescore, recompose; debounced 10 min per subject) and from
 *                    desk-daily: when the subject's fitting pool is thin, first a small discovery for its region and field
 *                    (topUpPool: checked finds saved to the bank, the Place Verifier reads them); then builds the matches; unless EXA_DECISIONS=off, new team places get an open check
 *                    (live read, Exa quotes as evidence, the StaRouter judge decides with a live quote), then asks desk-dispatch.
 *   desk-dispatch    on prmonster/desks.dispatch: starts today's drafts up to the plan cap (lib/autodraft.ts). One run per
 *                    subject at a time. Drafting only: nothing is sent or submitted.
 *   desk-daily       cron 06:00 Europe/Nicosia: match-plan for every allowlisted subject with a live brief, Pro subjects first.
 *   desk-pro-afternoon cron 14:00 Europe/Nicosia: a second plan and dispatch pass for Pro subjects only (lib/plan-caps.ts:
 *                    Pro is worked twice a day). Pro runs carry data.pro and jump the queue (priority.run, PRO_PRIORITY_RUN).
 *   approval-digest  hourly: the 09:00 local approval digest (lib/approval-notify.ts), off unless APPROVAL_DIGEST_ENABLED;
 *                    sent through Novu when NOVU_ENABLED (lib/novu.ts), Resend if Novu fails or is off.
 * Autodrafts run only for subjects in AUTODRAFT_SUBJECTS (unset = nobody).
 */
import { EVENTS, STOP_CANCEL, getRuntimeEnv, inngest } from "./client";
import { Db } from "../lib/db";
import { BudgetGuard } from "../lib/budget";
import { Exa, decisionsConfig } from "../lib/exa";
import { allowlisted, proFirst, proSubjects, runDispatch, runMatchPlan, topUpPool, type TopUp } from "../lib/autodraft";
import { GROWTH_CAPS, wikidataSparql, type WdKind } from "../lib/bank-growth";
import { fetchPage } from "../agents/firm/verify";
import { verifyAllowance, verifyIds } from "../agents/firm/place-desk";
import { PRO_PRIORITY_RUN } from "../lib/plan-caps";
import { makeLlm } from "../lib/llm";
import { LlmMeter } from "../lib/meter";
import { pickRenderer } from "../agents/firm/verify";
import { ownerEmail, runDigest } from "../lib/approval-notify";
import { digestNotifier } from "../lib/novu";

const UUID = /^[0-9a-f-]{36}$/i;
/** One Wikidata page (free) for a country x kind; throws on a non-200 so the caller notes it. */
async function wikidataPage(code: string, kind: WdKind) {
  const r = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(wikidataSparql(code, kind, 0))}`, { headers: { accept: "application/sparql-results+json", "user-agent": "PRmonster-PlaceBank/1.0 (founder@stauniverse.tech)" } });
  if (!r.ok) throw new Error(`wikidata_${r.status}`); return r.json();
}
const sendFn = (e: { name: string; data: Record<string, unknown>; id?: string }) => inngest.send(e);

export const matchPlan = inngest.createFunction(
  { id: "match-plan", name: "Desks: plan matches from the brief", retries: 2, cancelOn: [STOP_CANCEL],
    concurrency: [{ limit: 1, key: "event.data.subject_id" }], debounce: { key: "event.data.subject_id", period: "10m" },
    priority: { run: PRO_PRIORITY_RUN }, triggers: [{ event: EVENTS.briefUpdated }] },
  async ({ event, step }) => {
    const sid = String((event.data as any)?.subject_id ?? ""); if (!UUID.test(sid)) return { skipped: "bad_subject" };
    const env = getRuntimeEnv(); if (!allowlisted(env, sid)) return { skipped: "not_allowlisted" };
    // Thin pool: find, check and bank a few new places for this subject's region and field first (lib/autodraft.ts topUpPool).
    const top: TopUp & { error?: string } = await step.run("top-up", async () => { const db = new Db(env);
      const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, "exa:free_scan"), env.EXA_BASE_URL || undefined, decisionsConfig(env)) : null;
      try { return await topUpPool(db, sid, { exa, fetcher: fetchPage, wikidata: wikidataPage }); }
      catch (e) { return { thin: true, pool: 0, error: String(e).slice(0, 200), new: 0, dup: 0, rejected: 0, ids: [] as string[] }; } });
    // The Place Verifier reads the new ones now (one model call for six), so the verified ones can be picked today.
    const extra: string[] = top.ids.length ? await step.run("top-up-verify", async () => { const db = new Db(env);
      const a = await verifyAllowance(db); if (a.calls < 1) return [] as string[];
      const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, "exa:free_scan"), env.EXA_BASE_URL || undefined, decisionsConfig(env)) : null;
      const r = await verifyIds(db, { exa, llm: makeLlm(env, new LlmMeter(db, null, "other")), renderer: pickRenderer(env as any, 0) }, top.ids.slice(0, GROWTH_CAPS.topupVerify), `tuv:${sid}:${new Date().toISOString().slice(0, 10)}`);
      return r.verdicts.filter((v) => v.status === "verified" && v.id).map((v) => String(v.id)); }) : [];
    const plan = await step.run("plan", () => { const db = new Db(env);
      const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, "exa:free_scan"), env.EXA_BASE_URL || undefined, decisionsConfig(env)) : null;
      // Renderer budget 0: the VPS browser reads thin pages, Cloudflare minutes are left to the verifier and the desks.
      return runMatchPlan(db, sid, { exa, llm: makeLlm(env, new LlmMeter(db, null, "other")), renderer: pickRenderer(env as any, 0), extraBankIds: extra }); });
    const pro = (event.data as any)?.pro === true || (await step.run("is-pro", async () => (await proSubjects(new Db(env), [sid])).has(sid)));
    await step.sendEvent("dispatch", { name: EVENTS.desksDispatch, data: { subject_id: sid, cause: "match-plan", pro } });
    return { ...plan, top_up: { thin: top.thin, pool: top.pool, new: top.new, dup: top.dup, rejected: top.rejected, verified: extra.length, ...(top.query ? { query: top.query } : {}), ...(top.error ? { error: top.error } : {}), ...(top.notes ? { notes: top.notes } : {}) } };
  });

export const deskDispatch = inngest.createFunction(
  { id: "desk-dispatch", name: "Desks: start today's drafts", retries: 1, cancelOn: [STOP_CANCEL],
    concurrency: [{ limit: 1, key: "event.data.subject_id" }], priority: { run: PRO_PRIORITY_RUN }, triggers: [{ event: EVENTS.desksDispatch }] },
  async ({ event, step }) => {
    const sid = String((event.data as any)?.subject_id ?? ""); if (!UUID.test(sid)) return { skipped: "bad_subject" };
    return step.run("dispatch", () => { const env = getRuntimeEnv(); return runDispatch(new Db(env), sendFn, env, sid); });
  });

/** Allowlisted subjects with a live brief, and which of them are on Pro. */
async function deskSubjects(env: ReturnType<typeof getRuntimeEnv>) {
  const v = String(env.AUTODRAFT_SUBJECTS ?? "").trim(); if (!v) return { ids: [] as string[], pro: [] as string[] };
  const db = new Db(env);
  const rows = v === "*" ? await db.select<{ id: string }>("subjects", "active_scan_id=not.is.null&select=id&limit=1000")
    : await db.select<{ id: string }>("subjects", `id=in.(${v.split(",").map((s) => s.trim()).filter((s) => UUID.test(s)).join(",")})&active_scan_id=not.is.null&select=id`);
  const ids = rows.map((r) => r.id); const pro = await proSubjects(db, ids);
  return { ids: proFirst(ids, pro), pro: [...pro] };
}

export const deskDaily = inngest.createFunction(
  { id: "desk-daily", name: "Desks: daily plan and dispatch", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 6 * * *" }] },
  async ({ step }) => {
    const s = await step.run("subjects", () => deskSubjects(getRuntimeEnv()));
    const pro = new Set(s.pro);
    if (s.ids.length) await step.sendEvent("plan-each", s.ids.map((id) => ({ name: EVENTS.briefUpdated, data: { subject_id: id, cause: "daily", pro: pro.has(id) } })));
    return { subjects: s.ids.length, pro: s.pro.length };
  });

/** Pro is worked twice a day: a second plan and dispatch pass in the afternoon, Pro subjects only (drafts still within the day cap). */
export const deskProAfternoon = inngest.createFunction(
  { id: "desk-pro-afternoon", name: "Desks: Pro afternoon plan and dispatch", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 14 * * *" }] },
  async ({ step }) => {
    const s = await step.run("subjects", () => deskSubjects(getRuntimeEnv()));
    if (s.pro.length) await step.sendEvent("plan-pro", s.pro.map((id) => ({ name: EVENTS.briefUpdated, data: { subject_id: id, cause: "pro-afternoon", pro: true } })));
    return { pro: s.pro.length };
  });

export const approvalDigest = inngest.createFunction(
  { id: "approval-digest", name: "Approval: daily digest email", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=UTC 2 * * * *" }] },
  async ({ step }) => step.run("digest", () => { const env = getRuntimeEnv();
    return runDigest(new Db(env), env, digestNotifier(env), (uid) => ownerEmail(env, uid)); }));

export const deskFunctions = [matchPlan, deskDispatch, deskDaily, deskProAfternoon, approvalDigest];
