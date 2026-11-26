import { pageMeta, profileRoot, type Platform, type Read } from "./social";

/**
 * "Linked from your site" identity (Sam, 2026-11-26 12:23: "if only we see that the page actually exists").
 * A profile linked FROM the subject's own confirmed site counts as identity evidence even when the platform hides the
 * content behind a login wall, but only with positive proof that the profile page exists. A login wall, 403 or 429 alone
 * proves nothing. Evidence on this basis proves identity only: no follower figures, no content the page did not show.
 * Behind PROFILES_OWN_SITE_LINK_ENABLED (default off). Domain logic only; every signal is a public, keyless endpoint
 * (X/TikTok oEmbed, YouTube channel page + RSS, page metadata parsed with htmlparser2, Cloudflare Browser Rendering, Exa).
 */
export const OWN_SITE_LINK_LABEL = "Linked from your site";
export const ownSiteLinkOn = (env: unknown) => (env as any)?.PROFILES_OWN_SITE_LINK_ENABLED === "true";

// ---------- 1. The link, normalized ----------
/** Handle formats each platform allows; anything else is not an account link. */
const HANDLE: Partial<Record<Platform, RegExp>> = {
  instagram: /^[a-z0-9._]{1,30}$/,
  facebook: /^([A-Za-z0-9.\-]{5,50}|\d{5,20})$/,          // vanity names are 5+ characters; numeric ids from profile.php / people/
  tiktok: /^[a-z0-9._]{2,24}$/,
  x: /^[A-Za-z0-9_]{1,15}$/,
  youtube: /^(UC[\w-]{22}|[A-Za-z0-9._-]{3,100})$/,
};
const TRACKING = /^(utm_|fbclid$|gclid$|igshid$|igsh$|si$|ref$|ref_src$|feature$|hl$|mibextid$|s$|t$)/i;
/** Redirect wrappers (l.facebook.com, l.instagram.com, youtube.com/redirect, google.com/url) open to the link inside. */
function unwrap(raw: string): string {
  try {
    const u = new URL(raw.trim());
    const h = u.hostname.replace(/^www\./, "");
    const inner = (h === "l.facebook.com" || h === "lm.facebook.com" || h === "l.instagram.com") ? u.searchParams.get("u")
      : (h === "youtube.com" && u.pathname === "/redirect") ? u.searchParams.get("q") : (h === "google.com" && u.pathname === "/url") ? (u.searchParams.get("q") ?? u.searchParams.get("url")) : null;
    return inner && /^https?:\/\//.test(inner) ? inner : raw.trim();
  } catch { return raw.trim(); }
}
/** Share, intent and post-composer links: never an account. */
const SHARE = /\/(sharer|share|intent|dialog|plugins)(\.php)?(\/|$|\?)|[?&](text|u|url)=https?/i;

export interface SiteLink { platform: Platform; handle: string; root: string; link: string }
/** The account a link on the subject's own site points to, or null with why (share link, homepage, bad handle, other host). */
export function siteLinkProfile(raw: string): SiteLink | { reject: string } {
  const link = unwrap(raw);
  let u: URL; try { u = new URL(link); } catch { return { reject: "not a URL" }; }
  if (!/^https?:$/.test(u.protocol)) return { reject: "not a web link" };
  if (SHARE.test(u.pathname + u.search)) return { reject: "share or intent link" };
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  if (u.pathname.replace(/\/+$/, "") === "" && !u.searchParams.toString()) return { reject: "the platform's own homepage" };
  const p = profileRoot(u.toString());
  if (!p) return { reject: "not an account page" };
  if (["crunchbase", "producthunt"].includes(p.platform)) return { platform: p.platform, handle: p.handle, root: p.root, link };
  const h = p.handle.replace(/^@/, "");
  const re = HANDLE[p.platform]; if (re && !re.test(h)) return { reject: `not a valid ${p.platform} handle` };
  return { platform: p.platform, handle: h, root: p.root, link };
}

// ---------- 2. Existence: one observation at a time ----------
export type Signal = "x_oembed" | "tiktok_oembed" | "youtube_page" | "youtube_rss" | "plain_fetch" | "cf_browser" | "exa";
export interface Observation { via: Signal; status?: number | null; finalUrl?: string | null; title?: string | null; meta?: Record<string, string>; text?: string | null; json?: any }
export interface Verdict { exists: boolean | null; definitive: boolean; via: Signal; reason: string; evidence: string | null }

