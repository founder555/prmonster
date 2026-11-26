/**
 * Category mix for the Place Bank match (item 6). How much each kind of place matters for each kind of subject is ours
 * (policy); the order is not: places are drawn by weighted fair share (each pick goes to the category with the most
 * weight per place already picked), and inside a category the best-evidenced place first. Verified places lead; places
 * not yet checked still appear, below them. Gating statuses (dead, parked, spam, no_route) never appear.
 */
const W = (o: Record<string, number>) => o;
const BASE = W({ listing_directory: 1, review_platform: 1, launch_showcase: 1, award: 1, press_outlet: 1, journalist: 1, podcast: 1, speaking_event: 1, contributed_article: 1, community: 1,
  newsletter: 1, marketplace: 0.6, gallery_exhibition: 0.4, grant_program: 1, research_deposit: 0.3, backlink_resource: 0.5 });
export const SEGMENT_WEIGHTS: Record<string, Record<string, number>> = {
  saas: W({ launch_showcase: 3, listing_directory: 2.5, review_platform: 2.5, community: 1.5, newsletter: 1.5, contributed_article: 1.5, marketplace: 1.5, podcast: 1, press_outlet: 1, award: 1, speaking_event: 1, grant_program: 1, backlink_resource: 1 }),
  ai_tool: W({ launch_showcase: 3, listing_directory: 3, review_platform: 2, community: 1.5, newsletter: 1.5, contributed_article: 1, press_outlet: 1, award: 1, podcast: 1, backlink_resource: 1 }),
  developer_tool: W({ launch_showcase: 2.5, community: 2.5, listing_directory: 2, newsletter: 2, contributed_article: 2, speaking_event: 2, backlink_resource: 2, podcast: 1.5, review_platform: 1.5 }),
  mobile_app: W({ launch_showcase: 3, listing_directory: 2.5, review_platform: 2, marketplace: 2, community: 1.5, press_outlet: 1.5, newsletter: 1, award: 1 }),
  startup_founder: W({ grant_program: 2.5, press_outlet: 2, podcast: 2, speaking_event: 2, award: 2, launch_showcase: 1.5, listing_directory: 1.5, contributed_article: 1.5, newsletter: 1.2 }),
  ecommerce_brand: W({ press_outlet: 2, award: 1.5, listing_directory: 1.5, marketplace: 2, review_platform: 2, podcast: 1, newsletter: 1.2, community: 1 }),
  local_service: W({ listing_directory: 3, review_platform: 3, press_outlet: 2, award: 1.5, community: 1 }),
  agency_consultancy: W({ listing_directory: 2.5, review_platform: 2.5, award: 2, contributed_article: 2, podcast: 2, speaking_event: 2, press_outlet: 1.5 }),
  nonprofit: W({ grant_program: 3, press_outlet: 2, award: 2, podcast: 1.5, speaking_event: 1.5, community: 1.5, listing_directory: 1 }),
  artist_visual: W({ gallery_exhibition: 3.5, award: 2.5, grant_program: 2.5, press_outlet: 1.5, community: 1.2, listing_directory: 0.8, podcast: 0.8, launch_showcase: 0.5 }),
  musician: W({ press_outlet: 3, podcast: 1.2, community: 1.2, award: 1.5, grant_program: 1.5, listing_directory: 0.8, newsletter: 1, speaking_event: 0.5, launch_showcase: 0.2, review_platform: 0.2 }),
  author_writer: W({ contributed_article: 3, podcast: 2.5, press_outlet: 2, award: 2, speaking_event: 1.5, newsletter: 1.5, grant_program: 1.5, listing_directory: 0.8 }),
  researcher_academic: W({ research_deposit: 3, speaking_event: 3, contributed_article: 2.5, grant_program: 2.5, podcast: 1.5, press_outlet: 1.5, award: 1.5 }),
  creator: W({ community: 2.5, podcast: 2, newsletter: 2, press_outlet: 1.5, award: 1.5, listing_directory: 1, launch_showcase: 1 }),
  professional_expert: W({ podcast: 3, speaking_event: 3, contributed_article: 2.5, press_outlet: 2, award: 1.5, newsletter: 1, listing_directory: 1 }),
  hardware_maker: W({ launch_showcase: 2.5, press_outlet: 2, award: 2, community: 2, grant_program: 1.5, listing_directory: 1.5, review_platform: 1.5 }),
  game_studio: W({ press_outlet: 2.5, launch_showcase: 2, community: 2.5, award: 2, marketplace: 2, speaking_event: 1.5, grant_program: 1.5, podcast: 1 }),
  fintech: W({ press_outlet: 2, award: 2, listing_directory: 2, review_platform: 2, podcast: 1.5, speaking_event: 1.5, grant_program: 1.5, launch_showcase: 1.5 }),
  health_wellness: W({ press_outlet: 2, podcast: 2, listing_directory: 2, review_platform: 1.5, award: 1.5, contributed_article: 1.5, grant_program: 1 }),
  education: W({ listing_directory: 2, press_outlet: 1.5, award: 2, grant_program: 2, podcast: 1.5, speaking_event: 1.5, contributed_article: 1.5, review_platform: 1.5 }),
  mobility_transport: W({ press_outlet: 2, award: 2, grant_program: 2, speaking_event: 2, launch_showcase: 1.5, listing_directory: 1.5, podcast: 1 }),
  travel_hospitality: W({ listing_directory: 2.5, review_platform: 3, press_outlet: 2, award: 1.5, contributed_article: 1, podcast: 1 }),
  food_beverage: W({ press_outlet: 2.5, award: 2, review_platform: 2, listing_directory: 2, marketplace: 1.5, podcast: 1 }),
  real_estate: W({ listing_directory: 2.5, review_platform: 2, press_outlet: 2, award: 1.5, podcast: 1, speaking_event: 1 }),
  climate_energy: W({ grant_program: 3, award: 2, press_outlet: 2, speaking_event: 2, podcast: 1.5, launch_showcase: 1, listing_directory: 1 }),
};
const KIND_WEIGHTS: Record<string, Record<string, number>> = {
  person: W({ podcast: 2.5, speaking_event: 2.5, contributed_article: 2, press_outlet: 2, award: 1.5, journalist: 1.5 }),
  creative_work: W({ press_outlet: 2, award: 2, gallery_exhibition: 2, grant_program: 1.5 }),
  organisation: W({ grant_program: 2, press_outlet: 1.5, award: 1.5 }),
};
/** place types that only fit some subjects (a playlist is for musicians, an open call for artists). */
const TYPE_FOR: Record<string, string[]> = { playlist: ["musician"], music_blog: ["musician"], radio: ["musician", "author_writer", "professional_expert", "startup_founder", "nonprofit"], open_call: ["artist_visual", "creator"],
  design_gallery: ["saas", "agency_consultancy", "artist_visual", "creator", "developer_tool", "ai_tool", "mobile_app"], citation: ["local_service", "agency_consultancy", "travel_hospitality", "food_beverage", "real_estate", "health_wellness"],
  writer_program: ["developer_tool", "professional_expert", "author_writer", "saas", "ai_tool"], hackathon: ["developer_tool", "startup_founder", "ai_tool", "researcher_academic"],
  subreddit: [], awesome_list: ["developer_tool", "ai_tool", "saas"] };

