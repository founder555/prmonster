/**
 * Placement Proof (docs/VISION.md §2 #24, docs/plans/37-ladder-features.md §1). For every item that went out or was
 * submitted, the firm re-checks the place it went to (the listing page, the directory, the podcast page, the article) on a
 * schedule, finds the page where the customer's name or link now appears, and keeps the proof: the live link, the date it
 * was found, the passage that names them and, when the VPS browser is on, a screenshot. Results shows it; Today gets
 * "Your listing on X is live."
 *
 * Proven tools only: Exa Search finds candidate pages on the place's own site (evidence only, never the decision); the live
 * page read decides (agents/firm/evidence.ts liveRead: the Worker's fetch, then the browser chain with the VPS browserless
 * first); screenshots through browserless /screenshot (lib/runner.ts). No migration: a find is one `placements` row
 * (verification 'supported') plus one customer-visible `subject_events` row (kind 'result') whose refs carry the evidence.
 * The schedule is stateless: an item is due when its age in days hits PROOF_OFFSETS (Pro: every run for the first two weeks).
 * Nothing here sends anything anywhere. Flag PROOF_ENABLED (default off).
 */
import { PLAN_CAPS, capsOf, type PlanCaps } from "./plan-caps";
import { ITEM, isItemType, itemOfRow, shortPlace, type ItemType } from "./item-types";
import type { PageRead } from "../agents/firm/verify";

type Any = Record<string, any>;
export interface ProofDb {
  select<T = any>(table: string, query: string): Promise<T[]>;
  insert<T = any>(table: string, rows: unknown): Promise<T[]>;
  rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T>;
}

/** Days after an item went out on which it is checked (Starter: one check on each of these days). */
export const PROOF_OFFSETS = [0, 1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 75, 90];
export type ProofRun = "am" | "pm";
const DAY = 86_400_000;

/** Is this item due on this run? Pro (2 checks a day) is checked on every run for its first 14 days, then on the offsets. */
export function dueNow(wentAt: string, now: Date, caps: PlanCaps, run: ProofRun): boolean {
  const t = Date.parse(wentAt); if (!Number.isFinite(t)) return false;
  const age = Math.floor((now.getTime() - t) / DAY);
  if (age < 0 || age > caps.proof_watch_days) return false;
  if (run === "pm" && caps.proof_checks_per_day < 2) return false;
  if (caps.proof_checks_per_day >= 2 && age <= 14) return true;
  return PROOF_OFFSETS.includes(age);
}
/** The day of the next check after now (for "next check" on Results), or null when the watch has ended. */
export function nextCheck(wentAt: string, now: Date, caps: PlanCaps): string | null {
  const t = Date.parse(wentAt); if (!Number.isFinite(t)) return null;
  const age = Math.floor((now.getTime() - t) / DAY);
  const days = caps.proof_checks_per_day >= 2 ? [...Array.from({ length: 15 }, (_, i) => i), ...PROOF_OFFSETS.filter((d) => d > 14)] : PROOF_OFFSETS;
  const d = days.find((x) => x > age && x <= caps.proof_watch_days);
  return d == null ? null : new Date(t + d * DAY).toISOString().slice(0, 10);
}

// ---------- what counts as "the customer is on this page" ----------------------------------------------------------
export interface SubjectMark { id: string; name: string; domains: string[]; /** the subject's own profiles and sites (lib/own-marks.ts); never mentions */ own?: import("./own-marks").OwnMarks; /** words that place the subject (brief topics, regions, what they do); social name matches need one */ context?: string[] }
export interface Mention { match: "link" | "name"; snippet: string; link: string | null; link_rel: string }
export const hostOf = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const undash = (t: string) => t.replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s*[\u2013\u2014]\s*/g, ", ");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const onDomain = (u: string, domains: string[]) => { const h = hostOf(u); return !!h && domains.some((d) => h === d || h.endsWith(`.${d}`)); };
/** The rel of the first anchor to the customer's site in raw HTML ("nofollow ugc"), "" when none or unknown. */
export function relOf(html: string | null | undefined, domains: string[]): string {
  if (!html) return "";
  for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
    const tag = m[0]; const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] ?? "";
    if (href && onDomain(href, domains)) return (/rel\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? "").toLowerCase().trim();
  }
  return "";
}
const SUFFIX = /\s+(?:ltd\.?|limited|inc\.?|llc|plc|gmbh|s\.?a\.?|b\.?v\.?|co\.?|corp\.?|[A-Z]{2})$/i;
/** The name without one trailing legal or two-letter country suffix, when what is left is still a distinctive word (5+ letters). */
export function aliasOf(name: string): string | null {
  const n = name.trim(); if (!SUFFIX.test(n)) return null;
  const a = n.replace(SUFFIX, "").trim(); return a.length >= 5 && a !== n ? a : null;
}
/**
 * Does this page show the customer? A link to their own site counts first; otherwise their full name as a whole phrase
 * (case-insensitive, any spacing). The customer's own pages prove nothing. Pure.
 */
