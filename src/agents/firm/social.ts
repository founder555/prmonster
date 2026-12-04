import { Parser } from "htmlparser2";
import type { Env } from "../../env";
import type { Exa } from "../../lib/exa";
import type { Daytona } from "../../lib/daytona";
import { identityMatch, type SubjectRef } from "./profiles";
import { runnerOn, VpsBrowser } from "../../lib/runner";
import { checkExists, ownSiteEligible, ownSiteLinkOn, siteLinkProfile, OWN_SITE_LINK_LABEL, type Existence } from "./exists";

/**
 * Social profiles for the Profiles desk: Facebook, Instagram, TikTok, YouTube, X, Crunchbase, Product Hunt.
 * Domain logic only; every fetch goes through a proven source, in this order, each behind its own flag:
 *   1. Exa (already paid): links on the subject's own site, platform-filtered search, Contents for the profile page.
 *   2. Keyless platform metadata: TikTok/X/YouTube oEmbed, the YouTube channel page (meta + its own link list) and its RSS feed.
 *   3. Cloudflare Browser Rendering (Worker binding BROWSER, @cloudflare/puppeteer).
 *   3b. VPS browser (browserless on our own box, src/lib/runner.ts, flag PROFILES_VPS_BROWSER): open-web reads the Daytona tier blocks.
 *   4. Daytona agent computer (Playwright in the sandbox; the org's tier may block the open web).
 *   5. Browserbase Fetch API (official SDK; off until BROWSERBASE_API_KEY and its flag are set).
 * A page that answers with a login wall or a bot check counts as not read; nothing tries to get around it.
 * Identity rule (Sam, 2026-11-25): a profile counts only if the page as read links to the subject's site, shows the same
 * name plus location, or the customer confirmed it (identityMatch). Anything else is rejected with its reason.
 */
export type Platform = "facebook" | "instagram" | "tiktok" | "youtube" | "x" | "crunchbase" | "producthunt";
export const SOCIAL_PLATFORMS: Platform[] = ["facebook", "instagram", "tiktok", "youtube", "x", "crunchbase", "producthunt"];
const DOMAINS: Record<Platform, string[]> = { facebook: ["facebook.com"], instagram: ["instagram.com"], tiktok: ["tiktok.com"], youtube: ["youtube.com"], x: ["x.com", "twitter.com"],
  crunchbase: ["crunchbase.com"], producthunt: ["producthunt.com"] };

export type Source = "exa" | "oembed" | "youtube_page" | "youtube_rss" | "cf_browser" | "vps_browser" | "daytona" | "browserbase";
/** Flags (wrangler vars, not secrets). A source runs only when its flag is "true" and, where it needs one, its key or binding exists. */
export function sourcesOn(env: Env): Record<Source, { on: boolean; why: string }> {
  const e = env as any; const f = (k: string) => e[k] === "true";
  return {
    exa: { on: f("PROFILES_EXA_SOCIAL") && !!e.EXA_API_KEY, why: f("PROFILES_EXA_SOCIAL") ? (e.EXA_API_KEY ? "on" : "no Exa key") : "flag PROFILES_EXA_SOCIAL off" },
    oembed: { on: f("PROFILES_OEMBED"), why: f("PROFILES_OEMBED") ? "on" : "flag PROFILES_OEMBED off" },
    youtube_page: { on: f("PROFILES_YOUTUBE_PAGE"), why: f("PROFILES_YOUTUBE_PAGE") ? "on" : "flag PROFILES_YOUTUBE_PAGE off" },
    youtube_rss: { on: f("PROFILES_YOUTUBE_PAGE"), why: f("PROFILES_YOUTUBE_PAGE") ? "on" : "flag PROFILES_YOUTUBE_PAGE off" },
    cf_browser: { on: f("PROFILES_CF_BROWSER") && !!e.BROWSER, why: !e.BROWSER ? "no BROWSER binding" : f("PROFILES_CF_BROWSER") ? "on" : "flag PROFILES_CF_BROWSER off" },
    vps_browser: { on: f("PROFILES_VPS_BROWSER") && runnerOn(e), why: !runnerOn(e) ? "runner off (RUNNER_ENABLED / RUNNER_URL / RUNNER_TOKEN)" : f("PROFILES_VPS_BROWSER") ? "on" : "flag PROFILES_VPS_BROWSER off" },
    daytona: { on: f("PROFILES_DAYTONA_BROWSE") && !!e.DAYTONA_API_KEY, why: f("PROFILES_DAYTONA_BROWSE") ? (e.DAYTONA_API_KEY ? "on" : "no Daytona key") : "flag PROFILES_DAYTONA_BROWSE off (org tier blocks the open web)" },
    browserbase: { on: f("PROFILES_BROWSERBASE_ENABLED") && !!e.BROWSERBASE_API_KEY, why: !e.BROWSERBASE_API_KEY ? "no BROWSERBASE_API_KEY (not approved)" : f("PROFILES_BROWSERBASE_ENABLED") ? "on" : "flag PROFILES_BROWSERBASE_ENABLED off" },
  };
}

