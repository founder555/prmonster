/**
 * A scan whose input is a social profile (or a bare @handle) reads that account through Monid's Free Social API at once
 * (2026-12-09, Sam's yes), through the same relay, free endpoints and caps as the Monday mentions sweep (monid.ts:
 * purpose "scan", 150 calls a UTC day shared, 40 an hour, maxCost 0; the key stays on the VPS).
 *
 * Monid's free tier only SEARCHES Reddit, YouTube and TikTok; it cannot open an Instagram, X, LinkedIn, Facebook or Threads
 * profile. So: on TikTok and YouTube the account's own public posts are the results whose author is that exact handle; on
 * every platform, public mentions are posts that write "@handle" or link to the profile URL (or, for a distinctive handle,
 * the handle as a whole word). Nothing else counts: a search result that only shares a word with the handle is not them.
 * Private or empty accounts give an honest "nothing public found" result, never platform facts.
 */
import type { SocialItem, SocialSearch, Platform } from "./monid";
import { NET_NAME, type SocialInput } from "./social-input";
import { canonicalize } from "../agents/sources";

export const MAX_SCAN_CALLS = 3;
export interface ScanSocialHit { kind: "own_post" | "mention"; item: SocialItem; why: string }
export interface ScanSocialResult { status: "found" | "nothing_public" | "skipped"; reason?: string; own: ScanSocialHit[]; mentions: ScanSocialHit[]; calls: number;
  by: Partial<Record<Platform, string>>; line: string }

const lower = (s: string | null | undefined) => String(s ?? "").toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A handle distinctive enough that the bare word means this account (digits, dots, underscores, or 8+ letters). */
export const distinctiveHandle = (h: string) => /[0-9._]/.test(h) || h.length >= 8;

/** Which platforms to search for this account (at most MAX_SCAN_CALLS). Its own platform first when Monid can search it. */
export function scanPlatforms(si: SocialInput): Platform[] {
  const own = si.platform === "tiktok" || si.platform === "youtube" ? [si.platform as Platform] : [];
  return [...own, ...(["tiktok", "youtube", "reddit"] as Platform[]).filter((p) => !own.includes(p))].slice(0, MAX_SCAN_CALLS);
}

/** Is this search result the account itself, a mention of it, or neither (pure). */
export function classifyItem(it: SocialItem, si: SocialInput): ScanSocialHit | null {
  const h = lower(si.handle); const author = lower(it.author).replace(/^@/, "");
  // Its own post: same platform as the scanned profile (or any, for a bare @handle) and exactly the same handle.
  if (author && author === h && (si.platform === null || si.platform === it.platform)) return { kind: "own_post", item: it, why: `posted by @${si.handle}` };
  const text = lower(`${it.title ?? ""}\n${it.text ?? ""}`);
  if (author === h) return null; // the same handle on another platform is a different account until proven otherwise
  if (new RegExp(`(^|[^a-z0-9._])@${esc(h)}($|[^a-z0-9_])`).test(text)) return { kind: "mention", item: it, why: `writes @${si.handle}` };
  if (si.canonical) { const path = lower(si.canonical).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""); if (text.includes(path)) return { kind: "mention", item: it, why: "links to the profile" }; }
  if (distinctiveHandle(h) && new RegExp(`(^|[^a-z0-9._@/])${esc(h)}($|[^a-z0-9_])`).test(text)) return { kind: "mention", item: it, why: `names ${si.handle}` };
  return null;
}

