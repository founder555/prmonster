/**
 * Place Bank fit (2026-12-05, Sam: "global places are awesome but there has to be a fit. And not every place qualifies to
 * be a global place. Our agents need to be smarter."). Pure, no model call, no DB. Used by matchBank (brief), by the match
 * plan (autodraft) before the per-subject judge, and by tools/retag-scope.ts.
 *
 * Why (the Kate Adu-Frimpong scan, 117e204e): a Ghana ushering agency was matched to There's An AI For That, the Alchemy
 * Dapp Store and the Cyprus Tech Ecosystem Map, because (1) 9,074 of 9,721 bank rows said "global" by default, (2) a bank
 * row's segments were the discovering subject's, widened on every duplicate, and (3) "professional_expert" alone admitted
 * a row. So:
 *   1. Scope: a row is global only when tagged global AND its own name and address do not name a country (a name or ccTLD
 *      that says "Cyprus" makes it a Cyprus place whatever the tag says). Empty or "unknown" = unknown = not global.
 *   2. Region gate: a regional place needs the subject inside its regions (countries, or a bloc such as EU or Africa); a
 *      subject without a known region only gets global places; an unknown-scope place never matches.
 *   3. Who they are: a place whose own name/address says it is for a kind of thing (AI tools, dapps, software and startups,
 *      blogs, courses, developers, music, research, galleries, real estate) needs a subject that is that kind of thing.
 *   4. Topic: a shared segment other than professional_expert, or a shared topic. professional_expert alone never qualifies.
 */
import ct from "countries-and-timezones";

export type Scope = "global" | "regional" | "unknown";
export interface FitPlace { name?: string | null; official_url?: string | null; url?: string | null; domain?: string | null; category?: string | null; channel_type?: string | null;
  place_type?: string | null; segments?: string[] | null; audience_topics?: string[] | null; geographies?: string[] | null }
export interface FitProfile { entity_kind?: string | null; segments?: string[] | null; topics?: string[] | null; regions?: string[] | null; one_line?: string | null }
export interface Fit { ok: boolean; why: string; scope: Scope; regions: string[]; score: number; local: boolean }

/** Segments that say what someone does for a living rather than what they are; alone they admit nothing. */
export const GENERIC_SEGMENTS = new Set(["professional_expert"]);
/** Segments that mean the subject has a product (software, app, device, game, shop). */
export const PRODUCT_SEGMENTS = new Set(["saas", "mobile_app", "ai_tool", "developer_tool", "hardware_maker", "game_studio", "ecommerce_brand"]);

// ---------- regions ----------
const ALIASES: Record<string, string> = { uk: "GB", "u.k.": "GB", "united kingdom": "GB", "great britain": "GB", britain: "GB", england: "GB", scotland: "GB", wales: "GB",
  usa: "US", "u.s.": "US", "u.s.a.": "US", us: "US", "united states": "US", "united states of america": "US", uae: "AE", "czech republic": "CZ", türkiye: "TR", "south korea": "KR",
  russia: "RU", "the netherlands": "NL", holland: "NL", "ivory coast": "CI", "côte d'ivoire": "CI", "hong kong": "HK", macedonia: "MK", burma: "MM", vietnam: "VN" };
const COUNTRY: Record<string, string> = (() => { const m: Record<string, string> = { ...ALIASES };
  for (const c of Object.values(ct.getAllCountries()) as { id: string; name: string }[]) m[c.name.toLowerCase()] = c.id; return m; })();
const ISO = new Set(Object.values(COUNTRY));
const EU = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
const EUROPE = [...EU, "GB", "NO", "CH", "IS", "UA", "RS", "AL", "BA", "ME", "MK", "MD", "LI", "MC", "AD", "SM", "BY", "TR", "XK"];
const AFRICA = ["DZ", "AO", "BJ", "BW", "BF", "BI", "CV", "CM", "CF", "TD", "KM", "CG", "CD", "CI", "DJ", "EG", "GQ", "ER", "SZ", "ET", "GA", "GM", "GH", "GN", "GW", "KE", "LS", "LR", "LY", "MG",
  "MW", "ML", "MR", "MU", "MA", "MZ", "NA", "NE", "NG", "RW", "ST", "SN", "SC", "SL", "SO", "ZA", "SS", "SD", "TZ", "TG", "TN", "UG", "ZM", "ZW"];
