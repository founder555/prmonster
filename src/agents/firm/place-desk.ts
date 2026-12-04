import type { Db } from "../../lib/db";
import type { Exa } from "../../lib/exa";
import type { Llm } from "../../lib/llm";
import { VERIFY_STATUSES, quoteOn, verdictPatch, verifyBatch, type PageRead, type PlaceIn, type Renderer, type Verdict } from "./verify";
import { normUrl, placeKey } from "./placekey";
import { PLACE_CATEGORIES } from "./catalog";
import { runnerOn } from "../../lib/runner";

/**
 * Place Bank persistence for the verifier, shared by the Inngest functions (places.ts) and the Place Verifier desk's tools.
 * Every write sits behind PLACE_VERIFY_ENABLED at the caller.
 */
export const PLACE_COLS = "id,name,official_url,submit_url,category,channel_type,place_type,segments,audience_topics,fit_notes,cost_note,how_to,deadline_at,verify_runs,verify_status";
export const toPlaceIn = (r: any): PlaceIn => ({ id: r.id, name: r.name, url: r.official_url, submit_url: r.submit_url ?? null, category: r.category ?? r.channel_type, place_type: r.place_type ?? null,
  segments: r.segments ?? [], audience_topics: r.audience_topics ?? [], fit_notes: r.fit_notes ?? null, cost_note: r.cost_note ?? null, how_to: r.how_to ?? null, deadline_at: r.deadline_at ?? null,
  prior_status: r.verify_status ?? null });

/** Writes verdicts: the latest on the destination row, every one in place_verifications. */
export async function saveVerdicts(db: Db, verdicts: Verdict[], runs: Record<string, number>, meta: { llm_calls: number; exa_pages: number }) {
  const per = verdicts.length ? meta.llm_calls / verdicts.length : 0;
  for (const v of verdicts) { if (!v.id) continue; const patch: any = verdictPatch(v); for (const k of Object.keys(patch)) if (patch[k] === undefined) delete patch[k];
    await db.update("destinations", `id=eq.${v.id}`, { ...patch, verify_runs: (runs[v.id] ?? 0) + 1 }); }
  const rows = verdicts.filter((v) => v.id).map((v) => ({ destination_id: v.id, place_key: v.place_key, status: v.status, result: v, method: v.method, llm_calls: Math.round(per * 1000) / 1000, exa_usd: Math.round((meta.exa_pages / Math.max(1, verdicts.length)) * 0.001 * 10000) / 10000 }));
  if (rows.length) await db.insert("place_verifications", rows);
}

/** Adds to today's meter (verifier StaRouter calls and places, harvest dollars, browser ms). Single writer (concurrency 1). */
export async function meterDay(db: Db, add: { verify_llm_calls?: number; verify_places?: number; harvest_exa_usd?: number; browser_ms?: number }) {
  const day = new Date().toISOString().slice(0, 10);
  const [cur] = await db.select<any>("place_work_days", `day=eq.${day}&select=*`);
  const next = { day, verify_llm_calls: (cur?.verify_llm_calls ?? 0) + (add.verify_llm_calls ?? 0), verify_places: (cur?.verify_places ?? 0) + (add.verify_places ?? 0),
    harvest_exa_usd: Math.round(((Number(cur?.harvest_exa_usd) || 0) + (add.harvest_exa_usd ?? 0)) * 10000) / 10000, browser_ms: (cur?.browser_ms ?? 0) + Math.round(add.browser_ms ?? 0), updated_at: new Date().toISOString() };
  await db.insert("place_work_days", next, { upsertOn: "day" }); return next;
}

/** How many StaRouter calls the verifier may still make today: its own share, and never into the scans' reserve. */
export async function verifyAllowance(db: Db) {
  const day = new Date().toISOString().slice(0, 10);
  const caps = Object.fromEntries((await db.select<{ key: string; value: number }>("llm_caps", "select=key,value")).map((c) => [c.key, c.value]));
  const [u] = await db.select<{ calls: number }>("llm_usage_day", `day=eq.${day}&select=calls`); const [w] = await db.select<any>("place_work_days", `day=eq.${day}&select=*`);
  const own = (caps.place_verify_daily ?? 900) - (w?.verify_llm_calls ?? 0); const room = (caps.daily ?? 3000) - (caps.place_verify_scan_reserve ?? 1500) - (u?.calls ?? 0);
  return { calls: Math.max(0, Math.min(own, room)), browser_ms: Math.max(0, (caps.place_browser_ms_daily ?? 300000) - (w?.browser_ms ?? 0)), harvest_usd: Math.max(0, (caps.place_harvest_cents_daily ?? 100) / 100 - (Number(w?.harvest_exa_usd) || 0)), caps };
}

