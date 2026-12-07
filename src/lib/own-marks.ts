/**
 * The subject's own places on the web, so a mention sweep never counts them (2026-12-07; known gap in HANDOFF: "the subject's
 * own profiles other than primary_url (their GitHub, Bandcamp, sister sites) can count as mentions"), plus junk pages that
 * only echo a name (DNS and WHOIS lookup pages such as dns.ninja and robtex.com).
 *
 * Own = the primary site, every confirmed identity (kind domain or profile), and every source the scan labelled as the
 * subject's own ("owned" or "profile" origin class) on evidence that matched the subject. Name-only candidate identities
 * never count as own: they are guesses, and treating a stranger's page as "own" would hide a real mention.
 *   - A whole host is own when it is the subject's site (a root URL, or any page of a host labelled "owned").
 *   - On a shared platform (GitHub, LinkedIn, YouTube, Reddit...) only the profile path is own: github.com/programmeradu
 *     owns github.com/programmeradu/*, never all of github.com. A subdomain of its own (tinyruins.bandcamp.com) is a host.
 *   - A profile handle (github.com/x, youtube.com/@x, tiktok.com/@x, reddit.com/user/x, linkedin.com/in/x) also marks posts
 *     by that account (linkedin.com/posts/x_..., a Reddit, YouTube or TikTok post whose author is x) as own.
 * Pure apart from loadOwnMarks (two reads).
 */
type Any = Record<string, any>;
export interface OwnMarks { domains: string[]; prefixes: string[]; handles: string[] }
export const EMPTY_OWN: OwnMarks = { domains: [], prefixes: [], handles: [] };

/** Hosts where many people each have a page: only the profile path is the subject's, never the host. */
export const SHARED_HOSTS = new Set([
  "github.com", "gitlab.com", "bitbucket.org", "linkedin.com", "x.com", "twitter.com", "facebook.com", "instagram.com", "threads.net",
  "tiktok.com", "youtube.com", "reddit.com", "medium.com", "behance.net", "dribbble.com", "soundcloud.com", "music.apple.com",
  "open.spotify.com", "spotify.com", "deezer.com", "bandcamp.com", "substack.com", "patreon.com", "linktr.ee", "about.me",
  "crunchbase.com", "f6s.com", "producthunt.com", "angel.co", "wellfound.com", "foundersbase.com", "indiepa.ge", "himalayas.app",
  "app.foundance.org", "foundance.org", "pinterest.com", "vimeo.com", "twitch.tv", "kaggle.com", "huggingface.co", "dev.to",
  "hashnode.com", "npmjs.com", "pypi.org", "upwork.com", "fiverr.com", "freelancer.com", "wikipedia.org", "cbinsights.com",
]);
/** First path segments that are a section, not a handle, so a profile root takes two segments (linkedin.com/in/x). */
const TWO_SEG = new Set(["in", "company", "school", "showcase", "channel", "c", "user", "u", "me", "people", "profile", "pub", "organization", "org", "projects", "community"]);

/** Bare host: no scheme, no www, no country prefix on a shared platform (cy.linkedin.com -> linkedin.com). */
export function bareHost(u: string): string {
  let h = ""; try { h = new URL(u).hostname.toLowerCase(); } catch { return ""; }
  h = h.replace(/^(www|m|mobile)\./, "");
  const cc = /^[a-z]{2}\.(.+)$/.exec(h); if (cc && SHARED_HOSTS.has(cc[1])) h = cc[1];
  return h;
}
const pathOf = (u: string) => { try { return decodeURIComponent(new URL(u).pathname).toLowerCase().replace(/\/+$/, ""); } catch { return ""; } };
const shared = (h: string) => SHARED_HOSTS.has(h) || h.endsWith(".wikipedia.org");

/** The profile root of a URL on a shared host ("github.com/programmeradu") and its handle, or null for a section page. */
export function profileRoot(u: string): { prefix: string; handle: string | null } | null {
  const h = bareHost(u); const segs = pathOf(u).split("/").filter(Boolean);
  if (!h || !segs.length) return null;
  if (segs[0] === "posts" && segs[1]) { const hd = segs[1].split("_")[0]; return hd.length >= 3 ? { prefix: `${h}/posts/${hd}_`, handle: hd } : null; }
  if (h === "reddit.com" && segs[0] === "r") return null; // a subreddit belongs to its community, not to one person
  let n = TWO_SEG.has(segs[0]) && segs.length >= 2 ? 2 : 1;
  const a = segs.indexOf("artist"); if (a >= 0 && segs.length > a + 1) n = a + 2; // music.apple.com/us/artist/<name>/<id>
  const root = segs.slice(0, n); const last = root[root.length - 1].replace(/^@/, "");
  return { prefix: `${h}/${root.join("/")}`, handle: last.length >= 3 && !/^\d+$/.test(last) && !TWO_SEG.has(last) ? last : null };
}

