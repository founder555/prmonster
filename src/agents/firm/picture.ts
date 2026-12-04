import type { Db } from "../../lib/db";
import type { Env } from "../../env";
import type { Exa } from "../../lib/exa";
import type { Llm } from "../../lib/llm";
import { frameArea, judgeHero, probeImage } from "../../lib/heroimg";
import { identityMatch, isSocialUrl, platformOf, siteHeroCandidates, type SubjectRef } from "./profiles";

/**
 * Picture desk domain logic: find an image that truly belongs to the subject. Proven sources only, keyless first:
 * the subject's own site (Microlink + Exa image links), Wikidata P18 with its Wikimedia Commons licence, MusicBrainz
 * (url relations) + Cover Art Archive + Deezer, TheSportsDB, Open Library, and social avatars found through Exa but only
 * when the profile matches (links to the site, same name plus location, or the customer confirmed it). Discogs and
 * Spotify need a key and stay behind flags. Every image is size-checked (heroimg.ts) and then classified by a vision
 * model through StaRouter. Ranking is confidence x frame fit x licence; a person's image is shown only when confirmed.
 */
export type PicSource = "own_site" | "wikidata" | "musicbrainz" | "deezer" | "discogs" | "spotify" | "thesportsdb" | "openlibrary" | "social";
export const PIC_SOURCES: PicSource[] = ["own_site", "wikidata", "musicbrainz", "deezer", "discogs", "spotify", "thesportsdb", "openlibrary", "social"];
export type SubjectType = "visual_artist" | "musician" | "athlete" | "author" | "speaker_or_expert" | "person" | "business";
export const VISION_CLASSES = ["person_photo", "artwork_or_work", "product_or_ui", "logo_or_icon", "placeholder", "unrelated"] as const;

export interface PicCand {
  url: string; source_url: string | null; source_api: string; kind: string; match_basis: string; match_evidence: string; confidence: number;
  licence?: string | null; licence_url?: string | null; credit?: string | null; entity_label?: string | null; width?: number | null; height?: number | null;
}
/** runKey makes Exa operation keys unique per picture-desk run (a re-run must not collide with the first run's keys). */
export interface PicSubject extends SubjectRef { type: SubjectType; context: string; scanId: string; runKey?: string }

const UA = { "user-agent": "PRmonster/1.0 (picture desk; founder@stauniverse.tech)", accept: "application/json" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const low = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const strip = (h: unknown) => String(h ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** GET JSON with backoff on 429/503 (MusicBrainz asks for 1 request a second; Microlink's free tier answers 429 when busy). */
export async function getJsonBackoff(url: string, opts: { headers?: Record<string, string>; ms?: number; tries?: number } = {}): Promise<any> {
  const tries = opts.tries ?? 3;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...(opts.headers ?? {}) }, signal: AbortSignal.timeout(opts.ms ?? 12_000) });
      if (r.status === 429 || r.status === 503) { if (i < tries - 1) { await sleep(1200 * 2 ** i); continue; } return { error: `HTTP ${r.status}`, status: r.status }; }
      if (!r.ok) return { error: `HTTP ${r.status}`, status: r.status };
      return await r.json();
    } catch (e) { if (i === tries - 1) return { error: String(e).slice(0, 80) }; await sleep(800 * 2 ** i); }
  }
  return { error: "unreachable" };
}

/** Which distinguishing words of a catalogue entry (team, nationality, genre, a book) also appear in what we know of the subject. */
function contextHits(subj: PicSubject, facts: (string | null | undefined)[]) {
  const ctx = low(subj.context); return facts.map((f) => low(f)).filter((f) => f.length >= 4 && ctx.includes(f));
}
const sameName = (a: string, b: string) => { const x = low(a), y = low(b); return !!x && !!y && (x === y || x.replace(/[^a-z0-9]/g, "") === y.replace(/[^a-z0-9]/g, "")); };

// ---------- sources ----------

/** Own site: the lead image, gallery and about-page images (size-checked), plus the screenshot for businesses. */
async function ownSite(db: Db, env: Env, exa: Exa | null, subj: PicSubject): Promise<{ cands: PicCand[]; note: string; kept?: number }> {
  if (!subj.host) return { cands: [], note: "own_site: no site" };
  const exaImages = async (u: string) => {
    if (!exa) return [] as string[];
    const [r] = await exa.contents(`${subj.scanId}:${subj.runKey ?? "r"}:pic-site:${u.slice(0, 80)}`, [u], { imageLinks: 12, links: 40 } as any);
    const imgs = [r?.image, ...(r?.extras?.imageLinks ?? [])].filter(Boolean) as string[];
    if (subj.type !== "business") {
      // People and artists keep their photos and works on about, bio, gallery or portfolio pages: read two of them.
      const links = ((r?.extras as any)?.links ?? []) as string[]; const host = subj.host!;
      const sub = [...new Set(links.filter((l) => hostOf(l) === host && /\/(about|bio|biography|gallery|galleries|portfolio|work|works|artwork|paintings|press|media|photos|epk|team|founder)(\/|$|-)/i.test(new URL(l).pathname)))].slice(0, 2);
      if (sub.length) { const more = await exa.contents(`${subj.scanId}:${subj.runKey ?? "r"}:pic-sub`, sub, { imageLinks: 8 }).catch(() => []); for (const m of more) imgs.push(...[m?.image, ...(m?.extras?.imageLinks ?? [])].filter(Boolean) as string[]); }
    }
    return imgs;
  };
  const r = await siteHeroCandidates(db, env, subj.scanId, `https://${subj.host}`, exaImages, { keep: subj.type === "business" ? 1 : 4, screenshot: subj.type === "business" });
  return { cands: [], kept: r.candidates.length, note: `own_site: ${r.candidates.length} kept of ${r.images_checked} images (${r.images_refused} refused)${r.screenshot_error ? `; screenshot: ${r.screenshot_error}` : ""}` };
}