/** Verify a list of destination ids end to end (used by the batch function and the desk's verify_places tool). */
export async function verifyIds(db: Db, deps: { exa: Exa | null; llm: Llm; renderer?: Renderer | null }, ids: string[], opKey: string) {
  const rows = await db.select<any>("destinations", `id=in.(${ids.map((i) => `"${i}"`).join(",")})&select=${PLACE_COLS}`);
  const r = await verifyBatch(rows.map(toPlaceIn), { ...deps, opKey, group: 6 });
  await saveVerdicts(db, r.verdicts, Object.fromEntries(rows.map((x: any) => [x.id, x.verify_runs ?? 0])), r);
  await meterDay(db, { verify_llm_calls: r.llm_calls, verify_places: r.verdicts.length, browser_ms: r.browser_ms });
  return r;
}

/** The desk's record_place_verdict: an agent ruling on a place the pipeline could not settle. The quote must be on a page the agent read. */
export async function recordPlaceVerdict(db: Db, a: any, pages: Record<string, { title: string | null; text: string }>) {
  if (!VERIFY_STATUSES.includes(a.status)) return "error: unknown status";
  if (a.category && !(PLACE_CATEGORIES as readonly string[]).includes(a.category)) return "error: unknown category";
  const reads: PageRead[] = Object.entries(pages).map(([url, p]) => ({ url, final_url: url, status: 200, error: null, title: p.title ?? "", text: p.text, links: [], via: "exa", shell: false, blocked: null, parked: null }));
  const hit = a.quote ? quoteOn(a.quote, reads) : null;
  if (!hit && a.status !== "dead") return "rejected: the quote is not on any page you read in this task (copy it exactly, or read the page first)";
  const [row] = await db.select<any>("destinations", `id=eq.${a.destination_id}&select=id,verify_runs,category`); if (!row) return "error: no such destination";
  const submit = a.submit_url && normUrl(a.submit_url) && Object.keys(pages).some((u) => placeKey(u) === placeKey(a.submit_url)) ? normUrl(a.submit_url) : null;
  const now = new Date(); const next = new Date(now.getTime() + (a.status === "verified" ? 30 : a.status === "needs_review" ? 14 : 60) * 864e5).toISOString();
  await db.update("destinations", `id=eq.${row.id}`, { verify_status: a.status, verified_at: now.toISOString(), verify_quote: hit ? String(a.quote).slice(0, 300) : null, verify_evidence_url: hit?.url ?? null,
    ...(submit ? { submit_url: submit } : {}), ...(a.category && a.category !== row.category ? { suggested_category: a.category } : {}), verify_notes: `desk: ${String(a.notes ?? "").slice(0, 400)}`,
    verify_method: "desk", next_verify_at: next, verify_runs: (row.verify_runs ?? 0) + 1, ...(a.status === "verified" ? { freshness_state: "checked", counted: true } : a.status === "dead" ? { freshness_state: "dead" } : {}) });
  await db.insert("place_verifications", { destination_id: row.id, place_key: null, status: a.status, result: { by: "place_verifier_desk", ...a, quote_ok: !!hit }, method: "desk" });
  return `recorded ${a.status} for ${row.id}`;
}

/** The Place Verifier desk's own tools (runtime.ts routes verify_places, render_page and record_place_verdict here). */
export async function placeDeskTool(tool: string, a: any, s: { pages: Record<string, { title: string | null; text: string; date: string | null }> }, deps: { db: Db; exa: Exa | null; llm: Llm; env?: any }, op: string): Promise<string> {
  if (deps.env?.PLACE_VERIFY_ENABLED !== "true") return "the Place Verifier is switched off (PLACE_VERIFY_ENABLED)";
  if (tool === "verify_places") {
    const ids = (Array.isArray(a.ids) ? a.ids : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 12); if (!ids.length) return "no valid ids";
    const r = await verifyIds(deps.db, deps, ids, op);
    return r.verdicts.map((v) => `${v.id}: ${v.status}${v.reasons.length ? ` (${v.reasons.join(", ")})` : ""}${v.quote ? ` | "${v.quote.slice(0, 160)}"` : ""}`).join("\n");
  }
  if (tool === "render_page") {
    const url = normUrl(String(a.url ?? "")); if (!url) return "invalid url";
    const allow = await verifyAllowance(deps.db); const vps = runnerOn(deps.env);
    if ((!deps.env?.BROWSER && !vps) || (!vps && allow.browser_ms < 20_000)) return "browser unavailable (no binding or today's browser minutes are used up)";
    const { pickRenderer, htmlText } = await import("./verify"); const r = pickRenderer(deps.env, Math.min(60_000, Math.max(allow.browser_ms, 0)));
    try { const out = await r.render(url); await meterDay(deps.db, { browser_ms: r.spentMs() }); if (!out?.html) return "the browser could not open the page";
      const h = htmlText(out.html, out.final_url ?? url); s.pages[out.final_url ?? url] = { title: h.title, text: h.text.slice(0, 20_000), date: null };
      return `== ${out.final_url ?? url} (HTTP ${out.status ?? "?"}, ${h.title.slice(0, 100)})\n${h.text.slice(0, 3500)}`; }
    finally { await r.close(); }
  }
  if (tool === "record_place_verdict") return recordPlaceVerdict(deps.db, a, s.pages);
  return "unknown tool";
}
