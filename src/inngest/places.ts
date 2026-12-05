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
import { mineListicle } from "../agents/firm/missions";
import { fetchPage } from "../agents/firm/verify";
import { BudgetDenied } from "../lib/budget";
import { audit } from "../lib/db";
import { EXA_SEARCH_USD, GROWTH_CAPS, ROTATION_ID, WD_KINDS, addTally, advance, advanceWikidata, checkAndBank, coverageMap, emptyTally, exaCandidates, excludeFor, focusFrom, pickCells, pickWikidata, splitKnown, toCandidate, wikidataCandidates, wikidataSparql, type BankRow, type Candidate, type CellPick, type Cursor, type Tally, type WdKind } from "../lib/bank-growth";

/**
 * Place Bank at scale on Inngest (items 5 + 6, 2026-11-26):
 *   place-verify        cron 4x a day: works out today's allowance (verifier share of StaRouter calls, never the scans'
 *                       reserve) and sends batches of due places; each batch is throttled so the work spreads over the day
 *                       and across days.
 *   place-verify-batch  48 places per run in steps of 6 (one model call each, inside the Worker's subrequest limit), then one
 *                       browser pass (one browser for the run) for JavaScript pages the crawler could not read.
 *   place-verify-review daily: the Place Verifier desk (AgentKit) rules on up to 24 places the pipeline left needs_review.
 *   place-seed          weekly + on demand: open lists from GitHub -> unverified rows (not counted until verified).
 *   place-missions      every 6 h: bank growth where thin (lib/bank-growth.ts): coverage rotation on Exa Search + Wikidata
 *                       -> checked, unverified rows; new vs duplicate counts logged per run.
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

/**
 * Every 6 h: grow the bank where it is thin (lib/bank-growth.ts, Sam 2026-12-05 14:16). The coverage map of the bank (region x
 * kind) and the active subjects' regions and fields pick the cells; each cell visit takes the next query from the rotation
 * cursor (harvest_missions 'coverage:rotation'), with the kind's known domains excluded; Wikidata pages (free) add outlets,
 * awards, programs and events per country. Each find's own page is read before insert (live, not parked, not spam;
 * pay-to-play marked), scope carries evidence, rows enter unverified. Per run: GROWTH_CAPS.exaPerRun Exa searches inside the
 * day's place_harvest_cents_daily and the exa:harvest pool, GROWTH_CAPS.wikidataPerRun Wikidata pages. New vs duplicate
 * counts go to the cursor row's notes and audit_log (action bank.harvest). One failing cell never stops the run.
 * Replaces the fixed-query missions, which re-found the same places and stalled on 27 Nov on a replayed operation key.
 */
