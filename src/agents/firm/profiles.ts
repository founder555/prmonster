import type { Db } from "../../lib/db";
import type { Env } from "../../env";
import { rankHeroes, type ImageFacts } from "../../lib/heroimg";
import { canonicalize } from "../sources";
import { CONFIRMED, pictureScore, subjectTypeOf, type SubjectType } from "./picture";

/**
 * Profiles desk domain logic. Proven sources only, no scrapers: Exa (search with categories and domain filters,
 * Contents) for what platforms expose publicly, plus official public APIs (Wikidata, GitHub REST, iTunes Search,
 * Wikipedia REST). Paid or keyed APIs (X, Crunchbase, Product Hunt, Spotify, Google Places) run only when their
 * key is configured. Login-walled pages are never fetched directly; bot protection is never bypassed.
 */
export const PLATFORMS: Record<string, string[]> = {
  facebook: ["facebook.com"], instagram: ["instagram.com"], x: ["x.com", "twitter.com"], linkedin: ["linkedin.com"], tiktok: ["tiktok.com"], youtube: ["youtube.com"],
  threads: ["threads.net"], crunchbase: ["crunchbase.com"], producthunt: ["producthunt.com"], github: ["github.com"], app_store: ["apps.apple.com"], google_play: ["play.google.com"],
  behance: ["behance.net"], dribbble: ["dribbble.com"], artstation: ["artstation.com"], bandcamp: ["bandcamp.com"], soundcloud: ["soundcloud.com"], spotify: ["open.spotify.com"],
  google_business: ["google.com/maps", "maps.google.com", "g.page"], wikipedia: ["wikipedia.org"], wikidata: ["wikidata.org"],
};
const SOCIAL_HOSTS = Object.values(PLATFORMS).flat().map((d) => d.split("/")[0]);
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
export const isSocialUrl = (u: string) => { const h = hostOf(u); return !!h && SOCIAL_HOSTS.some((d) => h === d || h.endsWith(`.${d}`)); };
export const platformOf = (u: string) => { const h = hostOf(u); for (const [p, ds] of Object.entries(PLATFORMS)) if (ds.some((d) => { const dh = d.split("/")[0]; return h === dh || h.endsWith(`.${dh}`); })) return p; return null; };

export interface SubjectRef { name?: string | null; host?: string | null; anchor?: string | null; anchors?: string[]; aliases?: string[]; profile?: { regions?: string[]; entity_kind?: string } ; locations?: string[] }
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ");
/**
 * Identity match for a profile page (Sam, 2026-11-25): same-domain link, same name plus location, or user-confirmed.
 * Checked literally against the text actually read; returns the basis or null (null means drop it). A page the customer picked
 * at the identity stop (any of them, 2026-11-26) is user_confirmed; the name check accepts the name variants they confirmed.
 */
export function identityMatch(url: string, pageText: string, subj: SubjectRef): "links_to_site" | "name_and_location" | "user_confirmed" | null {
  const t = norm(pageText ?? "");
  const canon = canonicalize(url).canonical;
  if ([subj.anchor, ...(subj.anchors ?? [])].some((a) => a && canonicalize(a).canonical === canon)) return "user_confirmed";
  const host = (subj.host ?? "").toLowerCase().replace(/^www\./, "");
  if (host && host.includes(".") && t.includes(host)) return "links_to_site";
  const names = [norm(String(subj.name ?? "")).trim(), ...(subj.aliases ?? []).map((n) => norm(String(n ?? "")).trim()).filter((n) => n.includes(" "))].filter((n) => n.length >= 3);
  const places = [...(subj.profile?.regions ?? []), ...(subj.locations ?? [])].map((x) => norm(String(x)).trim()).filter((x) => x && x !== "global" && x.length >= 3);
  if (names.some((n) => t.includes(n) || t.includes(n.replace(/-/g, " "))) && places.some((p) => t.includes(p))) return "name_and_location";
  return null;
}

const UA = { "user-agent": "PRmonster/1.0 (research; founder@stauniverse.tech)", accept: "application/json" };
async function getJson(url: string, headers: Record<string, string> = {}, ms = 12_000) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ms);
  try { const r = await fetch(url, { headers: { ...UA, ...headers }, signal: ctrl.signal }); if (!r.ok) return { error: `HTTP ${r.status}` } as any; return await r.json() as any; }
  catch (e) { return { error: String(e).slice(0, 80) } as any; } finally { clearTimeout(t); }
}
export interface ApiPage { url: string; title: string; text: string; image?: string | null }

