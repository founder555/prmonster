/**
 * Place Bank growth (Sam, 2026-12-05 14:16: "each run keeps adding new places where we can list, get featured etc.").
 *
 * Why: 9,721 places, nearly all added 24 to 27 Nov, 22 since. The harvesters asked the same global questions every run, so
 * they mostly re-found places already banked; the Websets pool is spent; the Exa missions stalled on one replayed operation
 * key; the free press scan and the daily planning saved nothing. This module is the domain logic for three adders:
 *   1. the harvest (places.ts place-missions, every 6 h): a coverage map of the bank by region x kind picks the thinnest
 *      cells (weighted to the regions and fields of active subjects, and to places Sam named as thin, e.g. Ghana and West
 *      Africa); each cell visit gets the next query (template x topic) from a cursor kept in harvest_missions
 *      ('coverage:rotation'), so a run never repeats an earlier query; known domains of that kind are excluded in the query;
 *      Wikidata (free, structured: country, official website, not dissolved) adds outlets, awards, programs and events per
 *      country, paged by offset so each visit reads new rows. Every run logs new vs duplicate counts.
 *   2. daily planning (desks.ts match-plan): when a subject's fitting pool is thin, a small discovery for its region and
 *      field (one Exa search per subject per day, plus a free Wikidata page) saves real finds before picking.
 *   3. the free press scan (agents/desk.ts): its opportunity routes are saved to the bank, linked to the scan.
 * Quality before insert: the place's own page is fetched (free) and must be live, not parked, not spam, with readable text;
 * pay-to-play language marks pay_to_play. Scope (place-fit.ts rules, kept): its own name/address, or Wikidata's country, or
 * its page naming the region; global only with a quote from its own page; otherwise unknown. Everything enters unverified
 * (counted false) and the Place Verifier rules on it as before.
 * Pure functions here are tested in test/bank-growth.test.ts; nothing here sends anything outside.
 */
import ct from "countries-and-timezones";
import { localityOf, placeScope, regionCodes, scopeFromEvidence, subjectCodes, type FitProfile } from "./place-fit";
import { domainColumn, hostOf, normUrl, placeKey, siteKey } from "../agents/firm/placekey";
import type { PageRead } from "../agents/firm/verify";
import { LISTICLE } from "../agents/firm/missions";
import { AUDIENCE_VERSION, audienceFor } from "../agents/firm/audience";

// ---------- caps (per run; the exa:harvest pool and place_harvest_cents_daily still bound the day) ----------
export const GROWTH_CAPS = {
  exaPerRun: 3,            // Exa searches per harvest run (4 runs a day)
  wikidataPerRun: 2,       // Wikidata pages per harvest run (free)
  checksPerStep: 12,       // page fetches per Inngest step (inside the Worker's subrequest limit)
  checksPerCell: 24,       // candidates checked per cell visit
  wikidataPage: 60,        // rows per Wikidata page
  excludeDomains: 150,     // known domains excluded per Exa query
  topupThin: 5,            // a subject's fitting pool below this gets a top-up
  topupChecks: 10,         // pages checked per top-up
  topupVerify: 6,          // new places the Place Verifier reads per top-up (one model call for six)
} as const;
/** Observed Exa search price with 25 results (budget_reservations, 2026-11-27: $0.022 each). Used for the day's allowance. */
export const EXA_SEARCH_USD = 0.022;
export const ROTATION_ID = "coverage:rotation";

// ---------- kinds on the ladder ----------
export interface Kind { id: string; category: string; place_type: string | null; templates: string[] }
/** {topic} and {region} are filled per visit; empty parts collapse. Ladder order: listings first, journalists never here. */
export const KINDS: Kind[] = [
  { id: "listing", category: "listing_directory", place_type: null, templates: ["{region} {topic} business directory add your listing", "list your {topic} company free directory {region}", "{region} {topic} startups directory submit"] },
  { id: "showcase", category: "launch_showcase", place_type: null, templates: ["{region} {topic} startup showcase submit your startup", "{topic} products showcase {region} feature your launch"] },
  { id: "award", category: "award", place_type: "award", templates: ["{region} {topic} awards 2027 call for entries", "{region} {topic} awards nominations open", "{topic} prize {region} apply 2027"] },
  { id: "grant", category: "grant_program", place_type: null, templates: ["{region} {topic} accelerator applications open 2027", "{topic} grant {region} apply 2027", "{region} {topic} fellowship programme apply"] },
  { id: "podcast", category: "podcast", place_type: "guest_podcast", templates: ["{region} {topic} podcast be a guest", "{topic} podcast guest application {region}"] },
  { id: "article", category: "contributed_article", place_type: "guest_post", templates: ["{region} {topic} magazine write for us", "{topic} blog contributor guidelines {region}", "{region} {topic} op-ed submission guidelines"] },
  { id: "press", category: "press_outlet", place_type: "pitch_desk", templates: ["{region} {topic} news send us a story tip", "{region} {topic} news submit press release"] },
  { id: "community", category: "community", place_type: null, templates: ["{region} {topic} community share your work", "{region} {topic} founders network join"] },
  { id: "speaking", category: "speaking_event", place_type: "cfp", templates: ["{region} {topic} conference call for speakers 2027", "{region} {topic} summit speaker application 2027"] },
  { id: "newsletter", category: "newsletter", place_type: "link_submission", templates: ["{region} {topic} newsletter submit your story", "{topic} newsletter {region} get featured"] },
];
/** Fields rotated through each cell's visits after the active subjects' own fields. "" = the kind alone. */
export const TOPICS = ["", "technology", "fintech", "agriculture", "health", "education", "climate", "creative arts", "music", "fashion", "food", "tourism",
  "women founders", "social impact", "AI", "transport", "film", "sports", "real estate", "small business"];