const NOT_FOUND = /sorry, this page isn.t available|this page isn.t available|this content isn.t available|page (isn.t|is not) available|(this )?account (doesn.t|does not) exist|user not found|couldn.t find this account|page not found|this channel (doesn.t|does not) exist|the link you followed may be broken|hmm\.{0,3} ?this page doesn.t exist/i;
const SUSPENDED = /account (has been )?suspended|this account is suspended|account (has been )?(terminated|disabled)|this channel (was|has been) (removed|terminated)|channel (has been )?terminated/i;
const LOGIN_PATH = /\/(accounts\/login|login(\.php)?|signin|sign_in|checkpoint|i\/flow\/login|consent)(\/|$|\?)/i;
const GENERIC_TITLE = /^(instagram|facebook|log ?in|log into facebook|log in or sign up|sign up|tiktok|tiktok - make your day|youtube|x|twitter|error|page not found|404 not found|not found|error 404 \(not found\)!*1?|just a moment\.*|before you continue( to youtube)?|crunchbase|product hunt)$/i;
const sq = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
/** A title with the platform's own suffix taken off ("Tiny Ruins | Facebook" -> "Tiny Ruins"). */
export function stripPlatform(t: string) {
  return t.replace(/\s*[•|\-–·:]\s*(instagram( photos and videos)?|facebook|youtube|tiktok|x|twitter)\s*$/i, "").replace(/\s*\/\s*x\s*$/i, "").replace(/\s+on (x|twitter|tiktok)\s*$/i, "")
    .replace(/'s creator profile$/i, "").replace(/^\(\d+\)\s*/, "").trim();
}
/** Whether a title or description names this account (its @handle, or a name that is the handle). */
export function namesAccount(s: string | null | undefined, handle: string) {
  if (!s) return false; const t = stripPlatform(s); if (!t || GENERIC_TITLE.test(t)) return false;
  const h = handle.replace(/^@/, "").toLowerCase();
  if (new RegExp(`@${h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s)) return true;
  const a = sq(t), b = sq(h); if (a.length < 3 || b.length < 3) return false;
  // The whole handle in the title, or a title that is most of the handle ("Tiny Ruins" for tinyruinsnz); never a fragment ("Tiny").
  return a === b || a.includes(b) || (b.includes(a) && a.length >= 4 && a.length >= 0.7 * b.length);
}
const sameAccount = (u: string | null | undefined, root: string) => { if (!u) return false; const p = profileRoot(u); return !!p && p.root.toLowerCase() === root.toLowerCase(); };

/**
 * Classifies one observation of a profile URL. exists=true only on positive proof that names the account; a not-found or
 * suspended page is a definitive no; a login wall without the account's identity, a 403/429 or a bot check is "no proof".
 */
export function classify(platform: Platform, handle: string, root: string, o: Observation): Verdict {
  const v = (exists: boolean | null, definitive: boolean, reason: string, evidence: string | null = null): Verdict => ({ exists, definitive, via: o.via, reason, evidence });
  const st = o.status ?? null;
  if (st === 404 || st === 410) return v(false, true, `HTTP ${st}: the page does not exist`);
  // Public embeds: the platform answers only for an account it holds, and returns the account's own spelling of it.
  if (o.via === "x_oembed" || o.via === "tiktok_oembed") {
    const j = o.json; const acct = j?.author_url ?? j?.url ?? null;
    if (j && sameAccount(acct, root)) {
      const shown = (acct.match(/(?:x\.com|twitter\.com|tiktok\.com)\/(@?[A-Za-z0-9_.]+)/)?.[1] ?? handle);
      return v(true, false, `${platform === "x" ? "X" : "TikTok"} public embed answered for ${shown.startsWith("@") ? shown : `@${shown}`}`, `oEmbed ${JSON.stringify({ url: acct, author_name: j.author_name ?? undefined })}`);
    }
    if (st === 400 && o.via === "tiktok_oembed") return v(false, false, "TikTok embed refused the handle (HTTP 400); no proof");
    return v(null, false, st ? `embed answered HTTP ${st} without this account` : "embed gave no answer");
  }
  if (o.via === "youtube_rss") {
    const id = root.match(/UC[\w-]{22}/)?.[0]; const name = o.text?.match(/<author>\s*<name>([^<]+)<\/name>/)?.[1] ?? o.title ?? null;
    const feedId = o.text?.match(/<yt:channelId>(?:UC)?([\w-]{22})<\/yt:channelId>/)?.[1];
    if (name && (!id || !feedId || id.endsWith(feedId))) return v(true, false, `YouTube channel feed answered for "${name}"`, `RSS author: ${name}`);
    return v(null, false, "channel feed had no author");
  }
  const t = `${o.title ?? ""}\n${o.meta?.["og:title"] ?? ""}\n${(o.text ?? "").slice(0, 4000)}`;
  if (SUSPENDED.test(t)) return v(false, true, "the platform says the account is suspended or removed");
  const titles = [o.meta?.["og:title"], o.meta?.["twitter:title"], o.title].filter(Boolean) as string[];
  const desc = [o.meta?.["og:description"], o.meta?.description].filter(Boolean) as string[];
  const namedBy = titles.find((x) => namesAccount(x, handle)) ?? desc.find((x) => new RegExp(`@${handle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(x)) ?? null;
  if (NOT_FOUND.test(t) && !namedBy) return v(false, true, "the platform says the page is not available");
  const urls = [o.meta?.["og:url"], o.meta?.canonical, o.meta?.["al:android:url"], o.meta?.["al:ios:url"]].filter(Boolean) as string[];
  const urlMatch = urls.find((u) => sameAccount(u, root) || (platform === "youtube" && !!root.match(/UC[\w-]{22}/) && u.includes(root.match(/UC[\w-]{22}/)![0]))) ?? null;
  const fin = (() => { try { return o.finalUrl ? new URL(o.finalUrl, root) : null; } catch { return null; } })();
  const loginRedirect = !!fin && LOGIN_PATH.test(fin.pathname + fin.search) && !sameAccount(fin.toString(), root);
  const homeRedirect = !!fin && fin.pathname.replace(/\/+$/, "") === "" && !fin.search && !profileRoot(fin.toString());
  const what = o.via === "exa" ? "Exa's copy of this exact URL" : o.via === "cf_browser" ? "the rendered page" : o.via === "youtube_page" ? "the channel page" : "the page";
  if (namedBy) return v(true, false, `${what} names the account${loginRedirect ? " (behind a login wall)" : ""}: "${namedBy.slice(0, 140)}"`, `${o.meta?.["og:title"] ? "og:title" : "title"}: ${namedBy.slice(0, 200)}${urlMatch ? `; og:url ${urlMatch}` : ""}`);
  const goodTitle = titles.find((x) => { const s = stripPlatform(x); return s && !GENERIC_TITLE.test(s) && s.length >= 2; });
  // Numeric Facebook ids and YouTube channel ids: the name cannot equal the id, so the page's own URL meta must point back to it.
  if (urlMatch && goodTitle && !loginRedirect && !homeRedirect) return v(true, false, `${what} points back to this account (og:url) under the name "${stripPlatform(goodTitle).slice(0, 80)}"`, `og:url ${urlMatch}; title: ${goodTitle.slice(0, 160)}`);
  if (loginRedirect || homeRedirect) return v(false, false, `redirected to the platform's ${loginRedirect ? "login" : "home"} page with no account identity`);
  if (st === 403 || st === 429 || st === 401) return v(null, false, `HTTP ${st}: no proof either way`);
  if (/just a moment|verify you are human|checking your browser|unusual traffic|captcha/i.test(t)) return v(null, false, "bot check: no proof either way");
  if (/log ?in|sign ?up|log into/i.test(t)) return v(false, false, "login wall with no account identity");
  return v(null, false, `${what} did not name the account`);
}

// ---------- 3. Gathering the signals (network) ----------
const UA = { "user-agent": "PRmonster/1.0 (research; founder@stauniverse.tech)" };
async function probe(url: string, accept = "text/html,application/json", extra: Record<string, string> = {}, ms = 12_000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { headers: { ...UA, accept, "accept-language": "en", ...extra }, signal: c.signal, redirect: "follow" }); return { status: r.status, finalUrl: r.url || url, body: (await r.text()).slice(0, 800_000) }; }
  catch (e) { return { status: 0, finalUrl: url, body: "", error: String(e).slice(0, 120) }; } finally { clearTimeout(t); }
}
export function htmlObservation(via: Signal, status: number, finalUrl: string, html: string): Observation {
  const { title, meta } = pageMeta(html);
  const canon = html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1] ?? html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i)?.[1];
  if (canon) meta.canonical = canon;
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 4000);
  return { via, status, finalUrl, title, meta, text };
}
/** Turns a Read the finder already made (Exa copy, browser render) into an observation, so nothing is read twice. */
export function readObservation(r: Read): Observation | null {
  const via: Signal | null = r.via === "exa" ? "exa" : r.via === "cf_browser" ? "cf_browser" : r.via === "youtube_page" ? "youtube_page" : null;
  if (!via) return null;
  return { via, status: r.status ?? null, finalUrl: r.finalUrl ?? (via === "exa" ? r.url : null), title: r.title, meta: r.meta ?? {}, text: r.text };
}

