/**
 * Weekly mentions sweep for Today (lab/today-impact/README.md task 4; migration 37 `web_mentions`).
 *
 * Candidates only come from free or budget-guarded sources: GDELT DOC 2.0 (world news, no key), Hacker News Algolia search
 * (no key) and one Exa search per subject a week from the `exa:ladder` pool (never exa:harvest). A candidate never counts on
 * its own: every page is read live and must show the customer by findMention() (a link to their site, or their full name as
 * a whole phrase); relOf() reads the rel of that link (nofollow, ugc and sponsored are counted apart on Today).
 * The customer's own site proves nothing and is skipped. Off unless MENTIONS_ENABLED="true". Nothing is sent anywhere.
 *
 * 2026-12-07: the subject's own profiles and sites (lib/own-marks.ts: confirmed identities and own-labelled sources, e.g. their
 * GitHub, LinkedIn, Bandcamp and sister sites) and DNS or WHOIS lookup pages never count. Social sources (SOCIAL_MENTIONS_ENABLED,
 * lib/monid.ts): one free Monid search per platform (Reddit, YouTube, TikTok) per subject per sweep, inside the daily budget
 * kept in audit_log; a hit counts only when its own title, text or caption shows the subject by the same findMention() rules
 * (and the one-word-name rule), and never when the author is the subject's own account.
 */
import { findMention, hostOf, onDomain, relOf, type SubjectMark } from "./proof";
import type { PageRead } from "../agents/firm/verify";
import { BudgetDenied } from "./budget";
import { isJunk, isNamedProfile, isOwn, isOwnHandle } from "./own-marks";
import { PLATFORMS, type Platform, type SocialItem, type SocialSearch } from "./monid";
import { PUBLIC_ORIGIN } from "./site";

type Any = Record<string, any>;
export interface MentionsDb {
  select<T = any>(table: string, query: string): Promise<T[]>;
  insert<T = any>(table: string, rows: unknown, opts?: { upsertOn?: string; ignoreDuplicates?: boolean }): Promise<T[]>;
}
export type Via = "gdelt" | "hn" | "exa" | Platform;
export interface Candidate { url: string; title: string | null; via: Via }
export interface MentionsDeps {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  read: (url: string) => Promise<PageRead>;
  render?: ((url: string) => Promise<{ html: string; final_url: string | null; status: number | null } | null>) | null;
  htmlText?: (html: string, base: string) => { title: string; text: string; links: { href: string; text: string }[] };
  /** One Exa search (budget guarded on exa:ladder), or null: no Exa this run. */
  exa?: ((opKey: string, query: string) => Promise<{ url: string; title?: string | null }[]>) | null;
  /** Free Monid social search for this run (budget guarded), or null: no social sources. */
  social?: SocialSearch | null;
}
export const MAX_READS = 25;      // live page reads per subject per sweep
export const GDELT = "https://api.gdeltproject.org/api/v2/doc/doc";
export const HN = "https://hn.algolia.com/api/v1/search";

const httpish = (u: unknown) => /^https?:\/\//i.test(String(u ?? ""));
const phrase = (n: string) => `"${n.replace(/"/g, "").trim()}"`;