const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^(www|m|mobile|web)\./, "").toLowerCase(); } catch { return ""; } };
const RESERVED: Record<string, RegExp> = {
  instagram: /^(p|reel|reels|explore|stories|accounts|direct|tv|about|legal|developer|web)$/i,
  facebook: /^(2008|share|sharer|sharer\.php|groups|events|watch|photo\.php|story\.php|permalink\.php|login|login\.php|help|policies|privacy|hashtag|marketplace|gaming|dialog|plugins|tr|business|ads|pages)$/i,
  x: /^(i|home|search|intent|share|hashtag|explore|settings|login|signup|tos|privacy|messages|notifications|compose)$/i,
};
/** The profile a URL belongs to (a post or video URL maps to its account where the URL says so), or null. */
export function profileRoot(url: string): { platform: Platform; root: string; handle: string } | null {
  let u: URL; try { u = new URL(url); } catch { return null; }
  const h = hostOf(url); const parts = u.pathname.split("/").filter(Boolean);
  const is = (d: string) => h === d || h.endsWith(`.${d}`);
  if (is("instagram.com")) { const p = parts[0]; if (!p || RESERVED.instagram.test(p)) return null; return { platform: "instagram", handle: p.toLowerCase(), root: `https://www.instagram.com/${p.toLowerCase()}/` }; }
  if (is("facebook.com") || is("fb.com")) {
    if (parts[0] === "profile.php" && u.searchParams.get("id")) return { platform: "facebook", handle: u.searchParams.get("id")!, root: `https://www.facebook.com/profile.php?id=${u.searchParams.get("id")}` };
    if (parts[0] === "people" && parts[2]) return { platform: "facebook", handle: parts[2], root: `https://www.facebook.com/people/${parts[1]}/${parts[2]}/` };
    const p = parts[0]; if (!p || RESERVED.facebook.test(p)) return null; return { platform: "facebook", handle: p, root: `https://www.facebook.com/${p}` };
  }
  if (is("tiktok.com")) { const p = parts.find((x) => x.startsWith("@")); if (!p || p.length < 2) return null; return { platform: "tiktok", handle: p.slice(1).toLowerCase(), root: `https://www.tiktok.com/${p.toLowerCase()}` }; }
  if (is("youtube.com")) {
    const p = parts[0] ?? "";
    if (p.startsWith("@")) return { platform: "youtube", handle: p.slice(1), root: `https://www.youtube.com/${p}` };
    if ((p === "channel" || p === "c" || p === "user") && parts[1]) return { platform: "youtube", handle: parts[1], root: `https://www.youtube.com/${p}/${parts[1]}` };
    return null; // videos: resolved to their channel through oEmbed author_url
  }
  if (is("x.com") || is("twitter.com")) { const p = parts[0]; if (!p || RESERVED.x.test(p) || !/^[A-Za-z0-9_]{1,15}$/.test(p)) return null; return { platform: "x", handle: p.toLowerCase(), root: `https://x.com/${p}` }; }
  if (is("crunchbase.com")) { if ((parts[0] === "organization" || parts[0] === "person") && parts[1]) return { platform: "crunchbase", handle: `${parts[0]}/${parts[1]}`, root: `https://www.crunchbase.com/${parts[0]}/${parts[1]}` }; return null; }
  if (is("producthunt.com")) {
    if (parts[0]?.startsWith("@")) return { platform: "producthunt", handle: parts[0], root: `https://www.producthunt.com/${parts[0]}` };
    if ((parts[0] === "products" || parts[0] === "posts") && parts[1]) return { platform: "producthunt", handle: `${parts[0]}/${parts[1]}`, root: `https://www.producthunt.com/${parts[0]}/${parts[1]}` };
    return null;
  }
  return null;
}
const isVideo = (u: string) => /youtube\.com\/(watch|shorts\/)|youtu\.be\//.test(u);

/** A page that is a login wall, a bot check or an error, not the profile. */
export function blockedText(text: string | null | undefined, title?: string | null) {
  const t = `${title ?? ""}\n${text ?? ""}`.toLowerCase();
  if ((text ?? "").trim().length < 40) return "empty";
  if (/before you continue to (youtube|google)|we use cookies and data to/.test(t) && t.length < 3000) return "consent_wall";
  if (/just a moment|attention required|verify you are human|checking your browser|enable javascript and cookies|are you a robot|unusual traffic|captcha/.test(t)) return "bot_check";
  if (/create an account or log in to instagram|log into instagram\b.{0,80}password|log into facebook\b.{0,80}(email|password)/.test(t.replace(/\s+/g, " ")) && !/\b(followers|posts)\b.{0,40}\b(following|posts)\b/.test(t)) return "login_wall";
  if (/(log in|sign up|sign in) (to|for) (see|continue|view|instagram|facebook)|you must log in|log into facebook|this content isn't available right now|page isn't available/.test(t) && t.length < 1500) return "login_wall";
  if (/something went wrong.{0,40}(try again|reload)|page (doesn.t|does not) exist|this account doesn.t exist|user not found|couldn.t find this account/.test(t) && t.length < 1500) return "not_found";
  return null;
}