const WEST_AFRICA = ["BJ", "BF", "CV", "CI", "GM", "GH", "GN", "GW", "LR", "ML", "MR", "NE", "NG", "SN", "SL", "TG"];
const EAST_AFRICA = ["BI", "DJ", "ER", "ET", "KE", "RW", "SO", "SS", "TZ", "UG"];
const MENA = ["DZ", "BH", "EG", "IR", "IQ", "IL", "JO", "KW", "LB", "LY", "MA", "OM", "PS", "QA", "SA", "SY", "TN", "AE", "YE", "CY"];
const NORDICS = ["DK", "FI", "IS", "NO", "SE"];
const LATAM = ["AR", "BO", "BR", "CL", "CO", "CR", "CU", "DO", "EC", "SV", "GT", "HN", "MX", "NI", "PA", "PY", "PE", "PR", "UY", "VE"];
const ASIA = ["AF", "BD", "BT", "BN", "KH", "CN", "IN", "ID", "JP", "KZ", "KG", "LA", "MY", "MV", "MN", "MM", "NP", "KP", "PK", "PH", "SG", "KR", "LK", "TW", "TJ", "TH", "TL", "TM", "UZ", "VN", "HK"];
const SEA = ["BN", "KH", "ID", "LA", "MY", "MM", "PH", "SG", "TH", "TL", "VN"];
const BLOCS: Record<string, string[]> = { eu: EU, "european union": EU, europe: EUROPE, emea: [...EUROPE, ...MENA, ...AFRICA], africa: AFRICA, "sub-saharan africa": AFRICA.filter((x) => !["DZ", "EG", "LY", "MA", "TN"].includes(x)),
  "west africa": WEST_AFRICA, ecowas: WEST_AFRICA, "east africa": EAST_AFRICA, mena: MENA, "middle east": MENA, gcc: ["BH", "KW", "OM", "QA", "SA", "AE"], nordics: NORDICS, scandinavia: ["DK", "NO", "SE"],
  "latin america": LATAM, latam: LATAM, "south america": LATAM.filter((x) => !["MX", "CR", "CU", "DO", "SV", "GT", "HN", "NI", "PA", "PR"].includes(x)), "north america": ["US", "CA", "MX"],
  asia: ASIA, apac: [...ASIA, "AU", "NZ"], "asia pacific": [...ASIA, "AU", "NZ"], "southeast asia": SEA, oceania: ["AU", "NZ", "FJ", "PG"], anz: ["AU", "NZ"], dach: ["DE", "AT", "CH"], benelux: ["BE", "NL", "LU"],
  commonwealth: ["GB", "CA", "AU", "NZ", "IN", "GH", "NG", "KE", "ZA", "CY", "MT", "SG", "MY", "JM", "TT", "UG", "TZ", "ZM", "RW", "CM", "BW", "NA", "MW", "MU", "SL", "GM"] };
const GLOBAL_WORDS = /^(global|worldwide|world|international|anywhere|online|remote|any country|all countries)$/i;

