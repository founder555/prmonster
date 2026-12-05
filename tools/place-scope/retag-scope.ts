/**
 * Re-classify the scope of Place Bank rows tagged {global} (2026-12-05: 9,074 of 9,721 were global by default, which fed a
 * Ghana usher Cyprus and Solana places). Evidence only, via place-fit.scopeFromEvidence: the row's own name and address
 * (a country, city or ccTLD in them makes it regional), then the quote the Place Verifier copied from its own page (global
 * only when that quote says it takes anyone; a country restriction makes it regional). Nothing else = unknown, and unknown
 * is treated as not global by the matcher. With --llm, rows the rules leave unknown go to the model (StaRouter json route)
 * with the same rule: its evidence must be words we hold (name, URL or page quote), else the row stays unknown.
 *
 * Nothing is deleted. Every changed row keeps its old value in public.destinations_scope_backup (migration
 * 20261205000036, PREPARED, not applied); --apply refuses to run until that table exists.
 *
 *   DRY RUN (default; SELECT only, read_only on the Management API):
 *     SUPABASE_ACCESS_TOKEN=... npx tsx tools/place-scope/retag-scope.ts --sample 200 [--out file.json]
 *     SUPABASE_ACCESS_TOKEN=... npx tsx tools/place-scope/retag-scope.ts --all            (every {global} row, still read only)
 *   APPLY (needs Sam's yes and migration 36): ... --all --apply --run-id retag-2026-12-xx [--llm]
 * Env: SUPABASE_ACCESS_TOKEN (Management API), SUPABASE_PROJECT_REF (default okrcbidkmpkgjamhrbyd); --llm also needs
 * STAROUTER_URL and STAROUTER_API_KEY. No secret is ever printed.
 */
import fs from "node:fs";
import { scopeFromEvidence, type Scope } from "../../src/lib/place-fit.ts";

const args = process.argv.slice(2); const flag = (k: string) => args.includes(k); const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const REF = process.env.SUPABASE_PROJECT_REF ?? "okrcbidkmpkgjamhrbyd"; const TOKEN = process.env.SUPABASE_ACCESS_TOKEN ?? "";
const APPLY = flag("--apply"); const ALL = flag("--all"); const SAMPLE = ALL ? 0 : Number(opt("--sample") ?? 200); const USE_LLM = flag("--llm");
const RUN_ID = (opt("--run-id") ?? `retag-${new Date().toISOString().slice(0, 10)}`).replace(/[^a-z0-9_.-]/gi, ""); const OUT = opt("--out");
if (APPLY && !opt("--run-id")) { console.error("--apply needs --run-id"); process.exit(2); }