export interface Existence { exists: boolean; signal: Signal | null; evidence: string | null; reason: string; checks: { via: Signal; result: string }[] }
/**
 * Proves a linked profile exists, trying keyless signals in order and stopping at the first proof or the first definitive no:
 *   X/TikTok public embed (oEmbed) -> YouTube channel page + RSS -> page metadata on a plain fetch -> the Cloudflare render
 *   (reads the finder already made, else one render if a browser is given) -> Exa's copy of that exact URL.
 */
export async function checkExists(platform: Platform, handle: string, root: string, opts: { prior?: Read[]; cfRead?: (u: string) => Promise<Read | null>; fetchOn?: boolean } = {}): Promise<Existence> {
  const checks: { via: Signal; result: string }[] = [];
  const take = (o: Observation | null): Verdict | null => { if (!o) return null; const r = classify(platform, handle, root, o); checks.push({ via: r.via, result: `${r.exists === true ? "EXISTS" : r.exists === false ? (r.definitive ? "MISSING" : "no proof") : "unknown"}: ${r.reason}` }); return r; };
  const done = (r: Verdict | null) => !!r && (r.exists === true || r.definitive);
  const out = (r: Verdict | null): Existence => r && r.exists === true ? { exists: true, signal: r.via, evidence: r.evidence, reason: r.reason, checks }
    : { exists: false, signal: null, evidence: null, reason: r && r.definitive ? r.reason : "no signal proved the page exists", checks };
  const fetchOn = opts.fetchOn !== false;
  if (fetchOn && (platform === "x" || platform === "tiktok")) {
    const ep = platform === "x" ? `https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(root)}` : `https://www.tiktok.com/oembed?url=${encodeURIComponent(root)}`;
    const r = await probe(ep, "application/json"); let json: any = null; try { json = r.status === 200 ? JSON.parse(r.body) : null; } catch { json = null; }
    const v = take({ via: platform === "x" ? "x_oembed" : "tiktok_oembed", status: r.status, json }); if (done(v)) return out(v);
  }
  if (fetchOn && platform === "youtube") {
    const r = await probe(`${root}${root.includes("?") ? "&" : "?"}hl=en`, "text/html", { cookie: "SOCS=CAI" }, 15_000);
    const o = htmlObservation("youtube_page", r.status, r.finalUrl, r.body);
    // The channel id as the page itself states it (never copied from the link), so a missing channel cannot point back to itself.
    const pageId = r.body.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1] ?? null;
    if (pageId && o.meta && !o.meta["og:url"]) o.meta["og:url"] = `https://www.youtube.com/channel/${pageId}`;
    const id = pageId ?? root.match(/UC[\w-]{22}/)?.[0] ?? null;
    const v = take(o); if (done(v)) return out(v);
    if (id) { const f = await probe(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, "application/atom+xml"); const w = take({ via: "youtube_rss", status: f.status, text: f.body }); if (done(w)) return out(w); }
  }
  if (fetchOn && platform !== "youtube") { const r = await probe(root); const v = take(r.status ? htmlObservation("plain_fetch", r.status, r.finalUrl, r.body) : { via: "plain_fetch", status: null, text: "" }); if (done(v)) return out(v); }
  const prior = (opts.prior ?? []).map(readObservation).filter((o): o is Observation => !!o);
  const cfSeen = prior.filter((o) => o.via === "cf_browser");
  for (const o of cfSeen) { const v = take(o); if (done(v)) return out(v); }
  if (!cfSeen.length && opts.cfRead) { try { const r = await opts.cfRead(root); const v = take(r ? readObservation(r) : null); if (done(v)) return out(v); } catch (e) { checks.push({ via: "cf_browser", result: `error: ${String(e).slice(0, 100)}` }); } }
  for (const o of prior.filter((o) => o.via === "exa" && sameAccount(o.finalUrl, root) && (o.finalUrl ?? "").replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase() === root.replace(/\/$/, "").toLowerCase())) { const v = take(o); if (done(v)) return out(v); }
  return out(null);
}

/**
 * Which own-site links may stand for the subject: the handle or title carries the subject's name, or it is the ONLY
 * link to that platform on the site (a site that links one Instagram links its own; a site linking several may be
 * linking collaborators, so only the name-like ones count).
 */
export function ownSiteEligible(platform: Platform, root: string, siteLinksByPlatform: Map<Platform, Set<string>>, nameLike: boolean) {
  if (nameLike) return { ok: true, why: "the handle carries the subject's name" };
  const n = siteLinksByPlatform.get(platform)?.size ?? 0;
  return n === 1 ? { ok: true, why: `the only ${platform} account the site links` } : { ok: false, why: `the site links ${n} ${platform} accounts and this handle does not carry the subject's name` };
}
