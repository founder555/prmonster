import { BudgetGuard } from "../lib/budget";
import { Db } from "../lib/db";
import { Exa, decisionsConfig } from "../lib/exa";
import { makeLlm } from "../lib/llm";
import { LlmMeter } from "../lib/meter";
import { getRuntimeEnv, inngest } from "./client";
import { PLACE_COLS, meterDay, saveVerdicts, toPlaceIn, verifyAllowance } from "../agents/firm/place-desk";
import { pickRenderer, verifyBatch, GATING } from "../agents/firm/verify";
import { runnerOn } from "../lib/runner";
import { SEED_SOURCES, mergeCandidates, parseSource, seedRow } from "../agents/firm/seedlists";
import { MISSIONS, mineListicle, missionRow, searchMission, type MissionCandidate } from "../agents/firm/missions";

/**
 * Place Bank at scale on Inngest (items 5 + 6, 2026-11-26):
 *   place-verify        cron 4x a day: works out today's allowance (verifier share of StaRouter calls, never the scans'
 *                       reserve) and sends batches of due places; each batch is throttled so the work spreads over the day
 *                       and across days.
 *   place-verify-batch  48 places per run in steps of 6 (one model call each, inside the Worker's subrequest limit), then one
 *                       browser pass (one browser for the run) for JavaScript pages the crawler could not read.
 *   place-verify-review daily: the Place Verifier desk (AgentKit) rules on up to 24 places the pipeline left needs_review.
 *   place-seed          weekly + on demand: open lists from GitHub -> unverified rows (not counted until verified).
 *   place-missions      every 6 h: Exa Search missions per category and region -> unverified rows.
 * PLACE_VERIFY_ENABLED gates the verifier functions, HARVEST_MIX_ENABLED the seed and the missions; both default off.
 */
export const PLACE_EVENTS = { verify: "prmonster/places.verify", verifyBatch: "prmonster/places.verify_batch", review: "prmonster/places.review", seed: "prmonster/places.seed", missions: "prmonster/places.missions" } as const;
const on = (k: string) => (getRuntimeEnv() as any)[k] === "true";
function deps() {
  const env = getRuntimeEnv(); const db = new Db(env);
  const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, "exa:harvest"), env.EXA_BASE_URL || undefined, decisionsConfig(env)) : null;
  return { env, db, exa, llm: makeLlm(env, new LlmMeter(db, null, "other")) };
}
const PER_STEP = 6; const PER_BATCH = 48;
/** PostgREST in.(...) list for free-text values (place keys, domains): quoted and URL-encoded, so &, #, %, + and commas in a key never break the filter. */
export const inList = (vals: string[]) => `in.(${vals.map((v) => encodeURIComponent(`"${String(v).replace(/["\\]/g, "")}"`)).join(",")})`;