/** <meta> tags and <title> of an HTML page, parsed with htmlparser2. */
export function pageMeta(html: string) {
  const meta: Record<string, string> = {}; let title = ""; let inTitle = false;
  const p = new Parser({
    onopentag(name, a) { if (name === "meta") { const k = (a.property ?? a.name ?? a.itemprop ?? "").toLowerCase(); if (k && a.content && !meta[k]) meta[k] = a.content; } if (name === "title") inTitle = true; },
    ontext(t) { if (inTitle) title += t; }, onclosetag(n) { if (n === "title") inTitle = false; },
  }, { decodeEntities: true });
  p.write(html.slice(0, 600_000)); p.end();
  return { title: title.trim(), meta };
}

export interface Read { url: string; title: string | null; text: string; via: Source; date: string | null; blocked?: string | null; status?: number | null; finalUrl?: string | null; meta?: Record<string, string> }
const UA = { "user-agent": "PRmonster/1.0 (research; founder@stauniverse.tech)" };
async function get(url: string, ms = 12_000, accept = "text/html,application/json", extra: Record<string, string> = {}) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { headers: { ...UA, accept, ...extra }, signal: c.signal, redirect: "follow" }); return { status: r.status, body: r.ok ? await r.text() : "" }; }
  catch (e) { return { status: 0, body: "", error: String(e).slice(0, 120) }; } finally { clearTimeout(t); }
}

/** oEmbed (keyless): TikTok and X give the account's display name; YouTube gives a video's channel. Name only, never proof alone. */
async function oembed(platform: Platform, url: string): Promise<Read | null> {
  const ep = platform === "tiktok" ? `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}` : platform === "x" ? `https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`
    : platform === "youtube" ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}` : null;
  if (!ep) return null;
  const r = await get(ep, 10_000, "application/json"); if (!r.body) return null;
  let d: any; try { d = JSON.parse(r.body); } catch { return null; }
  const text = [`${platform} oEmbed`, d.author_name && `name: ${d.author_name}`, d.author_url && `account: ${d.author_url}`, d.title && `title: ${d.title}`,
    d.html && `embed: ${String(d.html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600)}`].filter(Boolean).join("\n");
  return { url, title: d.author_name ?? null, text, via: "oembed", date: null };
}

/** YouTube channel page: meta tags, the channel id, the links the channel lists, subscriber text; then its RSS feed. */
async function youtubeChannel(root: string): Promise<{ page: Read | null; rss: Read | null }> {
  // EU egress gets Google's cookie consent page: SOCS=CAI is the "Reject all" answer to it (no tracking accepted).
  const r = await get(`${root}${root.includes("?") ? "&" : "?"}hl=en`, 15_000, "text/html", { cookie: "SOCS=CAI", "accept-language": "en" }); if (!r.body) return { page: null, rss: null };
  const { title, meta } = pageMeta(r.body);
  const id = r.body.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1] ?? r.body.match(/channel\/(UC[\w-]{22})/)?.[1] ?? null;
  const links = [...new Set([...r.body.matchAll(/"channelExternalLinkViewModel":\{"title":\{"content":"([^"]{1,80})"\},"link":\{"content":"([^"]{1,200})"/g)].map((m) => `${m[1]}: ${m[2]}`))];
  const redirects = [...new Set([...r.body.matchAll(/youtube\.com\/redirect\?[^"]*?q=([^"&]+)/g)].map((m) => { try { return decodeURIComponent(m[1]); } catch { return m[1]; } }))].slice(0, 15);
  const subs = r.body.match(/"([\d.,]+[KMB]? subscribers)"/)?.[1] ?? null;
  const country = r.body.match(/"country":\{"simpleText":"([^"]{2,60})"\}/)?.[1] ?? null;
  const text = [`YouTube channel ${meta["og:title"] ?? title}`, meta["og:description"] && `description: ${meta["og:description"]}`, id && `channel id: ${id}`, subs && `subscribers: ${subs}`,
    country && `country: ${country}`, links.length && `links: ${links.join("; ")}`, redirects.length && `linked sites: ${redirects.join("; ")}`].filter(Boolean).join("\n");
  const page: Read = { url: root, title: meta["og:title"] ?? title ?? null, text, via: "youtube_page", date: new Date().toISOString().slice(0, 10), blocked: blockedText(text, title) };
  let rss: Read | null = null;
  if (id) {
    const f = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, 10_000, "application/atom+xml");
    if (f.body) {
      const name = f.body.match(/<author>\s*<name>([^<]+)<\/name>/)?.[1] ?? null;
      const vids = [...f.body.matchAll(/<entry>[\s\S]*?<title>([^<]+)<\/title>[\s\S]*?<published>([^<]+)<\/published>/g)].slice(0, 5).map((m) => `${m[2].slice(0, 10)} ${m[1]}`);
      rss = { url: `https://www.youtube.com/channel/${id}`, title: name, text: `YouTube channel ${name ?? ""} (${id})\nlatest videos:\n${vids.join("\n")}`, via: "youtube_rss", date: vids[0]?.slice(0, 10) ?? null };
    }
  }
  return { page, rss };
}

/**
 * Cloudflare Browser Rendering through the Worker binding (official @cloudflare/puppeteer). One browser per run, reused for
 * every page (the account allows one new browser every 20 s), closed at the end. A 429 on launch waits once and retries.
 */