// ---------- regions ----------
export interface Region { id: string; label: string; codes: string[] }
/** Countries and blocs the map covers (global launch: every continent). Ghana and West Africa first: thin and named by Sam. */
const COUNTRY_CODES = ["GH", "NG", "KE", "ZA", "SN", "CI", "CM", "ET", "UG", "TZ", "RW", "EG", "MA", "TN", "ZW", "ZM", "BJ", "TG", "SL", "LR", "GM", "BF", "ML",
  "IN", "PK", "BD", "LK", "NP", "ID", "PH", "VN", "TH", "MY", "SG", "JP", "KR", "TW", "HK", "BR", "MX", "AR", "CO", "CL", "PE", "JM", "TT",
  "TR", "AE", "SA", "QA", "JO", "LB", "IL", "CY", "GR", "PL", "RO", "UA", "BG", "CZ", "HU", "PT", "ES", "IT", "FR", "DE", "NL", "BE", "IE", "GB", "SE", "NO", "DK", "FI", "EE", "AT", "CH",
  "US", "CA", "AU", "NZ"];
export const PRIORITY_REGIONS = new Set(["GH", "west africa"]);
export function countryName(code: string): string { return (ct.getCountry(code as any) as any)?.name ?? code; }
export const REGIONS: Region[] = [
  ...COUNTRY_CODES.map((c) => ({ id: c, label: countryName(c), codes: [c] })),
  ...["West Africa", "East Africa", "Africa", "Latin America", "Southeast Asia", "Middle East", "Europe", "Nordics"].map((b) => ({ id: b.toLowerCase(), label: b, codes: regionCodes(b) })),
];

// ---------- coverage map ----------
export interface BankRow { category?: string | null; channel_type?: string | null; geographies?: string[] | null; name?: string | null; domain?: string | null; official_url?: string | null; times_matched?: number | null }
export type Coverage = Map<string, number>;
export const cellKey = (regionId: string, kindId: string) => `${regionId}|${kindId}`;

/** Places per region x kind, by the same scope rules the matcher uses (placeScope). Unknown and global rows count for no region. */
export function coverageMap(rows: BankRow[]): Coverage {
  const byCat = new Map(KINDS.map((k) => [k.category, k.id]));
  const out: Coverage = new Map();
  for (const r of REGIONS) for (const k of KINDS) out.set(cellKey(r.id, k.id), 0);
  const codeRegions = new Map<string, string[]>(); for (const r of REGIONS) for (const c of r.codes) codeRegions.set(c, [...(codeRegions.get(c) ?? []), r.id]);
  for (const row of rows) {
    const kind = byCat.get(String(row.category ?? row.channel_type ?? "")); if (!kind) continue;
    const sc = placeScope(row as any); if (sc.scope !== "regional") continue;
    const hit = new Set<string>(); for (const c of sc.regions) for (const id of codeRegions.get(c) ?? []) hit.add(id);
    for (const id of hit) out.set(cellKey(id, kind), (out.get(cellKey(id, kind)) ?? 0) + 1);
  }
  return out;
}

export interface Focus { regions: string[]; topics: string[] }
/** Regions (country codes) and fields of active subjects, most common first. */
export function focusFrom(profiles: (FitProfile | null | undefined)[]): Focus {
  const rc = new Map<string, number>(); const tc = new Map<string, number>();
  for (const p of profiles) { if (!p) continue;
    for (const c of subjectCodes(p)) rc.set(c, (rc.get(c) ?? 0) + 1);
    for (const t of (p.topics ?? []).slice(0, 3)) { const k = String(t).toLowerCase().trim(); if (k && k.length <= 40) tc.set(k, (tc.get(k) ?? 0) + 1); } }
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  return { regions: top(rc), topics: top(tc).slice(0, 8) };
}

