import ct from "countries-and-timezones";
import cityTz from "city-timezones";

/**
 * Where the subject is based (2026-11-26). The scan's country used to be the visitor's IP country (cf-ipcountry), so a scan
 * started through a server in Ireland put a Nicosia founder on Europe/Dublin. Now the country comes only from explicit
 * location statements on pages the customer confirmed, their own site or a file they gave us: "Location: nicosia, cyprus",
 * "based in Berlin", a profile line "Nicosia, Cyprus (CY)". Countries resolve from names (countries-and-timezones) and
 * cities from the city-timezones gazetteer. One weak signal never decides: a country needs one explicit statement and must
 * clearly beat any other country found; otherwise the country stays unknown and agents use UTC.
 */
export interface LocSource { url: string; text: string }
export interface Located { country: string | null; tz: string | null; city: string | null; evidence: { url: string; passage: string } | null; scores: Record<string, number> }

const ALIASES: Record<string, string> = { "uk": "GB", "u.k.": "GB", "united kingdom": "GB", "great britain": "GB", "britain": "GB", "england": "GB", "scotland": "GB", "wales": "GB", "northern ireland": "GB",
  "usa": "US", "u.s.": "US", "u.s.a.": "US", "united states": "US", "america": "US", "uae": "AE", "czech republic": "CZ", "turkey": "TR", "türkiye": "TR", "south korea": "KR", "korea": "KR",
  "russia": "RU", "the netherlands": "NL", "holland": "NL", "ivory coast": "CI", "côte d'ivoire": "CI", "hong kong": "HK", "macedonia": "MK", "swaziland": "SZ", "burma": "MM" };
const COUNTRY_BY_NAME: Record<string, string> = (() => { const m: Record<string, string> = { ...ALIASES };
  for (const c of Object.values(ct.getAllCountries()) as { id: string; name: string }[]) m[c.name.toLowerCase()] = c.id; return m; })();
