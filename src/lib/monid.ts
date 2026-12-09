/**
 * Monid Free Social API (https://freeapi.so, docs https://monid.ai/docs; Sam's yes 2026-12-07 22:23 EET): Reddit, YouTube and
 * TikTok search for the mentions sweep and Rapid Reaction. FREE ENDPOINTS ONLY.
 *
 * Money: the Monid wallet is $0 with no card and its budgets are paused, and it must stay that way. Every call here is
 *   provider "sft" (Simple Free Tools), endpoint /free/<platform>/search, with maxCost 0 (Monid refuses any run whose estimate
 *   is above 0, docs "Start an endpoint run"). isFreeCall() refuses anything else before a request is made, and a run that
 *   ever reports a cost stops social calls for the rest of the run.
 * Limits (freeapi.so, 2026-12-07): 50 calls an hour, 200 a day across the social tools, 300 a day across all free tools,
 *   reset 00:00 UTC, empty results do not count. Our guard keeps well under: SOCIAL_DAILY_CAP 150 a UTC day in total
 *   (mentions 100, Rapid Reaction 45, the rest headroom), SOCIAL_HOURLY_CAP 40. Every call is an audit_log row
 *   (action social.call, or social.empty for an empty answer), and the guard counts those rows, so caps hold across runs,
 *   retries and isolates. A 429, a BLOCKED run or a 402 stops social calls for the rest of the run (graceful: the sweep and
 *   the desk carry on with their other sources).
 * Key: never in the Worker by default. The Worker calls the VPS relay (RUNNER_URL/monid/v1/run, Basic prm:RUNNER_TOKEN) and
 *   Caddy adds the key upstream from /etc/caddy/monid.env (vps/monid-relay.caddy, vps/monid-apply.sh). A direct MONID_API_KEY
 *   secret also works. Off unless SOCIAL_MENTIONS_ENABLED="true".
 */
type Any = Record<string, any>;
export const MONID_API = "https://api.monid.ai/v1/run";
export const PROVIDER = "sft";
export const PLATFORMS = ["reddit", "youtube", "tiktok"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const SEARCH: Record<Platform, string> = { reddit: "/free/reddit/search", youtube: "/free/youtube/search", tiktok: "/free/tiktok/search" };
export const LIMIT: Record<Platform, number> = { reddit: 10, youtube: 10, tiktok: 20 }; // each endpoint's own maximum
export const SOCIAL_DAILY_CAP = 150;   // of Monid's 200 a day: 50 left as headroom
export const SOCIAL_HOURLY_CAP = 40;   // of Monid's 50 an hour
export type Purpose = "mentions" | "reaction" | "scan";
/** scan: a scan whose input is a social profile reads that account and its mentions at once (2026-12-09, Sam's yes); at most
 *  3 calls a scan. The UTC-day total stays SOCIAL_DAILY_CAP whatever the purposes add up to. */
export const PURPOSE_CAP: Record<Purpose, number> = { mentions: 100, reaction: 45, scan: 30 };

/** Only free search endpoints of the Simple Free Tools provider, never anything that can cost money. */
export const isFreeCall = (provider: string, endpoint: string) => provider === PROVIDER && /^\/free\/(reddit|youtube|tiktok)\/search$/.test(endpoint);

export interface MonidEnv { SOCIAL_MENTIONS_ENABLED?: string; MONID_RELAY?: string; MONID_API_KEY?: string; RUNNER_ENABLED?: string; RUNNER_URL?: string; RUNNER_TOKEN?: string }
export interface MonidConfig { url: string; headers: Record<string, string>; via: "relay" | "direct" | "sandbox" }
/** How to reach Monid, or null (flag off, or no relay and no key): social sources are then skipped cleanly. */
export function monidConfig(env: MonidEnv): MonidConfig | null {
  if (env.SOCIAL_MENTIONS_ENABLED !== "true") return null;
  if (env.MONID_RELAY === "true" && env.RUNNER_ENABLED === "true" && env.RUNNER_URL && env.RUNNER_TOKEN)
    return { url: `${env.RUNNER_URL.replace(/\/+$/, "")}/monid/v1/run`, headers: { authorization: `Basic ${btoa(`prm:${env.RUNNER_TOKEN}`)}` }, via: "relay" };
  if (env.MONID_API_KEY) return { url: MONID_API, headers: { authorization: `Bearer ${env.MONID_API_KEY}` }, via: "direct" };
  return null;
}

export interface SocialItem { platform: Platform; url: string; title: string | null; text: string | null; author: string | null; author_name: string | null; where: string | null;
  posted_at: string | null; likes: number | null; comments: number | null; views: number | null; shares: number | null }
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
/** A Monid search answer as items (pure). Reddit: posts; YouTube and TikTok: videos. */
export function socialItems(platform: Platform, output: Any | null | undefined): SocialItem[] {
  const list: Any[] = Array.isArray(output?.posts) ? output!.posts : Array.isArray(output?.videos) ? output!.videos : Array.isArray(output?.items) ? output!.items : [];
  return list.filter((x) => /^https?:\/\//i.test(String(x?.url ?? ""))).map((x) => ({
    platform, url: String(x.url), title: str(x.title), text: str(x.text) ?? str(x.description), author: str(x.author?.handle), author_name: str(x.author?.displayName),
    where: platform === "reddit" ? (str(x.subreddit) ? `r/${x.subreddit}` : null) : str(x.channel?.name) ?? (str(x.author?.handle) ? `@${x.author.handle}` : null),
    posted_at: str(x.postedAt), likes: num(x.likes), comments: num(x.comments), views: num(x.views), shares: num(x.shares) }));
}

