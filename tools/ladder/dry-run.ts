// Ladder features: one small real DRY RUN of each against one subject's real rows (docs/plans/37-ladder-features.md §6).
// Reads a fixture of the subject's rows (fetched read-only beforehand, never committed), calls the real providers through the
// sandbox gateway (Exa, StaRouter, the VPS browser), and writes NOTHING: the DB is an in-memory copy and every run uses
// dryRun. Local spend cap $0.60 on Exa. usage: npx tsx tools/ladder/dry-run.ts <fixture.json> <proof|react|cite|all> [out.json]
import { readFileSync, writeFileSync } from "node:fs";
import { Exa } from "../../src/lib/exa.ts";
import { StaRouter } from "../../src/lib/llm.ts";
import { VpsBrowser } from "../../src/lib/runner.ts";
import { htmlText, vpsRenderer } from "../../src/agents/firm/verify.ts";
import { liveRead } from "../../src/agents/firm/evidence.ts";
import { runProof, type WatchItem } from "../../src/lib/proof.ts";
import { runRapidReaction } from "../../src/lib/rapid-reaction.ts";
import { runCitations } from "../../src/lib/ai-citations.ts";
import { itemOfRow } from "../../src/lib/item-types.ts";

const [fxPath, which = "all", outPath = "/tmp/ladder-dry.json"] = process.argv.slice(2);
const fx = JSON.parse(readFileSync(fxPath, "utf8"))[0].j;
const out: any = { at: new Date().toISOString(), subject: fx.subject.display_name, exa_usd: 0, exa_calls: 0, llm_calls: 0, llm: [] as any[], runs: {} as any };
const save = () => writeFileSync(outPath, JSON.stringify(out, null, 1));
const guard = { async spend(_k: string, op: string, est: number, call: () => Promise<any>) {
  if (out.exa_usd + est > 0.6) throw new Error("local_cap"); const o = await call(); out.exa_calls++; out.exa_usd = Math.round((out.exa_usd + (o.actualUsd ?? est)) * 1e5) / 1e5; save(); return o.result; } };
const exa = new Exa("gateway-injected", guard as any, "https://api.exa.ai");
const sr = new StaRouter("gateway-injected", "https://starouter.lovable.app/api/public/v1", 90_000);
const llm: any = { configured: true, async json(req: any) { if (out.llm_calls >= 20) throw new Error("llm_capped_lab"); out.llm_calls++; const t = Date.now();
  try { const r = await sr.json(req); out.llm.push({ schema: req.schemaName, alias: req.alias, model: r.model, usage: r.usage, ms: Date.now() - t }); save(); return r; }
  catch (e) { out.llm.push({ schema: req.schemaName, error: String(e).slice(0, 200) }); save(); throw e; } } };
const vps = new VpsBrowser({ RUNNER_ENABLED: "true", RUNNER_URL: "https://47-237-114-45.sslip.io", RUNNER_TOKEN: "gateway-injected" });
const renderer = vpsRenderer(vps);
const read = (u: string) => liveRead(u, { renderer });
const S = fx.subject;
// In-memory, read-only copy of the subject's rows. Inserts and RPC writes are refused (the dry runs never call them).
const T: Record<string, any[]> = { subjects: [S], briefs: [fx.brief], outreach: fx.outreach ?? [], voice_lines: fx.voice ?? [], kill_switches: fx.kills ?? [], usage_counters: [], ai_citation_checks: [], subject_events: [], submissions: [], submission_proofs: [] };
const db: any = { select: async (t: string) => T[t] ?? [], insert: async () => { throw new Error("dry_run_no_writes"); }, rpc: async (fn: string) => { if (fn === "subject_plan") return fx.plan; throw new Error(`dry_run_no_rpc:${fn}`); } };
const now = new Date();

if (which === "proof" || which === "all") {
  // Nothing has gone out yet (SUBMISSIONS_LIVE=false), so the watch list is simulated: the approved item and one drafted
  // listing as if they had gone out yesterday, plus one control page known to name the subject (a positive check).
  const yest = new Date(now.getTime() - 86400e3).toISOString();
  const pick = (fx.outreach ?? []).filter((o: any) => o.place?.url && (o.state === "approved" || o.place_type === "directory_listing")).slice(0, 2);
  const items: WatchItem[] = pick.map((o: any) => ({ kind: "outreach", id: o.id, subject_id: S.id, item: itemOfRow(o), place: o.place.name, place_url: o.place.url, urls: [o.place.url], went_at: yest }));
  items.push({ kind: "outreach", id: "control", subject_id: S.id, item: "listing", place: "Control page (stauniverse.tech)", place_url: "https://stauniverse.tech/", urls: ["https://stauniverse.tech/"], went_at: yest });
  const t = Date.now(); let shot: any = null;
  const r = await runProof(db, { read, render: (u) => renderer.render(u), htmlText,
    search: async (k, q, host) => (await exa.search(k, { query: q, includeDomains: [host], numResults: 5, cap: 5, type: "fast" })).map((x) => ({ url: x.url })) },
    [S.id], { now, run: "am", dryRun: true, items, plans: new Map([[S.id, fx.plan]]) });
  for (const f of r.found) { try { const s = await vps.screenshot(f.url, { type: "jpeg", quality: 60 }); shot = { url: f.url, bytes: s.bytes.length, type: s.type, status: s.status }; writeFileSync("/tmp/ladder-proof-shot.jpg", s.bytes); } catch (e) { shot = { error: String(e).slice(0, 160) }; } break; }
  out.runs.proof = { items: items.map((i) => ({ id: i.id, place: i.place, url: i.urls[0] })), result: r, screenshot: shot, ms: Date.now() - t }; save();
  console.log("proof", JSON.stringify({ due: r.due, checked: r.checked, found: r.found.map((f: any) => [f.place, f.url, f.match]), pages: r.pages_read, exa: r.exa_calls, shot }));
}
if (which === "react" || which === "all") {
  // Pro only: this subject's plan is Starter, so the run is told it is Pro (dry run only; the real run refuses Starter).
  const t = Date.now();
  const r = await runRapidReaction(db, { search: (k, s) => exa.search(k, s), llm, send: async () => { throw new Error("dry_run_no_send"); } }, [S.id], { now, dryRun: true, plans: new Map([[S.id, "pro"]]), maxTopics: 2 });
  out.runs.react = { result: r, ms: Date.now() - t }; save();
  console.log("react", JSON.stringify(r).slice(0, 1500));
}
if (which === "cite" || which === "all") {
  const t = Date.now();
  const r = await runCitations(db, { llm, exaAnswer: (k, q) => exa.answer(k, q), read, modelAlias: "balanced" }, [S.id], { now, dryRun: true, plans: new Map([[S.id, "pro"]]), maxQueries: 3, maxThirdParty: 3 });
  out.runs.cite = { result: r, ms: Date.now() - t }; save();
  console.log("cite", JSON.stringify(r.map((x: any) => ({ queries: x.queries, rows: x.rows?.map((y: any) => [y.engine, y.query.slice(0, 50), y.mentioned, y.cited, y.third_party_mentions, y.other_hosts.slice(0, 4), y.error]), fixes: x.fixes }))).slice(0, 2500));
}
console.log("spend", out.exa_usd, "exa calls", out.exa_calls, "llm calls", out.llm_calls);