const US_STATES = new Set(["alabama","alaska","arizona","arkansas","california","colorado","connecticut","delaware","florida","georgia","hawaii","idaho","illinois","indiana","iowa","kansas","kentucky","louisiana","maine","maryland","massachusetts","michigan","minnesota","mississippi","missouri","montana","nebraska","nevada","new hampshire","new jersey","new mexico","new york","north carolina","north dakota","ohio","oklahoma","oregon","pennsylvania","rhode island","south carolina","south dakota","tennessee","texas","utah","vermont","virginia","washington","west virginia","wisconsin","wyoming","ca","ny","tx","wa","ma","il","fl"]);

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\.|^[a-z]{2}\.(?=linkedin\.com)/, ""); } catch { return u; } };
const clean = (s: string) => s.replace(/[*_#`>\[\]]/g, " ").replace(/\s+/g, " ").trim();

/** Resolves one place phrase ("nicosia, cyprus (CY)", "Berlin", "Cyprus") to a country, city and zone. */
export function resolvePlace(phrase: string): { iso2: string; city: string | null; tz: string | null; weight: number } | null {
  const parts = clean(phrase).replace(/\([^)]*\)/g, " ").split(/,|\s+-\s+|\/|·|\|/).map((p) => p.trim().toLowerCase()).filter(Boolean).slice(0, 4);
  if (!parts.length) return null;
  let iso: string | null = null;
  for (const p of [...parts].reverse()) { const k = p.replace(/^the /, ""); if (COUNTRY_BY_NAME[k] || COUNTRY_BY_NAME[p]) { iso = COUNTRY_BY_NAME[k] ?? COUNTRY_BY_NAME[p]; break; } }
  if (!iso && parts.length >= 2 && US_STATES.has(parts[parts.length - 1])) iso = "US";
  // The city: the first part that the gazetteer knows (in the stated country when there is one).
  for (const p of parts) {
    if (COUNTRY_BY_NAME[p]) continue;
    const hits = (cityTz.lookupViaCity(p.replace(/\b\w/g, (m) => m.toUpperCase())) as any[]).filter((h) => !iso || h.iso2 === iso).sort((a, b) => b.pop - a.pop);
    if (hits.length) {
      // A bare city that exists in several countries is not evidence of any one of them.
      if (!iso && new Set(hits.map((h) => h.iso2)).size > 1 && hits[1].pop > hits[0].pop / 5) return null;
      return { iso2: iso ?? hits[0].iso2, city: hits[0].city, tz: hits[0].timezone, weight: iso ? 1 : 0.5 };
    }
  }
  return iso ? { iso2: iso, city: null, tz: null, weight: parts.length === 1 ? 0.75 : 0.9 } : null;
}

// Explicit statements only: a "Location:" field, "based in", "lives in", "headquartered in", or a profile line that is just "City, Country".
const EXPLICIT = /(?:\blocation\s*[:\-]|\b(?:based|located|headquartered|living|residing)\s+(?:in|out of)|\blives\s+in|\bhq\s*[:\-])\s*([^\n.;|•]{2,80})/gi;
const PLACE_LINE = /^[ \t>*_-]*([A-ZÀ-Ýa-zà-ÿ][\p{L} .'’-]{1,40}(?:,\s*[\p{L} .'’-]{2,40}){1,2}(?:\s*\([A-Z]{2}\))?)[ \t*_]*$/gmu;
const COUNTRY_LINE = /^[ \t>*_-]*([A-Z][\p{L} .'-]{2,40})[ \t*_]*$/gmu;

export function detectCountry(sources: LocSource[]): Located {
  const per: Record<string, { score: number; hosts: Map<string, number>; best: { url: string; passage: string; city: string | null; tz: string | null; w: number } | null }> = {};
  for (const s of sources) {
    const h = host(s.url); const text = String(s.text ?? "").slice(0, 60000);
    const found: { phrase: string; passage: string; strong: boolean }[] = [];
    for (const m of text.matchAll(EXPLICIT)) found.push({ phrase: m[1], passage: m[0].trim().slice(0, 120), strong: true });
    for (const m of text.matchAll(PLACE_LINE)) found.push({ phrase: m[1], passage: m[1].trim(), strong: true });
    for (const m of text.matchAll(COUNTRY_LINE)) if (COUNTRY_BY_NAME[m[1].trim().toLowerCase()]) found.push({ phrase: m[1], passage: m[1].trim(), strong: false });
    for (const f of found) {
      const r = resolvePlace(f.phrase); if (!r) continue;
      const w = f.strong ? r.weight : Math.min(r.weight, 0.75);
      const e = (per[r.iso2] ??= { score: 0, hosts: new Map(), best: null });
      if ((e.hosts.get(h) ?? 0) < w) e.hosts.set(h, w);
      if (!e.best || w > e.best.w || (w === e.best.w && !e.best.city && r.city)) e.best = { url: s.url, passage: f.passage, city: r.city, tz: r.tz, w };
    }
  }
  const scores: Record<string, number> = {};
  for (const [k, v] of Object.entries(per)) { v.score = [...v.hosts.values()].reduce((a, b) => a + b, 0); scores[k] = Math.round(v.score * 100) / 100; }
  const ranked = Object.entries(per).sort((a, b) => b[1].score - a[1].score);
  const [top, second] = ranked;
  // One explicit statement at least (score >= 1, or two weaker ones on different sites), and a clear lead over any other country.
  if (!top || top[1].score < 1 || (second && second[1].score * 2 > top[1].score)) return { country: null, tz: null, city: null, evidence: null, scores };
  const iso = top[0]; const b = top[1].best!;
  return { country: iso, tz: b.tz ?? countryZone(iso), city: b.city, evidence: { url: b.url, passage: b.passage }, scores };
}

/** A country's zone when the whole country keeps one offset (Cyprus, Germany); null for the US, Russia, Brazil and the like. */
export function countryZone(iso: string, now = new Date()): string | null {
  const c = ct.getCountry(iso.toUpperCase()); if (!c?.timezones?.length) return null;
  const off = (tz: string) => { try { return new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value ?? ""; } catch { return ""; } };
  const offs = new Set(c.timezones.map(off)); if (offs.size > 1) return null;
  // Prefer the capital-style zone named after a city in that country that the gazetteer knows best.
  const ranked = c.timezones.map((tz) => ({ tz, pop: Math.max(0, ...((cityTz.cityMapping as any[]).filter((x) => x.timezone === tz && x.iso2 === iso).map((x) => x.pop))) })).sort((a, b) => b.pop - a.pop);
  return ranked[0]?.tz ?? c.timezones[0];
}
