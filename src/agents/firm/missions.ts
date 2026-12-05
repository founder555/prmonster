import type { Exa, ExaResult } from "../../lib/exa";
import { inferredScope } from "../../lib/place-fit";
import { domainColumn, hostOf, normUrl, placeKey, siteKey } from "./placekey";
import { htmlText } from "./verify";
import { AUDIENCE_VERSION, audienceFor } from "./audience";

/**
 * Harvest missions (item 6, Sam 2026-11-26): grow every kind of place the bank was short of, for every kind of entity,
 * worldwide. Exa Search (proven, ~$5 per 1,000 searches) finds the places; Websets only where search cannot reach.
 * Ours: which missions, their quotas, the query variants and regions, and how a result becomes a candidate. A result
 * that is itself a list ("50 places to submit your music") is mined for the places it names (fetched, free).
 * Nothing counts until the Place Verifier passes it.
 */
export interface Mission { id: string; category: string; place_type: string | null; for_entities: string[]; quota: number; queries: string[]; regional?: boolean }

/** Regions rotated through regional missions (global coverage, never one country's). */
export const REGIONS = ["", "United States", "United Kingdom", "Canada", "Australia", "India", "Nigeria", "South Africa", "Kenya", "Germany", "France", "Spain", "Italy", "Netherlands", "Nordics",
  "Poland", "Brazil", "Mexico", "Argentina", "Japan", "South Korea", "Singapore", "Indonesia", "Philippines", "UAE", "Turkey", "Israel", "Egypt", "Ireland", "New Zealand", "Eastern Europe", "Latin America", "Southeast Asia", "Middle East", "Africa"];

export const MISSIONS: Mission[] = [
  { id: "podcast:guest", category: "podcast", place_type: "guest_podcast", for_entities: ["person", "company", "founder", "expert", "author", "creative"], quota: 1500, regional: true,
    queries: ["podcast be a guest on the show apply", "podcast guest application form", "pitch yourself as a guest on our podcast", "we are looking for podcast guests submit", "podcast interview request form guests"] },
  { id: "press_outlet:pitch", category: "press_outlet", place_type: "pitch_desk", for_entities: ["company", "founder", "person", "expert"], quota: 1200, regional: true,
    queries: ["send us a story tip news tips submit", "pitch a story to our editors startup news", "submit your startup news to our editors", "press releases send to newsroom submit news", "how to pitch our reporters submission guidelines"] },
  { id: "newsletter:submit", category: "newsletter", place_type: "link_submission", for_entities: ["company", "founder", "creator", "developer", "person"], quota: 800,
    queries: ["submit a link to our newsletter", "newsletter feature submission form startups", "suggest a link for the weekly newsletter", "get featured in our newsletter submit your product"] },
  { id: "contributed_article:guest", category: "contributed_article", place_type: "guest_post", for_entities: ["person", "expert", "founder", "company"], quota: 800,
    queries: ["write for us guest post guidelines", "contributor guidelines submit an article", "become a contributor pitch an op-ed", "guest author submission guidelines technology"] },
  { id: "award:entry", category: "award", place_type: "award", for_entities: ["company", "founder", "person", "creative", "product"], quota: 800, regional: true,
    queries: ["awards 2027 call for entries enter now", "nominations open 2027 awards", "startup awards apply 2027", "design awards submit your work 2027", "industry awards entry deadline 2027"] },
  { id: "speaking_event:cfp", category: "speaking_event", place_type: "cfp", for_entities: ["person", "expert", "founder", "developer", "researcher"], quota: 1000, regional: true,
    queries: ["call for speakers 2027 submit a talk", "call for proposals 2027 conference", "call for papers 2027 deadline", "speaker application 2027 summit", "meetup looking for speakers submit talk"] },
  { id: "grant_program:apply", category: "grant_program", place_type: null, for_entities: ["company", "founder", "nonprofit", "researcher", "creative"], quota: 1200, regional: true,
    queries: ["startup accelerator applications open 2027", "grant applications open 2027 small business", "pitch competition 2027 apply startups", "artist grant open call 2027 apply", "incubator program apply now cohort 2027", "fellowship applications 2027 founders"] },
  { id: "gallery_exhibition:open_call", category: "gallery_exhibition", place_type: "open_call", for_entities: ["artist", "creative", "photographer"], quota: 800, regional: true,
    queries: ["open call for artists 2027 submit", "artist open call exhibition submissions", "gallery accepting artist submissions", "juried exhibition call for entries 2027", "artist residency open call 2027", "photography open call submit portfolio"] },
  { id: "press_outlet:music", category: "press_outlet", place_type: "music_blog", for_entities: ["musician"], quota: 600, regional: true,
    queries: ["music blog submit your music", "submit your track for review music blog", "new music submissions independent artists blog", "send us your music submissions"] },
  { id: "press_outlet:playlist", category: "press_outlet", place_type: "playlist", for_entities: ["musician"], quota: 400,
    queries: ["submit music to spotify playlist curators", "playlist submission independent artists free", "submit your song to our playlist"] },
  { id: "press_outlet:radio", category: "press_outlet", place_type: "radio", for_entities: ["musician"], quota: 400, regional: true,
    queries: ["radio station music submissions independent artists", "community radio submit your music", "internet radio accepts music submissions"] },
  { id: "launch_showcase:launch", category: "launch_showcase", place_type: null, for_entities: ["company", "product", "developer", "founder"], quota: 600,
    queries: ["submit your startup launch new products", "launch your saas product submit", "showcase your side project submit", "app showcase submit your app"] },
  { id: "press_outlet:local", category: "press_outlet", place_type: "local_press", for_entities: ["company", "local", "person", "nonprofit"], quota: 1500, regional: true,
    queries: ["local news submit a news tip community", "regional newspaper submit press release", "city business journal submit news", "local magazine story ideas submit"] },
  { id: "listing_directory:general", category: "listing_directory", place_type: null, for_entities: ["company", "product", "local"], quota: 400, regional: true,
    queries: ["submit your business free directory listing", "add your company to our directory", "free startup directory submit"] },
];