/** Commons licence and credit for a file name (extmetadata), with a 1200 px rendition. */
async function commonsFile(file: string): Promise<Partial<PicCand> & { url: string } | null> {
  const d = await getJsonBackoff(`https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(`File:${file}`)}&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1200&format=json&origin=*`);
  const page: any = Object.values(d?.query?.pages ?? {})[0]; const ii = page?.imageinfo?.[0]; if (!ii) return null;
  const m = ii.extmetadata ?? {};
  const w = Number(ii.thumbwidth ?? ii.width) || null; const h = Number(ii.thumbheight ?? ii.height) || null;
  return { url: String(ii.thumburl ?? ii.url).replace(/\?utm_.*$/, ""), width: w, height: h, licence: strip(m.LicenseShortName?.value) || null, licence_url: strip(m.LicenseUrl?.value) || null,
    credit: strip(m.Artist?.value).slice(0, 160) || null, source_url: ii.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}` };
}

const OCCUPATIONS: Record<SubjectType, string[]> = {
  athlete: ["Q937857", "Q2066131", "Q11513337", "Q13141064", "Q10833314", "Q3665646", "Q11774891", "Q19204627", "Q14089670"],
  musician: ["Q639669", "Q177220", "Q36834", "Q488205", "Q753110", "Q855091", "Q130857", "Q2252262", "Q183945", "Q2643890", "Q215380", "Q5741069"],
  visual_artist: ["Q483501", "Q1028181", "Q1281618", "Q33231", "Q1925963", "Q15296811", "Q7541856", "Q3391743", "Q644687", "Q10862983"],
  author: ["Q36180", "Q6625963", "Q482980", "Q49757", "Q4853732", "Q1930187", "Q11774202"],
  speaker_or_expert: [], person: [], business: [],
};
/** Wikidata P18 (with Commons licence). A match needs the official website (P856) to be the subject's site, or the same name plus a fitting occupation or context. */
async function wikidata(subj: PicSubject, name: string, qids: string[] = []): Promise<{ cands: PicCand[]; note: string }> {
  const ids = [...qids];
  if (!ids.length) { const s = await getJsonBackoff(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&limit=6&type=item&format=json&origin=*`); for (const h of s?.search ?? []) ids.push(h.id); }
  if (!ids.length) return { cands: [], note: "wikidata: no entity" };
  const e = await getJsonBackoff(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.slice(0, 6).join("|")}&props=labels|descriptions|claims|sitelinks&languages=en&format=json&origin=*`);
  const out: PicCand[] = []; const seen: string[] = [];
  for (const id of ids.slice(0, 6)) {
    const ent = e?.entities?.[id]; if (!ent) continue;
    const label = ent.labels?.en?.value ?? id; const desc = ent.descriptions?.en?.value ?? "";
    const sites = (ent.claims?.P856 ?? []).map((c: any) => hostOf(String(c.mainsnak?.datavalue?.value ?? "")));
    const occ = (ent.claims?.P106 ?? []).map((c: any) => c.mainsnak?.datavalue?.value?.id).filter(Boolean) as string[];
    const human = (ent.claims?.P31 ?? []).some((c: any) => c.mainsnak?.datavalue?.value?.id === "Q5");
    const p18 = ent.claims?.P18?.[0]?.mainsnak?.datavalue?.value as string | undefined;
    seen.push(`${id} ${label} (${desc || "no description"})${p18 ? " has image" : ""}`);
    if (!p18) continue;
    let basis: string | null = null; let why = "";
    const wiki = ent.sitelinks?.enwiki?.title ? `en.wikipedia.org/wiki/${String(ent.sitelinks.enwiki.title).replace(/ /g, "_")}` : null;
    const anchorWikis = [subj.anchor, ...(subj.anchors ?? [])].filter(Boolean).map((a) => { try { const u = new URL(a!); return /(^|\.)wikipedia\.org$/.test(u.hostname) ? `en.wikipedia.org${decodeURIComponent(u.pathname)}`.toLowerCase() : null; } catch { return null; } }).filter(Boolean);
    if (wiki && anchorWikis.includes(wiki.toLowerCase())) { basis = "user_confirmed"; why = `Wikidata ${id} is the Wikipedia article the customer confirmed as them`; }
    else if (qids.includes(id)) { basis = "links_to_site"; why = `Wikidata ${id} is linked from a catalogue entry that links to ${subj.host}`; }
    else if (subj.host && sites.includes(subj.host)) { basis = "links_to_site"; why = `Wikidata ${id} lists ${subj.host} as the official website`; }
    else if (sameName(label, name)) {
      const fits = OCCUPATIONS[subj.type]?.some((q) => occ.includes(q)); const hits = contextHits(subj, [desc, ...desc.split(/[,(]/)]);
      if (subj.type === "business" ? !human : human && (fits || hits.length)) { basis = "name_and_context"; why = `Same name on Wikidata ${id}: ${desc || "no description"}${hits.length ? ` (matches: ${hits.slice(0, 3).join(", ")})` : ""}`; }
    }
    if (!basis) continue;
    const f = await commonsFile(p18); if (!f) continue;
    out.push({ url: f.url, source_url: `https://www.wikidata.org/wiki/${id}`, source_api: "wikidata_commons", kind: human ? "portrait" : "work", match_basis: basis, match_evidence: why,
      confidence: basis === "links_to_site" || basis === "user_confirmed" ? 0.85 : 0.55, licence: f.licence ?? null, licence_url: f.licence_url ?? null, credit: f.credit ?? null, entity_label: `${label}${desc ? `, ${desc}` : ""}`, width: f.width, height: f.height });
  }
  return { cands: out, note: `wikidata: ${seen.slice(0, 6).join("; ") || "nothing"}` };
}