/** Wikidata properties that matter for PR: official site, socials, followers (with dates), awards, image. */
const WD: Record<string, string> = { P856: "official website", P2002: "X username", P2003: "Instagram username", P2013: "Facebook ID", P4264: "LinkedIn company ID", P6634: "LinkedIn personal ID",
  P2397: "YouTube channel ID", P7085: "TikTok username", P2037: "GitHub username", P8687: "social media followers", P166: "award received", P18: "image", P154: "logo", P571: "inception",
  P17: "country", P159: "headquarters location", P106: "occupation", P2671: "Google Knowledge Graph ID", P3417: "Quora topic ID" };
async function wikidata(name: string): Promise<ApiPage[]> {
  const s = await getJson(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&limit=3&format=json`);
  const out: ApiPage[] = [];
  for (const hit of (s.search ?? []).slice(0, 2)) {
    const e = await getJson(`https://www.wikidata.org/wiki/Special:EntityData/${hit.id}.json`); const ent = e.entities?.[hit.id]; if (!ent) continue;
    const lines = [`${ent.labels?.en?.value ?? hit.label} (${hit.id}): ${ent.descriptions?.en?.value ?? ""}`];
    let image: string | null = null;
    for (const [p, label] of Object.entries(WD)) for (const c of (ent.claims?.[p] ?? []).slice(0, 6)) {
      const v = c.mainsnak?.datavalue?.value; if (v == null) continue;
      const val = typeof v === "string" ? v : v.amount ? String(Number(v.amount)) : v.id ? v.id : v.time ? String(v.time).slice(1, 11) : JSON.stringify(v);
      const when = c.qualifiers?.P585?.[0]?.datavalue?.value?.time; const via = c.qualifiers?.P6552?.[0]?.datavalue?.value ?? c.qualifiers?.P2002?.[0]?.datavalue?.value;
      lines.push(`${label}: ${val}${via ? ` (account ${via})` : ""}${when ? ` as of ${String(when).slice(1, 11)}` : ""}`);
      if ((p === "P18" || p === "P154") && !image && typeof v === "string") image = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(v)}?width=1200`;
    }
    const enwiki = ent.sitelinks?.enwiki?.title; if (enwiki) lines.push(`English Wikipedia: https://en.wikipedia.org/wiki/${encodeURIComponent(enwiki.replace(/ /g, "_"))}`);
    out.push({ url: `https://www.wikidata.org/wiki/${hit.id}`, title: `Wikidata ${hit.id}`, text: lines.join("\n"), image });
  }
  return out;
}
async function github(name: string, host: string | null): Promise<ApiPage[]> {
  const q = host ? `${host} in:blog` : `${name} in:name`;
  const s = await getJson(`https://api.github.com/search/users?q=${encodeURIComponent(q)}&per_page=3`, { accept: "application/vnd.github+json" });
  const out: ApiPage[] = [];
  for (const u of (s.items ?? []).slice(0, 3)) {
    const d = await getJson(`https://api.github.com/users/${u.login}`, { accept: "application/vnd.github+json" }); if (d.error) continue;
    out.push({ url: d.html_url, title: `GitHub ${d.login}`, image: d.avatar_url ?? null,
      text: `GitHub ${d.type} ${d.login}: ${d.name ?? ""}\nbio: ${d.bio ?? ""}\nblog: ${d.blog ?? ""}\nlocation: ${d.location ?? ""}\ncompany: ${d.company ?? ""}\nfollowers: ${d.followers} as of ${new Date().toISOString().slice(0, 10)}\npublic repos: ${d.public_repos}\ncreated: ${String(d.created_at).slice(0, 10)}` });
  }
  return out;
}
async function itunes(name: string, kind: string): Promise<ApiPage[]> {
  const entity = kind === "artist" ? "musicArtist" : "software";
  const s = await getJson(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=${entity}&limit=5`);
  return (s.results ?? []).slice(0, 5).map((r: any) => ({ url: r.trackViewUrl ?? r.artistLinkUrl ?? r.artistViewUrl, title: `App Store ${r.trackName ?? r.artistName}`, image: r.artworkUrl512 ?? r.artworkUrl100 ?? null,
    text: `${r.trackName ?? r.artistName} by ${r.sellerName ?? r.artistName ?? ""}\nseller website: ${r.sellerUrl ?? ""}\ngenre: ${r.primaryGenreName ?? ""}\nrating: ${r.averageUserRating ?? ""} from ${r.userRatingCount ?? 0} ratings as of ${new Date().toISOString().slice(0, 10)}\nreleased: ${String(r.releaseDate ?? "").slice(0, 10)}\nversion ${r.version ?? ""} updated ${String(r.currentVersionReleaseDate ?? "").slice(0, 10)}\n${String(r.description ?? "").slice(0, 600)}` }))
    .filter((p: ApiPage) => p.url);
}
async function wikipedia(name: string): Promise<ApiPage[]> {
  const d = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/ /g, "_"))}`);
  if (d.error || d.type === "disambiguation" || !d.extract) return [];
  return [{ url: d.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(name)}`, title: `Wikipedia ${d.title}`, text: `${d.title}: ${d.description ?? ""}\n${d.extract}`, image: d.originalimage?.source ?? d.thumbnail?.source ?? null }];
}
/** Keyed or paid sources: only when configured. Each returns a note when off, so the agent knows what it lacks. */
async function keyed(env: Env, name: string): Promise<{ pages: ApiPage[]; notes: string[] }> {
  const notes: string[] = []; const pages: ApiPage[] = [];
  const e = env as any;
  if (e.X_BEARER_TOKEN && e.PROFILES_X_ENABLED === "true") notes.push("X API configured (pay-per-use: $0.010 per user read); look up a handle with lookup_profiles {x_handle}.");
  else notes.push("X API off (paid: pay-per-use, $0.010 per user profile read; set X_BEARER_TOKEN and PROFILES_X_ENABLED=true). find_social covers x.com through Exa and the browsers instead.");
  if (e.CRUNCHBASE_API_KEY && e.PROFILES_CRUNCHBASE_ENABLED === "true") {
    const d = await getJson(`https://api.crunchbase.com/v4/data/autocompletes?query=${encodeURIComponent(name)}&collection_ids=organizations&limit=2`, { "X-cb-user-key": e.CRUNCHBASE_API_KEY });
    for (const x of d.entities ?? []) pages.push({ url: `https://www.crunchbase.com/organization/${x.identifier?.permalink}`, title: `Crunchbase ${x.identifier?.value}`, text: `${x.identifier?.value}: ${x.short_description ?? ""}` });
  } else notes.push("Crunchbase API off (sales-licensed only, no public price; free Basic keys discontinued). find_social covers crunchbase.com pages through Exa and the browsers.");
  if (e.PRODUCTHUNT_TOKEN && e.PROFILES_PRODUCTHUNT_ENABLED === "true") notes.push("Product Hunt API configured.");
  else notes.push("Product Hunt API off (official GraphQL API v2 takes a free developer token, not created; default terms are non-commercial). find_social covers producthunt.com pages through Exa and the browsers.");
  if (!(e.SPOTIFY_CLIENT_ID && e.PROFILES_SPOTIFY_ENABLED === "true")) notes.push("Spotify Web API off (needs a registered app). Use web_search include_domains open.spotify.com.");
  if (!(e.GOOGLE_PLACES_API_KEY && e.PROFILES_GOOGLE_PLACES_ENABLED === "true")) notes.push("Google Places API off (paid per request). Google Business profiles only via web_search.");
  return { pages, notes };
}
export async function lookupProfiles(env: Env, args: { name: string; host?: string | null; kind?: string }) {
  const name = String(args.name ?? "").slice(0, 120); if (!name) return { pages: [] as ApiPage[], notes: ["no name"] };
  const kind = args.kind ?? "company";
  const [wd, gh, it, wp, k] = await Promise.all([wikidata(name), github(name, args.host ?? null), itunes(name, kind === "artist" ? "artist" : "software"), wikipedia(name), keyed(env, name)]);
  return { pages: [...wd, ...wp, ...gh, ...it, ...k.pages], notes: k.notes };
}

