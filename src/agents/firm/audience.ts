import { SEGMENTS } from "./catalog";

/**
 * Who a seeded or mission place is for (Place Bank, 2026-11-26: Sam approved tagging the seeded places so they can match
 * briefs). matchBank selects places whose segments or audience_topics overlap the subject's, so a place with neither never
 * reaches a brief. Deterministic and ours (policy): which segments each category, place type, source list and mission
 * serves, plus keyword hints read from the place's own name, list section and description. No model call.
 * Version tag written to destinations.audience_source so a backfill can be told apart (and undone) later.
 */
export const AUDIENCE_VERSION = "audience_map:v1";
type Seg = (typeof SEGMENTS)[number];
const S = (...x: Seg[]) => x;

/** Base audience of each category. The seed lists are startup / software lists, so the defaults lean that way. */
export const CATEGORY_SEGMENTS: Record<string, Seg[]> = {
  listing_directory: S("saas", "startup_founder", "ai_tool", "mobile_app", "developer_tool"),
  launch_showcase: S("saas", "startup_founder", "ai_tool", "mobile_app", "developer_tool", "hardware_maker"),
  review_platform: S("saas", "ai_tool", "mobile_app", "agency_consultancy"),
  marketplace: S("saas", "developer_tool", "mobile_app", "ai_tool"),
  community: S("startup_founder", "saas", "developer_tool"),
  backlink_resource: S("saas", "startup_founder"),
  grant_program: S("startup_founder"),
  podcast: S("professional_expert", "startup_founder"),
  newsletter: S("startup_founder", "saas"),
  speaking_event: S("professional_expert", "developer_tool", "researcher_academic"),
  contributed_article: S("professional_expert", "author_writer"),
  press_outlet: S("startup_founder", "saas"),
  award: S("startup_founder", "saas"),
  journalist: S("startup_founder", "professional_expert"),
  gallery_exhibition: S("artist_visual"),
  research_deposit: S("researcher_academic"),
};

/** A place type narrows the audience and replaces the category's base (a subreddit fits only what its topic says). */
export const TYPE_SEGMENTS: Record<string, Seg[]> = {
  subreddit: [],
  awesome_list: S("developer_tool"),
  ai_directory: S("ai_tool", "saas", "startup_founder"),
  design_directory: S("saas", "agency_consultancy", "artist_visual", "creator", "developer_tool", "ai_tool", "mobile_app"),
  design_gallery: S("saas", "agency_consultancy", "artist_visual", "creator", "developer_tool", "ai_tool", "mobile_app"),
  hackathon: S("developer_tool", "startup_founder", "ai_tool", "researcher_academic"),
  accelerator: S("startup_founder", "saas", "ai_tool"),
  grant: S("startup_founder", "nonprofit"),
  writer_program: S("developer_tool", "professional_expert", "author_writer"),
  cfp: S("professional_expert", "developer_tool", "researcher_academic"),
  press_release: S("startup_founder", "saas", "ecommerce_brand", "agency_consultancy", "local_service"),
  acquisition_marketplace: S("saas", "startup_founder"),
  // mission place types
  guest_podcast: S("professional_expert", "startup_founder", "author_writer"),
  pitch_desk: S("startup_founder", "saas", "professional_expert"),
  link_submission: S("startup_founder", "saas", "developer_tool", "creator"),
  guest_post: S("professional_expert", "author_writer", "startup_founder"),
  open_call: S("artist_visual", "creator"),
  music_blog: S("musician"), playlist: S("musician"), radio: S("musician"),
  local_press: S("local_service", "startup_founder", "nonprofit", "food_beverage", "travel_hospitality", "real_estate"),
};