export function weightsFor(profile: { entity_kind: string; segments: string[] }): Record<string, number> {
  const segs = profile.segments.map((x) => SEGMENT_WEIGHTS[x]).filter(Boolean);
  // A category none of the subject's segments names still appears, at a low share (0.4); with no known segment, every category weighs the same.
  const out: Record<string, number> = Object.fromEntries(Object.keys(BASE).map((c) => [c, segs.length ? Math.max(0.4, ...segs.map((w) => w[c] ?? 0)) : BASE[c]]));
  for (const [c, w] of Object.entries(KIND_WEIGHTS[profile.entity_kind] ?? {})) out[c] = Math.max(out[c] ?? 0, w);
  return out;
}

const STATUS_FACTOR: Record<string, number> = { verified: 1, needs_review: 0.55, closed: 0.12, pay_to_play: 0.25 };
export interface MixRow { category: string | null; channel_type: string; place_type?: string | null; verify_status?: string | null; audience_match?: boolean | null; segments?: string[]; times_matched: number; deadline_at?: string | null }

/** Score of one place for this subject (inside its category). */
export function placeScore(r: MixRow, profile: { segments: string[] }, now = Date.now()) {
  let s = STATUS_FACTOR[r.verify_status ?? ""] ?? 0.6;
  if (r.audience_match === true) s *= 1.25; else if (r.audience_match === false) s *= 0.6;
  if (r.segments?.some((x) => profile.segments.includes(x))) s *= 1.2;
  const fit = r.place_type ? TYPE_FOR[r.place_type] : undefined;
  if (fit) s *= fit.length === 0 ? 0.35 : fit.some((x) => profile.segments.includes(x)) ? 1.3 : 0.25;
  if (r.deadline_at) { const d = Date.parse(r.deadline_at); if (d < now) s *= 0.1; else if (d - now < 21 * 864e5) s *= 1.15; }
  return s;
}

/** Order the matched places: weighted fair share across categories, best place first within each. Gating statuses removed. */
export function mixOrder<T extends MixRow>(rows: T[], profile: { entity_kind: string; segments: string[] }, limit = rows.length, now = Date.now()): T[] {
  const gate = new Set(["dead", "parked", "spam", "no_route"]); const w = weightsFor(profile);
  const by = new Map<string, { s: number; r: T }[]>();
  for (const r of rows) { if (gate.has(r.verify_status ?? "")) continue; const c = r.category ?? r.channel_type; (by.get(c) ?? by.set(c, []).get(c)!).push({ s: placeScore(r, profile, now), r }); }
  for (const l of by.values()) l.sort((a, b) => b.s - a.s || b.r.times_matched - a.r.times_matched);
  const taken: Record<string, number> = {}; const out: T[] = [];
  while (out.length < limit) {
    let best: string | null = null; let bestV = -1;
    for (const [c, l] of by) { if (!l.length) continue; const v = ((w[c] ?? 0.5) * l[0].s) / ((taken[c] ?? 0) + 1); if (v > bestV) { bestV = v; best = c; } }
    if (!best) break; out.push(by.get(best)!.shift()!.r); taken[best] = (taken[best] ?? 0) + 1;
  }
  return out;
}