/** One region word or phrase to country codes ("Ghana" -> [GH], "EU" -> 27, "Nicosia, Cyprus" -> [CY]). [] when unknown. */
export function regionCodes(x: string): string[] {
  const s = String(x ?? "").trim(); if (!s) return [];
  if (/^[A-Z]{2}$/.test(s) && ISO.has(s)) return [s];
  const k = s.toLowerCase().replace(/^the /, "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (BLOCS[k]) return BLOCS[k]; if (COUNTRY[k]) return [COUNTRY[k]];
  for (const part of k.split(/,|\/|\||\s+-\s+/).map((p) => p.trim()).reverse()) { if (COUNTRY[part]) return [COUNTRY[part]]; if (BLOCS[part]) return BLOCS[part]; }
  return [];
}
const isGlobalWord = (g: string) => GLOBAL_WORDS.test(String(g ?? "").trim());
const isUnknownWord = (g: string) => /^(unknown|unclear|n\/?a|)$/i.test(String(g ?? "").trim());

// Country names in a place's own name or address. Words that are also common English or US states are left out.
const AMBIGUOUS = new Set(["georgia", "jordan", "chad", "turkey", "guinea", "jersey", "niger", "mali", "oman", "togo", "peru", "cuba", "malta", "panama", "dominica", "grenada", "montserrat",
  "us", "usa", "america", "india", "china", "japan", "monaco", "france", "canada"]);
// A few of the AMBIGUOUS ones are still safe as whole words with a capital in a place's name; they are matched case-sensitively below.
const CASED = ["India", "China", "Japan", "France", "Canada", "Malta", "Peru", "Cuba", "Panama", "USA", "Oman", "Togo", "Mali", "Monaco"];
const NAME_RX = new RegExp(`\\b(${Object.keys(COUNTRY).filter((n) => n.length >= 4 && !AMBIGUOUS.has(n)).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "gi");
const CASED_RX = new RegExp(`\\b(${CASED.join("|")})\\b`, "g");
const DEMONYM: Record<string, string> = { cypriot: "CY", ghanaian: "GH", nigerian: "NG", kenyan: "KE", "south african": "ZA", british: "GB", canadian: "CA", australian: "AU", german: "DE",
  french: "FR", italian: "IT", spanish: "ES", greek: "GR", irish: "IE", dutch: "NL", swedish: "SE", finnish: "FI", danish: "DK", norwegian: "NO", polish: "PL", portuguese: "PT", indian: "IN",
  egyptian: "EG", rwandan: "RW", ugandan: "UG", tanzanian: "TZ", ethiopian: "ET", israeli: "IL", lebanese: "LB", emirati: "AE", saudi: "SA", turkish: "TR", maltese: "MT", estonian: "EE",
  romanian: "RO", bulgarian: "BG", brazilian: "BR", mexican: "MX", argentine: "AR", chilean: "CL", colombian: "CO", japanese: "JP", chinese: "CN", korean: "KR", singaporean: "SG",
  malaysian: "MY", indonesian: "ID", filipino: "PH", vietnamese: "VN", pakistani: "PK", bangladeshi: "BD", "new zealand": "NZ", kiwi: "NZ", zambian: "ZM", zimbabwean: "ZW", senegalese: "SN", ivorian: "CI", cameroonian: "CM", moroccan: "MA", tunisian: "TN", algerian: "DZ" };
const DEMONYM_RX = new RegExp(`\\b(${Object.keys(DEMONYM).join("|")})\\b`, "gi");
const CITY: Record<string, string> = { accra: "GH", kumasi: "GH", lagos: "NG", abuja: "NG", nairobi: "KE", kigali: "RW", kampala: "UG", johannesburg: "ZA", "cape town": "ZA", cairo: "EG",
  nicosia: "CY", limassol: "CY", larnaca: "CY", paphos: "CY", london: "GB", manchester: "GB", dublin: "IE", berlin: "DE", munich: "DE", paris: "FR", amsterdam: "NL", stockholm: "SE", helsinki: "FI",
  copenhagen: "DK", oslo: "NO", madrid: "ES", barcelona: "ES", lisbon: "PT", milan: "IT", athens: "GR", warsaw: "PL", tallinn: "EE", toronto: "CA", montreal: "CA", vancouver: "CA",
  "new york": "US", nyc: "US", "san francisco": "US", "silicon valley": "US", "bay area": "US", seattle: "US", boston: "US", chicago: "US", austin: "US", "los angeles": "US", miami: "US",
  sydney: "AU", melbourne: "AU", auckland: "NZ", singapore: "SG", dubai: "AE", "abu dhabi": "AE", riyadh: "SA", "tel aviv": "IL", bangalore: "IN", bengaluru: "IN", mumbai: "IN", delhi: "IN",
  tokyo: "JP", seoul: "KR", "hong kong": "HK", "são paulo": "BR", "sao paulo": "BR", "mexico city": "MX", "buenos aires": "AR" };
const CITY_RX = new RegExp(`\\b(${Object.keys(CITY).sort((a, b) => b.length - a.length).join("|")})\\b`, "gi");
/** ccTLDs used as generic tech domains; they say nothing about where a place is. */
const GENERIC_TLD = new Set(["io", "ai", "co", "me", "tv", "fm", "ly", "to", "gg", "so", "sh", "cc", "ws", "la", "im", "vc", "gd", "ac", "app", "dev", "xyz", "is", "it", "am", "nu", "tk", "ml", "ga", "cf", "pw", "id", "in", "us", "st", "lu", "bz", "mu", "ms", "re", "sc", "do", "fyi", "one"]);
const hostOf = (u: string | null | undefined) => { try { return new URL(String(u)).hostname.toLowerCase().replace(/^www\./, ""); } catch { return String(u ?? "").toLowerCase().replace(/^www\./, ""); } };

/** Countries a place's OWN name and address name (never its how-to text, which another subject's agent wrote). */
export function localityOf(p: Pick<FitPlace, "name" | "official_url" | "url" | "domain">): { codes: string[]; why: string | null } {
  const name = String(p.name ?? ""); const host = p.domain ? String(p.domain).toLowerCase() : hostOf(p.official_url ?? p.url);
  const hits = new Map<string, string>();
  for (const m of name.matchAll(NAME_RX)) { const c = COUNTRY[m[1].toLowerCase()]; if (c) hits.set(c, `its name says "${m[1]}"`); }
  for (const m of name.matchAll(CASED_RX)) { const c = COUNTRY[m[1].toLowerCase()]; if (c) hits.set(c, `its name says "${m[1]}"`); }
  for (const m of name.matchAll(DEMONYM_RX)) { const c = DEMONYM[m[1].toLowerCase()]; if (c) hits.set(c, `its name says "${m[1]}"`); }
  for (const m of name.matchAll(CITY_RX)) { const c = CITY[m[1].toLowerCase()]; if (c) hits.set(c, `its name says "${m[1]}"`); }
  // Hosts: "cyprus" or "ghana" inside the host itself (thetechisland.org has neither; ecosystem.cyprus.example would).
  for (const [n, c] of Object.entries(COUNTRY)) if (n.length >= 5 && !AMBIGUOUS.has(n) && !n.includes(" ") && host.split(/[.-]/).includes(n)) hits.set(c, `its address has "${n}"`);
  const labels = host.split("."); const tld = labels[labels.length - 1] ?? ""; const sld = labels[labels.length - 2] ?? "";
  if (/^[a-z]{2}$/.test(tld) && !GENERIC_TLD.has(tld)) { const c = tld === "uk" ? "GB" : tld.toUpperCase(); if (ISO.has(c)) hits.set(c, `its address ends in .${tld}`); }
  else if (/^[a-z]{2}$/.test(tld) && ["gov", "gob", "gouv", "go", "ac", "edu", "org", "com", "co", "or", "ne"].includes(sld) && labels.length >= 3) { const c = tld.toUpperCase(); if (ISO.has(c)) hits.set(c, `its address ends in .${sld}.${tld}`); }
  // "techisland": the Cyprus tech ecosystem body. Known local brands whose names do not say the country.
  for (const [k, c] of Object.entries(KNOWN_LOCAL)) if (host === k || host.endsWith(`.${k}`)) hits.set(c, `${k} is a ${c} body`);
  const codes = [...hits.keys()];
  return { codes, why: codes.length ? [...hits.values()][0] : null };
}
const KNOWN_LOCAL: Record<string, string> = { "thetechisland.org": "CY", "techisland.org": "CY", "cyprusinno.com": "CY", "ideacy.net": "CY", "investcyprus.org.cy": "CY", "cyprus-mail.com": "CY", "philenews.com": "CY",
  "myjoyonline.com": "GH", "ghanaweb.com": "GH", "thebftonline.com": "GH", "citinewsroom.com": "GH", "pulse.com.gh": "GH", "betakit.com": "CA", "montrealgazette.com": "CA" };

/** A place's scope as the matcher must treat it: tagged regions win; "global" only when its own name and address name no country. */
export function placeScope(p: FitPlace): { scope: Scope; regions: string[]; why: string } {
  const geos = (p.geographies ?? []).map(String).map((g) => g.trim()).filter(Boolean);
  const named = geos.filter((g) => !isGlobalWord(g) && !isUnknownWord(g));
  if (named.length) { const codes = [...new Set(named.flatMap(regionCodes))]; return codes.length ? { scope: "regional", regions: codes, why: `tagged ${named.join(", ")}` } : { scope: "unknown", regions: [], why: `region "${named.join(", ")}" not recognised` }; }
  if (geos.some(isGlobalWord)) { const loc = localityOf(p); return loc.codes.length ? { scope: "regional", regions: loc.codes, why: `tagged global, but ${loc.why}` } : { scope: "global", regions: [], why: "tagged global; its name and address name no country" }; }
  return { scope: "unknown", regions: [], why: "no region known" };
}

// ---------- who it is for ----------
interface Need { id: string; place: RegExp; label: string; has: (s: SubjectFacts) => boolean }
interface SubjectFacts { segs: Set<string>; text: string; kind: string }
const T = (rx: RegExp) => (s: SubjectFacts) => rx.test(s.text);
const anySeg = (...x: string[]) => (s: SubjectFacts) => x.some((k) => s.segs.has(k));
const hasProduct = (s: SubjectFacts) => [...s.segs].some((k) => PRODUCT_SEGMENTS.has(k)) || /\b(app|software|saas|platform|product|tool|startup)\b/.test(s.text);
/**
 * A startup, for the startup need (F6S, Crunchbase, Startup Stash, accelerators). "Founder" alone is not enough
 * (2026-12-05, Kate Adu-Frimpong: "founder of ushering agency" matched F6S, Crunchbase and Hugging Face Startups): every
 * small business has a founder. It takes the startup_founder label, a product (hasProduct), the word startup, or "founder"
 * together with a tech or funding signal.
 */
const TECH_SIGNAL = /\b(saas|apps?|software|platforms?|tech|technology|fintech|edtech|healthtech|proptech|agritech|insurtech|climate ?tech|deep ?tech|ai|machine learning|api|developer tools?|funding rounds?|seed rounds?|pre-?seed|series [a-c]|venture[- ]backed|vc[- ]backed|accelerator|incubator)\b/;
const isStartup = (s: SubjectFacts) => s.segs.has("startup_founder") || hasProduct(s) || /\bstart-?ups?\b/.test(s.text)
  || (/\b(co-?)?founders?\b/.test(s.text) && TECH_SIGNAL.test(s.text));
const NEEDS: Need[] = [
  { id: "ai_product", label: "AI tools", place: /\b(ai|a\.i\.)\s+(tools?|apps?|directory|directories|for that|products?|startups?)\b|\bai[- ]tools?\b|theresanaiforthat|futurepedia|toolify|aitoolsdirectory|aiagentsdirectory|ai agents? (directory|list)/i,
    has: (s) => s.segs.has("ai_tool") || /\b(ai|artificial intelligence|machine learning|llm|gpt|ai agents?)\b/.test(s.text) && hasProduct(s) },
  { id: "web3", label: "crypto and web3 projects", place: /\b(dapps?|web3|crypto|blockchain|solana|ethereum|nft|defi|onchain|on-chain|tokens?|dappradar|coindesk|blockworks|cointelegraph)\b/i,
    has: T(/\b(web3|crypto|blockchain|solana|ethereum|nft|defi|dapp|token|bitcoin|onchain|stablecoin)/) },
  { id: "software", label: "software and app products", place: /\b(saas|software|apps?\b|app store|product hunt|producthunt|betalist|alternativeto|saashub|capterra|g2\.com|getapp|indie ?hackers|launch(?:es|ing)? (?:your )?(?:product|startup|app|tool))\b/i,
    has: hasProduct },
  { id: "startup", label: "startups", place: /\b(start-?ups?|founders? directory|accelerators?|incubators?|venture|vc\b|seed fund|ecosystem map|dealroom|crunchbase|f6s)\b/i,
    has: isStartup },
  { id: "developer", label: "developers and code", place: /\b(developers?|devs?|javascript|typescript|css|react|vue|github|open[- ]source|programming|coding|frontend|front-end|web dev(?:elopment)?|smashing|hacker ?news|[a-z]+js)\b/i,
    has: (s) => s.segs.has("developer_tool") || /\b(software|developer|programming|code|coding|web dev|javascript|css|react|engineer|open source|frontend|api)\b/.test(s.text) },
  { id: "blog", label: "blogs and feeds", place: /\b(blogs?|blogroll|rss|feeds?|feedspot|ooh\.directory|bloglovin|blogarama|newsletters? directory)\b/i,
    has: (s) => s.segs.has("author_writer") || s.segs.has("creator") || /\b(blog|blogger|newsletter|writer|substack|essays?)\b/.test(s.text) },
  { id: "course", label: "courses and teaching", place: /\b(courses?|class ?central|mooc|udemy|coursera|bootcamps?|e-?learning|tutorials? directory)\b/i,
    has: (s) => s.segs.has("education") || /\b(course|teach|teacher|tutor|training|curriculum|education|instructor|lecturer)\b/.test(s.text) },
  { id: "music", label: "music", place: /\b(music|playlists?|band|bands|songs?|spotify|soundcloud|bandcamp|radio|hip-?hop|indie music|record label)\b/i, has: (s) => s.segs.has("musician") || /\b(music|musician|singer|band|producer|dj|rapper|artist)\b/.test(s.text) },
  { id: "research", label: "research", place: /\b(preprints?|arxiv|zenodo|ssrn|journals?|peer[- ]review|research papers?)\b/i, has: (s) => s.segs.has("researcher_academic") || /\b(research|researcher|academic|phd|scientist|professor|paper)\b/.test(s.text) },
  { id: "art", label: "visual art", place: /\b(gallery|galleries|art prize|juried|exhibitions?|artists? (?:directory|open call)|illustration|photography awards?)\b/i, has: (s) => s.segs.has("artist_visual") || s.segs.has("creator") || /\b(artist|art|painter|photographer|illustrat|design)\w*/.test(s.text) },
  { id: "real_estate", label: "real estate", place: /\b(real estate|property|properties|biggerpockets|realtors?|landlords?)\b/i, has: (s) => s.segs.has("real_estate") || /\b(real estate|property|realtor|landlord)\b/.test(s.text) },
  { id: "game", label: "games", place: /\b(games?|gaming|indie ?dev|itch\.io|steam)\b/i, has: (s) => s.segs.has("game_studio") || /\b(game|gaming)\b/.test(s.text) },
];
const CATEGORY_NEEDS: Record<string, string> = { research_deposit: "research", gallery_exhibition: "art" };
const KNOWN_NEEDS: Record<string, string[]> = { "ooh.directory": ["blog"], "feedspot.com": ["blog"], "classcentral.com": ["course"], "theresanaiforthat.com": ["ai_product"],
  "producthunt.com": ["software"], "betalist.com": ["software"], "alternativeto.net": ["software"], "saashub.com": ["software"], "dappradar.com": ["web3"], "thetechisland.org": ["startup"], "dealroom.co": ["startup"] };

/** What kinds of subject a place's own identity says it takes (ids from NEEDS). Pure. */
export function placeNeeds(p: FitPlace): string[] {
  const host = p.domain ? String(p.domain).toLowerCase() : hostOf(p.official_url ?? p.url);
  const text = `${p.name ?? ""} ${host} ${String(p.place_type ?? "").replace(/_/g, " ")}`;
  const out = new Set<string>();
  for (const n of NEEDS) if (n.place.test(text)) out.add(n.id);
  if (p.place_type === "ai_directory") out.add("ai_product");
  const cat = CATEGORY_NEEDS[String(p.category ?? p.channel_type ?? "")]; if (cat) out.add(cat);
  for (const [k, v] of Object.entries(KNOWN_NEEDS)) if (host === k || host.endsWith(`.${k}`)) v.forEach((x) => out.add(x));
  return [...out];
}

export function subjectFacts(prof: FitProfile): SubjectFacts {
  return { segs: new Set((prof.segments ?? []).map(String)), kind: String(prof.entity_kind ?? "unknown"),
    text: `${(prof.topics ?? []).join(" | ")} | ${(prof.segments ?? []).join(" ").replace(/_/g, " ")} | ${prof.one_line ?? ""}`.toLowerCase() };
}
/** The subject's countries ("Ghana" -> GH). Global or unknown -> []. */
export function subjectCodes(prof: FitProfile): string[] { return [...new Set((prof.regions ?? []).filter((r) => !isGlobalWord(r) && !isUnknownWord(r)).flatMap(regionCodes))]; }

/**
 * Words too broad to say two things share a field: HuntBiz's topic "products and services" matched Kate's "ushering
 * services" on 2026-12-05. Kept deliberately short ("business" stays: it is what Google Business Profile shares with a
 * business), so it only drops words every offer carries. They never count as a shared focus on their own.
 */
const BROAD_WORDS = new Set(["service", "services", "product", "products", "solution", "solutions", "your", "with", "from", "that", "this", "their", "about"]);
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !BROAD_WORDS.has(w)));
/**
 * The fit of one bank place for one subject. ok only when region fits, who-it-is-for fits and a topic is shared.
 * why: one line written for THIS subject (never a how-to another subject's agent wrote). score orders the matches.
 */
export function placeFit(p: FitPlace, prof: FitProfile): Fit {
  const sc = placeScope(p); const mine = subjectCodes(prof); const f = subjectFacts(prof);
  const no = (why: string): Fit => ({ ok: false, why, scope: sc.scope, regions: sc.regions, score: 0, local: false });
  // 1. Region.
  if (sc.scope === "unknown") return no(`Left out: where it takes entries from is not known (${sc.why}).`);
  let local = false;
  if (sc.scope === "regional") {
    const inside = mine.filter((c) => sc.regions.includes(c));
    if (!inside.length) return no(`Left out: it is for ${sc.regions.length > 3 ? `${sc.regions.length} countries` : sc.regions.join(", ")} (${sc.why}), and ${mine.length ? `you are based in ${mine.join(", ")}` : "your region is not known"}.`);
    local = true;
  }
  // 2. Who it is for.
  const needs = placeNeeds(p); const missing = needs.map((id) => NEEDS.find((n) => n.id === id)!).filter((n) => n && !n.has(f));
  if (missing.length) return no(`Left out: it is for ${missing.map((n) => n.label).join(" and ")}, and nothing about you says you are one.`);
  // 3. Topic: a specific shared segment, or a shared topic (also matched loosely on words, "event support" ~ "events").
  const pSegs = (p.segments ?? []).map(String); const specific = pSegs.filter((s) => f.segs.has(s) && !GENERIC_SEGMENTS.has(s));
  const pTops = (p.audience_topics ?? []).map((t) => String(t).toLowerCase()); const sTops = (prof.topics ?? []).map((t) => String(t).toLowerCase());
  const topicHits = pTops.filter((t) => sTops.includes(t));
  const sWords = words(sTops.join(" ")); const nameHits = [...words(`${p.name ?? ""} ${pTops.join(" ")}`)].filter((w) => sWords.has(w) || sWords.has(w.replace(/s$/, "")));
  const needHit = needs.length > 0; // a place made for exactly the subject's kind of work counts as a topic hit
  if (!specific.length && !topicHits.length && !nameHits.length && !needHit && !local) {
    const onlyGeneric = pSegs.some((s) => f.segs.has(s));
    return no(onlyGeneric ? "Left out: the only thing it shares with you is a broad professional tag." : "Left out: it shares no topic or field with you.");
  }
  if (!specific.length && !topicHits.length && !nameHits.length && !needHit && local) {
    // Local but no shared field: a local place still needs some link to what they do.
    if (!pSegs.some((s) => f.segs.has(s)) || pSegs.every((s) => GENERIC_SEGMENTS.has(s) || !f.segs.has(s))) return no("Left out: it is near you but shares no topic or field with you.");
  }
  const where = sc.scope === "global" ? "It takes entries from anywhere" : `It is for ${sc.regions.length > 3 ? "your region" : sc.regions.join(", ")}, where you are based`;
  const what = topicHits.length ? `and covers ${topicHits.slice(0, 2).join(" and ")}` : nameHits.length ? `and its focus (${nameHits.slice(0, 2).join(", ")}) matches your work` : needHit ? `and takes ${needs.map((id) => NEEDS.find((n) => n.id === id)?.label).join(" and ")} like yours` : specific.length ? `and fits your ${specific[0].replace(/_/g, " ")} work` : "";
  const score = (local ? 4 : 0) + topicHits.length * 3 + Math.min(nameHits.length, 2) * 2 + specific.length * 2 + (needHit ? 2 : 0);
  return { ok: true, why: `${where}, ${what}.`.replace(/, \./, "."), scope: sc.scope, regions: sc.regions, score, local };
}

/**
 * Scope an agent declares when it adds a place (add_to_bank). Global needs evidence: a quote from the place's own page saying
 * it takes entries from anywhere, with no country rule. Regions given = regional. Otherwise unknown. Pure.
 */
export function declaredScope(a: { scope?: unknown; regions?: unknown; scope_evidence?: unknown; name?: unknown; url?: unknown }, pageText?: string | null): { geographies: string[]; note: string } {
  const r = declared(a, pageText);
  if (r.geographies[0] !== "unknown") return r;
  // Not declared: its own name or address may still say where it is ("Ghana CX Awards", ".gov.gh").
  const loc = localityOf({ name: a.name ? String(a.name) : null, official_url: a.url ? String(a.url) : null });
  return loc.codes.length ? { geographies: loc.codes, note: `regional: ${loc.why}` } : r;
}
/** Scope for a place a scout proposed for its own subject (propose_place): it declared none, so its name/address or unknown. */
export function inferredScope(name: string | null | undefined, url: string | null | undefined): string[] {
  const loc = localityOf({ name: name ?? null, official_url: url ?? null }); return loc.codes.length ? loc.codes : ["unknown"];
}
function declared(a: { scope?: unknown; regions?: unknown; scope_evidence?: unknown }, pageText?: string | null): { geographies: string[]; note: string } {
  const regs = (Array.isArray(a.regions) ? a.regions : []).map(String).map((r) => r.trim()).filter((r) => r && !isGlobalWord(r) && !isUnknownWord(r)).slice(0, 6);
  const ev = String(a.scope_evidence ?? "").trim(); const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ");
  if (regs.length && a.scope !== "global") return { geographies: regs, note: `regional: ${regs.join(", ")}` };
  const wantsGlobal = a.scope === "global" || (Array.isArray(a.regions) && a.regions.some((r) => isGlobalWord(String(r))));
  if (wantsGlobal) {
    const onPage = !!ev && (!pageText || norm(pageText).includes(norm(ev)));
    const says = /\b(world ?wide|anywhere|any country|all countries|international|global|from any|open to (all|everyone|anyone)|no (country|geographic|location) restrictions?)\b/i.test(ev);
    const restricted = /\b(only|must be (based|located|registered)|residents? of|citizens? of|eligible countries)\b/i.test(ev);
    if (onPage && says && !restricted) return { geographies: ["global"], note: "global: its page says it takes anyone" };
    return { geographies: regs.length ? regs : ["unknown"], note: "unknown: global needs a quote from its own page that it takes entries from anywhere" };
  }
  return { geographies: ["unknown"], note: "unknown: no region given" };
}

/**
 * Why a rendered draft cannot go to the customer: no sourced claim at all, or more [placeholder] gaps than sourced claims
 * (at least 2). null = fillable. Pure. A gap or two in a draft full of facts is still a draft (the Interviewer asks for them).
 */
export function cannotFill(x: { claims: unknown[]; placeholders: unknown[] }): string | null {
  const c = x.claims?.length ?? 0; const g = x.placeholders?.length ?? 0;
  if (c === 0) return g ? `${g} gaps and no fact from your sources` : "no fact from your sources";
  if (g >= 2 && g > c) return `${g} gaps against ${c} facts`;
  return null;
}

/**
 * Re-classify a stored row's scope from evidence (tools/place-scope/retag-scope.ts). Sources, in order: its own name and
 * address (localityOf); then the quote the Place Verifier copied from its own page (evidence_passage), never the
 * agent-written how_to or fit_notes (they describe the subject that found it). Global needs that page quote to say it takes
 * anyone; a quote that names a country with a restriction makes it regional; nothing = unknown. Pure.
 */
export function scopeFromEvidence(row: FitPlace & { evidence_passage?: string | null }): { scope: Scope; geographies: string[]; evidence: string } {
  const loc = localityOf(row);
  if (loc.codes.length) return { scope: "regional", geographies: loc.codes, evidence: String(loc.why) };
  const q = String(row.evidence_passage ?? "").replace(/\s+/g, " ").trim();
  if (q) {
    const restrict = q.match(/\b(?:only|exclusively|must be (?:based|located|registered|resident)|based in|residents? of|citizens? of|registered in|open to)\b[^.;]{0,80}/i);
    if (restrict) {
      const names: string[] = []; for (const m of restrict[0].matchAll(NAME_RX)) names.push(COUNTRY[m[1].toLowerCase()]);
      for (const m of restrict[0].matchAll(DEMONYM_RX)) names.push(DEMONYM[m[1].toLowerCase()]);
      const blocs = Object.keys(BLOCS).filter((b) => new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(restrict[0]));
      const codes = [...new Set(names.filter(Boolean))];
      if (codes.length || blocs.length) return { scope: "regional", geographies: codes.length ? codes : blocs.slice(0, 3), evidence: `its page says: "${restrict[0].slice(0, 140)}"` };
    }
    const g = q.match(/[^.;]{0,60}\b(?:world ?wide|from anywhere|any country|all countries|around the world|across the globe|international (?:founders|startups|applicants|submissions|audience)|global (?:audience|community|startups|founders)|no (?:country|geographic|location) restrictions?|open to (?:all|everyone|anyone))\b[^.;]{0,60}/i);
    if (g) return { scope: "global", geographies: ["global"], evidence: `its page says: "${g[0].trim().slice(0, 160)}"` };
  }
  return { scope: "unknown", geographies: ["unknown"], evidence: q ? "its page quote says nothing about who may enter" : "no page quote on file" };
}