/** GDELT DOC artlist answer as candidates (pure). */
export function gdeltCandidates(j: Any): Candidate[] {
  return (Array.isArray(j?.articles) ? j.articles : []).filter((a: Any) => httpish(a?.url)).map((a: Any) => ({ url: String(a.url), title: a.title ? String(a.title) : null, via: "gdelt" as const }));
}
/** HN Algolia hits as candidates: the discussion page on news.ycombinator.com, where the name appears (pure). */
export function hnCandidates(j: Any): Candidate[] {
  return (Array.isArray(j?.hits) ? j.hits : []).filter((h: Any) => /^\d+$/.test(String(h?.objectID ?? "")))
    .map((h: Any) => ({ url: `https://news.ycombinator.com/item?id=${h.objectID}`, title: h.title ? String(h.title) : null, via: "hn" as const }));
}
/** Merge, drop the customer's own pages and repeats, keep the first source that found each page (pure). */
export function pickCandidates(lists: Candidate[][], s: SubjectMark, known: Set<string>, max = MAX_READS): Candidate[] {
  const seen = new Set<string>(); const out: Candidate[] = [];
  for (const c of lists.flat()) {
    const k = c.url.replace(/#.*$/, "");
    if (seen.has(k) || known.has(k) || onDomain(k, s.domains) || !hostOf(k) || isOwn(k, s.own) || isNamedProfile(k, s.name) || isJunk(k)) continue;
    seen.add(k); out.push({ ...c, url: k }); if (out.length >= max) break;
  }
  return out;
}

async function getJson(f: MentionsDeps["fetch"], url: string): Promise<Any> {
  try { const r = await f(url, { headers: { accept: "application/json", "user-agent": `PRmonster mentions sweep (+${PUBLIC_ORIGIN})` } }); return r.ok ? await r.json() : {}; } catch { return {}; }
}
/** ISO week label (e.g. 2026-W50, Monday-based, UTC). The Exa operation key carries it, so the budget guard refuses a
 * second Exa search for one subject inside the same week (duplicate_operation_key), whatever reruns or retries happen. */
export function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear(); const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}
export const mentionsOpKey = (sid: string, now: Date) => `mentions:${sid}:${isoWeek(now)}`;
/** A refusal that means the pool (or the shared cap, or a kill switch) has no room: stop Exa for the rest of the run. */
export const poolStop = (reason: string | null | undefined) => !!reason && (/^cap_exceeded/.test(reason) || reason === "kill_switch" || reason === "unknown_pool");

export async function gatherCandidates(deps: MentionsDeps, s: SubjectMark, opKey: string): Promise<{ lists: Candidate[][]; exa: number; exaDenied?: string }> {
  const q = phrase(s.name);
  const [g, h] = await Promise.all([
    getJson(deps.fetch, `${GDELT}?query=${encodeURIComponent(q)}&mode=artlist&format=json&maxrecords=50&timespan=3months&sort=datedesc`),
    getJson(deps.fetch, `${HN}?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=20`),
  ]);
  const lists = [gdeltCandidates(g), hnCandidates(h)]; let exa = 0; let exaDenied: string | undefined;
  if (deps.exa) {
    // One Exa search at most; counted only when the guard let it through. A refusal (pool low, already searched this week)
    // costs nothing and the sweep goes on with GDELT and HN alone.
    const hits = await deps.exa(`${opKey}:exa`, q).then((h) => { exa = 1; return h; })
      .catch((e) => { exaDenied = e instanceof BudgetDenied ? e.reason : "exa_error"; return [] as { url: string; title?: string | null }[]; });
    lists.push(hits.filter((x) => httpish(x.url)).map((x) => ({ url: x.url, title: x.title ?? null, via: "exa" as const })));
  }
  return { lists, exa, ...(exaDenied ? { exaDenied } : {}) };
}

/** A one-word plain name ("samuel", "Google") is too common to prove a mention by itself: for these only a link to the
 * customer's own site counts, and with no site there is nothing to look for (no reads, no Exa). "StaUniverse" and
 * "KelpWrap" (inner capitals) and any name of two or more words still count by name. */
export const weakName = (n: string) => { const t = String(n ?? "").trim(); return !/\s/.test(t) && /^[A-Za-z][a-z]+$/.test(t); };