export interface Cursor { v?: Record<string, number>; wd?: Record<string, { o: number; done?: boolean }>; runs?: number }
export interface CellPick { key: string; region: Region; kind: Kind; visit: number; query: string; topic: string; template: string; count: number }

/** The query for a cell's nth visit: templates rotate first, then the topic, so visit n never repeats visit m < n. */
export function cellQuery(kind: Kind, region: Region, visit: number, focusTopics: string[] = []) {
  const T = kind.templates.length; const topics = [...new Set([...focusTopics, ...TOPICS])];
  const template = kind.templates[visit % T]; const topic = topics[Math.floor(visit / T) % topics.length] ?? "";
  const query = template.replace("{topic}", topic).replace("{region}", region.label).replace(/\s+/g, " ").trim();
  return { query, topic, template };
}

/** Score: fewer places first; each earlier visit pushes a cell back; active subjects' regions and Sam's thin regions first. */
export function cellScore(count: number, visits: number, region: Region, focus: Focus) {
  const inFocus = region.codes.some((c) => focus.regions.includes(c)) && region.codes.length <= 3;
  return count + visits * 20 - (inFocus ? 30 : 0) - (PRIORITY_REGIONS.has(region.id) ? 15 : 0);
}

/** The n cells to search this run (at most one per region and per kind), with each cell's next query. Pure. */
export function pickCells(cov: Coverage, cursor: Cursor, focus: Focus, n: number): CellPick[] {
  const v = cursor.v ?? {}; const all: { region: Region; kind: Kind; score: number; key: string; count: number }[] = [];
  for (const region of REGIONS) for (const kind of KINDS) { const key = cellKey(region.id, kind.id); const count = cov.get(key) ?? 0;
    all.push({ region, kind, key, count, score: cellScore(count, v[key] ?? 0, region, focus) }); }
  all.sort((a, b) => a.score - b.score || a.key.localeCompare(b.key));
  const out: CellPick[] = []; const usedR = new Set<string>(); const usedK = new Set<string>();
  for (const c of all) { if (out.length >= n) break; if (usedR.has(c.region.id) || usedK.has(c.kind.id)) continue;
    usedR.add(c.region.id); usedK.add(c.kind.id); const visit = v[c.key] ?? 0;
    const focusTopics = c.region.codes.some((x) => focus.regions.includes(x)) ? focus.topics : [];
    out.push({ key: c.key, region: c.region, kind: c.kind, visit, count: c.count, ...cellQuery(c.kind, c.region, visit, focusTopics) }); }
  return out;
}
/** The cursor after these visits (each picked cell moves to its next query). */
export function advance(cursor: Cursor, picks: { key: string }[]): Cursor {
  const v = { ...(cursor.v ?? {}) }; for (const p of picks) v[p.key] = (v[p.key] ?? 0) + 1;
  return { ...cursor, v, runs: (cursor.runs ?? 0) + 1 };
}

/** Known domains to leave out of a cell's query: that kind's places in that region first, then the most matched of the kind. */
export function excludeFor(rows: BankRow[], kind: Kind, region: Region, max: number = GROWTH_CAPS.excludeDomains): string[] {
  const local: string[] = []; const other: { d: string; m: number }[] = [];
  for (const r of rows) { if (String(r.category ?? r.channel_type ?? "") !== kind.category) continue; const d = r.domain || (r.official_url ? hostOf(r.official_url) : ""); if (!d) continue;
    const sc = placeScope(r as any); if (sc.scope === "regional" && sc.regions.some((c) => region.codes.includes(c))) local.push(d); else other.push({ d, m: r.times_matched ?? 0 }); }
  other.sort((a, b) => b.m - a.m || a.d.localeCompare(b.d));
  return [...new Set([...local, ...other.map((x) => x.d)])].slice(0, max);
}