/**
 * Own-site hero for any subject with a site. A Microlink screenshot (copied to our storage) for businesses, plus the
 * largest real content image on the site (Microlink's page image with its real size, then Exa's image links probed with
 * image-size). Favicons, logos, small squares and site-builder defaults are refused (judgeHero), so they are never stored.
 */
export async function siteHeroCandidates(db: Db, env: Env, scanId: string, siteUrl: string, exaImages?: (u: string) => Promise<string[]>, opts: { keep?: number; screenshot?: boolean } = {}) {
  const out: { url: string; kind: string; evidence: string; confidence: number; width?: number | null; height?: number | null }[] = []; const host = hostOf(siteUrl);
  const keep = Math.max(1, Math.min(6, opts.keep ?? 1));
  // Microlink's free tier answers 429 when busy: back off twice, then go on with Exa's image links alone.
  let ml: any = null;
  for (let i = 0; i < 3; i++) {
    ml = await getJson(`https://api.microlink.io/?url=${encodeURIComponent(siteUrl)}${opts.screenshot === false ? "" : "&screenshot=true&viewport.width=1440&viewport.height=900&viewport.deviceScaleFactor=1&screenshot.type=jpeg"}`, {}, 45_000);
    if (!(ml?.error === "HTTP 429" || ml?.code === "ERATE")) break;
    if (i < 2) await new Promise((r) => setTimeout(r, 2500 * 2 ** i));
  }
  if (ml?.error || ml?.status !== "success") console.error("microlink_failed", JSON.stringify(ml).slice(0, 300));
  const shot = opts.screenshot === false ? undefined : ml?.data?.screenshot?.url as string | undefined;
  if (shot) {
    const stored = await storeImage(env, `${scanId}/site-${Date.now()}.jpg`, shot).catch(() => null);
    out.push({ url: stored ?? shot, kind: "site_screenshot", evidence: `The top of the subject's own site ${host}`, confidence: 0.95 });
  }
  const pool: ImageFacts[] = [];
  const mi = ml?.data?.image; if (mi?.url) pool.push({ url: mi.url, width: mi.width ?? null, height: mi.height ?? null, type: mi.type ?? null });
  if (exaImages) { const links = await exaImages(siteUrl).catch(() => [] as string[]); for (const u of links ?? []) if (typeof u === "string") pool.push({ url: u.startsWith("//") ? `https:${u}` : u }); }
  const own = pool.filter((p) => { const h = hostOf(p.url); return /^https:/.test(p.url) && h && (h === host || h.endsWith(`.${host}`) || OWN_CDN.some((re) => re.test(h))); });
  const ranked = (await rankHeroes(own, 16, mi?.url ?? null)).slice(0, keep);
  if (ranked.length) await db.delete("hero_candidates", `scan_id=eq.${scanId}&kind=eq.site_image&chosen=is.false&url=not.in.(${ranked.map((b) => `"${b.url.replace(/"/g, "")}"`).join(",")})`).catch(() => null);
  const rejected = pool.length - ranked.length;
  for (const best of ranked) out.push({ url: best.url, kind: "site_image", evidence: `${best.url === mi?.url ? "The lead image" : "An image"} on the subject's own site ${host} (${best.width}x${best.height})`, confidence: 0.9, width: best.width, height: best.height });
  const rows = out.map((o) => ({ scan_id: scanId, url: o.url, source_url: siteUrl, kind: o.kind, match_basis: "own_domain", match_evidence: o.evidence, confidence: o.confidence, found_by: "profiles_desk",
    source_api: o.kind === "site_screenshot" ? "microlink_screenshot" : "own_site", licence: "The subject's own site", width: o.width ?? null, height: o.height ?? null }));
  if (rows.length) await db.insert("hero_candidates", rows, { upsertOn: "scan_id,url", ignoreDuplicates: true });
  return { candidates: out, images_checked: pool.length, images_refused: rejected, screenshot_error: shot || opts.screenshot === false ? null : String(ml?.error ?? ml?.message ?? ml?.code ?? "no screenshot").slice(0, 200) };
}
/** Image CDNs that site builders serve a site's own uploads from (the page itself is on the subject's domain). */
const OWN_CDN = [/(^|\.)images\.squarespace-cdn\.com$/, /(^|\.)static\.wixstatic\.com$/, /(^|\.)img1\.wsimg\.com$/, /(^|\.)cdn\.shopify\.com$/, /(^|\.)assets\.website-files\.com$/,
  /(^|\.)cdn\.prod\.website-files\.com$/, /(^|\.)i0\.wp\.com$/, /(^|\.)files\.wordpress\.com$/, /(^|\.)cdn\.myportfolio\.com$/, /(^|\.)format-com-cld-res\.cloudinary\.com$/,
  /(^|\.)pixpa\.com$/, /(^|\.)artstorefronts\.com$/, /(^|\.)framerusercontent\.com$/];