export const placeVerify = inngest.createFunction(
  { id: "place-verify", name: "Place Bank: plan verification", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=UTC 20 1,7,13,19 * * *" }, { event: PLACE_EVENTS.verify }] },
  async ({ event, step }) => {
    if (!on("PLACE_VERIFY_ENABLED")) return { skipped: "PLACE_VERIFY_ENABLED is off" };
    const plan = await step.run("plan", async () => {
      const { db } = deps();
      const k = await db.select<{ key: string }>("kill_switches", "active=is.true&or=(scope.eq.global,and(scope.eq.provider,key.in.(llm,harvest,exa)))&select=key"); if (k.length) return { killed: k.map((x) => x.key), ids: [] as string[] };
      const a = await verifyAllowance(db);
      // A quarter of what is left today per run (4 runs a day), so scans later in the day still find room.
      const runsLeft = Math.max(1, 4 - Math.floor(new Date().getUTCHours() / 6)); const calls = Math.floor(a.calls / runsLeft);
      const want = Math.min(Number((event?.data as any)?.max) || 5000, calls * PER_STEP);
      if (want < PER_STEP) return { killed: null, ids: [] as string[], allowance: a };
      // Paged past PostgREST's 1,000-row cap (Range headers); id breaks ties so pages never overlap.
      const rows = await db.selectAll<{ id: string }>("destinations", `do_not_misroute=eq.false&official_url=not.is.null&or=(next_verify_at.is.null,next_verify_at.lte.${new Date().toISOString()})&select=id&order=next_verify_at.asc.nullsfirst,created_at.asc,id.asc`, { max: want });
      return { killed: null, ids: rows.map((r) => r.id), allowance: a };
    });
    if (plan.killed || !plan.ids.length) return plan;
    const batches: string[][] = []; for (let i = 0; i < plan.ids.length; i += PER_BATCH) batches.push(plan.ids.slice(i, i + PER_BATCH));
    await step.sendEvent("send-batches", batches.map((ids) => ({ name: PLACE_EVENTS.verifyBatch, data: { ids } })));
    return { places: plan.ids.length, batches: batches.length };
  },
);

export const placeVerifyBatch = inngest.createFunction(
  { id: "place-verify-batch", name: "Place Bank: verify a batch", retries: 1, concurrency: [{ limit: 1 }],
    // Spread over the day: at most 6 batches (about 48 model calls) an hour; the rest wait in Inngest's queue.
    throttle: { limit: 6, period: "1h" }, timeouts: { finish: "30m" }, triggers: [{ event: PLACE_EVENTS.verifyBatch }] },
  async ({ event, step }) => {
    if (!on("PLACE_VERIFY_ENABLED")) return { skipped: "PLACE_VERIFY_ENABLED is off" };
    const ids: string[] = ((event.data as any)?.ids ?? []).map(String).slice(0, PER_BATCH);
    const tally: Record<string, number> = {}; const thin: string[] = []; let calls = 0;
    for (let i = 0; i < ids.length; i += PER_STEP) {
      const r = await step.run(`verify-${i}`, async () => {
        const d = deps(); const a = await verifyAllowance(d.db); if (a.calls < 1) return { stopped: "allowance" as const };
        const rows = await d.db.select<any>("destinations", `id=in.(${ids.slice(i, i + PER_STEP).map((x) => `"${x}"`).join(",")})&select=${PLACE_COLS}`);
        // The VPS browser (when on) reads thin pages live before any indexed copy; Cloudflare minutes stay for the browser pass.
        const renderer = runnerOn(d.env as any) ? pickRenderer(d.env as any, 0) : null;
        const res = await verifyBatch(rows.map(toPlaceIn), { exa: d.exa, llm: d.llm, renderer, opKey: `pv:${event.id ?? ""}:${i}`, group: PER_STEP });
        await saveVerdicts(d.db, res.verdicts, Object.fromEntries(rows.map((x: any) => [x.id, x.verify_runs ?? 0])), res);
        await meterDay(d.db, { verify_llm_calls: res.llm_calls, verify_places: res.verdicts.length });
        return { statuses: res.verdicts.map((v) => v.status), calls: res.llm_calls,
          thin: res.verdicts.filter((v, j) => v.status === "needs_review" && !res.gathered[j].pages.some((p) => p.via !== "exa" && p.text.length >= 400)).map((v) => v.id!) };
      });
      if ("stopped" in r) break;
      calls += r.calls; for (const s of r.statuses) tally[s] = (tally[s] ?? 0) + 1; thin.push(...r.thin);
    }
    // One browser for the run, only for pages nothing else could read, within today's browser allowance.
    const browser = thin.length ? await step.run("browser-pass", async () => {
      const d = deps(); const a = await verifyAllowance(d.db); const vps = runnerOn(d.env as any); if ((!d.env.BROWSER && !vps) || (!vps && a.browser_ms < 30_000) || a.calls < 1) return { skipped: true };
      const rows = await d.db.select<any>("destinations", `id=in.(${thin.slice(0, PER_STEP).map((x) => `"${x}"`).join(",")})&select=${PLACE_COLS}`);
      const renderer = pickRenderer(d.env as any, Math.min(Math.max(a.browser_ms, 0), 120_000));
      try {
        const res = await verifyBatch(rows.map(toPlaceIn), { exa: null, llm: d.llm, renderer, opKey: `pvb:${event.id ?? ""}`, group: PER_STEP });
        await saveVerdicts(d.db, res.verdicts, Object.fromEntries(rows.map((x: any) => [x.id, x.verify_runs ?? 0])), res);
        await meterDay(d.db, { verify_llm_calls: res.llm_calls, browser_ms: renderer.spentMs() });
        return { statuses: res.verdicts.map((v) => v.status), browser_ms: renderer.spentMs() };
      } finally { await renderer.close(); }
    }) : null;
    return { places: ids.length, calls, tally, browser };
  },
);

/** Daily: the Place Verifier desk takes the places the pipeline could not settle (AgentKit, scan-less task). */
export const placeVerifyReview = inngest.createFunction(
  { id: "place-verify-review", name: "Place Bank: desk review", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=UTC 40 3 * * *" }, { event: PLACE_EVENTS.review }] },
  async ({ step }) => {
    if (!on("PLACE_VERIFY_ENABLED")) return { skipped: "PLACE_VERIFY_ENABLED is off" };
    const taskId = await step.run("task", async () => {
      const { db } = deps(); const a = await verifyAllowance(db); if (a.calls < 10) return null;
      const rows = await db.select<any>("destinations", `verify_status=eq.needs_review&verify_method=neq.desk&select=id,name,official_url,category,place_type,verify_notes,verify_http_status,verify_final_url&order=verified_at.asc&limit=24`);
      if (!rows.length) return null;
      const extra = rows.map((r: any) => `${r.id} | ${r.category}${r.place_type ? `/${r.place_type}` : ""} | ${r.name} | ${r.official_url} | HTTP ${r.verify_http_status ?? "?"} -> ${r.verify_final_url ?? "?"} | why unsettled: ${String(r.verify_notes ?? "").slice(0, 200)}`).join("\n");
      const [t] = await db.insert<{ id: string }>("agent_tasks", { scan_id: null, agent: "place_verifier", role: "matcher", goal: "Rule on each listed Place Bank entry the automatic check could not settle.", context: { subject: {}, extra }, round: 1, created_by: "system", max_turns: 6 });
      return t.id;
    });
    if (!taskId) return { skipped: "nothing to review or no allowance" };
    const { agentRun } = await import("./firm");
    return step.invoke("run-desk", { function: agentRun, data: { task_id: taskId }, timeout: "30m" });
  },
);

/** Weekly + on demand: seed the bank from the open lists (free). New rows are unverified and not counted until verified. */
export const placeSeed = inngest.createFunction(
  { id: "place-seed", name: "Place Bank: seed from open lists", retries: 1, concurrency: [{ limit: 1 }], timeouts: { finish: "1h" }, triggers: [{ cron: "TZ=UTC 50 2 * * 1" }, { event: PLACE_EVENTS.seed }] },
  async ({ event, step }) => {
    if (!on("HARVEST_MIX_ENABLED")) return { skipped: "HARVEST_MIX_ENABLED is off" };
    const only: string[] | null = Array.isArray((event?.data as any)?.sources) ? (event!.data as any).sources : null;
    const report: Record<string, unknown> = {};
    for (const src of SEED_SOURCES.filter((s) => !only || only.includes(s.id))) {
      // Parse in one step (one fetch), insert in chunks of 400 so each step stays inside the Worker's subrequest limit.
      const cands = await step.run(`parse-${src.id}`, async () => { const r = await fetch(src.url); if (!r.ok) return { error: `http_${r.status}`, rows: [] as any[] };
        return { error: null, rows: mergeCandidates(parseSource(src, await r.text())).map(seedRow) }; });
      if (cands.error) { report[src.id] = { error: cands.error }; continue; }
      let added = 0; let merged = 0;
      for (let i = 0; i < cands.rows.length; i += 400) {
        const r = await step.run(`insert-${src.id}-${i}`, async () => {
          const { db } = deps(); const rows = cands.rows.slice(i, i + 400);
          const keys = rows.map((x: any) => x.place_key); const doms = [...new Set(rows.map((x: any) => x.domain).filter(Boolean))];
          const have = new Map<string, any>(); for (let k = 0; k < keys.length; k += 100) for (const e of await db.select<any>("destinations", `place_key=${inList(keys.slice(k, k + 100))}&select=id,place_key,source_lists`)) have.set(e.place_key, e);
          const domCat = new Set<string>(); for (let k = 0; k < doms.length; k += 100) for (const e of await db.select<any>("destinations", `domain=${inList(doms.slice(k, k + 100))}&select=domain,category`)) domCat.add(`${e.domain}|${e.category}`);
          const fresh = rows.filter((x: any) => !have.has(x.place_key) && !(x.domain && domCat.has(`${x.domain}|${x.category}`)));
          // Known places only gain the list as a source (one PATCH each, capped per step).
          let m = 0; for (const x of rows) { const e = have.get(x.place_key); if (e && !(e.source_lists ?? []).includes(src.id) && m < 25) { await db.update("destinations", `id=eq.${e.id}`, { source_lists: [...(e.source_lists ?? []), src.id] }); m++; } }
          const ins = fresh.length ? await db.insert<{ id: string }>("destinations", fresh, { upsertOn: "place_key", ignoreDuplicates: true }) : [];
          return { added: ins.length, merged: m };
        });
        added += r.added; merged += r.merged;
      }
      report[src.id] = { parsed: cands.rows.length, added, merged };
    }
    return report;
  },
);

/** Every 6 h: Exa Search missions (category x region), the day's harvest dollars capped; results enter unverified. */
export const placeMissions = inngest.createFunction(
  { id: "place-missions", name: "Place Bank: harvest missions (Exa Search)", retries: 1, concurrency: [{ limit: 1 }], timeouts: { finish: "30m" }, triggers: [{ cron: "TZ=UTC 45 */6 * * *" }, { event: PLACE_EVENTS.missions }] },
  async ({ event, step }) => {
    if (!on("HARVEST_MIX_ENABLED")) return { skipped: "HARVEST_MIX_ENABLED is off" };
    const due = await step.run("plan", async () => {
      const { db } = deps();
      const k = await db.select<{ key: string }>("kill_switches", "active=is.true&or=(scope.eq.global,and(scope.eq.provider,key.in.(harvest,exa)))&select=key"); if (k.length) return [];
      await db.insert("harvest_missions", MISSIONS.map((m) => ({ id: m.id, category: m.category, place_type: m.place_type, for_entities: m.for_entities, quota: m.quota })), { upsertOn: "id", ignoreDuplicates: true });
      const a = await verifyAllowance(db); if (a.harvest_usd < 0.01) return [];
      const n = Math.max(1, Math.min(6, Number((event?.data as any)?.missions) || 4));
      return db.select<any>("harvest_missions", `next_run_at=lte.${new Date().toISOString()}&select=id,found,quota,cursor,runs,cost_usd&order=next_run_at.asc&limit=${n * 3}`).then((r) => r.filter((m: any) => m.found < m.quota).slice(0, n));
    });
    const out: Record<string, unknown> = {};
    for (const row of due) {
      const m = MISSIONS.find((x) => x.id === row.id); if (!m) continue;
      out[m.id] = await step.run(`mission-${m.id}`, async () => {
        const { db, exa } = deps(); if (!exa) return { error: "exa_not_configured" };
        const r = await searchMission(exa, m, row.cursor ?? {}, `pm:${m.id}:${row.runs ?? 0}`);
        const cands: MissionCandidate[] = [...r.direct]; for (const l of r.lists.slice(0, 2)) cands.push(...await mineListicle(m, l, r.region, 40));
        const byKey = new Map(cands.map((c) => [c.place_key, c])); const keys = [...byKey.keys()];
        const have = new Set<string>(); for (let k = 0; k < keys.length; k += 100) for (const e of await db.select<any>("destinations", `place_key=${inList(keys.slice(k, k + 100))}&select=place_key`)) have.add(e.place_key);
        const doms = [...new Set(cands.map((c) => c.domain).filter(Boolean))] as string[]; const domCat = new Set<string>();
        for (let k = 0; k < doms.length; k += 100) for (const e of await db.select<any>("destinations", `domain=${inList(doms.slice(k, k + 100))}&select=domain,category`)) domCat.add(`${e.domain}|${e.category}`);
        const fresh = [...byKey.values()].filter((c) => !have.has(c.place_key) && !(c.domain && domCat.has(`${c.domain}|${c.category}`)));
        const ins = fresh.length ? await db.insert<{ id: string }>("destinations", fresh.map(missionRow), { upsertOn: "place_key", ignoreDuplicates: true }) : [];
        const cost = 0.005; await meterDay(db, { harvest_exa_usd: cost });
        await db.update("harvest_missions", `id=eq.${m.id}`, { found: (row.found ?? 0) + ins.length, runs: (row.runs ?? 0) + 1, cursor: r.next, last_run_at: new Date().toISOString(), cost_usd: Number(row.cost_usd ?? 0) + cost,
          next_run_at: new Date(Date.now() + (ins.length ? 6 : 72) * 3600_000).toISOString(), notes: `${r.query}: ${r.results} results, ${r.lists.length} lists, ${ins.length} new` });
        return { query: r.query, results: r.results, lists: r.lists.length, added: ins.length };
      });
    }
    return out;
  },
);

export const placeFunctions = [placeVerify, placeVerifyBatch, placeVerifyReview, placeSeed, placeMissions];
export { GATING };
