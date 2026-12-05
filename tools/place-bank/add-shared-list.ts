/**
 * Add a hand-shared list of places to the Place Bank (2026-12-05: 50 listing sites Sam shared from an X post by Miracle
 * Nnamdi). Same rules and row shape as the agents' add_to_bank tool (src/agents/firm/runtime.ts): the page is read live
 * first, the route passage must be on that page, scope comes from place-fit.declaredScope (global only with a quote from
 * its own page that it takes anyone; otherwise its name/address or unknown), a domain already in the bank is never added
 * again and never re-tagged, and nothing is deleted. Each row is also run through placeFit against the subject profiles in
 * the input so a non-tech subject (Kate, a Ghana ushering agency) is shown to stay out.
 *
 *   DRY RUN (default, SELECT only):  npx tsx tools/place-bank/add-shared-list.ts tools/place-bank/lists/<file>.json
 *   APPLY (inserts only):            ... --apply
 * Env: SUPABASE_ACCESS_TOKEN (Management API), SUPABASE_PROJECT_REF (default okrcbidkmpkgjamhrbyd). No secret is printed.
 */
import fs from "node:fs";
import { declaredScope, placeFit, type FitProfile } from "../../src/lib/place-fit.ts";
import { PLACE_CATEGORIES } from "../../src/agents/firm/catalog.ts";

const args = process.argv.slice(2); const APPLY = args.includes("--apply"); const file = args.find((a) => !a.startsWith("--"));
if (!file) { console.error("usage: add-shared-list.ts <list.json> [--apply]"); process.exit(2); }
const REF = process.env.SUPABASE_PROJECT_REF ?? "okrcbidkmpkgjamhrbyd"; const TOKEN = process.env.SUPABASE_ACCESS_TOKEN ?? "";

interface In { name: string; url: string; category: string; segments: string[]; topics: string[]; scope: "global" | "regional" | "unknown"; regions?: string[];
  scope_evidence?: string; submission: string; how_to: string; cost?: string; passage: string }
interface List { discovered_by: string; places: In[]; check_profiles: Record<string, FitProfile> }
const list: List = JSON.parse(fs.readFileSync(file, "utf8"));

const norm = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
const lit = (v: unknown): string => v == null ? "null" : Array.isArray(v) ? `array[${v.map((x) => lit(String(x))).join(",")}]::text[]` : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
async function sql<T = any>(query: string, readOnly = true): Promise<T[]> {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, { method: "POST", headers: { ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}), "Content-Type": "application/json" },
    body: JSON.stringify({ query, read_only: readOnly }) });
  if (!r.ok) throw new Error(`sql ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json() as Promise<T[]>;
}
async function readPage(url: string): Promise<{ status: number; text: string } | null> {
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (PRmonster place check)" }, signal: AbortSignal.timeout(25_000) });
    const html = await r.text();
    const text = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
    return { status: r.status, text };
  } catch { return null; }
}

const report: any[] = [];
for (const p of list.places) {
  const dom = hostOf(p.url);
  if (!dom || !p.name || !(PLACE_CATEGORIES as readonly string[]).includes(p.category)) { report.push({ name: p.name, result: "invalid" }); continue; }
  // Match by normalized domain across every category: a domain the bank already holds is not added again.
  const ex = await sql<{ n: number }>(`select count(*)::int n from destinations where lower(regexp_replace(coalesce(nullif(domain,''), regexp_replace(official_url,'^https?://([^/]+).*$','\\1')),'^www\\.','')) = ${lit(dom)}`);
  if (ex[0]?.n) { report.push({ name: p.name, domain: dom, result: "already in bank", rows: ex[0].n }); continue; }
  const page = await readPage(p.url);
  if (!page || page.status >= 400) { report.push({ name: p.name, domain: dom, result: "skipped: page did not load", status: page?.status ?? null }); continue; }
  const verified = !!p.passage && norm(page.text).includes(norm(p.passage));
  const scope = declaredScope({ ...p, name: p.name, url: p.url }, page.text);
  const segs = p.segments.map(String).slice(0, 8);
  const row = { name: p.name.slice(0, 200), official_url: p.url, domain: dom, channel_type: p.category, category: p.category, segments: segs,
    audience_topics: p.topics.map(String).slice(0, 10), geographies: scope.geographies,
    submission_kind: ["free_listing", "editorial_pitch", "application", "paid", "community_post"].includes(p.submission) ? p.submission : "unknown",
    how_to: p.how_to.slice(0, 600), access_notes: p.how_to.slice(0, 600), cost_note: p.cost ? p.cost.slice(0, 200) : null,
    fit_notes: `${segs.join(", ")}${segs.length ? "; " : ""}${scope.note}`.slice(0, 400), evidence_url: p.url, evidence_passage: verified ? p.passage.slice(0, 800) : null,
    discovered_by: list.discovered_by, freshness_state: verified ? "checked" : "agent_discovered", verified_at: verified ? new Date().toISOString() : null, times_matched: 0 };
  const fit = Object.fromEntries(Object.entries(list.check_profiles).map(([k, prof]) => { const f = placeFit(row, prof); return [k, { ok: f.ok, why: f.why }]; }));
  // Same fit if the scope were later proven global (what a retag could do): non-tech subjects must still stay out.
  const fitIfGlobal = Object.fromEntries(Object.entries(list.check_profiles).map(([k, prof]) => { const f = placeFit({ ...row, geographies: ["global"] }, prof); return [k, { ok: f.ok, why: f.why }]; }));
  let result = "would add";
  if (APPLY) {
    const cols = Object.keys(row); const vals = cols.map((c) => c === "verified_at" && row.verified_at ? `${lit(row.verified_at)}::timestamptz` : lit((row as any)[c]));
    const [ins] = await sql<{ id: string }>(`insert into destinations (${cols.join(",")}) values (${vals.join(",")}) returning id`, false);
    result = `added ${ins.id}`;
  }
  report.push({ name: p.name, domain: dom, result, passage_on_page: verified, geographies: scope.geographies, scope_note: scope.note, segments: segs, topics: row.audience_topics, fit, fitIfGlobal });
}
console.log(JSON.stringify(report, null, 1));
