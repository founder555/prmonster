import { marked, type Token } from "marked";
import { inferredScope } from "../../lib/place-fit";
import { domainColumn, hostOf, normUrl, placeKey, siteKey } from "./placekey";
import { AUDIENCE_VERSION, audienceFor } from "./audience";

/**
 * Place Bank seeding from open, maintained lists (item 6, Sam 2026-11-26: seed cheaply from proven open sources first).
 * The lists do the discovery; marked (proven) parses the Markdown ones and the rest ship JSON. What is ours: which lists,
 * how their sections map to our categories, and what is never a place (badges, the list's own repo, social profiles).
 * Every seeded place enters unverified and counts only after the Place Verifier passes it.
 */
export interface SeedCandidate {
  name: string; url: string; submit_url: string | null; category: string; place_type: string | null; pricing: "free" | "freemium" | "paid" | null;
  description: string | null; source_list: string; section: string | null; deadline_at: string | null; regions: string[];
  place_key: string; site_key: string; domain: string | null;
}
export interface SeedSource { id: string; url: string; format: "md" | "volodstaimi" | "submitlist" | "launchdb" | "meetqy" | "devevents"; category: string; place_type?: string; note?: string; /** "global" only when the list itself says its places take anyone worldwide. */ scope?: "global" }

const GH = (repo: string, branch: string, path: string) => `https://raw.githubusercontent.com/${repo}/${branch}/${path}`;
/** The lists (checked 2026-11-26 on GitHub: maintained, on-topic). README lists use their default branch README. */
export const SEED_SOURCES: SeedSource[] = [
  // Directories, launch sites, marketplaces, communities (structured data first: the README copies of these are generated from it).
  { id: "alvinunreal/awesome-submitlist", url: GH("alvinunreal/awesome-submitlist", "main", "data/destinations.json"), format: "submitlist", category: "listing_directory" },
  { id: "volodstaimi/Startup-Launch-List", url: GH("volodstaimi/Startup-Launch-List", "main", "data/directories.json"), format: "volodstaimi", category: "listing_directory" },
  { id: "theshubh77/awesome-saas-directories", url: GH("theshubh77/awesome-saas-directories", "master", "launchdb.json"), format: "launchdb", category: "launch_showcase" },
  { id: "meetqy/awesome-product-launch-platforms", url: GH("meetqy/awesome-product-launch-platforms", "main", "src/links/data.json"), format: "meetqy", category: "launch_showcase" },
  { id: "mmmmingos/where-to-submit-your-startup", url: GH("mmmmingos/where-to-submit-your-startup", "main", "README.md"), format: "md", category: "listing_directory" },
  { id: "mmccaff/PlacesToPostYourStartup", url: GH("mmccaff/PlacesToPostYourStartup", "master", "README.md"), format: "md", category: "launch_showcase" },
  { id: "soGeneri/awesome-launch", url: GH("soGeneri/awesome-launch", "main", "Communities.md"), format: "md", category: "community" },
  { id: "soGeneri/awesome-launch#funding", url: GH("soGeneri/awesome-launch", "main", "Funding.md"), format: "md", category: "grant_program" },
  { id: "mahseema/awesome-saas-directories", url: GH("mahseema/awesome-saas-directories", "main", "README.md"), format: "md", category: "listing_directory" },
  { id: "BossChow/ultimate-submit-list", url: GH("BossChow/ultimate-submit-list", "main", "README.md"), format: "md", category: "listing_directory" },
  { id: "Praneetbrar/startup-launch-platforms", url: GH("Praneetbrar/startup-launch-platforms", "main", "README.md"), format: "md", category: "launch_showcase" },
  { id: "nilandev/startup-directories", url: GH("nilandev/startup-directories", "master", "README.md"), format: "md", category: "listing_directory" },
  { id: "ningshenlo/awesome-product-submission-sites", url: GH("ningshenlo/awesome-product-submission-sites", "main", "README.md"), format: "md", category: "listing_directory" },
  { id: "DirectorySurf/awesome-launch-platforms", url: GH("DirectorySurf/awesome-launch-platforms", "main", "README.md"), format: "md", category: "launch_showcase" },
  { id: "best-of-ai/ai-directories", url: GH("best-of-ai/ai-directories", "main", "README.md"), format: "md", category: "listing_directory", place_type: "ai_directory" },
  { id: "EinGuterWaran/awesome-free-seo-backlinks", url: GH("EinGuterWaran/awesome-free-seo-backlinks", "main", "readme.md"), format: "md", category: "backlink_resource" },
  { id: "sherotree/free-backlink-sources", url: GH("sherotree/free-backlink-sources", "main", "README.md"), format: "md", category: "listing_directory" },
  { id: "praffy07/awesome-startup-directories", url: GH("praffy07/awesome-startup-directories", "main", "README.md"), format: "md", category: "listing_directory" },
  { id: "zenika-open-source/promote-open-source-project", url: GH("zenika-open-source/promote-open-source-project", "main", "README.md"), format: "md", category: "community" },
  { id: "readme-SVG/repo-promotion-guide", url: GH("readme-SVG/repo-promotion-guide", "main", "README.md"), format: "md", category: "community" },
  // Press, press releases, contributed articles.
  { id: "totalinfohub/awesome-press-release-sites", url: GH("totalinfohub/awesome-press-release-sites", "main", "README.md"), format: "md", category: "press_outlet", place_type: "press_release" },
  { id: "totalinfohub/awesome-guest-posting-sites", url: GH("totalinfohub/awesome-guest-posting-sites", "main", "README.md"), format: "md", category: "contributed_article" },
  { id: "malgamves/CommunityWriterPrograms", url: GH("malgamves/CommunityWriterPrograms", "master", "README.md"), format: "md", category: "contributed_article", place_type: "writer_program" },
  { id: "tigthor/PaidCommunityWriterPrograms", url: GH("tigthor/PaidCommunityWriterPrograms", "main", "README.md"), format: "md", category: "contributed_article", place_type: "writer_program" },
  // Newsletters and podcasts (the verifier keeps only those with a route in: link submissions, guest applications).
  { id: "zudochkin/awesome-newsletters", url: GH("zudochkin/awesome-newsletters", "master", "README.md"), format: "md", category: "newsletter" },
  { id: "jondot/awesome-weekly", url: GH("jondot/awesome-weekly", "master", "README.md"), format: "md", category: "newsletter" },
  { id: "rShetty/awesome-podcasts", url: GH("rShetty/awesome-podcasts", "master", "README.md"), format: "md", category: "podcast" },
  { id: "devpato/tech-podcasts-list", url: GH("devpato/tech-podcasts-list", "master", "README.md"), format: "md", category: "podcast" },
  { id: "EngineeringKiosk/GermanTechPodcasts", url: GH("EngineeringKiosk/GermanTechPodcasts", "main", "README.md"), format: "md", category: "podcast" },
  // Speaking, CFPs, hackathons, programs, grants.
  { id: "scraly/developers-conferences-agenda", url: "https://developers.events/all-cfps.json", format: "devevents", category: "speaking_event", place_type: "cfp", note: "open CFPs only" },
  { id: "yegor256/awesome-cfp", url: GH("yegor256/awesome-cfp", "master", "README.md"), format: "md", category: "speaking_event", place_type: "cfp" },
  { id: "Hack-HQ/hackhq", url: GH("Hack-HQ/hackhq", "main", "README.md"), format: "md", category: "grant_program", place_type: "hackathon" },
  { id: "ahmadnassri/awesome-accelerators", url: GH("ahmadnassri/awesome-accelerators", "master", "README.md"), format: "md", category: "grant_program", place_type: "accelerator" },
  { id: "doanbactam/awesome-builder-programs", url: GH("doanbactam/awesome-builder-programs", "main", "README.md"), format: "md", category: "grant_program" },
  { id: "marietta-a/Opportunities-for-Tech-Founders", url: GH("marietta-a/Opportunities-for-Tech-Founders", "main", "README.md"), format: "md", category: "grant_program" },
  { id: "LeoJavaAI/Startup-Grants", url: GH("LeoJavaAI/Startup-Grants", "main", "README.md"), format: "md", category: "grant_program", place_type: "grant" },
  { id: "anu0012/awesome-computer-science-opportunities", url: GH("anu0012/awesome-computer-science-opportunities", "master", "README.md"), format: "md", category: "grant_program" },
  // Design showcases (galleries that take site submissions).
  { id: "noahelhadedy/347-design-inspiration-sites", url: GH("noahelhadedy/347-design-inspiration-sites", "main", "README.md"), format: "md", category: "launch_showcase", place_type: "design_gallery" },
];