/** Search Monid for the account and sort what comes back. Stops early on any hard stop (cap, 429, blocked). */
export async function readSocialAccount(search: SocialSearch | null, si: SocialInput): Promise<ScanSocialResult> {
  const who = si.platform ? `@${si.handle} on ${NET_NAME[si.platform]}` : `@${si.handle}`;
  if (!search) return { status: "skipped", reason: "social_off", own: [], mentions: [], calls: 0, by: {}, line: `Social search is off, so ${who} was read only from the public web.` };
  const own: ScanSocialHit[] = []; const mentions: ScanSocialHit[] = []; const by: ScanSocialResult["by"] = {}; const before = search.calls(); const seen = new Set<string>();
  for (const p of scanPlatforms(si)) {
    const r = await search(p, si.handle); by[p] = r.status;
    for (const it of r.items) { if (seen.has(it.url)) continue; const c = classifyItem(it, si); if (!c) continue; seen.add(it.url); (c.kind === "own_post" ? own : mentions).push(c); }
    if (r.status === "off" || r.status === "cap" || r.status === "limited" || r.status === "blocked") break;
  }
  const calls = search.calls() - before; const stopped = search.stopped();
  if (!own.length && !mentions.length) {
    const searched = Object.keys(by).filter((p) => by[p as Platform] === "ok" || by[p as Platform] === "empty");
    return { status: "nothing_public", ...(stopped ? { reason: stopped } : {}), own, mentions, calls, by,
      line: searched.length
        ? `Nothing public found for ${who}. The account may be private or behind a login, and no public posts or mentions of it turned up on ${searched.map((p) => NET_NAME[p as "tiktok"] ?? "Reddit").join(", ")}.`
        : `Nothing public found for ${who} yet. The account may be private or behind a login; the social search was not available for this scan.` };
  }
  return { status: "found", own, mentions, calls, by, ...(stopped ? { reason: stopped } : {}),
    line: `${who}: ${own.length} public ${own.length === 1 ? "post" : "posts"} by the account and ${mentions.length} public ${mentions.length === 1 ? "mention" : "mentions"} found through social search.` };
}

const PNAME: Record<Platform, string> = { reddit: "Reddit", youtube: "YouTube", tiktok: "TikTok" };
/** Evidence rows for the hits: own posts are their presence (customer-confirmed account), mentions are UGC (never earned proof). */
export function socialEvidence(r: ScanSocialResult, si: SocialInput, ids: { scanId: string; subjectId: string | null }, srcId: (url: string) => string) {
  const clip = (s: string | null, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  return [...r.own, ...r.mentions].map((h) => {
    const it = h.item; const passage = clip(it.title || it.text || it.url, 600) || it.url;
    const claim = h.kind === "own_post"
      ? `Public ${PNAME[it.platform]} post by @${si.handle}${it.title ? `: "${clip(it.title, 140)}"` : ""}${it.views != null ? ` (${it.views.toLocaleString("en-US")} views)` : ""}`
      : `Mentioned on ${PNAME[it.platform]}${it.where ? ` (${clip(it.where, 60)})` : ""}: ${h.why}${it.title ? `, "${clip(it.title, 140)}"` : ""}`;
    return { scan_id: ids.scanId, subject_id: ids.subjectId, source_id: srcId(it.url), kind: "fact", origin: "source", claim: claim.slice(0, 1000), supporting_passage: passage.slice(0, 2000),
      entity_match: "matched", verification: "supported", published_at: it.posted_at && !Number.isNaN(Date.parse(it.posted_at)) ? new Date(Date.parse(it.posted_at)).toISOString() : null,
      retrieved_via: "monid", section: h.kind === "own_post" ? "presence" : "coverage", found_by: "profiles_desk", identity_basis: h.kind === "own_post" ? "user_confirmed" : null };
  });
}
/** The sources rows for the hits (origin: the account's own posts are its profile; others' posts are unlabelled UGC). */
export function socialSources(r: ScanSocialResult) {
  return [...r.own.map((h) => ({ h, oc: "profile" })), ...r.mentions.map((h) => ({ h, oc: "unknown" }))].map(({ h, oc }) => { const c = canonicalize(h.item.url); return { url: h.item.url, canonical_url: c.canonical, family_key: c.family, domain: c.domain,
    title: String(h.item.title ?? h.item.text ?? "").replace(/\s+/g, " ").slice(0, 200) || null, published_at: null, origin_class: oc }; });
}