/** Source lists whose audience is narrower than their category says (replace) or adds to it (add), with topic tags. */
export const LIST_HINTS: Record<string, { segments: Seg[]; topics?: string[]; replace?: boolean }> = {
  "rShetty/awesome-podcasts": { segments: S("developer_tool", "professional_expert"), topics: ["software development", "technology"], replace: true },
  "devpato/tech-podcasts-list": { segments: S("developer_tool", "professional_expert"), topics: ["software development", "technology"], replace: true },
  "EngineeringKiosk/GermanTechPodcasts": { segments: S("developer_tool", "professional_expert"), topics: ["software development", "technology"], replace: true },
  "zudochkin/awesome-newsletters": { segments: S("developer_tool", "professional_expert"), topics: ["software development"], replace: true },
  "jondot/awesome-weekly": { segments: S("developer_tool", "professional_expert"), topics: ["software development"], replace: true },
  "anu0012/awesome-computer-science-opportunities": { segments: S("researcher_academic", "developer_tool"), topics: ["computer science"], replace: true },
  "tigthor/PaidCommunityWriterPrograms": { segments: S("developer_tool", "professional_expert", "author_writer"), topics: ["technical writing"], replace: true },
  "malgamves/CommunityWriterPrograms": { segments: S("developer_tool", "professional_expert", "author_writer"), topics: ["technical writing"], replace: true },
  "zenika-open-source/promote-open-source-project": { segments: S("developer_tool"), topics: ["open source"], replace: true },
  "readme-SVG/repo-promotion-guide": { segments: S("developer_tool"), topics: ["open source"], replace: true },
  "doanbactam/awesome-builder-programs": { segments: S("startup_founder", "saas", "ai_tool", "developer_tool"), topics: ["startups"], replace: true },
  "marietta-a/Opportunities-for-Tech-Founders": { segments: S("startup_founder"), topics: ["startups"] },
  "LeoJavaAI/Startup-Grants": { segments: S("startup_founder"), topics: ["startups"] },
  "ahmadnassri/awesome-accelerators": { segments: S("startup_founder"), topics: ["startups"] },
  "soGeneri/awesome-launch#funding": { segments: S("startup_founder"), topics: ["startups"] },
  "best-of-ai/ai-directories": { segments: S("ai_tool"), topics: ["ai"] },
  "theshubh77/awesome-saas-directories": { segments: S("saas"), topics: ["saas"] },
  "mahseema/awesome-saas-directories": { segments: S("saas"), topics: ["saas"] },
  "scraly/developers-conferences-agenda": { segments: S("developer_tool", "professional_expert"), topics: ["software development"], replace: true },
  "yegor256/awesome-cfp": { segments: S("developer_tool", "professional_expert", "researcher_academic"), topics: ["software development"], replace: true },
  "Hack-HQ/hackhq": { segments: S("developer_tool", "startup_founder"), topics: ["hackathons"] },
  "totalinfohub/awesome-press-release-sites": { segments: S("startup_founder", "saas", "ecommerce_brand", "agency_consultancy", "local_service"), topics: ["press releases"] },
};

/** Mission for_entities (missions.ts) -> segments. */
export const ENTITY_SEGMENTS: Record<string, Seg[]> = {
  person: S("professional_expert", "author_writer", "creator"), company: S("startup_founder", "saas", "ecommerce_brand", "agency_consultancy"),
  founder: S("startup_founder"), expert: S("professional_expert"), author: S("author_writer"), creative: S("artist_visual", "creator"),
  product: S("saas", "mobile_app", "ai_tool", "hardware_maker"), developer: S("developer_tool"), nonprofit: S("nonprofit"), researcher: S("researcher_academic"),
  artist: S("artist_visual"), photographer: S("artist_visual", "creator"), musician: S("musician"), creator: S("creator"),
  local: S("local_service", "food_beverage", "travel_hospitality", "real_estate", "health_wellness"),
};