export interface MentionRow { subject_id: string; url: string; host: string; title: string | null; found_via: Via; match: "link" | "name"; link_rel: string; snippet: string | null; first_seen_at: string; last_seen_at: string; live: boolean }
/** Reads one candidate live; a row only when the page itself shows the customer. */
export async function readCandidate(deps: MentionsDeps, c: Candidate, s: SubjectMark, now = new Date()): Promise<MentionRow | null> {
  const p = await deps.read(c.url).catch(() => null);
  if (!p || (p.status !== null && p.status >= 400) || p.parked) return null;
  let at = p.final_url ?? c.url; let m = findMention(p, s); let html: string | null = null;
  if ((!m || (m.match === "link" && !m.link_rel)) && deps.render && deps.htmlText) {
    const r = await deps.render(at).catch(() => null);
    if (r?.html) { html = r.html; at = r.final_url ?? at; const t = deps.htmlText(r.html, at); m = findMention({ url: c.url, final_url: at, text: t.text, links: t.links }, s, html) ?? m; }
  }
  if (!m || onDomain(at, s.domains) || isOwn(at, s.own) || isNamedProfile(at, s.name) || isJunk(at)) return null; // own profiles and lookup pages prove nothing
  if (m.match === "name" && weakName(s.name)) return null; // a common one-word name alone proves nothing
  const rel = m.match === "link" ? (m.link_rel || relOf(html, s.domains)) : "";
  const iso = now.toISOString();
  return { subject_id: s.id, url: at, host: hostOf(at), title: c.title ?? (p.title || null), found_via: c.via, match: m.match, link_rel: rel, snippet: m.snippet || null, first_seen_at: iso, last_seen_at: iso, live: true };
}

const STOP = new Set(["about", "their", "there", "these", "those", "which", "where", "while", "other", "after", "before", "under", "within", "using", "based", "global", "worldwide", "international", "online", "people", "service", "services", "company", "business", "platform", "solutions", "products", "founder", "developing", "building", "helps", "making", "world", "first", "every", "small", "home", "made", "from", "with", "your", "into", "more", "best", "free", "most", "this", "that", "have", "what", "will", "just", "life", "good", "great", "make"]);
/** Words that place the subject, from the brief's profile (topics, regions, one line) and the subject's country (pure). */
export function contextTerms(profile: Record<string, any> | null | undefined, country?: string | null): string[] {
  const p = profile ?? {}; const raw = [...(p.topics ?? []), ...(p.regions ?? []), String(p.one_line ?? ""), String(country ?? "")].join(" ").toLowerCase();
  const words = raw.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w));
  return [...new Set(words)].slice(0, 40);
}
const has = (text: string, w: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "iu").test(text);
/** The subject's full name (not a shortened alias) as a whole phrase in the text. */
export const fullName = (text: string, name: string) => { const n = name.trim(); return n.length >= 3 && new RegExp(`(^|[^\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?=$|[^\\p{L}\\p{N}])`, "iu").test(text); };

