/**
 * Site authority for Today (lab/today-impact/README.md sections 2 to 4, task 2 and 3; migration 37 `domain_authority`).
 *
 * Open PageRank (openpagerank.keywordseverywhere.com, run by Keywords Everywhere): a 0 to 10 score per registered domain
 * built from Common Crawl's open link graph, with a monthly history back to 2018. `POST /v1/domains/bulk`, up to 100 domains
 * a call, key as `Authorization: Bearer` (the API's only scheme, its /v1/openapi.json; the API-OPR header is refused), free plan 30,000 domains a month (resets the 1st, 00:00 UTC) and 60 requests a minute. Sam's free key is locked to the VPS IP
 * (47.237.114.45), and Workers have no fixed egress IP, so the call goes through a small relay route on the VPS Caddy
 * (`/opr/*`, same Basic auth as the browser, the key is added upstream on the box and never leaves it; vps/README.md
 * "Open PageRank relay"). A direct key (OPENPAGERANK_API_KEY) also works for a host whose IP the key allows.
 *
 * CrUX top lists (Chrome's own popularity buckets, monthly, CC BY 4.0, mirrored as CSV at github.com/zakird/crux-top-lists):
 * "among the N most visited sites in Chrome". Streamed and filtered to our domains only.
 *
 * Common Crawl host ranks are the documented fallback (a 4.5 GB monthly file, a VPS job; not built here).
 *
 * Off unless AUTHORITY_ENABLED="true" AND a way to reach Open PageRank exists (relay or key). With either missing every
 * entry point returns { skipped } and touches nothing. Nothing here sends anything to anyone.
 */
type Any = Record<string, any>;
export interface AuthorityEnv {
  AUTHORITY_ENABLED?: string; OPENPAGERANK_API_KEY?: string; OPENPAGERANK_RELAY?: string;
  RUNNER_ENABLED?: string; RUNNER_URL?: string; RUNNER_TOKEN?: string;
}
export interface AuthorityDb {
  select<T = any>(table: string, query: string): Promise<T[]>;
  insert<T = any>(table: string, rows: unknown, opts?: { upsertOn?: string; ignoreDuplicates?: boolean }): Promise<T[]>;
}
export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export const OPR_BULK = "https://openpagerank.keywordseverywhere.com/v1/domains/bulk";
export const OPR_BATCH = 100;
export const CRUX_CSV = "https://raw.githubusercontent.com/zakird/crux-top-lists/main/data/global/current.csv.gz";
export const CRUX_BUCKETS = [1000, 5000, 10000, 50000, 100000, 500000, 1000000] as const;

export interface OprConfig { url: string; headers: Record<string, string>; via: "relay" | "direct" }
/** How to reach Open PageRank, or null (off, or no key and no relay): the job is then a clean no-op. */
export function oprConfig(env: AuthorityEnv | null | undefined): OprConfig | null {
  if (!env || env.AUTHORITY_ENABLED !== "true") return null;
  if (env.OPENPAGERANK_RELAY === "true" && env.RUNNER_ENABLED === "true" && env.RUNNER_URL && env.RUNNER_TOKEN)
    return { url: `${env.RUNNER_URL.replace(/\/+$/, "")}/opr/v1/domains/bulk`, headers: { authorization: `Basic ${btoa(`prm:${env.RUNNER_TOKEN}`)}` }, via: "relay" };
  if (env.OPENPAGERANK_API_KEY) return { url: OPR_BULK, headers: { authorization: `Bearer ${env.OPENPAGERANK_API_KEY}` }, via: "direct" }; // bearerAuth per /v1/openapi.json
  return null;
}