/** Copies an image into the public 'heroes' bucket so the brief never depends on a third party's temporary URL. */
export async function storeImage(env: Env, path: string, src: string | ArrayBuffer, contentType = "image/jpeg") {
  let body: ArrayBuffer;
  if (typeof src === "string") { const r = await fetch(src); if (!r.ok) throw new Error(`image_${r.status}`); contentType = r.headers.get("content-type") ?? contentType; body = await r.arrayBuffer(); } else body = src;
  if (body.byteLength > 5 * 1024 * 1024) throw new Error("image_too_large");
  const base = env.SUPABASE_URL.replace(/\/$/, ""); const k = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${base}/storage/v1/object/heroes/${path}`, { method: "POST", headers: { apikey: k, authorization: `Bearer ${k}`, "content-type": contentType, "x-upsert": "true" }, body });
  if (!r.ok) throw new Error(`storage_${r.status}:${(await r.text()).slice(0, 120)}`);
  return `${base}/storage/v1/object/public/heroes/${path}`;
}

/**
 * Ranked hero rule. Businesses with their own site: own-domain screenshot, then the own-site image (auto, the domain match
 * is certain). Everyone else: the image the customer picked or uploaded, else the best checked image whose match is
 * confirmed (their own site, a catalogue entry that links to their site, or a match they confirmed), ranked by the picture
 * desk's score (match confidence x vision verdict x frame fit x licence). Logos, icons, placeholders and images the vision
 * check says do not fit are never used. A same-name match that is not confirmed is only ever offered, never shown.
 */
const RANK: Record<string, number> = { uploaded: 0, work: 1, cover_art: 1, portrait: 2, profile_image: 2, site_image: 3, site_screenshot: 4, og_image: 5 };
export function heroDecision(entityKind: string, hasSite: boolean, cands: any[], profile?: any) {
  const type: SubjectType = profile ? subjectTypeOf(profile, entityKind) : (["company", "organisation", "project"].includes(entityKind) ? "business" : "person");
  const list = cands.map((c) => ({ id: c.id, url: c.url, source: c.source_url, source_api: c.source_api ?? null, kind: c.kind, match: c.match_basis, match_evidence: c.match_evidence, confidence: Number(c.confidence),
    chosen: c.chosen, identity_index: c.identity_index, licence: c.licence ?? null, licence_url: c.licence_url ?? null, credit: c.credit ?? null, depicts: c.vision_class ?? null, vision_fit: c.vision_fit ?? null,
    vision_note: c.vision_note ?? null, width: c.width ?? null, height: c.height ?? null, entity: c.entity_label ?? null, checked: !!c.checked_at, rejected: c.rejected_reason ?? null,
    score: c.checked_at ? pictureScore(c, type) : null }));
  const chosen = list.find((c) => c.chosen);
  // A band or an artist's studio can be classed as an organisation: what the subject IS (musician, artist, athlete...) decides.
  const business = (profile ? type === "business" : ["company", "organisation", "project"].includes(entityKind)) && hasSite;
  const usable = list.filter((c) => !c.rejected && !(c.checked && c.score == null));
  const ranked = [...usable].sort((a, b) => business ? (a.kind === "site_screenshot" ? -1 : b.kind === "site_screenshot" ? 1 : (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9))
    : (b.score ?? -1) - (a.score ?? -1) || (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9) || b.confidence - a.confidence);
  let hero: Record<string, unknown> = { url: null, source: null, kind: "neutral", confirmed_by: "none" };
  const set = (c: any, by: string) => { hero = { url: c.url, source: c.source, kind: c.kind, confirmed_by: by, source_api: c.source_api, licence: c.licence, licence_url: c.licence_url, credit: c.credit,
    depicts: c.depicts, confidence: c.score ?? c.confidence, match: c.match, match_evidence: c.match_evidence, width: c.width ?? null, height: c.height ?? null }; };
  if (chosen) set(chosen, "user");
  else if (business) { const own = ranked.find((c) => c.match === "own_domain" && ["site_screenshot", "site_image"].includes(c.kind)); if (own) set(own, "own_domain"); }
  else {
    const up = list.find((c) => c.match === "user_uploaded");
    // Checked images first (the vision verdict is in); unchecked legacy rows keep the old own-site rule.
    const conf = ranked.find((c) => c.checked && c.score != null && CONFIRMED.has(c.match) && c.match !== "user_uploaded")
      ?? ranked.find((c) => !c.checked && c.match === "user_confirmed") ?? ranked.find((c) => !c.checked && c.match === "own_domain" && c.kind === "site_image");
    if (up) set(up, "user"); else if (conf) set(conf, conf.match === "user_confirmed" ? "user_confirmed" : conf.match === "links_to_site" ? "linked_to_site" : "own_domain");
  }
  const offered = ranked.filter((c) => !CONFIRMED.has(c.match) && (c.score ?? 0) > 0);
  return { hero, candidates: ranked.slice(0, 8), needs_confirmation: !business && !chosen && hero.url == null && offered.length > 0, type };
}