export class CfBrowser {
  private browser: any = null;
  constructor(private binding: any) {}
  private async launch() {
    if (this.browser) return this.browser;
    const puppeteer = (await import("@cloudflare/puppeteer")).default;
    try { this.browser = await puppeteer.launch(this.binding); }
    catch (e) { if (!/429/.test(String(e))) throw e; await new Promise((r) => setTimeout(r, 21_000)); this.browser = await puppeteer.launch(this.binding); }
    return this.browser;
  }
  async read(url: string): Promise<Read> {
    const browser = await this.launch(); const page = await browser.newPage();
    try {
      await page.setUserAgent("Mozilla/5.0 (compatible; PRmonsterResearch/1.0; +https://prmonster.samueladu1970.workers.dev)");
      const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await new Promise((r) => setTimeout(r, 2500));
      const title = await page.title();
      // Page-side expressions as strings (the Worker has no DOM types).
      const text = String(await page.evaluate(`(document.body ? document.body.innerText : "").slice(0, 12000)`));
      const links = (await page.evaluate(`Array.from(document.querySelectorAll("a[href]")).slice(0, 150).map((a) => a.href)`)) as string[];
      const metaDesc = String(await page.evaluate(`(document.querySelector('meta[property="og:description"],meta[name="description"]') || {}).content || ""`));
      // Page metadata (og:title, og:url, canonical, app links): what the existence check reads behind a login wall.
      const meta = (await page.evaluate(`(() => { const m = {}; for (const e of document.querySelectorAll("meta[property],meta[name]")) { const k = (e.getAttribute("property") || e.getAttribute("name") || "").toLowerCase(); if (k && !m[k] && /^(og:|twitter:title|al:|description)/.test(k)) m[k] = e.getAttribute("content") || ""; } const c = document.querySelector('link[rel="canonical"]'); if (c) m.canonical = c.href; return m; })()`).catch(() => ({}))) as Record<string, string>;
      const full = `${metaDesc ? `description: ${metaDesc}\n` : ""}${text}\nLINKS: ${links.filter((l) => !/^javascript:/.test(l)).join(" ")}`;
      return { url, title, text: full, via: "cf_browser", date: new Date().toISOString().slice(0, 10), blocked: blockedText(text, title) ?? ((resp?.status() ?? 200) >= 400 ? `http_${resp?.status()}` : null),
        status: resp?.status() ?? null, finalUrl: page.url(), meta };
    } finally { await page.close().catch(() => null); }
  }
  async close() { if (this.browser) await this.browser.close().catch(() => null); this.browser = null; }
}
export async function cfBrowserRead(env: Env, url: string): Promise<Read | null> {
  const b = (env as any).BROWSER; if (!b) return null;
  const cf = new CfBrowser(b); try { return await cf.read(url); } finally { await cf.close(); }
}
/** Browserbase Fetch API (official SDK), off unless a key and its flag are set. */
export async function browserbaseRead(env: Env, url: string): Promise<Read | null> {
  const key = (env as any).BROWSERBASE_API_KEY; if (!key) return null;
  const { default: Browserbase } = await import("@browserbasehq/sdk");
  const bb = new Browserbase({ apiKey: key });
  const r = await bb.fetchAPI.create({ url, format: "markdown", allowRedirects: true });
  const text = typeof r.content === "string" ? r.content : JSON.stringify(r.content);
  return { url, title: null, text: text.slice(0, 12000), via: "browserbase", date: new Date().toISOString().slice(0, 10), blocked: blockedText(text) ?? (r.statusCode >= 400 ? `http_${r.statusCode}` : null) };
}
export async function daytonaRead(d: Daytona, url: string, probe = false): Promise<Read | null> {
  const b = await d.browse(url, 12000, { probe });
  if (!b.ok) return { url, title: null, text: "", via: "daytona", date: null, blocked: b.blocked ? `network_blocked: ${b.error ?? ""}`.slice(0, 160) : `error: ${b.error ?? ""}`.slice(0, 160) };
  const text = `${b.text ?? ""}\nLINKS: ${(b.links ?? []).map((l) => l.h).join(" ")}`;
  return { url: b.final_url ?? url, title: b.title ?? null, text, via: "daytona", date: new Date().toISOString().slice(0, 10), blocked: blockedText(b.text, b.title) ?? ((b.status ?? 200) >= 400 ? `http_${b.status}` : null) };
}

/** The VPS browser (browserless), same Read contract as daytonaRead. */
export async function vpsRead(v: VpsBrowser, url: string): Promise<Read> {
  const b = await v.browse(url, 12000, { waitUntil: "domcontentloaded", settleMs: 2500 });
  if (!b.ok) return { url, title: null, text: "", via: "vps_browser", date: null, blocked: b.blocked ? `url_blocked: ${b.error ?? ""}`.slice(0, 160) : `error: ${b.error ?? ""}`.slice(0, 160) };
  const metaDesc = String(b.meta?.["og:description"] ?? b.meta?.description ?? "");
  const text = `${metaDesc ? `description: ${metaDesc}\n` : ""}${b.text ?? ""}\nLINKS: ${(b.links ?? []).slice(0, 150).map((l) => l.h).join(" ")}`;
  return { url, title: b.title ?? null, text, via: "vps_browser", date: new Date().toISOString().slice(0, 10), blocked: blockedText(b.text ?? "", b.title ?? null) ?? ((b.status ?? 200) >= 400 ? `http_${b.status}` : null),
    status: b.status ?? null, finalUrl: b.final_url ?? url, meta: b.meta ?? {} };
}

