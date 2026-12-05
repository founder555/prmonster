import type { Db } from "../../lib/db";
import { inferredScope } from "../../lib/place-fit";

/**
 * Place Bank harvest on Exa Websets: Exa does the search, criteria checks and enrichment (proven tool);
 * this file holds only our domain mapping: which query and criteria each grid cell gets, and how a
 * verified Webset item becomes a destinations row (dedupe by domain + category, honest status).
 */
export const CATEGORY_TEXT: Record<string, string> = {
  listing_directory: "directories and listing sites where they can add a profile or listing", review_platform: "review and comparison platforms where they can list and collect reviews",
  launch_showcase: "launch platforms and product showcases where they can submit a launch", award: "awards and rankings with open entries or nominations",
  press_outlet: "publications and blogs that accept story pitches, tips or press releases", podcast: "podcasts that accept guest applications",
  speaking_event: "conferences, meetups and events with open calls for speakers", contributed_article: "publications that accept guest posts or contributed articles",
  community: "online communities where members can share or launch their work", newsletter: "newsletters that accept submissions or features",
  marketplace: "marketplaces and app stores where they can list", gallery_exhibition: "galleries, exhibitions and open calls for work",
  grant_program: "grants, accelerators and programs with open applications", research_deposit: "repositories and archives that accept deposits",
  backlink_resource: "resource pages, curated lists and tool roundups that accept suggestions",
};

export const SEGMENT_TEXT: Record<string, string> = {
  saas: "SaaS and business software products", mobile_app: "mobile apps (iOS or Android)", ai_tool: "AI tools and AI products", developer_tool: "developer tools, APIs and open-source projects",
  ecommerce_brand: "ecommerce and direct-to-consumer brands", local_service: "local service businesses", agency_consultancy: "agencies and consultancies", startup_founder: "startups and their founders",
  nonprofit: "nonprofits and charities", artist_visual: "visual artists, illustrators and photographers", musician: "musicians and bands", author_writer: "authors and writers",
  researcher_academic: "researchers and academics", creator: "online creators and influencers", professional_expert: "professionals and subject-matter experts", hardware_maker: "hardware products and makers",
  game_studio: "video games and game studios", fintech: "fintech products and companies", health_wellness: "health and wellness products and practitioners", education: "education and edtech products",
  mobility_transport: "mobility and transport products", travel_hospitality: "travel and hospitality businesses", food_beverage: "food and beverage brands", real_estate: "real estate businesses and proptech",
  climate_energy: "climate and energy companies",
};

/** Legacy websets (created before the segment-fit criterion) get a keyword check so off-segment sites are not tagged to the segment. */
const SEGMENT_KW: Record<string, RegExp> = {
  saas: /\b(saas|software|tools?|apps?|startups?|products?|b2b|tech|ai|platforms?|developers?|business)\b/,
  mobile_app: /\b(apps?|mobile|ios|android|software|tools?|startups?|indie|products?|developers?|games?|tech|ai)\b/,
  ai_tool: /\b(ai|artificial intelligence|gpt|llm|machine learning|tools?|software|saas|apps?|startups?)\b/,
  developer_tool: /\b(developers?|dev|api|apis|open[- ]source|github|software|tools?|programming|code|saas)\b/,
  startup_founder: /\b(startups?|founders?|entrepreneurs?|saas|products?|tech|business|small business|innovation)\b/,
};

export function websetRequest(cell: { id: string; segment: string; category: string }, count: number) {
  const who = SEGMENT_TEXT[cell.segment] ?? cell.segment.replace(/_/g, " ");
  return {
    externalId: `${cell.id}:${Date.now()}`,
    search: { query: `${CATEGORY_TEXT[cell.category] ?? cell.category}, for ${who}`, count,
      entity: { type: "custom", description: "A website that accepts submissions, listings, pitches or applications" },
      criteria: [
        { description: `The site has a public way to submit, list, pitch or apply (a form, a submission page, an email route or an application).` },
        { description: "The site is active: content or submissions from the last 12 months." },
        { description: `The site's listings, audience or accepted submissions are relevant to ${who} (not only to an unrelated industry).` }] },
    enrichments: [{ description: "URL of the page where you submit, list, pitch or apply", format: "url" },
      { description: "Is it free or paid? If paid, the price as stated", format: "text" },
      { description: "How to submit, in one sentence", format: "text" },
      { description: "Main topics or audience of the site, comma separated", format: "text" },
      { description: "Country or region it serves, or global", format: "text" }],
    metadata: { cell: cell.id },
  };
}

const DEFAULT_KIND: Record<string, string> = { contributed_article: "editorial_pitch", press_outlet: "editorial_pitch", podcast: "application", speaking_event: "application", award: "application",
  grant_program: "application", gallery_exhibition: "application", community: "community_post" };
function submissionKind(category: string, cost: string) {
  const c = cost.toLowerCase(); const free = /\bfree\b/.test(c); const paid = /paid|\$|€|£|\/mo|per month|fee/.test(c);
  if (paid && !free) return "paid";
  return DEFAULT_KIND[category] ?? (free ? "free_listing" : "unknown");
}
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
/** Slice without leaving half a surrogate pair (Postgres rejects lone surrogates in JSON). */
const cut = (s: unknown, n: number) => Array.from(String(s ?? "")).slice(0, n).join("").replace(/\u0000/g, "");

export type ExaRest = (method: string, path: string, body?: unknown) => Promise<any>;