async function sql<T = any>(query: string, readOnly = true): Promise<T[]> {
  if (readOnly && !/^\s*(select|with)\b/i.test(query)) throw new Error("dry run: SELECT only");
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, read_only: readOnly }) });
  if (!r.ok) throw new Error(`sql ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json() as Promise<T[]>;
}

interface Row { id: string; name: string; official_url: string | null; domain: string | null; category: string | null; place_type: string | null; geographies: string[]; evidence_passage: string | null }
type Decision = { scope: Scope; geographies: string[]; evidence: string };
const COLS = "id, name, official_url, domain, category, place_type, geographies, evidence_passage";
const WHERE = "geographies = '{global}'::text[]";

async function llmScope(rows: Row[]): Promise<Map<string, Decision>> {
  const out = new Map<string, Decision>();
  const url = process.env.STAROUTER_URL; const key = process.env.STAROUTER_API_KEY; if (!url || !key) throw new Error("--llm needs STAROUTER_URL and STAROUTER_API_KEY");
  for (let i = 0; i < rows.length; i += 20) {
    const batch = rows.slice(i, i + 20);
    const body = { model: "json", response_format: { type: "json_object" }, messages: [
      { role: "system", content: "For each place, decide who may submit or enter, from its NAME, URL and PAGE QUOTE only. scope: global ONLY if the quote shows it takes entries from anywhere (no country rule); regional if it is for one or more countries or regions (give them); unknown if the evidence does not say. evidence: exact words copied from the quote or name. Answer JSON {\"items\":[{\"id\",\"scope\",\"regions\":[...],\"evidence\"}]}." },
      { role: "user", content: batch.map((r) => `id ${r.id} | ${r.name} | ${r.official_url ?? r.domain ?? ""} | quote: ${String(r.evidence_passage ?? "none").slice(0, 400)}`).join("\n") }] };
    const res = await fetch(`${url.replace(/\/$/, "")}/chat/completions`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) { console.error("llm", res.status); continue; }
    let items: any[] = []; try { items = JSON.parse((await res.json() as any).choices[0].message.content).items ?? []; } catch { continue; }
    for (const it of items) {
      const r = batch.find((x) => x.id === it.id); if (!r) continue; const ev = String(it.evidence ?? "");
      const hay = `${r.name} ${r.official_url ?? ""} ${r.evidence_passage ?? ""}`.toLowerCase();
      if (!ev || !hay.includes(ev.toLowerCase().slice(0, 60))) continue; // the evidence must be words we hold
      if (it.scope === "global") out.set(r.id, { scope: "global", geographies: ["global"], evidence: `model, quoting: "${ev.slice(0, 140)}"` });
      else if (it.scope === "regional" && Array.isArray(it.regions) && it.regions.length) out.set(r.id, { scope: "regional", geographies: it.regions.map(String).slice(0, 6), evidence: `model, quoting: "${ev.slice(0, 140)}"` });
    }
  }
  return out;
}

const total = (await sql<{ n: number }>(`select count(*)::int as n from destinations where ${WHERE}`))[0]?.n ?? 0;
const rows: Row[] = [];
if (SAMPLE > 0) rows.push(...await sql<Row>(`select ${COLS} from destinations where ${WHERE} order by md5(id::text) limit ${Math.floor(SAMPLE)}`));
else for (let off = 0; ; off += 1000) { const page = await sql<Row>(`select ${COLS} from destinations where ${WHERE} order by id limit 1000 offset ${off}`); rows.push(...page); if (page.length < 1000) break; }

const decided = rows.map((r) => ({ r, d: scopeFromEvidence(r) as Decision, method: "rules" }));
if (USE_LLM) { const m = await llmScope(decided.filter((x) => x.d.scope === "unknown").map((x) => x.r)); for (const x of decided) { const v = m.get(x.r.id); if (v) { x.d = v; x.method = "llm"; } } }
const counts: Record<Scope, number> = { global: 0, regional: 0, unknown: 0 }; for (const x of decided) counts[x.d.scope]++;
const regionsSeen: Record<string, number> = {}; for (const x of decided) if (x.d.scope === "regional") for (const g of x.d.geographies) regionsSeen[g] = (regionsSeen[g] ?? 0) + 1;
const example = (x: typeof decided[number]) => ({ name: x.r.name, url: x.r.official_url, category: x.r.category, old: x.r.geographies, new: x.d.geographies, scope: x.d.scope, evidence: x.d.evidence, method: x.method });
const summary = { mode: APPLY ? "apply" : "dry_run", run_id: RUN_ID, llm: USE_LLM, global_rows_in_bank: total, checked: rows.length, would_stay_global: counts.global, would_become_regional: counts.regional, would_become_unknown: counts.unknown,
  regions: Object.fromEntries(Object.entries(regionsSeen).sort((a, b) => b[1] - a[1]).slice(0, 15)),
  examples: [...decided.filter((x) => x.d.scope === "regional").slice(0, 3), ...decided.filter((x) => x.d.scope === "global").slice(0, 1), ...decided.filter((x) => x.d.scope === "unknown").slice(0, 1)].map(example) };
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ summary, rows: decided.map(example) }, null, 1));
console.log(JSON.stringify(summary, null, 1));

if (APPLY) {
  const [t] = await sql<{ ok: boolean }>(`select to_regclass('public.destinations_scope_backup') is not null as ok`);
  if (!t?.ok) { console.error("refusing to apply: public.destinations_scope_backup does not exist (migration 20261205000036 not applied)"); process.exit(3); }
  const changed = decided.filter((x) => JSON.stringify(x.d.geographies) !== JSON.stringify(x.r.geographies));
  for (let i = 0; i < changed.length; i += 500) {
    const j = JSON.stringify(changed.slice(i, i + 500).map((x) => ({ id: x.r.id, g: x.d.geographies, s: x.d.scope, e: x.d.evidence.slice(0, 300), m: x.method }))).replace(/\$j\$/g, "");
    // Backup first, then the update, in one transaction; only rows still {global} are touched.
    await sql(`begin;
insert into public.destinations_scope_backup (destination_id, run_id, old_geographies, new_geographies, scope, evidence, method)
  select d.id, '${RUN_ID}', d.geographies, v.g, v.s, v.e, v.m from jsonb_to_recordset($j$${j}$j$::jsonb) as v(id uuid, g text[], s text, e text, m text) join public.destinations d on d.id = v.id
  where d.geographies = '{global}'::text[] on conflict do nothing;
update public.destinations d set geographies = v.g from jsonb_to_recordset($j$${j}$j$::jsonb) as v(id uuid, g text[], s text, e text, m text) where d.id = v.id and d.geographies = '{global}'::text[];
commit;`, false);
    console.log(`applied ${Math.min(i + 500, changed.length)}/${changed.length}`);
  }
}