/** Keyword hints from a place's own words (name, list section, description). Word-bounded; boilerplate stripped first. */
const KEYWORD_SEGMENTS: [RegExp, Seg][] = [
  [/\bsaas\b|\bb2b software\b|\bsoftware (vendors?|companies|products?)\b/i, "saas"],
  [/\bstartups?\b|\bfounders?\b|\bentrepreneur|\bindie ?hack|\bside ?projects?\b|\bbootstrap/i, "startup_founder"],
  [/\bai\b|\bartificial intelligence\b|\bmachine learning\b|\bllms?\b|\bgpt\b|\bchatgpt\b|\bgenerative\b/i, "ai_tool"],
  [/\bdevelopers?\b|\bprogramming\b|\bdevops\b|\bopen[- ]source\b|\bcoding\b|\bsoftware engineer|\bjavascript\b|\bpython\b|\brust\b|\bgolang\b|\bweb dev/i, "developer_tool"],
  [/\bgam(e|es|ing)\b|\bgamedev\b|\bindie games?\b/i, "game_studio"],
  [/\bmusic(ians?)?\b|\bsongwriters?\b|\bbands?\b|\bhip[- ]?hop\b|\bplaylists?\b/i, "musician"],
  [/\bartists?\b|\bartworks?\b|\bfine art\b|\billustrat|\bpainting\b|\bphotograph/i, "artist_visual"],
  [/\bmobile\b|\bios\b|\biphone\b|\bandroid\b|\bapp store\b|\bmobile apps?\b/i, "mobile_app"],
  [/\bfintech\b|\bfinance\b|\bcrypto|\bblockchain\b|\bweb3\b|\binvest(ing|ors?)\b|\btrading\b|\bbanking\b/i, "fintech"],
  [/\bhealth\b|\bfitness\b|\bwellness\b|\bmedical\b|\bmental health\b|\bhealthcare\b/i, "health_wellness"],
  [/\beducation(al)?\b|\bedtech\b|\bteachers?\b|\bstudents?\b|\be-?learning\b/i, "education"],
  [/\be-?commerce\b|\bshopify\b|\bdropshipping\b|\betsy\b|\bonline stores?\b|\bd2c\b|\bdtc\b/i, "ecommerce_brand"],
  [/\bmarketing\b|\bagenc(y|ies)\b|\bseo\b|\bconsult(ing|ants?|ancy)\b/i, "agency_consultancy"],
  [/\bcontent creat|\byoutube(rs)?\b|\bcreators?\b|\binfluencers?\b|\bblogg(ers?|ing)\b|\bstreamers?\b|\bnewsletter writers?\b/i, "creator"],
  [/\bwriters?\b|\bwriting\b|\bauthors?\b|\bpublishing\b/i, "author_writer"],
  [/\bscien(ce|tists?)\b|\bresearch(ers)?\b|\bacademi[ac]\b|\bphd\b|\bcomputer science\b/i, "researcher_academic"],
  [/\bclimate\b|\bsustainab|\bclean ?tech\b|\brenewable|\bsolar\b|\benergy\b/i, "climate_energy"],
  [/\btravel\b|\bhotels?\b|\btourism\b|\bhospitality\b/i, "travel_hospitality"],
  [/\bfood\b|\brestaurants?\b|\bcooking\b|\brecipes?\b|\bbeverages?\b|\bcoffee\b/i, "food_beverage"],
  [/\breal estate\b|\bpropert(y|ies)\b|\brealtors?\b/i, "real_estate"],
  [/\bnon-?profits?\b|\bcharit(y|ies)\b|\bngos?\b/i, "nonprofit"],
  [/\bhardware\b|\brobotics?\b|\b3d print|\belectronics\b|\barduino\b|\braspberry pi\b/i, "hardware_maker"],
  [/\btransport(ation)?\b|\bmobility\b|\btransit\b|\bautomotive\b|\belectric vehicles?\b/i, "mobility_transport"],
  [/\blocal (business(es)?|companies|services?)\b|\bsmall business(es)?\b/i, "local_service"],
  [/\bexecutives?\b|\bthought leaders?(ship)?\b|\bcoach(es|ing)?\b|\bconsultants?\b/i, "professional_expert"],
];

/** Topic tags (the classifier writes short lowercase topics such as 'ai', 'saas', 'react', 'public transport'). */
const KEYWORD_TOPICS: [RegExp, string][] = [
  [/\bai\b|\bartificial intelligence\b|\bgenerative ai\b|\bllms?\b/i, "ai"], [/\bmachine learning\b/i, "machine learning"], [/\bsaas\b/i, "saas"],
  [/\bstartups?\b/i, "startups"], [/\bopen[- ]source\b/i, "open source"], [/\bno-?code\b|\blow-?code\b/i, "no-code"], [/\bproductivity\b/i, "productivity"],
  [/\bweb dev(elopment)?\b|\bfront-?end\b/i, "web development"], [/\bjavascript\b|\bnode\.?js\b/i, "javascript"], [/\breact\b/i, "react"], [/\bcss\b/i, "css"],
  [/\bpython\b/i, "python"], [/\brust\b/i, "rust"], [/\bgolang\b|\bgo language\b/i, "go"], [/\bdevops\b|\bsre\b/i, "devops"], [/\b(cyber)?security\b|\binfosec\b/i, "security"],
  [/\bdata science\b|\banalytics\b/i, "data science"], [/\bdesign\b|\bux\b|\bui\b/i, "design"], [/\bmarketing\b/i, "marketing"], [/\bseo\b/i, "seo"],
  [/\bfintech\b/i, "fintech"], [/\bblockchain\b/i, "blockchain"], [/\bweb3\b/i, "web3"], [/\bcrypto(currency)?\b/i, "crypto"],
  [/\bgam(e|es|ing)\b/i, "gaming"], [/\bmusic\b/i, "music"], [/\bphotograph/i, "photography"], [/\bartists?\b|\bfine art\b|\bart (galler(y|ies)|communit(y|ies)|prints?)\b/i, "art"],
  [/\bhealth\b/i, "health"], [/\bfitness\b/i, "fitness"], [/\beducation\b|\bedtech\b/i, "education"], [/\bclimate\b/i, "climate"], [/\bsustainab/i, "sustainability"],
  [/\bpublic transport\b|\btransit\b/i, "public transport"], [/\bmobility\b/i, "mobility"], [/\btravel\b/i, "travel"], [/\bfood\b/i, "food"],
  [/\be-?commerce\b/i, "e-commerce"], [/\bmobile apps?\b|\bios\b|\bandroid\b/i, "mobile apps"], [/\bchrome extensions?\b|\bbrowser extensions?\b/i, "browser extensions"],
  [/\bproduct launch(es)?\b|\blaunch(ing)? (your )?product/i, "product launch"], [/\bcontent creat|\bcreator economy\b/i, "content creation"], [/\bpodcast/i, "podcasting"],
];