// ---------- Wikidata (free, structured) ----------
export interface WdKind { id: string; category: string; place_type: string | null; classes: string[] }
/** Classes read straight (wdt:P31), never by subclass walk (the query service times out on those). */
export const WD_KINDS: WdKind[] = [
  // newspaper, daily newspaper, online newspaper, news website, magazine, online magazine, business periodical, trade magazine, TV station, news agency
  { id: "press", category: "press_outlet", place_type: "local_press", classes: ["Q11032", "Q1110794", "Q1153191", "Q17232649", "Q41298", "Q847906", "Q2586014", "Q685935", "Q1616075", "Q192283"] },
  { id: "radio", category: "press_outlet", place_type: "radio", classes: ["Q14350"] },
  // award, visual arts award, literary award, music award
  { id: "award", category: "award", place_type: "award", classes: ["Q618779", "Q1792571", "Q378427", "Q1364556"] },
  // business incubator, startup accelerator
  { id: "programs", category: "grant_program", place_type: "accelerator", classes: ["Q1132207", "Q4086495"] },
  // academic conference, trade fair, hackathon
  { id: "events", category: "speaking_event", place_type: null, classes: ["Q2020153", "Q57305", "Q46855"] },
  // film festival, art gallery
  { id: "creative", category: "gallery_exhibition", place_type: "open_call", classes: ["Q220505", "Q1007870"] },
  { id: "podcast", category: "podcast", place_type: "guest_podcast", classes: ["Q24634210"] },
];
export const wdKey = (code: string, kindId: string) => `${code}|wd:${kindId}`;
/** SPARQL for one country (ISO code, P297) x kind, one page. Not dissolved (P576) or ended (P582); must have an official website (P856). */
export function wikidataSparql(code: string, kind: WdKind, offset: number, limit: number = GROWTH_CAPS.wikidataPage): string {
  if (!/^[A-Z]{2}$/.test(code)) throw new Error("bad_country_code");
  return `SELECT ?item ?itemLabel ?site WHERE { ?country wdt:P297 "${code}". VALUES ?class { ${kind.classes.map((c) => `wd:${c}`).join(" ")} }
 ?item wdt:P31 ?class; (wdt:P17|wdt:P495) ?country; wdt:P856 ?site.
 FILTER NOT EXISTS { ?item wdt:P576 ?end } FILTER NOT EXISTS { ?item wdt:P582 ?stop }
 SERVICE wikibase:label { bd:serviceParam wikibase:language "en,fr,pt,es,de". } } ORDER BY ?item LIMIT ${limit} OFFSET ${offset}`;
}
/** Wikidata cells to read this run: countries in focus first, then Sam's thin regions, then thinnest category; pages not done. */
export function pickWikidata(cov: Coverage, cursor: Cursor, focus: Focus, n: number): { key: string; code: string; kind: WdKind; offset: number }[] {
  const wd = cursor.wd ?? {}; const catKind = new Map(KINDS.map((k) => [k.category, k.id]));
  const rows: { key: string; code: string; kind: WdKind; offset: number; score: number }[] = [];
  for (const code of [...new Set([...focus.regions, ...COUNTRY_CODES])]) for (const kind of WD_KINDS) {
    const key = wdKey(code, kind.id); const st = wd[key]; if (st?.done) continue;
    const count = cov.get(cellKey(code, catKind.get(kind.category) ?? "")) ?? 0; const offset = st?.o ?? 0;
    rows.push({ key, code, kind, offset, score: count + offset / 3 - (focus.regions.includes(code) ? 30 : 0) - (PRIORITY_REGIONS.has(code) ? 15 : 0) });
  }
  rows.sort((a, b) => a.score - b.score || a.key.localeCompare(b.key));
  const out: typeof rows = []; const used = new Set<string>();
  for (const r of rows) { if (out.length >= n) break; if (used.has(r.code)) continue; used.add(r.code); out.push(r); }
  return out.map(({ score: _s, ...r }) => r);
}
export function advanceWikidata(cursor: Cursor, key: string, got: number, limit: number = GROWTH_CAPS.wikidataPage): Cursor {
  const wd = { ...(cursor.wd ?? {}) }; const o = (wd[key]?.o ?? 0) + got; wd[key] = { o, ...(got < limit ? { done: true } : {}) };
  return { ...cursor, wd };
}