/** A results page that is itself a list of places (mined for the places it names). */
export const LISTICLE = /\b(\d{2,4}\+?\s+(best|top|free|places|sites|websites|directories|podcasts|blogs|awards|grants|open calls|playlists|stations|newsletters|conferences)|(best|top) [\w\s]{0,30}(to submit|for submitting|that accept)|list of\b|ultimate list|where to submit|places to (submit|post|pitch))/i;
const NOT_PLACE = /(^|\.)(wikipedia\.org|youtube\.com|facebook\.com|twitter\.com|x\.com|instagram\.com|linkedin\.com|pinterest\.com|quora\.com|amazon\.[a-z.]+|google\.[a-z.]+|apple\.com|spotify\.com|medium\.com)$/i;

export interface MissionCandidate { name: string; url: string; category: string; place_type: string | null; mission: string; via: "search" | "listicle"; from: string | null; region: string | null; place_key: string; site_key: string; domain: string | null }

export function missionQuery(m: Mission, cursor: { q?: number; r?: number }) {
  const q = (cursor.q ?? 0) % m.queries.length; const r = m.regional ? (cursor.r ?? 0) % REGIONS.length : 0; const region = m.regional ? REGIONS[r] : "";
  const next = q + 1 >= m.queries.length ? { q: 0, r: r + 1 } : { q: q + 1, r };
  return { query: `${m.queries[q]}${region ? ` ${region}` : ""}`, region: region || null, next };
}

const toCand = (m: Mission, url: string, name: string, via: MissionCandidate["via"], from: string | null, region: string | null): MissionCandidate | null => {
  const u = normUrl(url); if (!u) return null; const h = hostOf(u); if (!h || NOT_PLACE.test(h)) return null;
  const k = placeKey(u); const s = siteKey(u); if (!k || !s) return null;
  return { name: name.replace(/\s+/g, " ").trim().slice(0, 200) || h, url: u, category: m.category, place_type: m.place_type, mission: m.id, via, from, region, place_key: k, site_key: s, domain: domainColumn(u) };
};

/** Mine a list page for the places it names: external links in its body with a short anchor text. */
export async function mineListicle(m: Mission, url: string, region: string | null, max = 40): Promise<MissionCandidate[]> {
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; PRmonster-PlaceHarvest/1.0)" } }); if (!r.ok) return [];
    const h = htmlText((await r.text()).slice(0, 1_500_000), r.url || url); const home = hostOf(r.url || url); const out: MissionCandidate[] = []; const seen = new Set<string>();
    for (const l of h.links) { const lh = hostOf(l.href); if (!lh || lh === home || lh.endsWith(`.${home}`) || !l.text || l.text.length > 80 || /^(read more|click here|here|visit|website|link|source)$/i.test(l.text)) continue;
      const c = toCand(m, l.href, l.text, "listicle", url, region); if (!c || seen.has(c.site_key)) continue; seen.add(c.site_key); out.push(c); if (out.length >= max) break; }
    return out;
  } catch { return []; }
}

/** One Exa search for a mission (results only, no contents: the verifier reads pages itself). */
export async function searchMission(exa: Exa, m: Mission, cursor: { q?: number; r?: number }, opKey: string, exclude: string[] = [], n = 25) {
  const { query, region, next } = missionQuery(m, cursor);
  const res: ExaResult[] = await exa.search(opKey, { query, numResults: n, cap: 25, type: "auto", ...(exclude.length ? { excludeDomains: exclude.slice(0, 200) } : {}) });
  const direct: MissionCandidate[] = []; const lists: string[] = [];
  for (const r of res) { if (LISTICLE.test(r.title ?? "")) { lists.push(r.url); continue; } const c = toCand(m, r.url, r.title ?? "", "search", null, region); if (c) direct.push(c); }
  return { query, region, next, direct, lists, results: res.length };
}

/** A mission candidate as a destinations row (unverified, not counted until the verifier passes it). */
export function missionRow(c: MissionCandidate) {
  // Who it is for: the mission's for_entities and place type, plus keyword hints from the place's own name (audience.ts).
  const m = MISSIONS.find((x) => x.id === c.mission);
  const a = audienceFor({ category: c.category, place_type: c.place_type, for_entities: m?.for_entities ?? [], name: c.name });
  return { name: c.name, official_url: c.url, domain: c.domain, place_key: c.place_key, channel_type: c.category, category: c.category, place_type: c.place_type, segments: a.segments, audience_topics: a.topics, audience_source: AUDIENCE_VERSION,
    geographies: c.region ? [c.region] : inferredScope(c.name, c.url) /* never global by default (2026-12-05) */, submission_kind: "unknown", fit_notes: null, evidence_url: c.from, discovered_by: `mission:${c.mission}`, freshness_state: "seed_unverified",
    verified_at: null, times_matched: 0, source_lists: [c.from ? `listicle:${c.from}` : `exa_search:${c.mission}`], counted: false, next_verify_at: new Date().toISOString() };
}