/** MusicBrainz artist (url relations decide the match), Cover Art Archive front covers, and the linked Deezer/Wikidata/Discogs entries. */
async function musicbrainz(subj: PicSubject, name: string): Promise<{ cands: PicCand[]; note: string; links: { deezer?: string; wikidata?: string; discogs?: string; spotify?: string } }> {
  const s = await getJsonBackoff(`https://musicbrainz.org/ws/2/artist?query=${encodeURIComponent(`artist:"${name}"`)}&fmt=json&limit=4`, { tries: 4 });
  if (s?.error) return { cands: [], note: `musicbrainz: ${s.error}`, links: {} };
  const out: PicCand[] = []; const notes: string[] = []; let links: any = {};
  for (const a of (s.artists ?? []).filter((x: any) => sameName(x.name, name) || (x.aliases ?? []).some((al: any) => sameName(al.name, name))).slice(0, 3)) {
    await sleep(1100);
    const d = await getJsonBackoff(`https://musicbrainz.org/ws/2/artist/${a.id}?inc=url-rels+release-groups&fmt=json`, { tries: 4 }); if (d?.error) continue;
    const rels: string[] = (d.relations ?? []).map((r: any) => String(r.url?.resource ?? "")).filter(Boolean);
    const linked = !!subj.host && rels.some((u) => hostOf(u) === subj.host);
    const hits = contextHits(subj, [d.area?.name, d.country, d.disambiguation, ...(d.tags ?? []).map((t: any) => t.name)]);
    const basis = linked ? "links_to_site" : hits.length ? "name_and_context" : "pending_user";
    const label = `${d.name}${d.disambiguation ? ` (${d.disambiguation})` : ""}${d.area?.name ? `, ${d.area.name}` : ""}`;
    notes.push(`${label}: ${linked ? `links to ${subj.host}` : hits.length ? `context ${hits.join(", ")}` : "name only"}`);
    if (linked) links = {
      deezer: rels.find((u) => /deezer\.com\/(?:[a-z]{2}\/)?artist\/\d+/.test(u)), wikidata: rels.find((u) => /wikidata\.org\/wiki\/Q\d+/.test(u)),
      discogs: rels.find((u) => /discogs\.com\/artist\//.test(u)), spotify: rels.find((u) => /open\.spotify\.com\/artist\//.test(u)) };
    const rgs = (d["release-groups"] ?? []).filter((g: any) => ["Album", "EP", "Single"].includes(g["primary-type"])).sort((x: any, y: any) => String(y["first-release-date"] ?? "").localeCompare(String(x["first-release-date"] ?? ""))).slice(0, 2);
    for (const g of rgs) {
      const c = await getJsonBackoff(`https://coverartarchive.org/release-group/${g.id}`, { tries: 2 }); const img = (c?.images ?? []).find((i: any) => i.front) ?? c?.images?.[0]; if (!img) continue;
      out.push({ url: String(img.thumbnails?.["1200"] ?? img.thumbnails?.large ?? img.image).replace(/^http:/, "https:"), source_url: `https://musicbrainz.org/release-group/${g.id}`, source_api: "musicbrainz_caa",
        kind: "cover_art", match_basis: basis, match_evidence: `Cover of "${g.title}" by ${label} on MusicBrainz${linked ? `, whose artist page links to ${subj.host}` : ""}`, confidence: linked ? 0.85 : 0.45,
        licence: "Cover art: rights stay with the artist or label", licence_url: "https://musicbrainz.org/doc/Cover_Art_Archive", credit: `${d.name}, "${g.title}"`, entity_label: label });
    }
  }
  return { cands: out, note: `musicbrainz: ${notes.join("; ") || "no same-name artist"}`, links };
}

async function deezer(subj: PicSubject, name: string, linkedUrl?: string): Promise<{ cands: PicCand[]; note: string }> {
  const out: PicCand[] = [];
  const id = linkedUrl?.match(/artist\/(\d+)/)?.[1];
  const list: any[] = id ? [await getJsonBackoff(`https://api.deezer.com/artist/${id}`)] : ((await getJsonBackoff(`https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=5`))?.data ?? []);
  for (const a of list.filter((x) => x && !x.error && (id || sameName(x.name, name))).slice(0, 3)) {
    if (!a.picture_xl || /\/images\/artist\/\//.test(a.picture_xl)) continue; // Deezer's empty default
    out.push({ url: a.picture_xl, source_url: a.link ?? `https://www.deezer.com/artist/${a.id}`, source_api: "deezer", kind: "profile_image", match_basis: id ? "links_to_site" : "pending_user",
      match_evidence: id ? `Deezer artist ${a.id}, linked from the MusicBrainz entry that links to ${subj.host}` : `Same name on Deezer (${a.nb_fan ?? "?"} fans)`, confidence: id ? 0.8 : 0.35,
      licence: "Artist image as published on Deezer", licence_url: null, credit: `${a.name} on Deezer`, entity_label: `${a.name} on Deezer, ${a.nb_fan ?? 0} fans, ${a.nb_album ?? 0} albums`, width: 1000, height: 1000 });
  }
  return { cands: out, note: `deezer: ${out.length} artist image${out.length === 1 ? "" : "s"}${id ? " (linked)" : ""}` };
}

/** Discogs and Spotify need registered keys: flagged off unless both key and flag are set. */
async function discogs(env: Env, subj: PicSubject, name: string, linkedUrl?: string): Promise<{ cands: PicCand[]; note: string }> {
  const e = env as any; if (!(e.DISCOGS_TOKEN && e.PICTURE_DISCOGS_ENABLED === "true")) return { cands: [], note: "discogs: off (needs DISCOGS_TOKEN and PICTURE_DISCOGS_ENABLED=true; image URLs require an authenticated call)" };
  const id = linkedUrl?.match(/artist\/(\d+)/)?.[1]; const auth = { authorization: `Discogs token=${e.DISCOGS_TOKEN}` };
  const a = id ? await getJsonBackoff(`https://api.discogs.com/artists/${id}`, { headers: auth }) : ((await getJsonBackoff(`https://api.discogs.com/database/search?type=artist&q=${encodeURIComponent(name)}&per_page=3`, { headers: auth }))?.results ?? [])[0];
  const img = a?.images?.find((i: any) => i.type === "primary") ?? a?.images?.[0]; const url = img?.uri ?? a?.cover_image; if (!url) return { cands: [], note: "discogs: no image" };
  return { cands: [{ url, source_url: a.uri ?? a.resource_url ?? "https://www.discogs.com", source_api: "discogs", kind: "profile_image", match_basis: id ? "links_to_site" : "pending_user", match_evidence: id ? "Discogs artist linked from MusicBrainz" : "Same name on Discogs",
    confidence: id ? 0.8 : 0.35, licence: "Image as published on Discogs", credit: `${a.name ?? a.title} on Discogs`, entity_label: `${a.name ?? a.title} on Discogs`, width: img?.width ?? null, height: img?.height ?? null }], note: "discogs: 1 image" };
}
async function spotify(env: Env, subj: PicSubject, linkedUrl?: string): Promise<{ cands: PicCand[]; note: string }> {
  const e = env as any; if (!(e.SPOTIFY_CLIENT_ID && e.SPOTIFY_CLIENT_SECRET && e.PROFILES_SPOTIFY_ENABLED === "true")) return { cands: [], note: "spotify: off (needs SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and PROFILES_SPOTIFY_ENABLED=true)" };
  const id = linkedUrl?.match(/artist\/([A-Za-z0-9]+)/)?.[1]; if (!id) return { cands: [], note: "spotify: only used for an artist linked from MusicBrainz" };
  const t = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", authorization: `Basic ${btoa(`${e.SPOTIFY_CLIENT_ID}:${e.SPOTIFY_CLIENT_SECRET}`)}` }, body: "grant_type=client_credentials" }).then((r) => r.json() as any).catch(() => null);
  if (!t?.access_token) return { cands: [], note: "spotify: token failed" };
  const a = await getJsonBackoff(`https://api.spotify.com/v1/artists/${id}`, { headers: { authorization: `Bearer ${t.access_token}` } }); const img = a?.images?.[0]; if (!img) return { cands: [], note: "spotify: no image" };
  return { cands: [{ url: img.url, source_url: a.external_urls?.spotify ?? linkedUrl!, source_api: "spotify", kind: "profile_image", match_basis: "links_to_site", match_evidence: "Spotify artist linked from MusicBrainz", confidence: 0.8,
    licence: "Artist image as published on Spotify", credit: `${a.name} on Spotify`, entity_label: `${a.name} on Spotify`, width: img.width, height: img.height }], note: "spotify: 1 image" };
}

/** TheSportsDB (free public key "123"): player thumb and cutout. A match needs the same name plus team, nationality or position in what we know. */
async function thesportsdb(subj: PicSubject, name: string): Promise<{ cands: PicCand[]; note: string }> {
  const d = await getJsonBackoff(`https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${encodeURIComponent(name.replace(/ /g, "_"))}`);
  const players = (d?.player ?? []).filter((p: any) => sameName(p.strPlayer, name)).slice(0, 4); const out: PicCand[] = []; const notes: string[] = [];
  for (const p of players) {
    const site = hostOf(String(p.strWebsite ?? "").startsWith("http") ? p.strWebsite : `https://${p.strWebsite ?? ""}`);
    const linked = !!subj.host && !!site && site === subj.host;
    const hits = contextHits(subj, [p.strTeam, p.strNationality, p.strPosition, p.strBirthLocation]);
    const basis = linked ? "links_to_site" : hits.length ? "name_and_context" : "pending_user";
    const label = `${p.strPlayer}, ${p.strPosition ?? p.strSport} at ${p.strTeam ?? "?"} (${p.strNationality ?? "?"}, born ${p.dateBorn ?? "?"})`;
    notes.push(`${label}: ${linked ? "links to site" : hits.length ? `context ${hits.join(", ")}` : "name only"}`);
    for (const [u, kind] of [[p.strThumb, "portrait"], [p.strFanart1, "portrait"], [p.strCutout, "portrait"]] as [string | null, string][]) {
      if (!u) continue;
      out.push({ url: u, source_url: `https://www.thesportsdb.com/player/${p.idPlayer}`, source_api: "thesportsdb", kind, match_basis: basis, match_evidence: `TheSportsDB player ${label}`, confidence: linked ? 0.8 : hits.length ? 0.55 : 0.35,
        licence: "TheSportsDB community image", licence_url: "https://www.thesportsdb.com/docs_api_data", credit: `${p.strPlayer} on TheSportsDB`, entity_label: label });
      if (out.length >= 6) break;
    }
  }
  return { cands: out, note: `thesportsdb: ${notes.join("; ") || (d?.error ? `unavailable (${d.error})` : `no same-name player among ${(d?.player ?? []).length} results`)}` };
}

/** Open Library: the author photo, then book covers. A match needs the same name plus a book or subject we already know. */
async function openlibrary(subj: PicSubject, name: string): Promise<{ cands: PicCand[]; note: string }> {
  const d = await getJsonBackoff(`https://openlibrary.org/search/authors.json?q=${encodeURIComponent(name)}&limit=4`);
  const out: PicCand[] = []; const notes: string[] = [];
  for (const a of (d?.docs ?? []).filter((x: any) => sameName(x.name, name)).slice(0, 2)) {
    const hits = contextHits(subj, [a.top_work, ...(a.top_subjects ?? []).slice(0, 5)]);
    const basis = hits.length ? "name_and_context" : "pending_user"; const label = `${a.name}, author of ${a.top_work ?? "?"} (${a.work_count ?? 0} works)`;
    notes.push(`${label}: ${hits.length ? `context ${hits.join(", ")}` : "name only"}`);
    const photo = `https://covers.openlibrary.org/a/olid/${a.key}-L.jpg?default=false`;
    out.push({ url: photo, source_url: `https://openlibrary.org/authors/${a.key}`, source_api: "openlibrary", kind: "portrait", match_basis: basis, match_evidence: `Open Library author ${label}`, confidence: hits.length ? 0.55 : 0.35,
      licence: "Open Library author photo", licence_url: "https://openlibrary.org/dev/docs/api/covers", credit: `${a.name} on Open Library`, entity_label: label });
    const w = await getJsonBackoff(`https://openlibrary.org/search.json?author=${encodeURIComponent(a.key)}&limit=3&fields=title,cover_i,key`);
    for (const b of (w?.docs ?? []).filter((x: any) => x.cover_i).slice(0, 2))
      out.push({ url: `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`, source_url: `https://openlibrary.org${b.key}`, source_api: "openlibrary", kind: "work", match_basis: basis, match_evidence: `Cover of "${b.title}" by ${a.name} on Open Library`,
        confidence: hits.length ? 0.5 : 0.3, licence: "Book cover: rights stay with the publisher", licence_url: "https://openlibrary.org/dev/docs/api/covers", credit: `"${b.title}" by ${a.name}`, entity_label: label });
  }
  return { cands: out, note: `openlibrary: ${notes.join("; ") || "no same-name author"}` };
}

const SOCIAL_DOMAINS = ["instagram.com", "facebook.com", "x.com", "twitter.com", "linkedin.com", "youtube.com", "tiktok.com"];
/** Social avatars through Exa: kept only when the profile page matches (links to the site, same name plus location, or confirmed). */
async function social(exa: Exa | null, subj: PicSubject, name: string): Promise<{ cands: PicCand[]; note: string }> {
  if (!exa) return { cands: [], note: "social: research provider not connected" };
  const res = await exa.search(`${subj.scanId}:${subj.runKey ?? "r"}:pic-social:${low(name).slice(0, 40)}`, { query: `${name}${subj.host ? ` ${subj.host}` : ""}`, numResults: 8, type: "auto", text: true, includeDomains: SOCIAL_DOMAINS });
  const out: PicCand[] = []; const notes: string[] = [];
  for (const r of res) {
    if (!r.url || !isSocialUrl(r.url)) continue;
    const basis = identityMatch(r.url, `${r.title ?? ""}\n${r.text ?? ""}`, subj); const plat = platformOf(r.url) ?? hostOf(r.url);
    notes.push(`${plat} ${r.url}: ${basis ?? "no match"}`);
    if (!basis || !r.image) continue;
    out.push({ url: r.image, source_url: r.url, source_api: `exa_${plat}`, kind: "profile_image", match_basis: basis, match_evidence: `${plat} profile ${basis === "links_to_site" ? `links to ${subj.host}` : basis === "name_and_location" ? "shows the same name and location" : "confirmed"}`,
      confidence: basis === "links_to_site" || basis === "user_confirmed" ? 0.75 : 0.5, licence: `Profile image as published on ${plat}`, credit: `${name} on ${plat}`, entity_label: `${r.title ?? name} (${plat})` });
  }
  return { cands: out, note: `social: ${notes.slice(0, 6).join("; ") || "no profiles"}` };
}

/** Runs the chosen sources and stores every candidate (unchecked) on hero_candidates. */
export async function findImages(db: Db, env: Env, exa: Exa | null, subj: PicSubject, sources: PicSource[], name: string) {
  const want = new Set(sources.filter((s) => PIC_SOURCES.includes(s)));
  const notes: string[] = []; const cands: PicCand[] = [];
  let kept = 0;
  const run = async (s: PicSource, f: () => Promise<{ cands: PicCand[]; note: string; kept?: number }>) => { if (!want.has(s)) return; try { const r = await f(); cands.push(...r.cands); notes.push(r.note); kept += r.kept ?? 0; } catch (e) { notes.push(`${s}: error ${String(e).slice(0, 100)}`); } };
  await Promise.all([run("own_site", () => ownSite(db, env, exa, subj)), run("wikidata", () => wikidata(subj, name)), run("thesportsdb", () => thesportsdb(subj, name)),
    run("openlibrary", () => openlibrary(subj, name)), run("social", () => social(exa, subj, name))]);
  if (want.has("musicbrainz") || want.has("deezer") || want.has("discogs") || want.has("spotify")) {
    let links: any = {};
    if (want.has("musicbrainz")) { try { const m = await musicbrainz(subj, name); cands.push(...m.cands); notes.push(m.note); links = m.links; } catch (e) { notes.push(`musicbrainz: error ${String(e).slice(0, 100)}`); } }
    // The Wikidata entry MusicBrainz links to (from an artist that links to the site) inherits that match.
    const q = links.wikidata?.match(/Q\d+/)?.[0]; if (q) { const w = await wikidata(subj, name, [q]).catch(() => null); if (w) { cands.push(...w.cands); notes.push(`linked ${w.note}`); } }
    await Promise.all([run("deezer", () => deezer(subj, name, links.deezer)), run("discogs", () => discogs(env, subj, name, links.discogs)), run("spotify", () => spotify(env, subj, links.spotify))]);
  }
  // Same image found twice: keep the strongest match.
  const RANKB: Record<string, number> = { user_uploaded: 6, user_confirmed: 5, own_domain: 4, links_to_site: 3, name_and_location: 2, name_and_context: 1, pending_user: 0 };
  const byUrl = new Map<string, PicCand>(); for (const c of cands) { if (!/^https:\/\//.test(c.url)) continue; const o = byUrl.get(c.url); if (!o || (RANKB[c.match_basis] ?? 0) > (RANKB[o.match_basis] ?? 0)) byUrl.set(c.url, c); }
  const rows = [...byUrl.values()].slice(0, 24).map((c) => ({ scan_id: subj.scanId, url: c.url, source_url: c.source_url, kind: c.kind, match_basis: c.match_basis, match_evidence: c.match_evidence.slice(0, 400), confidence: c.confidence,
    found_by: "picture_desk", source_api: c.source_api, licence: c.licence ?? null, licence_url: c.licence_url ?? null, credit: c.credit ?? null, entity_label: c.entity_label?.slice(0, 200) ?? null, width: c.width ?? null, height: c.height ?? null }));
  if (rows.length) await db.insert("hero_candidates", rows, { upsertOn: "scan_id,url", ignoreDuplicates: true });
  return { stored: rows.length + kept, notes };
}

// ---------- checks ----------

export const VISION_SCHEMA = { type: "object", additionalProperties: false, required: ["images"], properties: { images: { type: "array", items: { type: "object", additionalProperties: false,
  required: ["index", "class", "fits_subject", "confidence", "frame_ok", "note"], properties: {
    index: { type: "integer" }, class: { type: "string", enum: [...VISION_CLASSES] }, fits_subject: { type: "boolean" }, confidence: { type: "number" },
    frame_ok: { type: "boolean" }, note: { type: "string" } } } } } } as const;

/** Fetches an image (max 3 MB) and returns it as a data URL for the vision model. */
export async function inlineImage(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; PRmonsterBot/1.0; +https://prmonster.samueladu1970.workers.dev)", accept: "image/avif,image/webp,image/jpeg,image/png,image/*" }, signal: AbortSignal.timeout(12_000) });
    if (!r.ok) return null; const ct = (r.headers.get("content-type") ?? "image/jpeg").split(";")[0]; if (!/^image\/(jpeg|png|webp|gif)$/.test(ct)) return null;
    const b = new Uint8Array(await r.arrayBuffer()); if (b.byteLength > 3 * 1024 * 1024) return null;
    let bin = ""; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return `data:${ct};base64,${btoa(bin)}`;
  } catch { return null; }
}
/** Size checks (heroimg.ts) then one vision call per batch of up to 6 images. Writes the verdicts on each row. */
export async function checkImages(db: Db, llm: Llm, subj: PicSubject, opts: { ids?: string[]; max?: number } = {}) {
  const q = opts.ids?.length ? `id=in.(${opts.ids.map((i) => `"${i}"`).join(",")})` : "checked_at=is.null";
  const rows = await db.select<any>("hero_candidates", `scan_id=eq.${subj.scanId}&${q}&kind=neq.site_screenshot&match_basis=neq.user_uploaded&select=id,url,kind,source_api,match_basis,confidence,width,height,entity_label,match_evidence&order=confidence.desc&limit=${opts.max ?? 12}`);
  const passed: any[] = []; const report: string[] = [];
  await Promise.all(rows.map(async (r) => {
    const f = r.width && r.height ? { url: r.url, width: r.width, height: r.height } : ((await probeImage(r.url, 8000)) ?? { url: r.url });
    let v = judgeHero(f);
    // Profile photos and portraits are often 200-600 px squares (LinkedIn serves 200 px): the size rule is for site images and logos. Let the vision check
    // decide whether a smaller square is a real photo of a person (it still must not be an icon or a logo by name or format).
    if (!v.ok && ["too_small", "square_icon"].includes(v.reason) && ["profile_image", "portrait"].includes(r.kind) && Math.min(f.width ?? 0, f.height ?? 0) >= 200) v = { ...v, ok: true, reason: "small_portrait" };
    if (!v.ok) { await db.update("hero_candidates", `id=eq.${r.id}`, { checked_at: new Date().toISOString(), rejected_reason: v.reason, width: f.width ?? null, height: f.height ?? null }); report.push(`${r.id.slice(0, 8)} refused: ${v.reason}`); return; }
    const fit = frameArea(f.width!, f.height!) / (f.width! * f.height!);
    passed.push({ ...r, width: f.width, height: f.height, frame_fit: Math.round(fit * 100) / 100 });
  }));
  for (let i = 0; i < passed.length; i += 6) {
    const batch = passed.slice(i, i + 6);
    let verdicts: any[] = [];
    try {
      const content: any[] = [{ type: "text", text: `Subject: ${subj.name} (${subj.type.replace(/_/g, " ")}). What we know: ${String(subj.context).slice(0, 600)}\nFor each image (in order, index from 0), say what it shows: person_photo (a photo of a real person), artwork_or_work (a painting, artwork, album or book cover, a photo of their work or performance venue), product_or_ui (a product, app screen or website), logo_or_icon (a logo, wordmark, icon or avatar graphic), placeholder (a default or blank image, a stock silhouette), or unrelated. fits_subject: could this image honestly represent THIS subject on their press brief (right kind of subject, e.g. a footballer in kit, a musician, an author, this artist's style of work)? You cannot know a face, so judge only kind and context, never identity. confidence 0-1. frame_ok: would a wide 40:21 crop keep the main subject (a face or the work) without cutting it badly? note: under 15 words.` }];
      // The model's gateway cannot fetch many hosts (Wikimedia, CDNs with bot rules), so images go inline as data URLs.
      const inl = await Promise.all(batch.map((b) => inlineImage(b.url)));
      batch.forEach((b, j) => { content.push({ type: "text", text: `Image ${j} (from ${b.source_api}, ${b.width}x${b.height})${inl[j] ? "" : " [could not be loaded]"}:` }); if (inl[j]) content.push({ type: "image_url", image_url: { url: inl[j]! } }); });
      const r = await llm.json<{ images: any[] }>({ alias: "vision", schemaName: "picture_check", schema: VISION_SCHEMA as any, maxTokens: 1600, timeoutMs: 60_000, messages: [{ role: "user", content }] });
      verdicts = r.data.images ?? [];
    } catch (e) { report.push(`vision failed: ${String(e).slice(0, 120)}`); }
    for (const [j, b] of batch.entries()) {
      const v = verdicts.find((x) => Number(x.index) === j);
      const patch: Record<string, unknown> = { checked_at: new Date().toISOString(), width: b.width, height: b.height, frame_fit: b.frame_fit };
      if (v) Object.assign(patch, { vision_class: VISION_CLASSES.includes(v.class) ? v.class : null, vision_fit: !!v.fits_subject, vision_confidence: Math.max(0, Math.min(1, Number(v.confidence) || 0)),
        vision_note: `${String(v.note ?? "").slice(0, 160)}${v.frame_ok === false ? " (tight in a wide frame)" : ""}`, ...(v.frame_ok === false ? { frame_fit: Math.min(b.frame_fit, 0.4) } : {}) });
      else patch.vision_note = "vision check unavailable";
      await db.update("hero_candidates", `id=eq.${b.id}`, patch);
      report.push(`${b.id} ${b.source_api} ${b.kind} ${b.width}x${b.height} basis ${b.match_basis}: ${v ? `${v.class}, fits ${v.fits_subject}, ${v.confidence}, ${v.note}` : "no vision verdict"}`);
    }
  }
  return { checked: rows.length, passed_size: passed.length, report };
}

// ---------- ranking ----------

const BASIS_W: Record<string, number> = { user_uploaded: 1, user_confirmed: 0.95, own_domain: 0.9, links_to_site: 0.85, name_and_location: 0.6, name_and_context: 0.55, pending_user: 0.3 };
/** Shown without asking: the customer's own choice, their own site, or a catalogue entry that links to their site. */
export const CONFIRMED = new Set(["user_uploaded", "user_confirmed", "own_domain", "links_to_site"]);
const PREF: Record<SubjectType, Record<string, number>> = {
  visual_artist: { artwork_or_work: 1, person_photo: 0.8 }, musician: { person_photo: 1, artwork_or_work: 0.85 }, athlete: { person_photo: 1, artwork_or_work: 0.5 },
  author: { person_photo: 1, artwork_or_work: 0.75 }, speaker_or_expert: { person_photo: 1, artwork_or_work: 0.6 }, person: { person_photo: 1, artwork_or_work: 0.8 },
  business: { product_or_ui: 1, artwork_or_work: 0.9, person_photo: 0.7 },
};
const BAD = new Set(["logo_or_icon", "placeholder", "unrelated"]);
const openLicence = (l?: string | null) => !!l && /(^|\b)(cc|public domain|pd|cc0)/i.test(l);
/** Confidence x frame fit x licence, after the vision verdict. Null when the image must not be used. */
export function pictureScore(c: any, type: SubjectType): number | null {
  if (c.rejected_reason) return null;
  if (c.vision_class && BAD.has(c.vision_class)) return null;
  if (c.vision_fit === false) return null;
  const basis = BASIS_W[c.match_basis] ?? 0.3; const v = c.vision_class ? (Number(c.vision_confidence) || 0.5) * (PREF[type]?.[c.vision_class] ?? 0.5) : 0.6;
  const frame = c.frame_fit != null ? 0.6 + 0.4 * Number(c.frame_fit) : 0.8; const res = c.width && c.height ? Math.min(1, Math.min(c.width, c.height) / 900) * 0.2 + 0.8 : 0.9;
  const lic = openLicence(c.licence) || c.match_basis === "own_domain" || c.match_basis === "user_uploaded" ? 1.05 : 1;
  return Math.round(basis * v * frame * res * lic * 1000) / 1000;
}

export function subjectTypeOf(profile: any, entityKind?: string | null): SubjectType {
  const seg: string[] = profile?.segments ?? []; const k = entityKind ?? profile?.entity_kind ?? "unknown"; const t = low([profile?.one_line, ...(profile?.topics ?? [])].join(" "));
  if (seg.includes("musician") || /\b(musician|singer|band|rapper|composer|dj|songwriter)\b/.test(t)) return "musician";
  if (/\b(footballer|football player|athlete|soccer|striker|midfielder|defender|goalkeeper|tennis player|sprinter|boxer|cricketer|basketball)\b/.test(t)) return "athlete";
  if (seg.includes("author_writer") || /\b(author|novelist|poet|writer)\b/.test(t)) return "author";
  if (seg.includes("artist_visual") || /\b(painter|artist|illustrator|sculptor|photographer|muralist)\b/.test(t)) return "visual_artist";
  if (["company", "organisation", "project"].includes(k)) return "business";
  if (seg.includes("professional_expert") || seg.includes("researcher_academic") || /\b(speaker|keynote|coach|consultant)\b/.test(t)) return "speaker_or_expert";
  return k === "person" || k === "artist" ? "person" : "business";
}
export const DEFAULT_SOURCES: Record<SubjectType, PicSource[]> = {
  visual_artist: ["own_site", "wikidata", "social"], musician: ["own_site", "musicbrainz", "deezer", "discogs", "spotify", "wikidata", "social"], athlete: ["own_site", "thesportsdb", "wikidata", "social"],
  author: ["own_site", "openlibrary", "wikidata", "social"], speaker_or_expert: ["own_site", "wikidata", "social"], person: ["own_site", "wikidata", "social"], business: ["own_site", "wikidata"],
};