// ---------- candidates ----------
export interface Candidate {
  name: string; url: string; category: string; place_type: string | null; via: "exa" | "listicle" | "wikidata" | "scan" | "topup";
  from: string | null; place_key: string; site_key: string; domain: string | null;
  /** The query's region (Exa): used only when the place's own page names it. */
  regionHint?: { label: string; codes: string[] } | null;
  /** Wikidata's country for the item, with the item id as evidence. */
  country?: { code: string; item: string } | null;
  topic?: string | null; query?: string | null; mission: string;
}
const NOT_PLACE = /(^|\.)(wikipedia\.org|wikidata\.org|youtube\.com|facebook\.com|twitter\.com|x\.com|instagram\.com|linkedin\.com|pinterest\.com|quora\.com|amazon\.[a-z.]+|google\.[a-z.]+|apple\.com|spotify\.com|medium\.com|tiktok\.com|reddit\.com)$/i;
export function toCandidate(x: Omit<Candidate, "place_key" | "site_key" | "domain" | "url" | "name"> & { url: string; name?: string | null }): Candidate | null {
  const u = normUrl(x.url); if (!u) return null; const h = hostOf(u); if (!h || NOT_PLACE.test(h)) return null;
  const k = placeKey(u); const s = siteKey(u); if (!k || !s) return null;
  return { ...x, url: u, name: String(x.name ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || h, place_key: k, site_key: s, domain: domainColumn(u) };
}
/** Wikidata JSON results -> candidates (official website, country evidence). */
export function wikidataCandidates(json: any, code: string, kind: WdKind): Candidate[] {
  const out: Candidate[] = []; const seen = new Set<string>();
  for (const b of json?.results?.bindings ?? []) {
    const site = b?.site?.value; const item = String(b?.item?.value ?? "").replace(/^.*\//, ""); const label = b?.itemLabel?.value;
    if (!site || !/^Q\d+$/.test(item) || !label || /^Q\d+$/.test(label)) continue;
    const c = toCandidate({ url: site, name: label, category: kind.category, place_type: kind.place_type, via: "wikidata", from: `https://www.wikidata.org/wiki/${item}`, country: { code, item }, mission: `wikidata:${kind.id}` });
    if (!c || seen.has(c.site_key)) continue; seen.add(c.site_key); out.push(c);
  }
  return out;
}
/** Exa results -> direct candidates and list pages to mine. */
export function exaCandidates(results: { url: string; title?: string | null }[], p: { category: string; place_type: string | null; regionHint: { label: string; codes: string[] } | null; topic: string | null; query: string; mission: string; via?: Candidate["via"] }) {
  const direct: Candidate[] = []; const lists: string[] = []; const seen = new Set<string>();
  for (const r of results) { if (LISTICLE.test(r.title ?? "")) { lists.push(r.url); continue; }
    const c = toCandidate({ url: r.url, name: r.title, category: p.category, place_type: p.place_type, via: p.via ?? "exa", from: null, regionHint: p.regionHint, topic: p.topic, query: p.query, mission: p.mission });
    if (c && !seen.has(c.site_key)) { seen.add(c.site_key); direct.push(c); } }
  return { direct, lists };
}

// ---------- quality before insert ----------
const SPAM_SRC = "\\b(casino|sports ?betting|bet365|poker|porn|xxx|escorts?|viagra|cialis|payday loans?|essay writing service|buy (instagram |tiktok )?followers|replica watches|crypto signals|slot gacor|togel)\\b";
/** Strong pay-to-play language: being featured is bought. Entry fees alone are a cost note, not pay-to-play. */
const PAY_TO_PLAY = /\b(sponsored (posts?|articles?|content) (start|from|cost|price)|paid (guest )?posts? (start|from|cost|only|price)|advertorials? (start|from|cost|price|rates?)|pay(ing)? (to|for) (be )?(featured|published|a feature)|guest post(ing)? (price|fee|rates?)|price per (post|article)|publication fee|listing fee|(\$|€|£|usd|eur)\s?\d+[\d,.]*\s*(per|\/|for an?)\s*(post|article|listing|feature))\b/i;
const FEE = /\b(entry fee|submission fee|application fee|registration fee|membership fee|fee of (\$|€|£)\s?\d+)/i;
export interface Check { ok: boolean; reason: string; final_url: string | null; title: string; text: string; pay_to_play: boolean; cost_note: string | null }
/** Is the place real? Its own page, read live: answered, not an error, not parked, not spam, readable. */
export function judgePage(p: PageRead): Check {
  const base = { final_url: p.final_url, title: p.title ?? "", text: p.text ?? "", pay_to_play: false, cost_note: null as string | null };
  if (p.error) return { ...base, ok: false, reason: `unreachable: ${p.error}` };
  if (!p.status || p.status >= 400) return { ...base, ok: false, reason: `HTTP ${p.status ?? "?"}` };
  if (p.parked) return { ...base, ok: false, reason: `parked: ${p.parked}` };
  if (p.blocked) return { ...base, ok: false, reason: `blocked: ${p.blocked}` };
  const text = p.text ?? ""; if (text.length < 250) return { ...base, ok: false, reason: "too little text to read" };
  const spam = (`${p.title} ${text.slice(0, 20000)}`.match(new RegExp(SPAM_SRC, "gi")) ?? []).length;
  if (spam >= 3 || new RegExp(SPAM_SRC, "i").test(p.title ?? "")) return { ...base, ok: false, reason: "spam signals" };
  const pay = PAY_TO_PLAY.exec(text.slice(0, 30000)); const fee = FEE.exec(text.slice(0, 30000));
  return { ...base, ok: true, reason: "live", pay_to_play: !!pay, cost_note: pay ? `Its page says: "${pay[0].slice(0, 120)}"` : fee ? `Its page mentions: "${fee[0].slice(0, 120)}"` : null };
}

const KIND_WORDS = /\b(submit|submission|apply|application|guest|contribut|write for us|pitch|story tips?|news tips?|press release|nominat|entries|entry|call for|speakers?|open call|list your|add your|get featured|feature|join|award|prize|grant|accelerator|incubator|cohort|fellowship|podcast|episode|newsletter|directory)\w*/i;
/** A short passage from the place's own page that says what it is (for the verifier and the judge). */
export function pagePassage(text: string): string {
  const sents = String(text ?? "").replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter((s) => s.length >= 40 && s.length <= 400);
  return (sents.find((s) => KIND_WORDS.test(s)) ?? sents[0] ?? String(text ?? "").slice(0, 300)).slice(0, 400).trim();
}
const GLOBAL_SENT = /[^.;!?]{0,80}\b(?:world ?wide|from anywhere|any country|all countries|around the world|across the globe|international (?:founders|startups|applicants|submissions|audience|entries)|global (?:audience|community|startups|founders)|no (?:country|geographic|location) restrictions?|open to (?:all|everyone|anyone))\b[^.;!?]{0,80}/i;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Scope with evidence (place-fit.ts rules): own name/address > Wikidata country > its page names the query's region (in the
 * title, or twice) > a page sentence that it takes anyone (global) > unknown.
 */
export function scopeFor(c: Pick<Candidate, "name" | "url" | "country" | "regionHint">, page: { title: string; text: string } | null): { geographies: string[]; note: string; quote: string | null } {
  const loc = localityOf({ name: c.name, official_url: c.url });
  if (loc.codes.length) return { geographies: loc.codes, note: `regional: ${loc.why}`, quote: null };
  if (c.country?.code) return { geographies: [c.country.code], note: `regional: Wikidata lists its country as ${countryName(c.country.code)} (${c.country.item})`, quote: null };
  const title = page?.title ?? ""; const text = (page?.text ?? "").slice(0, 30000);
  if (c.regionHint) {
    const names = [c.regionHint.label, ...(c.regionHint.codes.length <= 3 ? c.regionHint.codes.map(countryName) : [])].filter((x) => x && x.length >= 4);
    for (const n of [...new Set(names)]) {
      const hits = (text.match(new RegExp(`\\b${esc(n)}\\b`, "gi")) ?? []).length; const inTitle = new RegExp(`\\b${esc(n)}\\b`, "i").test(title);
      if (inTitle || hits >= 2) { const codes = regionCodes(n); if (codes.length) return { geographies: codes.length > 3 ? [n] : codes, note: `regional: its page names ${n}${inTitle ? " in its title" : ` ${hits} times`}`, quote: null }; } }
  }
  const g = GLOBAL_SENT.exec(text);
  if (g) { const s = scopeFromEvidence({ name: c.name, official_url: c.url, evidence_passage: g[0] }); if (s.scope === "global") return { geographies: ["global"], note: `global: ${s.evidence}`, quote: g[0].trim().slice(0, 300) };
    if (s.scope === "regional") return { geographies: s.geographies, note: `regional: ${s.evidence}`, quote: g[0].trim().slice(0, 300) }; }
  return { geographies: ["unknown"], note: "unknown: its page says nothing about where it takes entries from", quote: null };
}

/** A checked candidate as a destinations row: unverified (counted false), scope with evidence, fit evidence from its own page. */
export function growthRow(c: Candidate, chk: Check, ctx: { discoveredBy: string; scanId?: string | null; fitFor?: string | null; topics?: string[] }) {
  const scope = scopeFor(c, { title: chk.title, text: chk.text });
  const passage = scope.quote ?? pagePassage(chk.text);
  const a = audienceFor({ category: c.category, place_type: c.place_type, name: c.name, description: `${chk.title} ${passage}` });
  const lower = chk.text.slice(0, 30000).toLowerCase();
  const pageTopics = [...new Set([...(ctx.topics ?? []), ...(c.topic ? [c.topic] : [])].map((t) => String(t).toLowerCase().trim()).filter((t) => t && t.length >= 3 && lower.includes(t)))];
  const how = c.via === "wikidata" ? `Found on Wikidata (${c.country?.item}); official site ${c.url}.` : c.query ? `Found by the search "${c.query}".` : c.via === "scan" ? "Found by a free press scan." : null;
  return {
    name: c.name, official_url: c.url, domain: c.domain, place_key: c.place_key, channel_type: c.category, category: c.category, place_type: c.place_type,
    segments: a.segments, audience_topics: [...new Set([...pageTopics, ...a.topics])].slice(0, 8), audience_source: AUDIENCE_VERSION,
    geographies: scope.geographies, submission_kind: chk.pay_to_play ? "paid" : "unknown", pay_to_play: chk.pay_to_play || null, cost_note: chk.cost_note,
    fit_notes: [scope.note, ctx.fitFor ? `found for ${ctx.fitFor}` : null, how].filter(Boolean).join("; ").slice(0, 400),
    evidence_url: chk.final_url ?? c.url, evidence_passage: passage.slice(0, 800) || null,
    discovered_by: ctx.discoveredBy, discovered_scan: ctx.scanId ?? null, freshness_state: "seed_unverified", verified_at: null, times_matched: 0,
    source_lists: [c.via === "wikidata" ? `wikidata:${c.country?.item}` : c.from ? `listicle:${c.from}` : `${c.via}:${c.mission}`], counted: false, next_verify_at: new Date().toISOString(),
  };
}

// ---------- the bank side (injected db so tests can mock it) ----------
export interface GrowthDb {
  select<T = any>(t: string, q: string): Promise<T[]>;
  insert<T = any>(t: string, rows: unknown, opts?: { upsertOn?: string; ignoreDuplicates?: boolean }): Promise<T[]>;
}
const inList = (vals: string[]) => `in.(${vals.map((v) => encodeURIComponent(`"${String(v).replace(/["\\]/g, "")}"`)).join(",")})`;
/** Split candidates into new and already banked (same place key, or same domain for the same kind). */
export async function splitKnown(db: GrowthDb, cands: Candidate[]): Promise<{ fresh: Candidate[]; dup: number; dupIds: string[] }> {
  const by = new Map<string, Candidate>(); for (const c of cands) if (!by.has(c.place_key)) by.set(c.place_key, c);
  const keys = [...by.keys()]; const have = new Map<string, string>();
  for (let i = 0; i < keys.length; i += 80) for (const e of await db.select<any>("destinations", `place_key=${inList(keys.slice(i, i + 80))}&select=id,place_key`)) have.set(e.place_key, e.id);
  const doms = [...new Set(cands.map((c) => c.domain).filter(Boolean))] as string[]; const domCat = new Map<string, string>();
  for (let i = 0; i < doms.length; i += 80) for (const e of await db.select<any>("destinations", `domain=${inList(doms.slice(i, i + 80))}&select=id,domain,category`)) domCat.set(`${e.domain}|${e.category}`, e.id);
  const fresh: Candidate[] = []; const dupIds: string[] = []; const seenSite = new Set<string>();
  for (const c of by.values()) { const id = have.get(c.place_key) ?? (c.domain ? domCat.get(`${c.domain}|${c.category}`) : undefined);
    if (id) { dupIds.push(id); continue; } if (seenSite.has(`${c.site_key}|${c.category}`)) continue; seenSite.add(`${c.site_key}|${c.category}`); fresh.push(c); }
  return { fresh, dup: dupIds.length, dupIds };
}
/** Insert rows; a row that races another insert (unique place_key or domain+category) is counted as a duplicate, never an error. */
export async function insertRows(db: GrowthDb, rows: any[]): Promise<{ ids: string[]; dup: number }> {
  if (!rows.length) return { ids: [], dup: 0 };
  try { const r = await db.insert<{ id: string }>("destinations", rows, { upsertOn: "place_key", ignoreDuplicates: true }); return { ids: r.map((x) => x.id), dup: rows.length - r.length }; }
  catch (e: any) {
    if (e?.code !== "23505") throw e;
    const ids: string[] = []; let dup = 0;
    for (const row of rows) { try { const r = await db.insert<{ id: string }>("destinations", row, { upsertOn: "place_key", ignoreDuplicates: true }); if (r.length) ids.push(r[0].id); else dup++; }
      catch (e2: any) { if (e2?.code === "23505") dup++; else throw e2; } }
    return { ids, dup };
  }
}
export type PageFetch = (url: string, ms?: number) => Promise<PageRead>;
export interface Tally { candidates: number; dup: number; checked: number; rejected: number; added: number; reasons: Record<string, number>; ids: string[] }
export const emptyTally = (): Tally => ({ candidates: 0, dup: 0, checked: 0, rejected: 0, added: 0, reasons: {}, ids: [] });
export function addTally(a: Tally, b: Partial<Tally>): Tally {
  const reasons = { ...a.reasons }; for (const [k, v] of Object.entries(b.reasons ?? {})) reasons[k] = (reasons[k] ?? 0) + v;
  return { candidates: a.candidates + (b.candidates ?? 0), dup: a.dup + (b.dup ?? 0), checked: a.checked + (b.checked ?? 0), rejected: a.rejected + (b.rejected ?? 0), added: a.added + (b.added ?? 0), reasons, ids: [...a.ids, ...(b.ids ?? [])] };
}
/** Read each new candidate's own page (in parallel), keep the real ones, insert them. Candidates must already be deduped. */
export async function checkAndBank(db: GrowthDb, fetcher: PageFetch, fresh: Candidate[], ctx: { discoveredBy: string; scanId?: string | null; fitFor?: string | null; topics?: string[]; max?: number }): Promise<Tally & { byUrl: Record<string, string> }> {
  const list = fresh.slice(0, ctx.max ?? GROWTH_CAPS.checksPerStep);
  const pages = await Promise.all(list.map((c) => fetcher(c.url, 10_000).catch((e) => ({ url: c.url, final_url: null, status: null, error: String(e).slice(0, 80), title: "", text: "", links: [], via: "fetch", shell: false, blocked: null, parked: null } as PageRead))));
  const rows: any[] = []; const reasons: Record<string, number> = {}; let rejected = 0;
  list.forEach((c, i) => { const chk = judgePage(pages[i]); if (!chk.ok) { rejected++; const k = chk.reason.split(":")[0]; reasons[k] = (reasons[k] ?? 0) + 1; return; } rows.push(growthRow(c, chk, ctx)); });
  const ins = await insertRows(db, rows);
  const byUrl: Record<string, string> = {};
  if (ins.ids.length) for (const r of await db.select<any>("destinations", `id=in.(${ins.ids.join(",")})&select=id,official_url`)) byUrl[r.official_url] = r.id;
  return { candidates: list.length, dup: ins.dup, checked: list.length, rejected, added: ins.ids.length, reasons, ids: ins.ids, byUrl };
}