/** Section heading -> category (first rule that matches wins; the list's own category otherwise). */
const SECTION_RULES: [RegExp, string, string | null][] = [
  [/podcast/i, "podcast", null], [/newsletter|weekly\b/i, "newsletter", null],
  [/press release|news ?wire|\bpr (distribution|sites)/i, "press_outlet", "press_release"], [/\b(press|media|journalis|news outlets?|publications?)\b/i, "press_outlet", null],
  [/award|competition|contest|prize/i, "award", null], [/hackathon/i, "grant_program", "hackathon"],
  [/\bcfp\b|call for (papers|speakers|proposals)|conference|meetup|speak/i, "speaking_event", null],
  [/grant|accelerator|incubator|fellowship|funding|credits|perks|programs?\b/i, "grant_program", null],
  [/guest post|write for us|writer program|contribut|technical writing/i, "contributed_article", null],
  [/review/i, "review_platform", null], [/launch|showcase|product hunt alternatives/i, "launch_showcase", null],
  [/subreddit|reddit/i, "community", "subreddit"], [/communit|forum|slack|discord|social/i, "community", null],
  [/marketplace|app ?store|extension store|plugin store/i, "marketplace", null],
  [/open call|exhibition|residenc/i, "gallery_exhibition", null], [/gallery|galleries|design inspiration|css award/i, "launch_showcase", "design_gallery"],
  [/backlink|seo|awesome lists?/i, "backlink_resource", null], [/director/i, "listing_directory", null],
];
export function categoryFor(section: string | null, src: Pick<SeedSource, "category" | "place_type">): { category: string; place_type: string | null } {
  if (section) for (const [re, cat, pt] of SECTION_RULES) if (re.test(section)) return { category: cat, place_type: pt ?? (cat === src.category ? src.place_type ?? null : null) };
  return { category: src.category, place_type: src.place_type ?? null };
}