export function findMention(p: Pick<PageRead, "url" | "final_url" | "text" | "links">, s: SubjectMark, html?: string | null): Mention | null {
  const at = p.final_url ?? p.url;
  if (onDomain(at, s.domains)) return null;
  const text = String(p.text ?? "");
  const snip = (i: number, len: number) => undash(text.slice(Math.max(0, i - 120), Math.min(text.length, i + len + 120)).replace(/\s+/g, " ").trim());
  const name = s.name.trim();
  // The full name, or the name without a trailing legal or country suffix ("Aloya CY" -> "Aloya", "Acme Ltd" -> "Acme").
  const alias = aliasOf(name);
  const pat = (n: string) => `${esc(n).replace(/\s+/g, "\\s+")}`;
  const re = name.length >= 3 ? new RegExp(`(^|[^\\p{L}\\p{N}])(?:${pat(name)}${alias ? `|${pat(alias)}` : ""})(?=$|[^\\p{L}\\p{N}])`, "iu") : null;
  const link = (p.links ?? []).find((l) => onDomain(l.href, s.domains));
  if (link) {
    const k = re ? text.search(re) : -1;
    const lt = String(link.text ?? "").trim(); const j = lt ? text.indexOf(lt) : -1;
    return { match: "link", snippet: k >= 0 ? snip(k, name.length) : j >= 0 ? snip(j, lt.length) : undash(lt || link.href), link: link.href, link_rel: relOf(html, s.domains) };
  }
  if (re) { const k = text.search(re); if (k >= 0) return { match: "name", snippet: snip(k, name.length), link: null, link_rel: "" }; }
  return null;
}

// ---------- the watch list: items that went out or were submitted ---------------------------------------------------
export interface WatchItem { kind: "outreach" | "submission"; id: string; subject_id: string; item: ItemType; place: string; place_url: string | null; urls: string[]; went_at: string }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const httpish = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);
/** outreach rows that went out (sent, uncertain) and submissions that were submitted, not yet proven, for these subjects. */
export async function loadWatch(db: ProofDb, subjectIds: string[]): Promise<WatchItem[]> {
  const ids = subjectIds.filter((x) => UUID.test(x)); if (!ids.length) return [];
  const inS = `in.(${ids.join(",")})`;
  const [out, subs, done] = await Promise.all([
    db.select<Any>("outreach", `subject_id=${inS}&state=in.(sent,uncertain)&select=id,subject_id,place,place_type,destination,provider_receipt,updated_at,created_at&limit=500`),
    db.select<Any>("submissions", `subject_id=${inS}&state=in.(submitted,submitted_unconfirmed)&select=id,subject_id,submitted_at,updated_at,destinations(name,official_url,submit_url,channel_type)&limit=500`),
    db.select<Any>("subject_events", `subject_id=${inS}&kind=eq.result&select=refs&limit=1000`),
  ]);
  const proven = new Set(done.map((e) => String(e.refs?.ref_id ?? "")).filter(Boolean));
  const proofs = subs.length ? await db.select<Any>("submission_proofs", `submission_id=in.(${subs.map((s) => s.id).join(",")})&kind=eq.confirmation&select=submission_id,page_url&limit=500`) : [];
  const items: WatchItem[] = [];
  for (const o of out) {
    // A follow-up shares its first email's place: only the first one is watched.
    if (proven.has(o.id) || o.place?.follow_up_of) continue;
    const pl = o.place ?? {}; const urls = [pl.listing_url, pl.url, o.destination].filter(httpish);
    items.push({ kind: "outreach", id: o.id, subject_id: o.subject_id, item: itemOfRow(o), place: shortPlace(String(pl.name ?? (hostOf(o.destination) || "a place"))),
      place_url: httpish(pl.url) ? pl.url : httpish(o.destination) ? o.destination : null, urls: [...new Set(urls)], went_at: String(o.provider_receipt?.send?.at ?? o.provider_receipt?.sent_at ?? o.updated_at ?? o.created_at) }); // send desk receipt (lib/send-desk.ts) first
  }
  for (const s of subs) {
    if (proven.has(s.id)) continue;
    const d = s.destinations ?? {}; const conf = proofs.filter((p) => p.submission_id === s.id).map((p) => p.page_url);
    const urls = [...conf, d.official_url].filter(httpish);
    items.push({ kind: "submission", id: s.id, subject_id: s.subject_id, item: itemOfRow({ place: { channel_type: d.channel_type }, kind: "submission" }),
      place: shortPlace(String(d.name ?? "a place")), place_url: httpish(d.official_url) ? d.official_url : null, urls: [...new Set(urls)], went_at: String(s.submitted_at ?? s.updated_at) });
  }
  return items;
}