// ---------- free press scan routes ----------
/** A free-scan route's kind from its own title and address (the opportunity desk does not classify). null = not a place kind we bank. */
export function routeCategory(name: string, url: string): { category: string; place_type: string | null } | null {
  const t = `${name} ${url}`.toLowerCase();
  if (/podcast|episode|be a guest|guest on (the|our) show/.test(t)) return { category: "podcast", place_type: "guest_podcast" };
  if (/call for (speakers|papers|proposals)|\bcfp\b|speaker (application|submission)|speak at/.test(t)) return { category: "speaking_event", place_type: "cfp" };
  if (/write for us|write-for-us|contribut|guest (post|author|column)|op-?ed|submission guidelines/.test(t)) return { category: "contributed_article", place_type: "guest_post" };
  if (/award|prize|nominat/.test(t)) return { category: "award", place_type: "award" };
  if (/grant|accelerator|incubator|fellowship|cohort|programme|program\b/.test(t)) return { category: "grant_program", place_type: null };
  if (/open call|exhibition|gallery|residency/.test(t)) return { category: "gallery_exhibition", place_type: "open_call" };
  if (/newsletter/.test(t)) return { category: "newsletter", place_type: "link_submission" };
  if (/directory|list your|add your (business|company|listing)/.test(t)) return { category: "listing_directory", place_type: null };
  if (/story tips?|news tips?|press release|newsroom|send us (your )?news/.test(t)) return { category: "press_outlet", place_type: "pitch_desk" };
  if (/community|forum|share your (work|project)/.test(t)) return { category: "community", place_type: null };
  return null;
}

