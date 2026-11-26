/**
 * Dry run of the open-list seed (no Exa, no LLM, no production writes): fetches every SEED_SOURCES list, parses, merges,
 * dedupes against a bank export, writes candidates JSON + counts. Run:
 *   NODE_USE_ENV_PROXY=1 npx tsx tools/place-bank/seed-dryrun.ts <bank-export.json> <out-dir>
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { SEED_SOURCES, parseSource, mergeCandidates } from "../../src/agents/firm/seedlists";
import { placeKey, siteKey } from "../../src/agents/firm/placekey";

const [bankPath, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const bank: any[] = JSON.parse(readFileSync(bankPath, "utf8"));
const bankKeys = new Set(bank.map((b) => b.official_url && placeKey(b.official_url)).filter(Boolean));
const bankSiteCat = new Set(bank.map((b) => b.official_url && `${siteKey(b.official_url)}|${b.category ?? b.channel_type}`).filter(Boolean));

const all: any[] = []; const perSource: Record<string, any> = {};
for (const s of SEED_SOURCES) {
  try {
    const r = await fetch(s.url); if (!r.ok) { perSource[s.id] = { error: `http_${r.status}` }; continue; }
    const body = await r.text(); const c = parseSource(s, body);
    perSource[s.id] = { parsed: c.length, bytes: body.length }; all.push(...c);
  } catch (e) { perSource[s.id] = { error: String(e).slice(0, 160) }; }
}
const merged = mergeCandidates(all);
const fresh = merged.filter((c) => !bankKeys.has(c.place_key) && !bankSiteCat.has(`${c.site_key}|${c.category}`));
const count = (xs: any[], k: (x: any) => string) => xs.reduce((m: Record<string, number>, x) => { const v = k(x); m[v] = (m[v] ?? 0) + 1; return m; }, {});
const sites = new Set(fresh.map((c) => `${c.site_key}|${c.category}`));
const summary = { sources: perSource, raw_links: all.length, unique_place_keys: merged.length, new_vs_bank: fresh.length, new_unique_sites_by_category: sites.size,
  by_category_new: count(fresh, (c) => c.category), by_category_all: count(merged, (c) => c.category), by_place_type_new: count(fresh, (c) => `${c.category}:${c.place_type ?? "-"}`),
  pricing_new: count(fresh, (c) => c.pricing ?? "unknown"), with_submit_url_new: fresh.filter((c) => c.submit_url).length, multi_list_new: fresh.filter((c) => c.source_lists.length > 1).length };
writeFileSync(`${outDir}/seed-candidates.json`, JSON.stringify(fresh, null, 1));
writeFileSync(`${outDir}/seed-summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
