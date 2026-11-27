/**
 * Real check, DRY RUN ONLY: runs the Submission Desk plan (read form, map, questions, stops, fill, screenshot) on real places
 * with a local Chromium through puppeteer-core (same Page API as @cloudflare/puppeteer). Never presses submit: runPlan has no
 * submit path; runExecute is not called here.
 * usage: PUPPETEER_CORE=/tmp/pc/node_modules/puppeteer-core CHROME=<path> OUT=<dir> tsx tools/submission-desk/dryrun.ts input.json
 *   input.json = { scan: {...}, brief: {content, version}, places: [destination rows] }
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { StaRouter } from "../../src/lib/llm";
import { runPlan, type DeskDeps } from "../../src/agents/firm/submission-desk";

const input = JSON.parse(readFileSync(process.argv[2], "utf8")); const OUT = process.env.OUT!; mkdirSync(`${OUT}/shots`, { recursive: true });
const puppeteer = (await import(process.env.PUPPETEER_CORE! + "/lib/esm/puppeteer/puppeteer-core.js")).default;
const tables: Record<string, any[]> = { submissions: [], submission_proofs: [], destinations: input.places, scans: [input.scan], briefs: [{ ...input.brief, scan_id: input.scan.id }] };
const pick = (t: string, q: string) => { const m = /(?:^|&)(id|scan_id)=eq\.([^&]+)/.exec(q); return (tables[t] ?? []).filter((r) => !m || String(r[m[1]]) === m[2]); };
let calls = 0; const CAP = Number(process.env.LLM_CAP ?? 6);
const real = new StaRouter("gateway-injected");
const llm = { configured: true, async json(req: any) { if (++calls > CAP) throw new Error("llm_cap"); return real.json(req); } } as any;
const db: DeskDeps["db"] = {
  async select(t, q) { return pick(t, q) as any; },
  async update(t, q, p) { const rows = pick(t, q); for (const r of rows) Object.assign(r, p); return rows as any; },
  async insert(t, r) { const rows = (Array.isArray(r) ? r : [r]).map((x: any) => ({ id: crypto.randomUUID(), ...x })); (tables[t] ??= []).push(...rows); return rows as any; },
};
const deps: DeskDeps = {
  db, llm, env: {},
  browser: async () => { // sandbox egress goes through HTTPS_PROXY (local tool only; the Worker uses the BROWSER binding)
    const px = process.env.HTTPS_PROXY ? new URL(process.env.HTTPS_PROXY) : null;
    const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, acceptInsecureCerts: true, args: ["--no-sandbox", "--disable-dev-shm-usage", ...(px ? [`--proxy-server=${px.protocol}//${px.hostname}:${px.port}`] : [])] });
    return { newPage: async () => { const p = await b.newPage(); if (px?.username) await p.authenticate({ username: decodeURIComponent(px.username), password: decodeURIComponent(px.password) }); return p; }, close: () => b.close() } as any; },
  store: async (path, bytes) => { const f = `${OUT}/shots/${path.replace(/\//g, "_")}`; writeFileSync(f, bytes); return f; },
};
const results: any[] = [];
for (const place of input.places) { // one browser at a time
  const id = crypto.randomUUID(); tables.submissions.push({ id, scan_id: input.scan.id, subject_id: input.scan.subject_id, destination_id: place.id, mode: "dry_run", state: "planning", approved_fields: input.approved_fields ?? {} });
  const t0 = Date.now();
  try { await runPlan(deps, id); } catch (e) { console.error(place.name, String(e).slice(0, 200)); }
  const s = tables.submissions.find((x) => x.id === id);
  results.push({ place: place.name, destination_id: place.id, ms: Date.now() - t0, state: s.state, error: s.error ?? null, plan: s.plan, proofs: tables.submission_proofs.filter((p) => p.submission_id === id) });
  console.log(place.name, s.state, s.plan ? `fill ${s.plan.can_fill} ask ${s.plan.to_ask} drafts ${s.plan.drafts_needed} stops ${s.plan.stops.map((x: any) => x.code)}` : s.error);
}
writeFileSync(`${OUT}/plans.json`, JSON.stringify({ ran_at: new Date().toISOString(), llm_calls: calls, results }, null, 1));
console.log("llm calls", calls);