// ---------- daily planning top-up ----------
const TOPUP_ORDER = ["listing", "award", "podcast", "article", "grant", "press", "showcase", "community", "speaking", "newsletter"];
/** Which kind a subject's top-up searches on a given day (ladder order, one a day, so ten days cover the ladder). */
export function topupKind(day: Date): Kind {
  const d = Math.floor(day.getTime() / 864e5); return KINDS.find((k) => k.id === TOPUP_ORDER[d % TOPUP_ORDER.length])!;
}
/** The top-up query for a subject: its region and field, today's kind. null when the subject has no known region and no field. */
export function topupQuery(prof: FitProfile | null | undefined, day: Date): { query: string; kind: Kind; region: Region | null; topic: string } | null {
  if (!prof) return null; const codes = subjectCodes(prof); const topic = String((prof.topics ?? [])[0] ?? "").trim().slice(0, 40);
  const region = codes.length ? (REGIONS.find((r) => r.id === codes[0]) ?? { id: codes[0], label: countryName(codes[0]), codes: [codes[0]] }) : null;
  if (!region && !topic) return null;
  const kind = topupKind(day); const t = kind.templates[Math.floor(day.getTime() / 864e5 / TOPUP_ORDER.length) % kind.templates.length];
  const query = t.replace("{topic}", topic).replace("{region}", region?.label ?? "").replace(/\s+/g, " ").trim();
  return { query, kind, region, topic };
}