export interface SocialLedger {
  select<T = any>(table: string, query: string): Promise<T[]>;
  insert<T = any>(table: string, rows: unknown): Promise<T[]>;
}
export interface Usage { day: number; hour: number; purpose: number }
const dayStart = (now: Date) => `${now.toISOString().slice(0, 10)}T00:00:00Z`;
/** Counted calls so far: this UTC day in total, the last hour, and this purpose today (audit_log rows action=social.call). */
export async function socialUsage(db: SocialLedger, purpose: Purpose, now = new Date()): Promise<Usage> {
  const rows = await db.select<Any>("audit_log", `action=eq.social.call&at=gte.${dayStart(now)}&select=at,entity&limit=1000`);
  const hourAgo = now.getTime() - 3_600_000;
  return { day: rows.length, hour: rows.filter((r) => Date.parse(String(r.at)) >= hourAgo).length, purpose: rows.filter((r) => r.entity === `monid:${purpose}`).length };
}
/** Why the guard says no, or null: room for one more call. */
export function capReason(u: Usage, purpose: Purpose): string | null {
  if (u.day >= SOCIAL_DAILY_CAP) return "daily_cap"; if (u.hour >= SOCIAL_HOURLY_CAP) return "hourly_cap"; if (u.purpose >= PURPOSE_CAP[purpose]) return `${purpose}_cap`;
  return null;
}

export type SearchStatus = "ok" | "empty" | "cap" | "limited" | "blocked" | "error" | "off";
export interface SearchResult { status: SearchStatus; items: SocialItem[]; reason?: string; counted: boolean }
/** A per-run social searcher: one guarded free search; after a hard stop (cap, 429, blocked, cost) it answers "off". */
export interface SocialSearch { (platform: Platform, query: string): Promise<SearchResult>; calls: () => number; stopped: () => string | null }

/**
 * ctx.scanId: the scan a call was made for (scan-originated reads), written to audit_log.scan_id so a scan's Monid calls can
 * be traced (2026-12-09: those rows had scan_id NULL). The Monday mentions sweep and Rapid Reaction run across subjects and
 * pass none, so their rows keep scan_id NULL.
 */