// ---------- one check --------------------------------------------------------------------------------------------
export interface ProofDeps {
  /** A live page read (agents/firm/evidence.ts liveRead with the run's renderer), never throws. */
  read: (url: string) => Promise<PageRead>;
  /** A forced browser render of a page whose fetch did not show the customer (JS-built listings), or null. */
  render?: ((url: string) => Promise<{ html: string; final_url: string | null; status: number | null } | null>) | null;
  /** Exa Search on the place's own site for the customer's name (evidence only: a hit is read live before it counts). */
  search?: ((opKey: string, query: string, host: string) => Promise<{ url: string }[]>) | null;
  /** Screenshot of the found page (VPS browserless), or null when the browser is off. */
  shot?: ((url: string) => Promise<{ bytes: Uint8Array; type: string } | null>) | null;
  /** Save a screenshot to the private uploads bucket; returns the storage path. */
  store?: ((path: string, bytes: Uint8Array, type: string) => Promise<string | null>) | null;
  htmlText?: (html: string, base: string) => { title: string; text: string; links: { href: string; text: string }[] };
}
export interface Found extends Mention { url: string; found_at: string; via: "page" | "exa"; screenshot: string | null }
const MAX_PAGES = 4;

/** Checks one item: its known pages first, then Exa candidates on the place's site; the first live page that shows the customer wins. */
export async function checkItem(deps: ProofDeps, it: WatchItem, s: SubjectMark, opKey: string, now = new Date()): Promise<{ found: Found | null; read: number; exa: number }> {
  const tried = new Set<string>(); let read = 0; let exa = 0;
  const look = async (url: string, via: Found["via"]): Promise<Found | null> => {
    if (tried.has(url) || tried.size >= MAX_PAGES) return null; tried.add(url); read++;
    const p = await deps.read(url);
    if (p.status !== null && p.status >= 400) return null;
    let m = findMention(p, s);
    let html: string | null = null; let at = p.final_url ?? url;
    if (!m && deps.render && deps.htmlText) {
      const r = await deps.render(at).catch(() => null);
      if (r?.html) { html = r.html; at = r.final_url ?? at; const h = deps.htmlText(r.html, at); m = findMention({ url, final_url: at, text: h.text, links: h.links }, s, html); }
    }
    if (!m) return null;
    return { ...m, url: at, found_at: now.toISOString(), via, screenshot: null };
  };
  for (const u of it.urls) { const f = await look(u, "page"); if (f) return { found: f, read, exa }; }
  const host = hostOf(it.place_url ?? it.urls[0] ?? "");
  if (deps.search && host && !s.domains.includes(host) && s.name) {
    exa++;
    const hits = await deps.search(`${opKey}:exa`, s.name, host).catch(() => [] as { url: string }[]);
    for (const h of hits) { const hh = hostOf(h.url); if (!httpish(h.url) || (hh !== host && !hh.endsWith(`.${host}`))) continue; const f = await look(h.url, "exa"); if (f) return { found: f, read, exa }; }
  }
  return { found: null, read, exa };
}

