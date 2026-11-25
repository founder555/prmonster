import { distance } from "fastest-levenshtein";
import { canonicalize } from "../sources";
import { judgeHero } from "../../lib/heroimg";

/**
 * "Which one is you?" clustering (2026-11-26). Search results for a name often show the same person several times, under
 * name variants (with or without a middle name, hyphenated or not) and on several sites. Before the stop is shown, results
 * that are clearly the same entity become one option. Merge only on hard evidence: the same page, the same Wikidata entity,
 * the same photo, a page that links to the other's site, or a compatible name PLUS a shared organisation, place with role,
 * or birth date. Conflicting birth dates never merge. Name matching: Unicode folding and token edit distance
 * (fastest-levenshtein); no name is merged on the name alone.
 */
export interface RawIdentity {
  url: string; name: string; what: string; source?: string; title?: string | null;
  role?: string | null; org?: string | null; place?: string | null; born?: string | null; same_as?: number | null;
  text?: string | null; image?: string | null; qid?: string | null;
}
export interface IdentityOption {
  name: string; aliases: string[]; what: string; url: string; urls: string[]; sources: string[]; source: string; image: string | null;
  members: number; why: string[];
}

const HONORIFICS = new Set(["mr", "mrs", "ms", "miss", "dr", "prof", "sir", "dame", "jr", "sr", "ii", "iii", "iv", "phd", "mba", "md", "esq"]);
const fold = (s: unknown) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function nameTokens(s: unknown): string[] {
  return fold(s).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((t) => t && !HONORIFICS.has(t));
}
const tokEq = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && distance(a, b) <= 1)
  || (a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b));

/** "same": the same tokens (hyphens, case, accents, one typo ignored). "variant": one name is the other minus middle or extra parts. */
export function nameRelation(a: unknown, b: unknown): "same" | "variant" | "none" {
  const ta = nameTokens(a), tb = nameTokens(b);
  if (!ta.length || !tb.length) return "none";
  if (ta.join("") === tb.join("")) return "same";
  if (ta.length < 2 || tb.length < 2) return "none";
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (!tokEq(short[0], long[0])) return "none";
  const used = new Set<number>(); let last = 0;
  for (const t of short) {
    let hit = -1; for (let i = last; i < long.length; i++) if (!used.has(i) && tokEq(t, long[i])) { hit = i; break; }
    if (hit < 0) {
      // "Adu Berekorang" vs "Aduberekorang": a run of the longer name glued together.
      let glued = -1; for (let i = last; i < long.length && glued < 0; i++) for (let j = i + 2; j <= long.length; j++) if (long.slice(i, j).join("") === t) { glued = j - 1; break; }
      if (glued < 0) return "none"; for (let k = last; k <= glued; k++) used.add(k); last = glued + 1; continue;
    }
    used.add(hit); last = hit + 1;
  }
  return used.size === long.length ? "same" : "variant";
}

const STOP = new Set(["the", "of", "and", "a", "an", "at", "in", "for", "fc", "afc", "cf", "sc", "ltd", "limited", "inc", "llc", "plc", "co", "company", "group", "gmbh", "sa", "srl", "university"]);
const words = (s: unknown) => fold(s).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w.length >= 2 && !STOP.has(w));
function overlap(a: unknown, b: unknown): boolean {
  const x = words(a), y = words(b); if (!x.length || !y.length) return false;
  const sx = new Set(x), sy = new Set(y); const inter = [...sx].filter((w) => sy.has(w)).length;
  return inter > 0 && inter / Math.min(sx.size, sy.size) >= 0.5;
}
const yearOf = (s: unknown) => (String(s ?? "").match(/\b(1[89]\d\d|20\d\d)\b/) ?? [])[1] ?? null;
function bornRelation(a: unknown, b: unknown): "same" | "conflict" | "unknown" {
  const ya = yearOf(a), yb = yearOf(b); if (!ya || !yb) return "unknown"; return ya === yb ? "same" : "conflict";
}
const PLATFORM_HOSTS = /(^|\.)(linkedin|facebook|instagram|x|twitter|tiktok|youtube|github|medium|substack|wikipedia|wikidata|crunchbase|google|bing|apple|spotify|soundcloud|bandcamp|behance|dribbble|threads|reddit|pinterest|transfermarkt|fotmob|goal|espn|bbc|imdb)\.[a-z.]+$/;
const isPlatform = (host: string) => PLATFORM_HOSTS.test(host);
/** A generic image (logo, wordmark, icon, svg) is not a shared photo. */
export const thumbOk = (u: unknown) => typeof u === "string" && judgeHero({ url: u, width: 1200, height: 900 }).ok;