/** Ingest one finished webset into destinations. Safe to rerun: rows dedupe on (domain, category). */
export async function ingestWebset(db: Db, exa: ExaRest, cell: { id: string; segment: string; category: string; places_found?: number }, websetId: string) {
  const ws = await exa("GET", `/websets/${websetId}`);
  if (ws.status !== "idle") return { pending: true, status: ws.status };
  const enrichKey: Record<string, string> = {};
  for (const e of ws.enrichments ?? []) {
    const d = String(e.description ?? "").toLowerCase();
    enrichKey[e.id] = d.startsWith("url of the page") ? "url" : d.startsWith("is it free") ? "cost" : d.startsWith("how to submit") ? "how" : d.startsWith("main topics") ? "topics" : d.startsWith("country") ? "region" : "other";
  }
  const criteria = (ws.searches ?? []).reduce((m: number, s: any) => Math.max(m, (s.criteria ?? []).length), 0);
  const searchCost = (ws.searches ?? []).reduce((t: number, s: any) => t + (Number(s.costDollars?.total) || 0), 0);
  const items: any[] = []; let cursor: string | null = null; let pages = 0;
  do { const page: any = await exa("GET", `/websets/${websetId}/items?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`); items.push(...(page.data ?? [])); cursor = page.hasMore ? page.nextCursor : null; }
  while (cursor && ++pages < 10);

  const rows = new Map<string, any>(); let rejected = 0; let offSegment = 0;
  for (const it of items) {
    if (!(it.evaluations ?? []).length || !(it.evaluations ?? []).every((e: any) => e.satisfied === "yes")) { rejected++; continue; }
    const en: Record<string, string> = {};
    for (const r of it.enrichments ?? []) { const k = enrichKey[r.enrichmentId]; if (k && r.status === "completed" && r.result?.[0] != null) en[k] = String(r.result[0]).trim(); }
    const pageUrl: string | undefined = it.properties?.url;
    const url = /^https?:\/\//.test(en.url ?? "") ? en.url : pageUrl; if (!url) continue;
    const dom = hostOf(url) || hostOf(pageUrl ?? ""); if (!dom || rows.has(dom)) continue;
    const title = it.properties?.custom?.title ?? it.properties?.company?.name ?? null;
    const desc = String(it.properties?.description ?? "");
    const topics = (en.topics ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 8).map((t) => cut(t, 40));
    const kw = SEGMENT_KW[cell.segment];
    const fits = criteria >= 3 || !kw || kw.test(`${title ?? ""} ${desc} ${en.topics ?? ""} ${en.how ?? ""}`.toLowerCase());
    if (!fits) offSegment++;
    const region = en.region ?? "";
    rows.set(dom, {
      name: cut(title || dom, 200), official_url: url, domain: dom, channel_type: cell.category, category: cell.category,
      // Off-segment sites still enter the bank, untagged, so topic matching can surface them where they fit.
      segments: fits ? [cell.segment] : [], audience_topics: topics,
      // Scope with evidence (2026-12-05): a region named = regional; "worldwide" stated by the enrichment = global; nothing = its own
      // name/address, else unknown (never global by default).
      geographies: region && !/global|worldwide|international|online|anywhere/i.test(region) ? [cut(region, 60)] : region ? ["global"] : inferredScope(title || dom, url),
      submission_kind: submissionKind(cell.category, en.cost ?? ""), how_to: en.how ? cut(en.how, 600) : null, access_notes: en.how ? cut(en.how, 600) : null,
      cost_note: en.cost ? cut(en.cost, 200) : null, fit_notes: cut(desc, 400) || null, evidence_url: pageUrl ?? null,
      evidence_passage: cut((it.evaluations ?? []).map((e: any) => e.reasoning).filter(Boolean).join(" "), 800) || null,
      // Exa checked the criteria against the page; our team has not opened it yet. Scans' critics promote it.
      discovered_by: "exa_websets", freshness_state: "seed_unverified", verified_at: null, times_matched: 0,
    });
  }
  // Existing rows for the same domain + category: merge the segment tag instead of duplicating.
  const doms = [...rows.keys()]; let merged = 0;
  for (let i = 0; i < doms.length; i += 60) {
    const chunk = doms.slice(i, i + 60);
    const ex = await db.select<{ id: string; domain: string; segments: string[] }>("destinations", `category=eq.${cell.category}&domain=in.(${chunk.map((d) => `"${d}"`).join(",")})&select=id,domain,segments`);
    for (const e of ex) {
      const r = rows.get(e.domain); rows.delete(e.domain); if (!r) continue;
      const segs = [...new Set([...(e.segments ?? []), ...r.segments])];
      if (segs.length !== (e.segments ?? []).length) { await db.update("destinations", `id=eq.${e.id}`, { segments: segs }); merged++; }
    }
  }
  const fresh = [...rows.values()];
  const inserted = fresh.length ? await db.insert<{ id: string }>("destinations", fresh, { upsertOn: "domain,category", ignoreDuplicates: true }) : [];
  const note = `webset ${websetId}; items ${items.length}; added ${inserted.length}; merged ${merged}; off-segment ${offSegment}; rejected ${rejected}; Exa search cost $${searchCost.toFixed(2)} (costDollars; enrichment compute not itemized by API)`;
  await db.update("harvest_cells", `id=eq.${cell.id}`, { places_found: (cell.places_found ?? 0) + inserted.length, ingested_at: new Date().toISOString(), cost_usd: Math.round(searchCost * 10000) / 10000, notes: note });
  return { pending: false, items: items.length, added: inserted.length, merged, offSegment, rejected, searchCost };
}