/** Boilerplate the lists append to every row ("Relevant to creators working in this subject"): never a signal. */
const BOILERPLATE = /relevant to creators working in this subject[^.]*\.?|community posting restrictions apply\.?|software creators whose projects match the scope of [^.]*\.?/gi;
const VALID = new Set<string>(SEGMENTS);

export interface AudienceIn { category: string | null; place_type?: string | null; source_lists?: string[] | null; section?: string | null; name?: string | null; description?: string | null; mission?: string | null; for_entities?: string[] | null }
export interface Audience { segments: string[]; topics: string[] }

/** The name of a list-type place as topic words: "owner/awesome-react-components" -> "react components", "r/IndieGaming" -> "indiegaming". */
function nameTopic(name: string | null | undefined, placeType: string | null | undefined): string | null {
  if (!name) return null;
  if (placeType === "awesome_list") { const n = name.split("/").pop()!.toLowerCase().replace(/^awesome[-_ ]?/, "").replace(/[-_]+/g, " ").trim(); return n && n.length <= 40 ? n : null; }
  if (placeType === "subreddit") { const n = name.replace(/^\/?r\//i, "").toLowerCase().trim(); return n && n.length <= 40 ? n : null; }
  return null;
}

export function audienceFor(x: AudienceIn): Audience {
  const cat = x.category ?? ""; const pt = x.place_type ?? null;
  const segs = new Set<string>(); const topics = new Set<string>();
  const base = pt && pt in TYPE_SEGMENTS ? TYPE_SEGMENTS[pt] : CATEGORY_SEGMENTS[cat] ?? [];
  const lists = (x.source_lists ?? []).filter(Boolean);
  const hints = lists.map((l) => LIST_HINTS[l]).filter(Boolean);
  // A list that narrows its places replaces the base, unless the place type already narrowed it.
  const replaced = !(pt && pt in TYPE_SEGMENTS) && hints.length > 0 && hints.every((h) => h.replace);
  if (!replaced) base.forEach((s) => segs.add(s));
  for (const h of hints) { h.segments.forEach((s) => segs.add(s)); (h.topics ?? []).forEach((t) => topics.add(t)); }
  for (const e of x.for_entities ?? []) (ENTITY_SEGMENTS[e] ?? []).forEach((s) => segs.add(s));
  const words = [x.name, x.section, x.description].filter(Boolean).join(" . ").replace(BOILERPLATE, " ");
  for (const [re, s] of KEYWORD_SEGMENTS) if (re.test(words)) segs.add(s);
  for (const [re, t] of KEYWORD_TOPICS) if (re.test(words)) topics.add(t);
  const nt = nameTopic(x.name, pt); if (nt) topics.add(nt);
  return { segments: [...segs].filter((s) => VALID.has(s)).sort(), topics: [...topics].slice(0, 8) };
}

/** Audience of a mission's places (its for_entities and place type; per-place words are added when the row is built). */
export function missionAudience(m: { category: string; place_type: string | null; for_entities: string[] }, name?: string | null): Audience {
  return audienceFor({ category: m.category, place_type: m.place_type, for_entities: m.for_entities, name });
}