export const placeMissions = inngest.createFunction(
  { id: "place-missions", name: "Place Bank: grow where thin (coverage rotation)", retries: 1, concurrency: [{ limit: 1 }], timeouts: { finish: "30m" }, triggers: [{ cron: "TZ=UTC 45 */6 * * *" }, { event: PLACE_EVENTS.missions }] },
  async ({ event, step }) => {
    if (!on("HARVEST_MIX_ENABLED")) return { skipped: "HARVEST_MIX_ENABLED is off" };
    const want = (event?.data as any) ?? {};
    const plan = await step.run("plan", async () => {
      const { db, exa } = deps();
      const k = await db.select<{ key: string }>("kill_switches", "active=is.true&or=(scope.eq.global,and(scope.eq.provider,key.in.(harvest,exa)))&select=key");
      if (k.length) return { killed: k.map((x) => x.key) as string[], cursor: {} as Cursor, exaPicks: [] as (CellPickX)[], wdPicks: [] as WdPickX[], focus: { regions: [] as string[], topics: [] as string[] }, bank: 0, harvest_usd_left_today: 0, rot: { runs: 0, found: 0, cost: 0 } };
      // The rotation cursor lives in its own harvest_missions row (quota 0 and a far next_run_at keep it out of any mission list).
      await db.insert("harvest_missions", { id: ROTATION_ID, category: "coverage", place_type: null, for_entities: [], quota: 0, next_run_at: "2099-01-01T00:00:00Z", notes: "bank growth rotation cursor" }, { upsertOn: "id", ignoreDuplicates: true });
      const [rot] = await db.select<any>("harvest_missions", `id=eq.${encodeURIComponent(ROTATION_ID)}&select=cursor,runs,found,cost_usd`);
      const rows = await db.selectAll<BankRow>("destinations", "select=category,channel_type,geographies,name,domain,official_url,times_matched", { max: 30_000 });
      const cov = coverageMap(rows);
      const subs = await db.select<{ active_scan_id: string }>("subjects", "active_scan_id=not.is.null&owner_user_id=not.is.null&select=active_scan_id&order=updated_at.desc&limit=25");
      const profs = subs.length ? await db.select<any>("briefs", `scan_id=in.(${subs.map((x) => x.active_scan_id).join(",")})&select=scan_id,version,profile:content->firm->profile&order=version.desc`) : [];
      const newest = new Map<string, any>(); for (const b of profs) if (!newest.has(b.scan_id)) newest.set(b.scan_id, b.profile);
      const focus = focusFrom([...newest.values()]);
      const a = await verifyAllowance(db);
      const nExa = !exa ? 0 : Math.max(0, Math.min(Number(want.exa ?? GROWTH_CAPS.exaPerRun), GROWTH_CAPS.exaPerRun, Math.floor(a.harvest_usd / EXA_SEARCH_USD)));
      const nWd = Math.max(0, Math.min(Number(want.wikidata ?? GROWTH_CAPS.wikidataPerRun), 4));
      const cursor: Cursor = rot?.cursor ?? {};
      const exaPicks: CellPickX[] = pickCells(cov, cursor, focus, nExa).map((p) => ({ ...p, exclude: excludeFor(rows, p.kind, p.region) }));
      const wdPicks: WdPickX[] = pickWikidata(cov, cursor, focus, nWd);
      return { killed: null, cursor, exaPicks, wdPicks, focus, bank: rows.length, harvest_usd_left_today: a.harvest_usd, rot: { runs: rot?.runs ?? 0, found: rot?.found ?? 0, cost: Number(rot?.cost_usd ?? 0) } };
    });
    if (plan.killed) return { skipped: `kill switch ${plan.killed.join(",")}` };
    let cursor: Cursor = plan.cursor as Cursor; let total = emptyTally(); let spent = 0;
    const cells: Record<string, unknown> = {};
    for (const [i, p] of plan.exaPicks.entries()) {
      const found = await step.run(`exa-${i}`, async () => {
        const { db, exa } = deps(); if (!exa) return { error: "exa_not_configured", fresh: [] as Candidate[], dup: 0, results: 0, lists: 0, spent: 0 };
        let res: { url: string; title?: string | null }[] = [];
        try { res = await exa.search(`bg:${p.key}:${p.visit}`, { query: p.query, numResults: 25, cap: 25, type: "auto", ...(p.exclude.length ? { excludeDomains: p.exclude } : {}) }); }
        catch (e) {
          // A replayed key (an earlier attempt already asked this exact query) or a spent pool: no search this cell, the run goes on.
          return { error: e instanceof BudgetDenied ? e.reason : String(e).slice(0, 160), fresh: [] as Candidate[], dup: 0, results: 0, lists: 0, spent: 0 };
        }
        await meterDay(db, { harvest_exa_usd: EXA_SEARCH_USD });
        const hint = { label: p.region.label, codes: p.region.codes };
        const ex = exaCandidates(res, { category: p.kind.category, place_type: p.kind.place_type, regionHint: hint, topic: p.topic || null, query: p.query, mission: `coverage:${p.kind.id}` });
        const cands = [...ex.direct];
        for (const l of ex.lists.slice(0, 1)) for (const m of await mineListicle({ id: `coverage:${p.kind.id}`, category: p.kind.category, place_type: p.kind.place_type, for_entities: [], quota: 0, queries: [] }, l, null, 30)) {
          const c = toCandidate({ url: m.url, name: m.name, category: p.kind.category, place_type: p.kind.place_type, via: "listicle", from: l, regionHint: hint, topic: p.topic || null, query: p.query, mission: `coverage:${p.kind.id}` }); if (c) cands.push(c); }
        const split = await splitKnown(db, cands);
        return { error: null as string | null, fresh: split.fresh.slice(0, GROWTH_CAPS.checksPerCell), dup: split.dup, results: res.length, lists: ex.lists.length, spent: EXA_SEARCH_USD };
      });
      spent += found.spent;
      let t: Tally = { ...emptyTally(), dup: found.dup, candidates: found.dup };
      for (let j = 0; j < found.fresh.length; j += GROWTH_CAPS.checksPerStep) {
        const r = await step.run(`exa-${i}-check-${j}`, async () => { const { db } = deps();
          const { byUrl: _b, ...x } = await checkAndBank(db, fetchPage, found.fresh.slice(j, j + GROWTH_CAPS.checksPerStep) as Candidate[], { discoveredBy: `coverage:${p.kind.id}`, topics: plan.focus.topics }); return x; });
        t = addTally(t, r);
      }
      cells[p.key] = { query: p.query, results: found.results, lists: found.lists, error: found.error, new: t.added, dup: t.dup, rejected: t.rejected };
      total = addTally(total, t);
      // Move the cell on when its query was asked (now, or by an earlier attempt of this run); a spent pool leaves it for later.
      if (!found.error || found.error === "duplicate_operation_key") cursor = advance(cursor, [p]);
    }
    for (const [i, w] of plan.wdPicks.entries()) {
      const found = await step.run(`wd-${i}`, async () => {
        const { db } = deps(); const kind = WD_KINDS.find((x) => x.id === w.kind.id)!;
        try {
          const r = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(wikidataSparql(w.code, kind, w.offset))}`, { headers: { accept: "application/sparql-results+json", "user-agent": "PRmonster-PlaceBank/1.0 (founder@stauniverse.tech)" } });
          if (!r.ok) return { error: `wikidata_${r.status}` as string | null, rows: 0, fresh: [] as Candidate[], dup: 0 };
          const json: any = await r.json(); const rows = (json?.results?.bindings ?? []).length;
          const split = await splitKnown(db, wikidataCandidates(json, w.code, kind));
          return { error: null as string | null, rows, fresh: split.fresh.slice(0, GROWTH_CAPS.checksPerCell * 2), dup: split.dup };
        } catch (e) { return { error: String(e).slice(0, 160) as string | null, rows: 0, fresh: [] as Candidate[], dup: 0 }; }
      });
      let t: Tally = { ...emptyTally(), dup: found.dup, candidates: found.dup };
      for (let j = 0; j < found.fresh.length; j += GROWTH_CAPS.checksPerStep) {
        const r = await step.run(`wd-${i}-check-${j}`, async () => { const { db } = deps();
          const { byUrl: _b, ...x } = await checkAndBank(db, fetchPage, found.fresh.slice(j, j + GROWTH_CAPS.checksPerStep) as Candidate[], { discoveredBy: `wikidata:${w.kind.id}`, topics: plan.focus.topics }); return x; });
        t = addTally(t, r);
      }
      cells[w.key] = { offset: w.offset, rows: found.rows, error: found.error, new: t.added, dup: t.dup, rejected: t.rejected };
      total = addTally(total, t);
      if (!found.error) cursor = advanceWikidata(cursor, w.key, found.rows);
    }
    const summary = { new: total.added, dup: total.dup, rejected: total.rejected, reasons: total.reasons, exa_searches: plan.exaPicks.length, wikidata_pages: plan.wdPicks.length, spent_usd: Math.round(spent * 1000) / 1000, bank_before: plan.bank, cells };
    await step.run("log", async () => { const { db } = deps();
      const line = `${new Date().toISOString().slice(0, 16)}Z run ${plan.rot.runs + 1}: ${total.added} new, ${total.dup} already banked, ${total.rejected} rejected (${Object.entries(total.reasons).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}); ${plan.exaPicks.length} Exa, ${plan.wdPicks.length} Wikidata`;
      await db.update("harvest_missions", `id=eq.${encodeURIComponent(ROTATION_ID)}`, { cursor, runs: plan.rot.runs + 1, found: plan.rot.found + total.added, cost_usd: plan.rot.cost + spent, last_run_at: new Date().toISOString(), notes: line.slice(0, 1000) });
      await audit(db, { actor: "role:place_harvest", action: "bank.harvest", entity: "harvest_missions", entity_id: ROTATION_ID, detail: { ...summary, new_ids: total.ids.slice(0, 200) } });
    });
    return summary;
  },
);
type CellPickX = CellPick & { exclude: string[] };
type WdPickX = { key: string; code: string; kind: WdKind; offset: number };

export const placeFunctions = [placeVerify, placeVerifyBatch, placeVerifyReview, placeSeed, placeMissions];
export { GATING };
