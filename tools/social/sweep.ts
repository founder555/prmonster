/**
 * One social mentions sweep from the sandbox (2026-12-07): every subject with a live brief, Reddit, YouTube and TikTok through
 * the VPS Monid relay (the sandbox's runner binding adds the Basic auth; the box adds the Monid key), the same guard and the
 * same rules as the Worker job (lib/monid.ts socialSearcher, lib/mentions.ts socialSweep, lib/own-marks.ts). SQL goes through
 * the Supabase Management API (curl; the supabase-prmonster binding adds the token). Calls are written to audit_log, so the
 * Worker's guard counts them too. Rows: inserted when migration 38 is applied (found_via allows the platforms), otherwise
 * kept in one audit_log row (action social.sweep) for a later insert. Usage: npx tsx tools/social/sweep.ts [--write]
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { socialSearcher, type MonidConfig } from "../../src/lib/monid.ts";
import { socialSweep, contextTerms, type MentionRow } from "../../src/lib/mentions.ts";
import { ownMarksFrom, type OwnSource } from "../../src/lib/own-marks.ts";
import { hostOf } from "../../src/lib/proof.ts";

const API = "https://api.supabase.io/v1/projects/okrcbidkmpkgjamhrbyd/database/query";
const lit = (s: string) => `'${String(s).replace(/'/g, "''")}'`;
function sql<T = any>(q: string): T[] {
  const out = execFileSync("curl", ["-s", "-m", "90", "-X", "POST", API, "-H", "content-type: application/json", "--data-binary", "@-"], { input: JSON.stringify({ query: q }), maxBuffer: 64 << 20 }).toString();
  const j = JSON.parse(out); if (!Array.isArray(j)) throw new Error(`sql: ${out.slice(0, 300)}`); return j as T[];
}
const ledger = {
  select: async (_t: string, q: string) => { const at = /at=gte\.([^&]+)/.exec(q)?.[1] ?? new Date().toISOString().slice(0, 10);
    return sql(`select at, entity from audit_log where action = 'social.call' and at >= ${lit(at)} limit 1000`); },
  insert: async (_t: string, r: any) => sql(`insert into audit_log (actor, action, entity, entity_id, detail) values (${lit(r.actor)}, ${lit(r.action)}, ${lit(r.entity)}, ${lit(r.entity_id)}, ${lit(JSON.stringify(r.detail))}::jsonb) returning id`),
};
const write = process.argv.includes("--write");
const cfg: MonidConfig = { url: "https://47-237-114-45.sslip.io/monid/v1/run", headers: {}, via: "relay" };
const subs = sql<any>(`select s.id, s.display_name, s.primary_url, s.country, (select b.content->'firm'->'profile' from briefs b where b.scan_id = s.active_scan_id order by b.version desc limit 1) profile from subjects s where s.active_scan_id is not null order by s.created_at`);
const names = [...new Set(subs.map((s) => String(s.display_name ?? "").toLowerCase()))];
const inN = names.map(lit).join(",");
const own = new Map<string, OwnSource[]>(); const add = (n: string, s: OwnSource) => { if (!own.has(n)) own.set(n, []); own.get(n)!.push(s); };
for (const r of sql<any>(`select lower(display_name) n, primary_url from subjects where primary_url is not null and lower(display_name) in (${inN})`)) add(r.n, { url: r.primary_url, kind: "site" });
for (const r of sql<any>(`select lower(s.display_name) n, i.kind, coalesce(i.url, i.value) url from identities i join subjects s on s.id = i.subject_id where i.state = 'confirmed' and lower(s.display_name) in (${inN})`)) add(r.n, { url: r.url, kind: r.kind === "domain" ? "domain" : "profile" });
for (const r of sql<any>(`select distinct lower(s.display_name) n, so.url, so.origin_class from evidence_items e join sources so on so.id = e.source_id join subjects s on s.id = e.subject_id where e.entity_match = 'matched' and so.origin_class in ('owned','profile') and lower(s.display_name) in (${inN})`)) add(r.n, { url: r.url, kind: r.origin_class });
const known = new Map<string, Set<string>>();
for (const r of sql<any>(`select subject_id, url from web_mentions`)) { if (!known.has(r.subject_id)) known.set(r.subject_id, new Set()); known.get(r.subject_id)!.add(r.url); }

// SOCIAL_CURL_MAX (seconds, default 90) caps one relay call, so a slow search fits a short sandbox step.
// Node's fetch does not go through the sandbox proxy that adds the runner's Basic auth, so the relay call goes through curl.
const curlFetch = async (u: string, i?: RequestInit) => {
  const out = execFileSync("curl", ["-s", "-m", process.env.SOCIAL_CURL_MAX || "90", "-X", String(i?.method ?? "GET"), u, "-H", "content-type: application/json", "-w", "\n%{http_code}", "--data-binary", "@-"], { input: String(i?.body ?? ""), maxBuffer: 16 << 20 }).toString();
  const k = out.lastIndexOf("\n"); return new Response(out.slice(0, k), { status: Number(out.slice(k + 1)) || 599 });
};
const search = socialSearcher(cfg, ledger as any, "mentions", curlFetch as any);
// Resumable: the results so far live in a progress file (SOCIAL_PROGRESS), so a restart never repeats a subject.
const PROG = process.env.SOCIAL_PROGRESS || "/tmp/social-progress.json";
const prog: { out: any[]; rows: MentionRow[]; cache?: Record<string, any> } = existsSync(PROG) ? JSON.parse(readFileSync(PROG, "utf8")) : { out: [], rows: [] };
prog.cache ??= {};
// Answers kept across invocations too, so repeat scans of one name never cost a second call.
const cached: any = async (p: any, q: string) => { const k = `${p}|${q.toLowerCase()}`; if (prog.cache![k]) return { ...prog.cache![k], counted: false };
  const r = await search(p, q); if (r.status === "ok" || r.status === "empty") prog.cache![k] = r; return r; };
cached.calls = search.calls; cached.stopped = search.stopped;
const out: any[] = prog.out; const rows: MentionRow[] = prog.rows; const now = new Date();
const doneIds = new Set(out.map((x) => x.id));
for (const s of subs) {
  if (doneIds.has(s.id)) continue;
  if (Number(process.env.MAX_SUBJECTS ?? 1e9) <= 0) break; process.env.MAX_SUBJECTS = String(Number(process.env.MAX_SUBJECTS ?? 1e9) - 1);
  const mark = { id: s.id, name: String(s.display_name ?? "").trim(), domains: [hostOf(s.primary_url)].filter(Boolean), own: ownMarksFrom(own.get(String(s.display_name ?? "").toLowerCase()) ?? []), context: contextTerms(s.profile, s.country) };
  if (mark.name.length < 3) { out.push({ subject: mark.name, skipped: "no_name" }); continue; }
  const r = await socialSweep(cached, mark, known.get(s.id) ?? new Set(), now);
  // A guard stop (hourly or daily cap, 429, blocked) mid-subject: leave the subject undone so the next run repeats it.
  if (r.stats.stopped) { writeFileSync(PROG, JSON.stringify({ out, rows, cache: prog.cache })); console.log(`${mark.name.slice(0, 30)} stopped=${r.stats.stopped} (not marked done)`); break; }
  rows.push(...r.rows); out.push({ subject: mark.name, id: s.id, ...r.stats, rows: r.rows.map((x) => ({ via: x.found_via, url: x.url, match: x.match, title: x.title, snippet: x.snippet })) });
  writeFileSync(PROG, JSON.stringify({ out, rows, cache: prog.cache }));
  console.log(`${mark.name.slice(0, 30).padEnd(30)} calls=${r.stats.calls} found=${r.stats.found} ${JSON.stringify(r.stats.by)}${r.stats.stopped ? ` stopped=${r.stats.stopped}` : ""}`);
}
const complete = subs.every((x) => out.some((o) => o.id === x.id));
let store = complete ? "dry_run" : "partial";
if (write && complete && rows.length) {
  try { for (let i = 0; i < rows.length; i += 50) sql(`insert into web_mentions (subject_id, url, host, title, found_via, match, link_rel, snippet, first_seen_at, last_seen_at, live) select subject_id, url, host, title, found_via, match, link_rel, snippet, first_seen_at, last_seen_at, live from jsonb_populate_recordset(null::web_mentions, ${lit(JSON.stringify(rows.slice(i, i + 50)))}::jsonb) on conflict (subject_id, url) do nothing`); store = "stored"; }
  catch (e: any) { store = /23514|check constraint/.test(String(e?.message)) ? "migration_pending" : `error: ${String(e?.message).slice(0, 200)}`; }
}
if (write && complete && store !== "stored") sql(`insert into audit_log (actor, action, entity, entity_id, detail) values ('desk:social', 'social.sweep', 'web_mentions', 'pending_migration_38', ${lit(JSON.stringify({ at: now.toISOString(), store, rows }))}::jsonb)`);
writeFileSync("/tmp/social-sweep.json", JSON.stringify({ at: now.toISOString(), calls: search.calls(), stopped: search.stopped(), store, subjects: out }, null, 1));
console.log(`calls=${search.calls()} rows=${rows.length} store=${store} stopped=${search.stopped()}`);