/** The domain we keep a reading under: lower case, no scheme, no www, no port or path. "" when not a domain. */
export function domainOf(raw: unknown): string {
  let s = String(raw ?? "").trim().toLowerCase(); if (!s) return "";
  try { if (/^[a-z]+:\/\//.test(s)) s = new URL(s).hostname; } catch { return ""; }
  s = s.replace(/^www\./, "").replace(/[/:?#].*$/, "").replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : "";
}

export interface OprResult { domain: string; found: boolean; score: number | null; rank: number | null; referring_domains: number | null; history: { date: string; open_page_rank: number; estimated: boolean }[] }
/** One bulk answer as rows (pure). Unknown or malformed entries are dropped, never guessed. */
export function parseBulk(j: Any): { as_of: string | null; results: OprResult[] } {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const results = (Array.isArray(j?.results) ? j.results : []).map((r: Any): OprResult | null => {
    const d = domainOf(r?.domain); if (!d) return null;
    const s = num(r.open_page_rank);
    return { domain: d, found: r.found === true && s !== null, score: s !== null && s >= 0 && s <= 10 ? Math.round(s * 100) / 100 : null, rank: num(r.rank), referring_domains: num(r.referring_domains),
      history: (Array.isArray(r.history) ? r.history : []).filter((h: Any) => /^\d{4}-\d{2}-\d{2}$/.test(String(h?.date)) && num(h?.open_page_rank) !== null)
        .map((h: Any) => ({ date: String(h.date), open_page_rank: Number(h.open_page_rank), estimated: h.estimated === true })) };
  }).filter(Boolean) as OprResult[];
  return { as_of: /^\d{4}-\d{2}-\d{2}$/.test(String(j?.as_of)) ? String(j.as_of) : null, results };
}

/** Looks up domains in batches of 100. Stops at the first refusal (429, quota) and reports it; never retries in a loop. */
export async function oprLookup(f: Fetcher, cfg: OprConfig, domains: string[], o: { history?: boolean } = {}): Promise<{ as_of: string | null; results: OprResult[]; calls: number; stopped: string | null }> {
  const uniq = [...new Set(domains.map(domainOf).filter(Boolean))];
  const out: OprResult[] = []; let as_of: string | null = null; let calls = 0; let stopped: string | null = null;
  for (let i = 0; i < uniq.length; i += OPR_BATCH) {
    const batch = uniq.slice(i, i + OPR_BATCH); calls++;
    let r: Response;
    try { r = await f(cfg.url, { method: "POST", headers: { ...cfg.headers, "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ domains: batch, include_history: o.history !== false }) }); }
    catch (e) { stopped = `network: ${String((e as Error)?.message ?? e).slice(0, 120)}`; break; }
    if (!r.ok) { stopped = `http_${r.status}`; break; }
    const p = parseBulk((await r.json().catch(() => ({}))) as Any);
    as_of = p.as_of ?? as_of; out.push(...p.results);
    if (r.headers.get("x-domains-remaining") === "0") { stopped = i + OPR_BATCH < uniq.length ? "monthly_limit" : null; if (stopped) break; }
  }
  return { as_of, results: out, calls, stopped };
}

/** domain_authority rows for a lookup (pure). Only found domains get a row: a missing reading is never stored as 0. */
export function authorityRows(res: { as_of: string | null; results: OprResult[] }, now = new Date()): Any[] {
  const asOf = res.as_of ?? now.toISOString().slice(0, 10);
  return res.results.filter((r) => r.found && r.score !== null).map((r) => ({ domain: r.domain, source: "openpagerank", score: r.score, rank: r.rank, referring_domains: r.referring_domains,
    history: r.history, as_of: asOf, fetched_at: now.toISOString() }));
}

/** The domains the job reads: customer sites, the hosts of their placements and web mentions, and verified Place Bank places. */
export async function authorityDomains(db: AuthorityDb, subjectIds: string[], o: { bank?: boolean; max?: number } = {}): Promise<string[]> {
  const out = new Set<string>();
  if (subjectIds.length) {
    const ids = subjectIds.join(",");
    const [subs, pl, wm] = await Promise.all([
      db.select<Any>("subjects", `id=in.(${ids})&select=primary_url`),
      db.select<Any>("placements", `subject_id=in.(${ids})&verification=eq.supported&select=url&limit=2000`).catch(() => [] as Any[]),
      db.select<Any>("web_mentions", `subject_id=in.(${ids})&live=eq.true&select=host&limit=2000`).catch(() => [] as Any[]),
    ]);
    for (const r of [...subs.map((s) => s.primary_url), ...pl.map((p) => p.url), ...wm.map((m) => m.host)]) { const d = domainOf(r); if (d) out.add(d); }
  }
  if (o.bank) {
    const rows = await db.select<Any>("destinations", `verify_status=eq.verified&select=domain,official_url&limit=${o.max ?? 10000}`).catch(() => [] as Any[]);
    for (const r of rows) { const d = domainOf(r.domain || r.official_url); if (d) out.add(d); }
  }
  return [...out].slice(0, o.max ?? 30000);
}

export interface AuthorityRunResult { skipped?: string; domains?: number; written?: number; calls?: number; stopped?: string | null; via?: string }
/** Reads authority for the given domains (or the ones authorityDomains finds) and upserts domain_authority. */
export async function runAuthority(db: AuthorityDb, env: AuthorityEnv, f: Fetcher, o: { subjectIds?: string[]; domains?: string[]; bank?: boolean; dryRun?: boolean; now?: Date } = {}): Promise<AuthorityRunResult> {
  const cfg = oprConfig(env);
  if (!cfg) return { skipped: env?.AUTHORITY_ENABLED === "true" ? "no_key" : "off" };
  const domains = o.domains?.map(domainOf).filter(Boolean) ?? await authorityDomains(db, o.subjectIds ?? [], { bank: o.bank });
  if (!domains.length) return { skipped: "no_domains" };
  const res = await oprLookup(f, cfg, domains);
  const rows = authorityRows(res, o.now);
  if (!o.dryRun) for (let i = 0; i < rows.length; i += 200) await db.insert("domain_authority", rows.slice(i, i + 200), { upsertOn: "domain,source" });
  return { domains: domains.length, written: o.dryRun ? 0 : rows.length, calls: res.calls, stopped: res.stopped, via: cfg.via };
}

/** Hosts that are not in the table yet (a new placement host gets its reading the day it appears). */
export async function missingDomains(db: AuthorityDb, domains: string[]): Promise<string[]> {
  const ds = [...new Set(domains.map(domainOf).filter(Boolean))]; if (!ds.length) return [];
  const have = new Set((await db.select<Any>("domain_authority", `domain=in.(${ds.map((d) => `"${d}"`).join(",")})&source=eq.openpagerank&select=domain`).catch(() => [] as Any[])).map((r) => r.domain));
  return ds.filter((d) => !have.has(d));
}

// ---------- CrUX top lists ----------
/** The smallest CrUX bucket each wanted domain falls in, from CSV lines "origin,rank" (pure; streaming friendly). */
export function cruxFold(acc: Map<string, number>, line: string, wanted: Set<string>) {
  const i = line.lastIndexOf(","); if (i < 0) return;
  const rank = Number(line.slice(i + 1)); if (!(CRUX_BUCKETS as readonly number[]).includes(rank)) return;
  const d = domainOf(line.slice(0, i)); if (!d || !wanted.has(d)) return;
  const was = acc.get(d); if (was === undefined || rank < was) acc.set(d, rank);
}
/** Streams the gzip CSV and keeps our domains only. */
export async function cruxBuckets(f: Fetcher, wanted: Set<string>, url = CRUX_CSV): Promise<Map<string, number>> {
  const acc = new Map<string, number>(); if (!wanted.size) return acc;
  const r = await f(url); if (!r.ok || !r.body) throw new Error(`crux_http_${r.status}`);
  const text = url.endsWith(".gz") ? r.body.pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream()) : r.body.pipeThrough(new TextDecoderStream());
  const rd = text.getReader(); let rest = "";
  for (;;) {
    const { value, done } = await rd.read(); if (done) break;
    const lines = (rest + value).split("\n"); rest = lines.pop() ?? "";
    for (const l of lines) cruxFold(acc, l.trim(), wanted);
  }
  if (rest) cruxFold(acc, rest.trim(), wanted);
  return acc;
}
/** Sets crux_bucket on the Open PageRank rows we hold (a domain with no reading is left alone). */
export async function runCrux(db: AuthorityDb & { update?: (table: string, filter: string, patch: unknown) => Promise<unknown> }, env: AuthorityEnv, f: Fetcher): Promise<AuthorityRunResult & { set?: number }> {
  if (!env || env.AUTHORITY_ENABLED !== "true") return { skipped: "off" };
  const rows = await db.select<Any>("domain_authority", "source=eq.openpagerank&select=domain,source,score,as_of&limit=30000").catch(() => [] as Any[]);
  if (!rows.length) return { skipped: "no_domains" };
  const b = await cruxBuckets(f, new Set(rows.map((r) => r.domain)));
  const patch = rows.filter((r) => b.has(r.domain)).map((r) => ({ domain: r.domain, source: r.source, score: r.score, as_of: r.as_of, crux_bucket: b.get(r.domain) }));
  for (let i = 0; i < patch.length; i += 200) await db.insert("domain_authority", patch.slice(i, i + 200), { upsertOn: "domain,source" });
  return { domains: rows.length, set: patch.length };
}