export interface OwnSource { url: string; kind: "site" | "owned" | "profile" | "domain" }
/** Build the marks from the subject's own URLs (pure). */
export function ownMarksFrom(sources: OwnSource[]): OwnMarks {
  const domains = new Set<string>(); const prefixes = new Set<string>(); const handles = new Set<string>();
  for (const s of sources) {
    const raw = /^https?:\/\//i.test(s.url) ? s.url : `https://${s.url}`; const h = bareHost(raw); if (!h) continue;
    const p = pathOf(raw);
    // A subdomain of its own on a shared platform (tinyruins.bandcamp.com, stagreen.substack.com) is the subject's whole host.
    if (!shared(h) && [...SHARED_HOSTS].some((x) => h.endsWith(`.${x}`))) { domains.add(h); continue; }
    if (!shared(h)) {
      // The subject's own site: a site, a domain identity, an "owned" page, or a root profile URL on a host of its own.
      if (s.kind !== "profile" || !p) { domains.add(h); continue; }
      prefixes.add(`${h}${p}`); continue; // a profile page on a small host that is not in the shared list
    }
    const r = profileRoot(raw); if (!r) continue;
    prefixes.add(r.prefix); if (r.handle) handles.add(r.handle);
    if (h === "linkedin.com" && r.handle && /\/(in|company)\//.test(r.prefix)) prefixes.add(`linkedin.com/posts/${r.handle}_`);
  }
  return { domains: [...domains], prefixes: [...prefixes], handles: [...handles] };
}

/** Is this URL one of the subject's own pages? */
export function isOwn(u: string, m: OwnMarks | null | undefined): boolean {
  if (!m) return false; const h = bareHost(u); if (!h) return false;
  if (m.domains.some((d) => h === d || h.endsWith(`.${d}`))) return true;
  const hp = `${h}${pathOf(u)}`;
  return m.prefixes.some((p) => hp === p || hp.startsWith(p.endsWith("_") ? p : `${p}/`));
}
/** Is this social author (handle, any case, with or without @ or u/) the subject's own account? */
export const isOwnHandle = (handle: string | null | undefined, m: OwnMarks | null | undefined) => {
  const k = String(handle ?? "").trim().toLowerCase().replace(/^(@|u\/|\/u\/)/, ""); return !!k && !!m && m.handles.includes(k);
};

/** Pages that list a name only because a domain or record carries it: DNS, WHOIS and site-value lookups. Never mentions. */
export const JUNK_HOSTS = new Set([
  "dns.ninja", "robtex.com", "who.is", "whois.com", "whois.domaintools.com", "domaintools.com", "dnslytics.com", "viewdns.info",
  "securitytrails.com", "centralops.net", "dnschecker.org", "mxtoolbox.com", "hypestat.com", "siteprice.org", "websiteoutlook.com",
  "sitelike.org", "statvoo.com", "site-stats.org", "websiteinformer.com", "website.informer.com", "whoisology.com", "whoxy.com",
  "domainbigdata.com", "ipaddress.com", "dnsdumpster.com", "host.io", "builtwith.com", "siteindices.com", "urlscan.io",
  "spyonweb.com", "reversewhois.io", "whois.ws", "dnshistory.org", "nslookup.io", "dnsspy.io",
]);
export function isJunk(u: string): boolean {
  const h = bareHost(u); if (!h) return true;
  if ([...JUNK_HOSTS].some((j) => h === j || h.endsWith(`.${j}`)) || /^(whois|dns|nslookup)\./.test(h)) return true;
  return /\/(dns-?lookup|whois|nslookup|domain-?info|reverse-?ip|dns-?records)(\/|$)/i.test(pathOf(u));
}

export interface OwnDb { select<T = any>(table: string, query: string): Promise<T[]> }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The subject's own marks from the DB: primary site, confirmed identities, own-labelled sources on matched evidence. */
export async function loadOwnMarks(db: OwnDb, subjectId: string, primaryUrl?: string | null): Promise<OwnMarks> {
  if (!UUID.test(subjectId)) return EMPTY_OWN;
  const [ids, ev] = await Promise.all([
    db.select<Any>("identities", `subject_id=eq.${subjectId}&state=eq.confirmed&select=kind,url,value&limit=200`).catch(() => [] as Any[]),
    db.select<Any>("evidence_items", `subject_id=eq.${subjectId}&entity_match=eq.matched&select=sources(url,origin_class)&limit=1000`).catch(() => [] as Any[]),
  ]);
  const src: OwnSource[] = [];
  if (primaryUrl) src.push({ url: primaryUrl, kind: "site" });
  for (const i of ids) { const u = String(i.url ?? i.value ?? ""); if (u) src.push({ url: u, kind: i.kind === "domain" ? "domain" : "profile" }); }
  for (const e of ev) { const s = e.sources; if (s?.url && /^https?:/i.test(s.url) && (s.origin_class === "owned" || s.origin_class === "profile")) src.push({ url: s.url, kind: s.origin_class }); }
  return ownMarksFrom(src);
}