/** "Your listing on Crunchbase is live." / "You are featured on Cyprus Mail." */
export function liveLine(item: ItemType, place: string): string {
  const p = shortPlace(place);
  const NOUN: Partial<Record<ItemType, string>> = { listing: "listing", showcase: "showcase listing", profile_fix: "profile", application: "application", award_entry: "award entry",
    podcast_guest: "podcast appearance", talk_proposal: "talk", article: "article", newsletter_feature: "newsletter feature", community_post: "post", review_request: "review",
    release: "release", data_story: "data story", wire_piece: "Expert Wire piece" };
  const n = NOUN[item]; return n ? `Your ${n} on ${p} is live.` : `You are featured on ${p}.`;
}
/** Placement label by item: what the customer placed themselves is owned; an editor's or host's page is earned; releases are syndicated. */
export function labelOf(item: ItemType): { label: "earned" | "owned" | "syndicated"; earned_kind: "reported" | "contributed" | null } {
  if (["listing", "showcase", "profile_fix", "community_post"].includes(item)) return { label: "owned", earned_kind: null };
  if (item === "release") return { label: "syndicated", earned_kind: null };
  if (["journalist_email", "editor_email", "rapid_reaction"].includes(item)) return { label: "earned", earned_kind: "reported" };
  return { label: "earned", earned_kind: "contributed" };
}

/** Writes a find: placement row, customer-visible result event (Today), audit line. Screenshot best effort. */
export async function recordFound(db: ProofDb, deps: Pick<ProofDeps, "shot" | "store">, it: WatchItem, f: Found) {
  const lb = labelOf(it.item);
  const [pl] = await db.insert<Any>("placements", { subject_id: it.subject_id, outreach_id: it.kind === "outreach" ? it.id : null, url: f.url, outlet: it.place,
    label: lb.label, earned_kind: lb.earned_kind, link_rel: f.link_rel, verification: "supported", observed_at: f.found_at });
  let screenshot: string | null = null;
  if (deps.shot && deps.store) try {
    const s = await deps.shot(f.url);
    if (s?.bytes?.length) screenshot = await deps.store(`proof/${it.subject_id}/${pl.id}.${/png/.test(s.type) ? "png" : "jpg"}`, s.bytes, s.type);
  } catch { screenshot = null; }
  const refs = { placement_id: pl.id, ref_kind: it.kind, ref_id: it.id, item: it.item, place: it.place, url: f.url, found_at: f.found_at, went_at: it.went_at,
    match: f.match, snippet: f.snippet.slice(0, 400), link_rel: f.link_rel, via: f.via, screenshot };
  await db.rpc("append_subject_event", { p_subject: it.subject_id, p_kind: "result", p_message: liveLine(it.item, it.place), p_actor: "desk:proof", p_refs: refs, p_visible: true });
  await db.insert("audit_log", { actor: "desk:proof", action: "placement.found", entity: "placement", entity_id: pl.id, detail: refs });
  return { placement_id: pl.id as string, screenshot };
}

/** subject id -> the mark we look for on pages (display name, own site host). */
export async function subjectMarks(db: Pick<ProofDb, "select">, ids: string[]): Promise<Map<string, SubjectMark>> {
  const m = new Map<string, SubjectMark>(); const ok = [...new Set(ids)].filter((x) => UUID.test(x));
  if (ok.length) for (const r of await db.select<Any>("subjects", `id=in.(${ok.join(",")})&select=id,display_name,primary_url`))
    m.set(r.id, { id: r.id, name: String(r.display_name ?? "").trim(), domains: [hostOf(r.primary_url)].filter(Boolean) });
  return m;
}

export interface ProofRunOpts { now?: Date; run?: ProofRun; dryRun?: boolean; plans?: Map<string, string | null>; items?: WatchItem[] }
/**
 * One proof pass over these subjects. Plan per subject from subject_plan (no active plan = not watched). A dry run reads and
 * checks but writes nothing (returns what it would record). opts.items replaces the watch list (lab dry runs only).
 */