export interface SearcherCtx { scanId?: string | null }
export function socialSearcher(cfg: MonidConfig | null, db: SocialLedger, purpose: Purpose, f: (u: string, i?: RequestInit) => Promise<Response> = fetch, clock: () => Date = () => new Date(), ctx: SearcherCtx = {}): SocialSearch {
  const scanId = ctx.scanId && /^[0-9a-f-]{36}$/i.test(ctx.scanId) ? ctx.scanId : null;
  let stop: string | null = cfg ? null : "not_configured"; let n = 0; let errs = 0;
  const memo = new Map<string, SearchResult>(); // one call per platform and query per run: repeat scans of one name share it
  const run = async (platform: Platform, query: string): Promise<SearchResult> => {
    const key = `${platform}|${String(query ?? "").replace(/\s+/g, " ").trim().toLowerCase()}`; const hit = memo.get(key);
    if (hit) return { ...hit, counted: false };
    if (stop) return { status: "off", items: [], reason: stop, counted: false };
    const endpoint = SEARCH[platform]; if (!isFreeCall(PROVIDER, endpoint)) { stop = "not_free"; return { status: "blocked", items: [], reason: stop, counted: false }; }
    const q = String(query ?? "").replace(/\s+/g, " ").trim().slice(0, 190); if (q.length < 2) return { status: "empty", items: [], counted: false };
    const now = clock(); const why = capReason(await socialUsage(db, purpose, now).catch(() => ({ day: SOCIAL_DAILY_CAP, hour: 0, purpose: 0 })), purpose);
    if (why) { stop = why; return { status: "cap", items: [], reason: why, counted: false }; }
    let status: SearchStatus = "error"; let items: SocialItem[] = []; let reason: string | undefined; let http = 0; let cost = 0;
    try {
      const r = await f(cfg!.url, { method: "POST", headers: { ...cfg!.headers, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ provider: PROVIDER, endpoint, maxCost: 0, tag: `prmonster:${purpose}`, input: { body: { query: q, limit: LIMIT[platform] } } }) });
      http = r.status; const j = (await r.json().catch(() => ({}))) as Any;
      cost = Number(j?.billing?.reportedCost?.value ?? 0) || 0;
      const ph = Number(j?.providerResponse?.httpStatus ?? 0);
      if (http === 429 || ph === 429) { status = "limited"; stop = "rate_limited"; }
      else if (http === 402 || j?.status === "BLOCKED" || j?.errorCode === "MAX_COST_EXCEEDED") { status = "blocked"; stop = "blocked"; reason = String(j?.reason ?? j?.errorCode ?? "blocked").slice(0, 160); }
      else if (http === 401 || http === 403) { status = "blocked"; stop = "unauthorized"; }
      else if (j?.status === "COMPLETED" && ph === 404) status = "empty"; // nothing found: does not count at Monid
      else if (r.ok && j?.status === "COMPLETED" && ph >= 200 && ph < 300) { items = socialItems(platform, j.output); status = items.length ? "ok" : "empty"; }
      else reason = String(j?.message ?? j?.providerResponse?.error?.error?.message ?? `http ${http}`).slice(0, 160);
    } catch (e: any) { reason = String(e?.message ?? e).slice(0, 160); }
    if (cost > 0) { stop = "cost_reported"; reason = `cost ${cost}`; } // a free call must never cost: stop at once
    // A relay that answers 404 or 5xx without a Monid body is down or missing: stop. Two errors in a row also stop the run.
    if (status === "error") { errs++; if (!stop && (errs >= 2 || http === 404 || (http >= 500 && http !== 504))) stop = http === 404 ? "relay_missing" : "errors"; } else errs = 0; // 504 or 408: a slow search, one more try
    // Count every answered call except an empty one (Monid does not count those). Errors are counted too, to stay safe.
    const counted = status !== "empty";
    if (counted) n++;
    await db.insert("audit_log", { actor: "desk:social", action: counted ? "social.call" : "social.empty", entity: `monid:${purpose}`, entity_id: platform, ...(scanId ? { scan_id: scanId } : {}),
      detail: { endpoint, status, http, results: items.length, ...(reason ? { reason } : {}), ...(cost ? { cost } : {}) } }).catch(() => null);
    const res: SearchResult = { status, items, ...(reason ? { reason } : {}), counted };
    if (status === "ok" || status === "empty") memo.set(key, res);
    return res;
  };
  const s = run as SocialSearch; s.calls = () => n; s.stopped = () => stop; return s;
}