export type SocialBasis = ReturnType<typeof identityMatch> | "own_site_link";
export interface SocialHit { platform: Platform; url: string; handle: string; found_via: string[]; read_via: Source | null; tried: { via: Source; result: string }[]; basis: SocialBasis;
  /** "Linked from your site" when the match rests on the subject's own site linking the profile (identity only). */ label?: string | null; existence?: Existence | null;
  verdict: "matched" | "rejected" | "unread"; reason: string; sample?: string | null; passage: string | null; followers: { n: number; label: string; text: string } | null; title: string | null; date: string | null; text?: string }
export interface SocialReport { subject: string | null; host: string | null; sources: Record<Source, { on: boolean; why: string }>; own_site_link: { on: boolean; why: string }; candidates: number; hits: SocialHit[]; exa_calls: number; browser_reads: number; notes: string[] }

/** Whether a candidate's handle or title carries the subject's name (a cheap filter before any read; never a match by itself). */
export function nameLike(subj: { name?: string | null; aliases?: string[] }, handle: string, title?: string | null) {
  const sq = (x: string) => x.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const c = sq(`${handle} ${title ?? ""}`);
  const names = [subj.name, ...(subj.aliases ?? [])].filter(Boolean).map(String);
  for (const n of names) {
    if (sq(n).length >= 3 && c.includes(sq(n))) return true;
    // Every significant word of the name must be there ("tiny" alone is not Tiny Ruins; "samuel" alone is not Samuel Adu-Berekorang).
    const toks = n.toLowerCase().normalize("NFKD").split(/[^a-z0-9]+/).filter((t) => t.length >= 4 && !["the", "studio", "official", "music", "band", "company", "group", "limited"].includes(t));
    if (toks.length && toks.every((t) => c.includes(t))) return true;
  }
  return false;
}
/** Links on a page, read with a plain fetch and htmlparser2 (the subject's own site lists its accounts). */
async function pageLinks(url: string, notes: string[] = []): Promise<string[]> {
  const r = await get(url, 12_000, "text/html"); notes.push(`own site ${url}: HTTP ${r.status}${(r as any).error ? ` ${(r as any).error}` : ""}, ${r.body.length} bytes`); if (!r.body) return [];
  const out: string[] = [];
  const p = new Parser({ onopentag(name, a) { if (name === "a" && a.href) { try { out.push(new URL(a.href, url).toString()); } catch { /* skip */ } } } }, { decodeEntities: true });
  p.write(r.body.slice(0, 800_000)); p.end();
  // Site builders (Squarespace, Wix) often keep the social links in JSON or data attributes rather than in <a href>.
  for (const m of r.body.slice(0, 800_000).matchAll(/https?:\/\/(?:www\.|m\.)?(?:instagram|facebook|tiktok|youtube|x|twitter|crunchbase|producthunt)\.com\/[^\s"'<>\\)]+/g)) out.push(m[0]);
  return out;
}

/** A short passage from the page that carries the match (the site, or the name plus the place), copied literally. */
export function matchPassage(text: string, subj: SubjectRef, basis: string | null): string | null {
  const t = text.replace(/\s+/g, " ");
  const low = t.toLowerCase();
  const host = (subj.host ?? "").toLowerCase().replace(/^www\./, "");
  let i = -1;
  if (basis === "links_to_site" && host) i = low.indexOf(host);
  if (i < 0) { const n = String(subj.name ?? "").toLowerCase(); if (n) i = low.indexOf(n); }
  if (i < 0) return t.slice(0, 200).trim() || null;
  return t.slice(Math.max(0, i - 120), i + 160).trim();
}
/** Follower or subscriber count exactly as the page writes it ("12.3K followers", "1,204 Followers"). */
export function followersOf(text: string): { n: number; label: string; text: string } | null {
  const m = text.match(/([\d][\d.,]*)\s*([KkMm]?)\s+(followers|subscribers|likes|fans)\b/i);
  if (!m) return null;
  const base = Number(m[1].replace(/,/g, "")); if (!Number.isFinite(base)) return null;
  const mult = /k/i.test(m[2]) ? 1e3 : /m/i.test(m[2]) ? 1e6 : 1;
  return { n: Math.round(base * mult), label: m[3].toLowerCase(), text: m[0] };
}

/**
 * Finds and verifies the subject's profiles on the seven platforms. Spends at most ~6 Exa searches and 2 Contents calls
 * per subject; browser reads are capped (maxBrowser) because Browser Rendering bills by browser time.
 */
export async function findSocial(env: Env, exa: Exa | null, daytona: Daytona | null, subj: SubjectRef & { siteUrl?: string | null }, opts: { opKey: string; platforms?: Platform[]; maxBrowser?: number; vps?: VpsBrowser } = { opKey: "social" }): Promise<SocialReport> {
  const on = sourcesOn(env); const platforms = opts.platforms ?? SOCIAL_PLATFORMS; const notes: string[] = [];
  const ownSiteOn = ownSiteLinkOn(env);
  const cands = new Map<string, { platform: Platform; handle: string; via: Set<string>; pre?: Read }>();
  const add = (url: string, via: string, pre?: Read) => { const r = profileRoot(url); if (!r || !platforms.includes(r.platform)) return; const c = cands.get(r.root) ?? { platform: r.platform, handle: r.handle, via: new Set<string>() }; c.via.add(via); if (pre && !c.pre && profileRoot(pre.url)?.root === r.root && pre.url.replace(/\/$/, "") === r.root.replace(/\/$/, "")) c.pre = pre; cands.set(r.root, c); };
  let exaCalls = 0;
  const videos: string[] = [];
  // Accounts the subject's own site links, normalized (handle checked, tracking stripped, share links and homepages ignored).
  const siteLinks = new Map<Platform, Set<string>>(); const siteRejects = new Map<string, string>();
  const addSite = (l: string) => { if (isVideo(l)) { videos.push(l); return; } const s = siteLinkProfile(l); if ("reject" in s) { if (profileRoot(l) || /(instagram|facebook|tiktok|youtube|twitter|x)\.com/.test(l)) siteRejects.set(l.slice(0, 120), s.reject); return; }
    if (!platforms.includes(s.platform)) return; const set = siteLinks.get(s.platform) ?? new Set<string>(); set.add(s.root); siteLinks.set(s.platform, set); add(s.root, "own_site_link"); };
  // 1a. Links on the subject's own site, read directly (page metadata, keyless): their own claim, still verified on the profile.
  if (subj.siteUrl) for (const l of await pageLinks(subj.siteUrl, notes).catch(() => [] as string[])) addSite(l);
  if (on.exa.on && exa) {
    // ...and through Exa (sites that render their links with JavaScript).
    if (subj.siteUrl) {
      try { exaCalls++; const [r] = await exa.contents(`${opts.opKey}:site-links`, [subj.siteUrl], { links: 80 }) as any[];
        const links: string[] = [...(r?.extras?.links ?? []), ...String(r?.text ?? "").match(/https?:\/\/[^\s)"'<>\]]+/g) ?? []];
        notes.push(`own site via Exa: ${links.length} links, ${links.filter((l) => profileRoot(l)).length} on these platforms`);
        for (const l of links) addSite(l); }
      catch (e) { notes.push(`own-site links: ${String(e).slice(0, 100)}`); }
    }
    // 1b. Platform-filtered search, grouped so every platform family gets checked.
    const name = String(subj.name ?? "").trim();
    const place = [...(subj.locations ?? []), ...(subj.profile?.regions ?? [])].find((x) => x && x.toLowerCase() !== "global") ?? "";
    const groups: Platform[][] = [["instagram", "facebook"], ["tiktok", "youtube"], ["x"], ["crunchbase", "producthunt"]];
    for (const g of groups) {
      const ps = g.filter((p) => platforms.includes(p)); if (!ps.length || !name) continue;
      try { exaCalls++;
        const res = await exa.search(`${opts.opKey}:search:${ps.join("+")}`, { query: `${name}${subj.host ? ` ${subj.host}` : place ? ` ${place}` : ""}`, numResults: 8, includeDomains: ps.flatMap((p) => DOMAINS[p]), text: true });
        for (const r of res) { add(r.url, "exa_search", { url: r.url, title: r.title ?? null, text: r.text ?? "", via: "exa", date: r.publishedDate ?? null }); if (isVideo(r.url)) videos.push(r.url); }
      } catch (e) { notes.push(`exa search ${ps.join("+")}: ${String(e).slice(0, 100)}`); }
    }
  } else notes.push(`Exa social search off (${on.exa.why})`);
  // YouTube videos lead to their channel through oEmbed author_url (keyless).
  if (on.oembed.on) for (const v of [...new Set(videos)].slice(0, 4)) { const o = await oembed("youtube", v); const au = o?.text.match(/account: (\S+)/)?.[1]; if (au) add(au, "youtube_video_oembed"); }

  // 2. Read each candidate profile: Exa Contents first, then keyless metadata, then the browsers in order.
  const list = [...cands.entries()].slice(0, 24);
  const reads = new Map<string, Read[]>();
  if (on.exa.on && exa) {
    const need = list.filter(([, c]) => !c.pre).map(([root]) => root);
    for (let i = 0; i < need.length; i += 10) {
      try { exaCalls++; const got = await exa.contents(`${opts.opKey}:read:${i}`, need.slice(i, i + 10));
        for (const r of got) { const root = profileRoot(r.url)?.root ?? r.url; const arr = reads.get(root) ?? []; arr.push({ url: r.url, title: r.title ?? null, text: r.text ?? "", via: "exa", date: r.publishedDate ?? null }); reads.set(root, arr); } }
      catch (e) { notes.push(`exa contents: ${String(e).slice(0, 100)}`); }
    }
  }
  let browserReads = 0; const maxBrowser = opts.maxBrowser ?? 6;
  const cf = on.cf_browser.on ? new CfBrowser((env as any).BROWSER) : null;
  const vps = on.vps_browser.on ? (opts.vps ?? new VpsBrowser(env as any)) : null;
  const hits: SocialHit[] = [];
  try {
  for (const [root, c] of list) {
    const tried: { via: Source; result: string }[] = [];
    // Different name in the handle and title, not linked from their site: rejected before any further read.
    if (!c.via.has("own_site_link") && !nameLike(subj, c.handle, c.pre?.title ?? reads.get(root)?.[0]?.title)) {
      hits.push({ platform: c.platform, url: root, handle: c.handle, found_via: [...c.via], read_via: null, tried, basis: null, verdict: "rejected", reason: "different name in the handle and title", passage: null, followers: null,
        title: c.pre?.title ?? reads.get(root)?.[0]?.title ?? null, date: null });
      continue;
    }
    const pages: Read[] = [...(c.pre ? [c.pre] : []), ...(reads.get(root) ?? [])];
    const seen: Read[] = [...pages];
    const attempt = (r: Read | null, via: Source) => { if (!r) { tried.push({ via, result: "no answer" }); return null; } seen.push(r); const bl = r.blocked ?? blockedText(r.text, r.title); tried.push({ via, result: bl ?? "read" }); if (!bl) pages.push(r); return bl ? null : r; };
    const hadCopy = pages.length > 0;
    for (const p of [...pages]) { const bl = blockedText(p.text, p.title); tried.push({ via: "exa", result: bl ?? "read" }); if (bl) pages.splice(pages.indexOf(p), 1); }
    if (!hadCopy && on.exa.on) tried.push({ via: "exa", result: "no copy" });
    const verdictOf = () => { for (const p of pages) { const b = identityMatch(root, p.text, subj); if (b) return { b, p }; } return null; };
    let v = verdictOf();
    // Keyless platform metadata.
    if (!v && c.platform === "youtube" && on.youtube_page.on) { const y = await youtubeChannel(root); attempt(y.page, "youtube_page"); if (y.rss) attempt(y.rss, "youtube_rss"); v = verdictOf(); }
    if (!v && (c.platform === "tiktok" || c.platform === "x") && on.oembed.on) { attempt(await oembed(c.platform, root), "oembed"); v = verdictOf(); }
    // Browsers: Cloudflare, then the VPS browser, then Daytona, then Browserbase.
    if (!v && cf && browserReads < maxBrowser) { browserReads++; try { attempt(await cf.read(root), "cf_browser"); } catch (e) { tried.push({ via: "cf_browser", result: `error: ${String(e).slice(0, 120)}` }); } v = verdictOf(); }
    if (!v && vps && browserReads < maxBrowser) { browserReads++; try { attempt(await vpsRead(vps, root), "vps_browser"); } catch (e) { tried.push({ via: "vps_browser", result: `error: ${String(e).slice(0, 120)}` }); } v = verdictOf(); }
    if (!v && on.daytona.on && daytona && browserReads < maxBrowser) { browserReads++; try { attempt(await daytonaRead(daytona, root), "daytona"); } catch (e) { tried.push({ via: "daytona", result: `error: ${String(e).slice(0, 120)}` }); } v = verdictOf(); }
    if (!v && on.browserbase.on && browserReads < maxBrowser) { browserReads++; try { attempt(await browserbaseRead(env, root), "browserbase"); } catch (e) { tried.push({ via: "browserbase", result: `error: ${String(e).slice(0, 120)}` }); } v = verdictOf(); }
    const best = v?.p ?? pages.sort((a, b) => b.text.length - a.text.length)[0] ?? null;
    const fromSite = c.via.has("own_site_link");
    // "Linked from your site" (Sam, 2026-11-26): the subject's own site links this account and the page provably exists.
    let existence: Existence | null = null; let siteNote = "";
    if (!v && fromSite && ownSiteOn && subj.host) {
      const el = ownSiteEligible(c.platform, root, siteLinks, nameLike(subj, c.handle, best?.title ?? null));
      if (!el.ok) siteNote = `; linked from ${subj.host} but not counted: ${el.why}`;
      else {
        existence = await checkExists(c.platform, c.handle, root, { prior: seen, fetchOn: true,
          cfRead: cf && browserReads < maxBrowser && !seen.some((r) => r.via === "cf_browser") ? async (u) => { browserReads++; return cf.read(u); } : undefined });
        if (existence.exists) {
          const passage = `Linked from ${subj.host}: ${root}. Page exists (${existence.signal}): ${existence.evidence ?? existence.reason}`;
          hits.push({ platform: c.platform, url: root, handle: c.handle, found_via: [...c.via], read_via: best?.via ?? null, tried, basis: "own_site_link", label: OWN_SITE_LINK_LABEL, existence,
            verdict: "matched", reason: `${OWN_SITE_LINK_LABEL} (${subj.host}; ${el.why}); the page exists: ${existence.reason}`, passage, followers: null, title: best?.title ?? null, date: null, text: undefined,
            sample: best ? best.text.replace(/\s+/g, " ").slice(0, 400) : null });
          continue;
        }
        siteNote = `; linked from ${subj.host} but the page's existence is not proven (${existence.reason})`;
      }
    }
    const reason = v ? (v.b === "links_to_site" ? `the page links to ${subj.host}` : v.b === "name_and_location" ? "the page shows the same name and location" : "the customer confirmed this page")
      : !best ? `could not read the profile (${tried.map((t) => `${t.via}: ${t.result}`).join(", ") || "no source on"})${fromSite ? siteNote || "; the subject's own site links to it, but the rule needs the profile itself to match" : ""}`
      : `no identity match on the page as read (no link to ${subj.host ?? "the subject's site"}, no name plus location)${fromSite ? siteNote || "; the subject's own site links to it, but the rule needs the profile itself to match" : ""}`;
    hits.push({ platform: c.platform, url: root, handle: c.handle, found_via: [...c.via], read_via: best?.via ?? null, tried, basis: v?.b ?? null, existence, verdict: v ? "matched" : best ? "rejected" : "unread", reason,
      passage: v ? matchPassage(v.p.text, subj, v.b) : null, followers: v ? followersOf(v.p.text) : null, title: best?.title ?? null, date: best?.date ?? null, text: v ? v.p.text : undefined,
      sample: best ? best.text.replace(/\s+/g, " ").slice(0, 400) : null });
  }
  } finally { await cf?.close(); }
  if (siteRejects.size) notes.push(`own-site links ignored: ${[...siteRejects].slice(0, 8).map(([l, why]) => `${l} (${why})`).join("; ")}`);
  return { subject: subj.name ?? null, host: subj.host ?? null, sources: on, own_site_link: { on: ownSiteOn, why: ownSiteOn ? "on" : "flag PROFILES_OWN_SITE_LINK_ENABLED off" }, candidates: list.length, hits, exa_calls: exaCalls, browser_reads: browserReads, notes };
}

/** Own site for the identity rule: the subject's host, else a personal domain among the pages the customer confirmed. */
export function ownHost(host: string | null | undefined, anchors: string[] = []) {
  if (host) return host.replace(/^www\./, "");
  for (const a of anchors) { const h = hostOf(a); if (h && !profileRoot(a) && !/(linkedin|github|wikipedia|wikidata|medium|substack|behance|dribbble|soundcloud|bandcamp|spotify|apple|google)\./.test(h)) return h; }
  return null;
}

/** Saves each matched profile as presence evidence (and its stated follower figure as a dated metric). Skips ones already saved. */
export async function recordSocial(db: import("../../lib/db").Db, r: SocialReport, ctx: { scanId: string; subjectId: string | null; deskJobId: string | null; foundBy: string; today: string }) {
  const { canonicalize } = await import("../sources");
  const saved: { platform: string; url: string; evidence_id: string; metric_id: string | null; basis: string }[] = [];
  for (const h of r.hits) {
    if (h.verdict !== "matched" || !h.passage || !h.basis) continue;
    const c = canonicalize(h.url);
    const [src] = await db.insert<{ id: string }>("sources", { url: h.url, canonical_url: c.canonical, family_key: c.family, domain: c.domain, title: h.title, published_at: null, origin_class: "profile" }, { upsertOn: "url" });
    const have = await db.select<{ id: string }>("evidence_items", `scan_id=eq.${ctx.scanId}&source_id=eq.${src.id}&section=eq.presence&select=id&limit=1`);
    if (have.length) { saved.push({ platform: h.platform, url: h.url, evidence_id: have[0].id, metric_id: null, basis: `${h.basis} (already saved)` }); continue; }
    const base = { scan_id: ctx.scanId, subject_id: ctx.subjectId, desk_job_id: ctx.deskJobId, source_id: src.id, kind: "fact", origin: "source", entity_match: "matched", verification: "supported", retrieved_via: "agent", found_by: ctx.foundBy, identity_basis: h.basis };
    const own = h.basis === "own_site_link";
    const [ev] = await db.insert<{ id: string }>("evidence_items", { ...base, claim: `${h.platform} profile ${h.handle}${own ? ` (${OWN_SITE_LINK_LABEL})` : ""}`.slice(0, 300), supporting_passage: h.passage.slice(0, 2000), published_at: null, section: "presence" });
    let metric: string | null = null;
    // Own-site-link evidence proves identity only: no follower figure, nothing the page did not show.
    if (h.followers && !own) { const asOf = (h.date && !Number.isNaN(Date.parse(h.date)) ? h.date : ctx.today).slice(0, 10);
      const [m] = await db.insert<{ id: string }>("evidence_items", { ...base, claim: `${h.followers.n.toLocaleString("en-US")} ${h.followers.label} on ${h.platform}, as of ${asOf}`, supporting_passage: h.followers.text, published_at: new Date(asOf).toISOString(), section: "metric" }); metric = m.id; }
    saved.push({ platform: h.platform, url: h.url, evidence_id: ev.id, metric_id: metric, basis: h.basis });
  }
  return saved;
}
/** One line per platform for the agent and the ops report. */
export function socialLines(r: SocialReport) {
  const by = new Map<string, SocialHit[]>(); for (const h of r.hits) by.set(h.platform, [...(by.get(h.platform) ?? []), h]);
  return SOCIAL_PLATFORMS.map((p) => { const hs = by.get(p) ?? []; if (!hs.length) return `${p}: no candidate found`;
    return `${p}: ${hs.map((h) => `${h.verdict.toUpperCase()}${h.label ? ` [${h.label}]` : ""} ${h.url} (found via ${h.found_via.join("+")}; read via ${h.read_via ?? "none"}; ${h.reason}${h.followers ? `; ${h.followers.text}` : ""})`).join(" | ")}`; }).join("\n");
}