/** Never places: the list's own plumbing, images, social profiles of the list author, link shorteners to the list. */
const NOT_PLACE_HOST = /(^|\.)(shields\.io|img\.shields\.io|badgen\.net|githubusercontent\.com|github\.io\/?$|gitter\.im|travis-ci\.(org|com)|circleci\.com|codecov\.io|opencollective\.com|buymeacoffee\.com|ko-fi\.com|patreon\.com|paypal\.(me|com)|creativecommons\.org|google\.com\/search|web\.archive\.org|wikipedia\.org|imgur\.com|giphy\.com|star-history\.com|api\.star-history\.com|vercel\.app\/api)$/i;
const SOCIAL_PROFILE = /^(twitter\.com|x\.com|linkedin\.com|instagram\.com|facebook\.com|youtube\.com|tiktok\.com|threads\.net)$/;
export function isPlaceUrl(u: string, sourceRepo: string): boolean {
  const n = normUrl(u); if (!n) return false;
  const h = hostOf(n); if (!h || NOT_PLACE_HOST.test(h)) return false;
  if (/\.(png|jpe?g|gif|svg|webp|ico|pdf|zip)$/i.test(new URL(n).pathname)) return false;
  if (h === "github.com") { const p = new URL(n).pathname.split("/").filter(Boolean); if (p.length < 2) return false; if (`${p[0]}/${p[1]}`.toLowerCase() === sourceRepo.toLowerCase()) return false; }
  if (SOCIAL_PROFILE.test(h)) return false;
  return true;
}

