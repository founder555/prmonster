/**
 * Dry run of the Place Verifier and the harvest missions. Resumable (each call does a slice and appends):
 *   NODE_USE_ENV_PROXY=1 npx tsx tools/place-bank/verify-dryrun.ts plan            # writes the samples
 *   NODE_USE_ENV_PROXY=1 npx tsx tools/place-bank/verify-dryrun.ts run <set> <n>    # verifies the next n of a set (bank|seed|missions)
 *   NODE_USE_ENV_PROXY=1 npx tsx tools/place-bank/verify-dryrun.ts missions-search  # one Exa search round, <=10 new per mission
 * Output: work/better-prbot/place-bank/{sample-*.json, results-*.json}. No destinations rows are written.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { verifyBatch, type PlaceIn } from "../../src/agents/firm/verify";
import { MISSIONS, searchMission, mineListicle, type MissionCandidate } from "../../src/agents/firm/missions";
import { placeKey, siteKey } from "../../src/agents/firm/placekey";
import { exa, llm, ledger, failure } from "./harness";

const DIR = "/workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/better-prbot/place-bank";
const read = (f: string, d: any = null) => (existsSync(`${DIR}/${f}`) ? JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")) : d);
const write = (f: string, x: any) => writeFileSync(`${DIR}/${f}`, JSON.stringify(x, null, 1));
const rnd = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
function stratified<T>(rows: T[], catOf: (r: T) => string, n: number, seed: number, minPer = 2): T[] {
  const r = rnd(seed); const by = new Map<string, T[]>(); for (const x of rows) { const c = catOf(x); (by.get(c) ?? by.set(c, []).get(c)!).push(x); }
  for (const l of by.values()) l.sort(() => r() - 0.5);
  const out: T[] = []; for (const l of by.values()) out.push(...l.splice(0, Math.min(minPer, l.length)));
  const total = [...by.values()].reduce((a, l) => a + l.length, 0);
  for (const [, l] of by) { const k = Math.round(((n - out.length) * l.length) / Math.max(1, total)); out.push(...l.splice(0, k)); }
  const rest = [...by.values()].flat().sort(() => r() - 0.5); while (out.length < n && rest.length) out.push(rest.pop()!);
  return out.slice(0, n);
}
const asPlace = (b: any): PlaceIn => ({ id: b.id ?? b.place_key, name: b.name, url: b.official_url ?? b.url, submit_url: b.submit_url ?? null, category: b.category ?? b.channel_type, place_type: b.place_type ?? null,
  segments: b.segments ?? [], audience_topics: b.audience_topics ?? [], fit_notes: b.fit_notes ?? b.description ?? null, cost_note: b.cost_note ?? b.pricing ?? null, how_to: b.how_to ?? null });

const [mode, set, nArg] = process.argv.slice(2);
if (mode === "plan") {
  const bank = read("bank-export.json").filter((b: any) => b.official_url && !b.do_not_misroute);
  const sess = bank.find((b: any) => b.seed_no === 40);
  const s = stratified(bank.filter((b: any) => b !== sess), (b: any) => b.category ?? `legacy:${b.channel_type}`, 59, 7);
  write("sample-bank.json", [sess, ...s].map(asPlace));
  const seed = read("seed-candidates.json");
  write("sample-seed.json", stratified(seed, (c: any) => c.category, 60, 11).map(asPlace));
  console.log({ bank: 60, seed: 60, cats_bank: [...new Set([sess, ...s].map((b: any) => b.category ?? b.channel_type))].length });
} else if (mode === "missions-search") {
  // One round: per mission, one Exa search (25 results); results that are lists are mined (fetched, free) until 10 new places.
  const bank = read("bank-export.json"); const seed = read("seed-candidates.json");
  const known = new Set<string>([...bank.map((b: any) => b.official_url && `${siteKey(b.official_url)}|${b.category ?? b.channel_type}`), ...seed.map((c: any) => `${c.site_key}|${c.category}`)].filter(Boolean));
  const knownKeys = new Set<string>([...bank.map((b: any) => b.official_url && placeKey(b.official_url)), ...seed.map((c: any) => c.place_key)].filter(Boolean));
  const out: any = read("missions-round.json", { missions: {} });
  for (const m of MISSIONS) {
    if (m.id === "listing_directory:general" || m.id === "launch_showcase:launch" || out.missions[m.id]) continue; // directories and launch sites are already plentiful
    try {
      const r = await searchMission(exa, m, {}, `mission:${m.id}:r1`);
      const picked: MissionCandidate[] = []; const take = (c: MissionCandidate) => { const k = `${c.site_key}|${c.category}`; if (known.has(k) || knownKeys.has(c.place_key) || picked.length >= 10) return; known.add(k); picked.push(c); };
      r.direct.forEach(take);
      for (const l of r.lists) { if (picked.length >= 10) break; (await mineListicle(m, l, r.region, 25)).forEach(take); }
      out.missions[m.id] = { query: r.query, results: r.results, direct: r.direct.length, lists: r.lists, picked };
      write("missions-round.json", out); console.log(m.id, r.results, "direct", r.direct.length, "lists", r.lists.length, "picked", picked.length);
    } catch (e) { console.log(m.id, "error", String(e).slice(0, 200)); failure(`missions ${String(e).slice(0, 120)}`); }
  }
  write("sample-missions.json", Object.values(out.missions).flatMap((x: any) => x.picked.map((c: MissionCandidate) => ({ ...asPlace({ ...c, official_url: c.url }), mission: c.mission, via: c.via, from: c.from }))));
} else if (mode === "run") {
  const sample: any[] = read(`sample-${set}.json`); const res: any = read(`results-${set}.json`, { verdicts: [], pages: {}, runs: [] });
  const done = new Set(res.verdicts.map((v: any) => v.id)); const todo = sample.filter((p) => !done.has(p.id)).slice(0, Number(nArg) || 12);
  if (!todo.length) { console.log("set done", res.verdicts.length); process.exit(0); }
  const t0 = Date.now(); const before = ledger();
  try {
    const r = await verifyBatch(todo, { exa, llm, renderer: null, opKey: `verify:${set}:${Date.now()}`, group: 6 });
    for (const v of r.verdicts) { const p = todo.find((x) => x.id === v.id); res.verdicts.push({ ...v, name: p?.name, url: p?.url, category: p?.category, place_type: p?.place_type, mission: p?.mission ?? null }); }
    for (const g of r.gathered) res.pages[g.place.id!] = g.pages.map((p) => ({ url: p.url, final: p.final_url, status: p.status, via: p.via, blocked: p.blocked, parked: p.parked, chars: p.text.length, text: p.text.slice(0, 6000) }));
    const after = ledger(); res.runs.push({ at: new Date().toISOString(), places: todo.length, llm_calls: r.llm_calls, exa_pages: r.exa_pages, ms: Date.now() - t0, errors: r.errors, exa_usd: after.exa_usd - before.exa_usd });
    if (r.errors.length) for (const e of r.errors) failure(`judge ${e.slice(0, 100)}`);
  } catch (e) { failure(`run ${String(e).slice(0, 120)}`); throw e; }
  write(`results-${set}.json`, res);
  const by = res.verdicts.reduce((m: any, v: any) => { m[v.status] = (m[v.status] ?? 0) + 1; return m; }, {});
  console.log(set, res.verdicts.length, "/", sample.length, JSON.stringify(by), "last run", JSON.stringify(res.runs.at(-1)));
}