export async function runProof(db: ProofDb, deps: ProofDeps, subjectIds: string[], o: ProofRunOpts = {}) {
  const now = o.now ?? new Date(); const run = o.run ?? "am";
  const items = o.items ?? await loadWatch(db, subjectIds);
  const plans = o.plans ?? new Map<string, string | null>();
  for (const sid of new Set(items.map((i) => i.subject_id))) if (!plans.has(sid)) plans.set(sid, await db.rpc<string | null>("subject_plan", { p_subject: sid }).catch(() => null));
  const subj = await subjectMarks(db, items.map((i) => i.subject_id));
  const out = { watched: items.length, due: 0, checked: 0, found: [] as Any[], pages_read: 0, exa_calls: 0, skipped: [] as Any[] };
  for (const it of items) {
    const caps = capsOf(plans.get(it.subject_id)); const s = subj.get(it.subject_id);
    if (!caps) { out.skipped.push({ id: it.id, why: "no_active_plan" }); continue; }
    if (!s || (!s.name && !s.domains.length)) { out.skipped.push({ id: it.id, why: "no_subject_mark" }); continue; }
    if (!dueNow(it.went_at, now, caps, run)) continue;
    out.due++;
    const r = await checkItem(deps, it, s, `proof:${it.id}:${now.toISOString().slice(0, 10)}:${run}`, now);
    out.checked++; out.pages_read += r.read; out.exa_calls += r.exa;
    if (!r.found) continue;
    if (o.dryRun) { out.found.push({ item: it.id, kind: it.kind, place: it.place, line: liveLine(it.item, it.place), ...r.found }); continue; }
    const w = await recordFound(db, deps, it, r.found);
    out.found.push({ item: it.id, kind: it.kind, place: it.place, line: liveLine(it.item, it.place), url: r.found.url, placement_id: w.placement_id, screenshot: !!w.screenshot });
  }
  return out;
}

// ---------- Results / Proof view (pure) --------------------------------------------------------------------------
export interface ProofCard { placement_id: string; item: ItemType; label: string; place: string; url: string; host: string; found_at: string; went_at: string | null;
  snippet: string; match: string; screenshot: boolean; kind: string }
export interface WatchLine { label: string; place: string; since: string; next: string | null }
export interface ProofView { live: ProofCard[]; watching: WatchLine[]; line: string }
/** Builds Results from the subject's result events (with their placement), plus what is still being watched. */
export function buildProof(events: Any[], placements: Any[], watch: WatchItem[], plan: string | null, now = new Date()): ProofView {
  const byId = new Map(placements.map((p) => [p.id, p]));
  const live: ProofCard[] = [];
  for (const e of events) {
    const r = e.refs ?? {}; const p = byId.get(r.placement_id); if (!p) continue;
    const item: ItemType = isItemType(r.item) ? r.item : "listing";
    live.push({ placement_id: p.id, item, label: ITEM[item].label, place: String(r.place ?? p.outlet ?? hostOf(p.url)), url: String(p.url), host: hostOf(p.url), found_at: String(r.found_at ?? p.observed_at),
      went_at: r.went_at ?? null, snippet: String(r.snippet ?? ""), match: String(r.match ?? "name"), screenshot: !!r.screenshot, kind: String(p.label) });
  }
  live.sort((a, b) => b.found_at.localeCompare(a.found_at));
  const caps = capsOf(plan) ?? PLAN_CAPS.starter;
  const watching = watch.map((w) => ({ label: ITEM[w.item].label, place: w.place, since: w.went_at.slice(0, 10), next: nextCheck(w.went_at, now, caps) }));
  const n = live.length;
  const line = n ? `${n === 1 ? "One place shows" : `${n} places show`} you now, each with the live link.` + (watching.length ? ` Your team is still checking ${watching.length === 1 ? "one more" : `${watching.length} more`}.` : "")
    : watching.length ? `Nothing is live yet. Your team checks ${watching.length === 1 ? "the place your item went to" : `the ${watching.length} places your items went to`} and saves the link the day it appears.`
    : "Nothing is live yet. When an item goes out, your team checks the place and saves the link the day it appears.";
  return { live, watching, line };
}

// ---------- shareable proof card ---------------------------------------------------------------------------------
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(secret: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`proof:${msg}`))).slice(0, 22);
}
/** "<placement id>.<22 chars of HMAC>": a card link that cannot be guessed and needs no table. */
export async function shareToken(secret: string, placementId: string) { return `${placementId}.${await hmac(secret, placementId)}`; }
export async function readShareToken(secret: string, token: string): Promise<string | null> {
  const [id, sig] = String(token ?? "").split("."); if (!id || !sig || !UUID.test(id)) return null;
  const want = await hmac(secret, id); if (want.length !== sig.length) return null;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0 ? id : null;
}