const URLS = /https?:\/\/[^\s<>"')\]]+/gi;
/** The social query: the name as a phrase; for a one-word plain name only the site's domain can prove anything. */
export const socialQuery = (s: SubjectMark) => (weakName(s.name) ? s.domains[0] ?? "" : phrase(s.name));
/** One social hit as a mention row, or null: it must show the subject in its own title, text or caption (pure). */
export function socialRow(it: SocialItem, s: SubjectMark, now = new Date()): MentionRow | null {
  if (isOwn(it.url, s.own) || isNamedProfile(it.url, s.name) || isOwnHandle(it.author, s.own, s.name) || onDomain(it.url, s.domains)) return null; // their own channel or post
  const text = [it.title, it.text].filter(Boolean).join("\n");
  const links = [...text.matchAll(URLS)].map((x) => ({ href: x[0].replace(/[.,;:!?]+$/, ""), text: "" }));
  const m = findMention({ url: it.url, final_url: it.url, text, links }, s);
  if (!m || (m.match === "name" && weakName(s.name))) return null;
  // Social posts are full of namesakes (a gamer called StaUniverse, the Aloya festival): a name match needs the full name,
  // not an alias, and one word that places the subject (their topics, region or what they do). A link to their site is enough.
  // A hashtag is a tag, not a mention: #KelpWrap under a Korean mukbang is seaweed wrap, so the full name must appear outside one.
  if (m.match === "name" && (!fullName(text.replace(/#[\p{L}\p{N}_]+/gu, " "), s.name) || !(s.context ?? []).some((w) => has(text, w)))) return null;
  const iso = now.toISOString();
  // Links in posts and captions are user content on all three platforms: counted apart from editorial links (ugc).
  return { subject_id: s.id, url: it.url, host: hostOf(it.url), title: (it.title ?? it.text ?? "").replace(/\s+/g, " ").slice(0, 200) || null, found_via: it.platform,
    match: m.match, link_rel: m.match === "link" ? "ugc" : "", snippet: m.snippet || null, first_seen_at: iso, last_seen_at: iso, live: true };
}
export interface SocialSweep { calls: number; found: number; by: Partial<Record<Platform, { results: number; found: number; status: string }>>; stopped?: string; store?: string }
/** One free search per platform for this subject; hits checked by socialRow(), known pages skipped. */
export async function socialSweep(search: SocialSearch, s: SubjectMark, known: Set<string>, now = new Date()): Promise<{ rows: MentionRow[]; stats: SocialSweep }> {
  const q = socialQuery(s); const rows: MentionRow[] = []; const by: SocialSweep["by"] = {}; const before = search.calls();
  if (q.length >= 3) for (const p of PLATFORMS) {
    const r = await search(p, q); let f = 0;
    for (const it of r.items) { const row = socialRow(it, s, now); if (row && !known.has(row.url) && !rows.some((x) => x.url === row.url)) { rows.push(row); f++; } }
    by[p] = { results: r.items.length, found: f, status: r.status };
    if (r.status === "off" || r.status === "cap" || r.status === "limited" || r.status === "blocked") break;
  }
  const stop = search.stopped();
  return { rows, stats: { calls: search.calls() - before, found: rows.length, by, ...(stop ? { stopped: stop } : {}) } };
}

export interface SweepResult { subject_id: string; candidates: number; read: number; found: number; exa: number; exa_denied?: string; skipped?: string; social?: SocialSweep }
/** One subject's sweep: candidates, live reads, upsert on (subject_id, url). first_seen_at is kept for pages already known. */
export async function sweepSubject(db: MentionsDb, deps: MentionsDeps, s: SubjectMark, o: { now?: Date; dryRun?: boolean; opKey?: string } = {}): Promise<SweepResult & { rows: MentionRow[] }> {
  const now = o.now ?? new Date();
  if (!s.name || s.name.trim().length < 3) return { subject_id: s.id, candidates: 0, read: 0, found: 0, exa: 0, skipped: "no_name", rows: [] };
  if (weakName(s.name) && !s.domains.length) return { subject_id: s.id, candidates: 0, read: 0, found: 0, exa: 0, skipped: "name_too_common", rows: [] };
  const known = await db.select<Any>("web_mentions", `subject_id=eq.${s.id}&select=url,first_seen_at&limit=2000`).catch(() => [] as Any[]);
  const knownUrls = new Set(known.map((k) => String(k.url)));
  const { lists, exa, exaDenied } = await gatherCandidates(deps, s, o.opKey ?? mentionsOpKey(s.id, now));
  const cands = pickCandidates(lists, s, knownUrls);
  const rows: MentionRow[] = []; let read = 0;
  for (const c of cands) { read++; const r = await readCandidate(deps, c, s, now); if (r && !knownUrls.has(r.url) && !rows.some((x) => x.url === r.url)) rows.push(r); }
  if (rows.length && !o.dryRun) await db.insert("web_mentions", rows, { upsertOn: "subject_id,url", ignoreDuplicates: true });
  let social: SocialSweep | undefined;
  if (deps.social) {
    const sw = await socialSweep(deps.social, s, new Set([...knownUrls, ...rows.map((r) => r.url)]), now); social = sw.stats;
    // Social rows go in on their own: until migration 38 widens found_via, Postgres refuses them (23514) and the web rows stay.
    if (sw.rows.length && !o.dryRun) await db.insert("web_mentions", sw.rows, { upsertOn: "subject_id,url", ignoreDuplicates: true })
      .then(() => { social!.store = "stored"; }, (e: any) => { if (e?.code === "23514") social!.store = "migration_pending"; else throw e; });
    rows.push(...sw.rows);
  }
  return { subject_id: s.id, candidates: cands.length, read, found: rows.length, exa, ...(exaDenied ? { exa_denied: exaDenied } : {}), ...(social ? { social } : {}), rows };
}