const clean = (s: unknown, n: number) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/[*_`#>]+/g, "").replace(/\s+/g, " ").trim().slice(0, n) || null;
const pricingOf = (s: unknown): SeedCandidate["pricing"] => { const t = String(s ?? "").toLowerCase(); return /freemium/.test(t) ? "freemium" : /\bfree\b/.test(t) ? "free" : /paid|\$|€|£/.test(t) ? "paid" : null; };

function make(src: SeedSource, x: { name: unknown; url: string; submit?: string | null; section?: string | null; description?: unknown; pricing?: SeedCandidate["pricing"]; deadline?: string | null; category?: string; place_type?: string | null; regions?: string[] }): SeedCandidate | null {
  if (!isPlaceUrl(x.url, src.id)) return null;
  const url = normUrl(x.url)!; const key = placeKey(url); const site = siteKey(url); if (!key || !site) return null;
  const cat = x.category ? { category: x.category, place_type: x.place_type ?? null } : categoryFor(x.section ?? null, src);
  const submit = x.submit && normUrl(x.submit) && hostOf(normUrl(x.submit)!) ? normUrl(x.submit) : null;
  return { name: clean(x.name, 200) ?? hostOf(url), url, submit_url: submit, category: cat.category, place_type: cat.place_type, pricing: x.pricing ?? null, description: clean(x.description, 400),
    source_list: src.id, section: x.section ? clean(x.section, 80) : null, deadline_at: x.deadline ?? null, regions: x.regions?.length ? x.regions : src.scope === "global" ? ["global"] : inferredScope(String(x.name ?? ""), x.url) /* a list is global only if its source says so (2026-12-05) */, place_key: key, site_key: site, domain: domainColumn(url) };
}

/** Markdown list: the first link of each list item or table row is the place; the nearest heading is its section. */
export function parseMarkdown(src: SeedSource, md: string): SeedCandidate[] {
  const out: SeedCandidate[] = []; let section: string | null = null;
  const firstLink = (toks: any[] | undefined): { href: string; text: string } | null => {
    for (const t of toks ?? []) {
      if (t.type === "link" && /^https?:/i.test(t.href)) return { href: t.href, text: t.text };
      if (t.type === "html") { const m = /href="(https?:[^"]+)"[^>]*>([^<]*)/i.exec(t.raw ?? ""); if (m) return { href: m[1], text: m[2] }; }
      const inner = firstLink(t.tokens); if (inner) return inner;
    }
    return null;
  };
  const textOf = (toks: any[] | undefined): string => (toks ?? []).map((t: any) => t.tokens ? textOf(t.tokens) : t.text ?? "").join(" ");
  const htmlRows = (raw: string) => {
    // A list written as an HTML table or list: the first link of each row or item is the place.
    for (const m of raw.matchAll(/<(tr|li)\b[\s\S]*?<\/\1>/gi)) { const a = /href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(m[0]); if (!a) continue;
      const c = make(src, { name: a[2], url: a[1], section, description: m[0] }); if (c) out.push(c); }
  };
  const walk = (tokens: Token[]) => {
    for (const t of tokens as any[]) {
      if (t.type === "heading") { section = clean(t.text, 120);
        // "## 5: https://site.example/" style lists name the place in the heading itself.
        const l = firstLink(t.tokens); if (l && !/^#/.test(l.href)) { const c = make(src, { name: l.text, url: l.href, section: null }); if (c) out.push(c); }
        continue; }
      if (t.type === "paragraph" && /提交|submit|apply|add (your|a) /i.test(t.text ?? "") && out.length) { const l = firstLink(t.tokens); const last = out[out.length - 1];
        if (l && last && !last.submit_url && last.domain && normUrl(l.href) && hostOf(l.href) === last.domain) last.submit_url = normUrl(l.href); continue; }
      if (t.type === "html") { htmlRows(t.raw ?? ""); continue; }
      if (t.type === "blockquote") { walk(t.tokens ?? []); continue; }
      if (t.type === "list") { for (const it of t.items) { const l = firstLink(it.tokens); if (l) { const c = make(src, { name: l.text, url: l.href, section, description: textOf(it.tokens).replace(l.text, "") }); if (c) out.push(c); }
        // nested lists keep the current section
        for (const sub of (it.tokens ?? []).filter((x: any) => x.type === "list")) walk([sub]); } continue; }
      if (t.type === "table") { for (const row of t.rows) { let l: { href: string; text: string } | null = null; for (const cell of row) { l = firstLink(cell.tokens); if (l) break; }
        if (l) { const c = make(src, { name: l.text, url: l.href, section, description: row.map((cl: any) => cl.text).join(" | "), pricing: pricingOf(row.map((cl: any) => cl.text).join(" ")) }); if (c) out.push(c); } } continue; }
    }
  };
  walk(marked.lexer(md));
  return out;
}

const VOLO_CAT: [RegExp, string, string | null][] = [[/review/i, "review_platform", null], [/community/i, "community", null], [/marketplace/i, "marketplace", null], [/press/i, "press_outlet", null],
  [/design/i, "listing_directory", "design_directory"], [/ai directory/i, "listing_directory", "ai_directory"], [/acquire/i, "marketplace", "acquisition_marketplace"]];
const SUBMITLIST_TYPE: Record<string, [string, string | null]> = { subreddit: ["community", "subreddit"], github: ["backlink_resource", "awesome_list"], directory: ["listing_directory", null],
  citation: ["listing_directory", "citation"], marketplace: ["marketplace", null], newsletter: ["newsletter", null], community: ["community", null], "product-launch-site": ["launch_showcase", null] };

/** Parse one fetched source into candidates. */
export function parseSource(src: SeedSource, body: string, now = Date.now()): SeedCandidate[] {
  if (src.format === "md") return parseMarkdown(src, body);
  const d = JSON.parse(body); const out: (SeedCandidate | null)[] = [];
  if (src.format === "volodstaimi") for (const x of d as any[]) { const m = VOLO_CAT.find(([re]) => re.test(String(x.category ?? "")));
    out.push(make(src, { name: x.name, url: x.url, description: x.description, pricing: pricingOf(x.pricing), section: x.category, category: m?.[1] ?? "listing_directory", place_type: m?.[2] ?? null, regions: /international/i.test(x.category) ? ["international"] : undefined })); }
  if (src.format === "submitlist") for (const x of (d.destinations ?? []) as any[]) { const [cat, pt] = SUBMITLIST_TYPE[x.type] ?? ["listing_directory", null];
    out.push(make(src, { name: x.name, url: x.submission_url && x.type === "subreddit" ? x.submission_url : x.website_url ?? x.submission_url, submit: x.submission_url, description: [x.description, x.audience].filter(Boolean).join(" "),
      pricing: x.pricing === "free" ? "free" : x.pricing === "paid" ? "paid" : null, section: x.type, category: cat, place_type: pt })); }
  if (src.format === "launchdb") for (const x of d as any[]) out.push(make(src, { name: x.name, url: x.submission_link, submit: x.submission_link, description: x.description, category: "launch_showcase" }));
  if (src.format === "meetqy") for (const x of d as any[]) out.push(make(src, { name: x.name, url: x.href, submit: /submit|form/i.test(x.tag ?? "") || /submit/.test(x.href) ? x.href : null, description: x.description, pricing: pricingOf(x.tag), category: "launch_showcase" }));
  if (src.format === "devevents") for (const x of d as any[]) { if (!(Number(x.untilDate) > now)) continue;
    out.push(make(src, { name: `${x.conf?.name ?? "Conference"} (call for speakers)`, url: x.link, submit: x.link, description: [x.conf?.location, x.conf?.hyperlink].filter(Boolean).join(" | "),
      deadline: new Date(Number(x.untilDate)).toISOString(), category: "speaking_event", place_type: "cfp", regions: x.conf?.location && !/online/i.test(x.conf.location) ? [String(x.conf.location).slice(0, 60)] : ["global"] })); }
  return out.filter((c): c is SeedCandidate => !!c);
}

/** Merge candidates from every list: one per site and category, the first list's data kept, every source list recorded. */
export function mergeCandidates(all: SeedCandidate[]): (SeedCandidate & { source_lists: string[] })[] {
  const by = new Map<string, SeedCandidate & { source_lists: string[] }>();
  for (const c of all) { const k = `${c.site_key}|${c.category}`; const e = by.get(k);
    if (!e) { by.set(k, { ...c, source_lists: [c.source_list] }); continue; }
    // Same site named twice (home page and its submit page): keep the shorter key as the place, the other as its route.
    if (c.place_key.length < e.place_key.length) { e.submit_url ??= e.url; e.url = c.url; e.place_key = c.place_key; }
    if (!e.source_lists.includes(c.source_list)) e.source_lists.push(c.source_list);
    e.submit_url ??= c.submit_url; e.description ??= c.description; e.pricing ??= c.pricing; e.deadline_at ??= c.deadline_at; }
  return [...by.values()];
}

/** A seeded candidate as a destinations row (unverified; counted only once the verifier passes it). */
export function seedRow(c: SeedCandidate & { source_lists: string[] }) {
  // Who it is for (audience.ts), so matchBank can reach it: segments from its category/type/list, topics from its own words.
  const a = audienceFor({ category: c.category, place_type: c.place_type, source_lists: c.source_lists, section: c.section, name: c.name, description: c.description });
  return { name: c.name, official_url: c.url, domain: c.domain, place_key: c.place_key, channel_type: c.category, category: c.category, place_type: c.place_type, submit_url: c.submit_url,
    segments: a.segments, audience_topics: a.topics, audience_source: AUDIENCE_VERSION, geographies: c.regions, submission_kind: c.category === "community" ? "community_post" : c.pricing === "paid" ? "paid" : c.pricing === "free" ? "free_listing" : "unknown",
    cost_note: c.pricing, fit_notes: c.description, evidence_url: null, discovered_by: "seed_list", freshness_state: "seed_unverified", verified_at: null, times_matched: 0,
    deadline_at: c.deadline_at, source_lists: c.source_lists, counted: false, next_verify_at: new Date().toISOString() };
}