export function clusterIdentities(raw: RawIdentity[], max = 5, prefer?: string | null): IdentityOption[] {
  const items = raw.filter((r) => r && r.url).map((r) => ({ ...r, c: canonicalize(r.url), host: canonicalize(r.url).domain, txt: fold(r.text ?? "") }));
  const parent = items.map((_, i) => i); const why = new Map<number, string[]>();
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (i: number, j: number, reason: string) => { const a = find(i), b = find(j); if (a === b) return; const [lo, hi] = a < b ? [a, b] : [b, a]; parent[hi] = lo; why.set(lo, [...(why.get(lo) ?? []), ...(why.get(hi) ?? []), reason]); };
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j]; const nr = nameRelation(a.name, b.name); const br = bornRelation(a.born, b.born);
    if (a.c.canonical === b.c.canonical) { union(i, j, "same page"); continue; }
    if (br === "conflict") continue;
    if (a.qid && b.qid) { if (a.qid === b.qid) union(i, j, `same Wikidata entity ${a.qid}`); continue; }
    if (nr === "none") continue;
    if (thumbOk(a.image) && a.image === b.image) { union(i, j, "same photo"); continue; }
    const links = (x: typeof a, y: typeof a) => !isPlatform(y.host) && y.host.includes(".") && x.txt.includes(y.host);
    if (links(a, b) || links(b, a)) { union(i, j, "one page links to the other's site"); continue; }
    const org = overlap(a.org, b.org); const place = overlap(a.place, b.place); const role = overlap(a.role, b.role);
    if (br === "same" && (nr === "same" || org || place)) { union(i, j, `same name and birth year ${yearOf(a.born)}`); continue; }
    if (org) { union(i, j, `${nr === "same" ? "same name" : "name variant"} at ${String(a.org).slice(0, 40)}`); continue; }
    if (place && role) { union(i, j, `${nr === "same" ? "same name" : "name variant"}, same role and place`); continue; }
    // One page names the other's organisation (their company, club or project), e.g. a GitHub profile listing the startup's repos.
    const orgIn = (x: typeof a, y: typeof a) => { const ow = words(x.org).filter((w) => w.length >= 4); const hay = ` ${words(`${y.what} ${y.role} ${y.org}`).join(" ")} ${y.txt.replace(/[^a-z0-9]+/g, " ")} `; return ow.length > 0 && ow.some((w) => hay.includes(` ${w} `)); };
    if (orgIn(a, b) || orgIn(b, a)) { union(i, j, `${nr === "same" ? "same name" : "name variant"}, the same organisation named on both`); continue; }
    // The same organisation or product described the same way on two sites.
    const wa = new Set(words(a.what)), wb = new Set(words(b.what)); const shared = [...wa].filter((w) => wb.has(w)).length;
    if (nr === "same" && shared >= 4 && shared / Math.min(wa.size, wb.size) >= 0.6) { union(i, j, "same name and description"); continue; }
    // The model's same_as hint only confirms a same-name pair that shares some context; it never merges on its own.
    if (nr === "same" && (place || role) && (a.same_as === j || b.same_as === i)) union(i, j, "same name, shared context");
  }
  const groups = new Map<number, typeof items>();
  items.forEach((it, i) => { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), it]); });
  const out: IdentityOption[] = [];
  for (const [root, g] of [...groups.entries()].sort((x, y) => x[0] - y[0])) {
    const names = g.map((x) => x.name).filter(Boolean);
    // Shown name: the form the visitor typed when one member uses it, else the most common form, else the fullest.
    const freq = (n: string) => names.filter((m) => nameTokens(m).join(" ") === nameTokens(n).join(" ")).length;
    const best = (prefer ? names.find((n) => nameRelation(n, prefer) === "same") : undefined)
      ?? [...names].sort((x, y) => freq(y) - freq(x) || nameTokens(y).length - nameTokens(x).length || y.length - x.length)[0] ?? g[0].name;
    const aliases: string[] = []; for (const n of names) if (!aliases.some((x) => nameRelation(x, n) === "same" && fold(x).replace(/\s+/g, " ") === fold(n).replace(/\s+/g, " "))) aliases.push(n.trim());
    const sources = [...new Set(g.map((x) => x.host).filter(Boolean))];
    out.push({ name: best.trim().slice(0, 90), aliases: aliases.slice(0, 8), what: (g.find((x) => x.what && x.what.trim())?.what ?? "").trim().slice(0, 140), url: g[0].url,
      urls: g.map((x) => x.url), sources, source: sources[0] ?? "", image: g.map((x) => x.image).find((u) => thumbOk(u)) ?? null, members: g.length, why: [...new Set(why.get(root) ?? [])] });
  }
  return out.slice(0, max);
}

/** Wikidata ids for Wikipedia and Wikidata result pages (Wikipedia pageprops API, keyless). url -> Q-id. */
export async function wikiQids(urls: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}; const byLang = new Map<string, { url: string; title: string }[]>();
  for (const u of urls) {
    let x: URL; try { x = new URL(u); } catch { continue; }
    const wd = x.hostname.endsWith("wikidata.org") ? x.pathname.match(/\/(Q\d+)/)?.[1] : null; if (wd) { out[u] = wd; continue; }
    const m = x.hostname.match(/^([a-z]{2,3})(?:\.m)?\.wikipedia\.org$/); const t = x.pathname.match(/^\/wiki\/(.+)$/)?.[1];
    if (m && t) byLang.set(m[1], [...(byLang.get(m[1]) ?? []), { url: u, title: decodeURIComponent(t).replace(/_/g, " ") }]);
  }
  await Promise.all([...byLang.entries()].map(async ([lang, list]) => {
    try {
      const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json&origin=*&titles=${encodeURIComponent(list.map((l) => l.title).join("|"))}`,
        { headers: { "user-agent": "PRmonster/1.0 (identity; founder@stauniverse.tech)" }, signal: AbortSignal.timeout(8000) });
      const d: any = await r.json(); const norm: Record<string, string> = {};
      for (const n of [...(d?.query?.normalized ?? []), ...(d?.query?.redirects ?? [])]) norm[n.from] = n.to;
      const byTitle: Record<string, string> = {}; for (const p of Object.values<any>(d?.query?.pages ?? {})) if (p?.pageprops?.wikibase_item) byTitle[p.title] = p.pageprops.wikibase_item;
      for (const l of list) { let t = l.title; for (let i = 0; i < 3 && norm[t]; i++) t = norm[t]; if (byTitle[t]) out[l.url] = byTitle[t]; }
    } catch { /* no qid: clustering falls back to the other signals */ }
  }));
  return out;
}
