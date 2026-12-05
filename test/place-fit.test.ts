import assert from "node:assert/strict";
import { placeFit, cannotFill, placeScope, localityOf, placeNeeds, declaredScope, regionCodes, type FitPlace, type FitProfile } from "../src/lib/place-fit.ts";

// Rows as they sit in the prod Place Bank on 2026-12-05 (tags copied: segments were written by whichever subject found them).
const R = (name: string, url: string, category: string, segments: string[], topics: string[] = [], geographies = ["global"]): FitPlace =>
  ({ name, official_url: url, domain: new URL(url).hostname.replace(/^www\./, ""), category, segments, audience_topics: topics, geographies });
const TAAFT = R("There's An AI For That (TAAFT)", "https://theresanaiforthat.com/launch", "listing_directory", ["startup_founder", "professional_expert", "fintech"]);
const TAAFT2 = R("There's An AI For That", "https://theresanaiforthat.com", "launch_showcase", ["ai_tool", "developer_tool", "hardware_maker", "mobile_app", "saas", "startup_founder"], ["ai"]);
const ALCHEMY = R("Alchemy Dapp Store", "https://www.alchemy.com/dapps/submit", "listing_directory", ["startup_founder", "professional_expert", "fintech"]);
const CY_MAP = R("Cyprus Tech Ecosystem Map (TechIsland & Dealroom)", "https://ecosystem.thetechisland.org", "listing_directory", ["startup_founder", "professional_expert", "fintech"]);
const CY_MAP2 = R("Cyprus Tech Ecosystem Map (TechIsland & Dealroom)", "https://ecosystem.thetechisland.org", "listing_directory", ["mobility_transport", "ai_tool", "mobile_app"]);
const CLASS = R("Class Central Course Catalog", "https://www.classcentral.com", "listing_directory", ["creator", "education", "professional_expert"]);
const FEEDSPOT = R("FeedSpot Web Development Directory", "https://www.feedspot.com/publisher/", "listing_directory", ["creator", "education", "professional_expert"]);
const OOH = R("ooh.directory", "https://ooh.directory/suggest/", "listing_directory", ["creator", "education", "professional_expert"]);
const CY_STARTUP_DIR = R("Cyprus Startup Directory", "https://sfccy.com/directory", "listing_directory", ["startup_founder", "professional_expert", "fintech"]);
const SOLANA = R("Solana Foundation Grants", "https://solana.org/grants", "grant_program", ["startup_founder", "professional_expert", "fintech"]);
const CSSW = R("CSS Weekly", "https://css-weekly.com", "newsletter", ["creator", "education", "professional_expert"]);
const CXX = R("Ghana Customer Experience Excellence (CXX) Awards", "https://cxpghana.com/awards", "award", ["professional_expert", "fintech"]);
const JANA = R("JanaTribe Wedding & Event Vendor Directory", "https://janatribe.com/grow", "launch_showcase", ["professional_expert", "fintech"]);
const BRIDE = R("Bride Ghana Vendor Marketplace", "https://brideghana.com/vendor/register", "launch_showcase", ["professional_expert", "fintech"]);
const NEIP = R("NEIP Adwumawura Programme", "https://adwumawura.neip.gov.gh", "grant_program", ["professional_expert", "fintech"]);
const PH = R("Product Hunt", "https://www.producthunt.com/posts/new", "launch_showcase", ["startup_founder", "professional_expert", "fintech", "mobile_app"]);
const PH2 = R("Product Hunt", "https://www.producthunt.com/posts/new", "review_platform", ["developer_tool"], ["developers", "entrepreneurs", "makers", "startups", "technology enthusiasts"]);

// Kate Adu-Frimpong (scan 117e204e): the brief's profile, exactly.
const KATE: FitProfile = { entity_kind: "person", segments: ["professional_expert", "fintech"], regions: ["Ghana"],
  topics: ["customer retention", "financial sales", "loans", "regulatory compliance", "event support"], one_line: "Financial sales retention officer and event support professional based in Ghana." };
for (const p of [TAAFT, TAAFT2, ALCHEMY, CY_MAP, CY_MAP2, CLASS, FEEDSPOT, OOH, CY_STARTUP_DIR, SOLANA, CSSW, PH, PH2]) {
  const f = placeFit(p, KATE); assert.equal(f.ok, false, `Kate must not get ${p.name}: ${f.why}`); assert.match(f.why, /^Left out/);
}
for (const p of [CXX, JANA, BRIDE, NEIP]) { const f = placeFit(p, KATE); assert.equal(f.ok, true, `Kate keeps ${p.name}: ${f.why}`); assert.doesNotMatch(f.why, /joshwcomeau|Samuel|Solana|CSS/); }
assert.equal(placeFit(CXX, KATE).local, true, "Ghana CXX is a Ghana place");
assert.ok(placeFit(CXX, KATE).score > placeFit(JANA, KATE).score || placeFit(JANA, KATE).score >= 0);
// professional_expert alone never qualifies.
const ONLY_PRO = R("Expert Voices Podcast", "https://expertvoices.example.com", "podcast", ["professional_expert"]);
assert.equal(placeFit(ONLY_PRO, KATE).ok, false); assert.match(placeFit(ONLY_PRO, KATE).why, /broad professional tag/);

// A Cyprus startup still gets the Cyprus Tech Ecosystem Map.
const CY_CO: FitProfile = { entity_kind: "company", segments: ["startup_founder", "mobility_transport", "mobile_app"], regions: ["Cyprus"], topics: ["public transport", "mobility"], one_line: "Cyprus mobility startup building a rider app." };
assert.equal(placeFit(CY_MAP, CY_CO).ok, true, placeFit(CY_MAP, CY_CO).why); assert.equal(placeFit(CY_MAP, CY_CO).local, true);
assert.equal(placeFit(CY_MAP2, CY_CO).ok, true);
// ...but a Ghana startup does not.
assert.equal(placeFit(CY_MAP, { ...CY_CO, regions: ["Ghana"] }).ok, false);

// A truly global fit still matches: Product Hunt for a software product, anywhere.
const SAAS: FitProfile = { entity_kind: "company", segments: ["saas", "startup_founder"], regions: ["Germany"], topics: ["developer productivity", "startups"], one_line: "B2B SaaS for code review." };
assert.equal(placeFit(PH, SAAS).ok, true, placeFit(PH, SAAS).why); assert.equal(placeFit(PH2, SAAS).ok, true); assert.equal(placeFit(PH, SAAS).scope, "global");
const AI_CO: FitProfile = { entity_kind: "company", segments: ["ai_tool", "saas"], regions: ["global"], topics: ["ai", "writing"], one_line: "AI writing assistant." };
assert.equal(placeFit(TAAFT2, AI_CO).ok, true, placeFit(TAAFT2, AI_CO).why);
// A subject without a known region gets global places only.
assert.equal(placeFit(CY_MAP, { ...AI_CO, segments: ["startup_founder", "ai_tool"] }).ok, false);

// Scope: never global by default; names and ccTLDs override a "global" tag; unknown is not global.
assert.equal(placeScope(CY_MAP).scope, "regional"); assert.deepEqual(placeScope(CY_MAP).regions, ["CY"]);
assert.deepEqual(placeScope(NEIP).regions, ["GH"]); assert.deepEqual(localityOf(CXX).codes, ["GH"]);
assert.equal(placeScope(PH).scope, "global");
assert.equal(placeScope({ ...PH, geographies: [] }).scope, "unknown"); assert.equal(placeScope({ ...PH, geographies: ["unknown"] }).scope, "unknown");
assert.equal(placeFit({ ...PH, geographies: ["unknown"] }, SAAS).ok, false, "unknown scope is not global");
assert.deepEqual(placeScope({ ...PH, geographies: ["EU"] }).regions.length, 27);
assert.equal(placeFit(R("EU Startup Awards", "https://eu.example.org", "award", ["startup_founder"], [], ["EU"]), CY_CO).ok, true, "a Cyprus startup is inside the EU");
assert.equal(placeFit(R("Africa Business Awards", "https://x.example.org", "award", ["fintech"], [], ["Africa"]), KATE).ok, true);
assert.deepEqual(regionCodes("Nicosia, Cyprus"), ["CY"]); assert.deepEqual(regionCodes("GH"), ["GH"]);
assert.deepEqual(localityOf({ name: "Indie Hackers", official_url: "https://www.indiehackers.com" }).codes, [], ".com names no country");
assert.deepEqual(localityOf({ name: "Some Tool", official_url: "https://some.io" }).codes, [], ".io is generic");
assert.deepEqual(localityOf({ name: "Montreal Gazette", official_url: "https://montrealgazette.com" }).codes, ["CA"]);
assert.deepEqual(placeNeeds(ALCHEMY), ["web3"]); assert.ok(placeNeeds(OOH).includes("blog")); assert.ok(placeNeeds(CLASS).includes("course"));

// declaredScope (add_to_bank): global only with a quote from its own page; regions = regional; nothing = unknown.
const page = "Submit your startup. Open to founders worldwide, no country restrictions.";
assert.deepEqual(declaredScope({ scope: "global", regions: ["global"], scope_evidence: "Open to founders worldwide" }, page).geographies, ["global"]);
assert.deepEqual(declaredScope({ scope: "global", regions: ["global"], scope_evidence: "Open to founders worldwide" }, "a different page").geographies, ["unknown"], "evidence must be on the page");
assert.deepEqual(declaredScope({ scope: "global", regions: ["global"] }, page).geographies, ["unknown"], "global without a quote is unknown");
assert.deepEqual(declaredScope({ regions: ["global"], scope_evidence: "Only startups registered in Cyprus, international teams welcome" }, null).geographies, ["unknown"], "a restriction is not global");
assert.deepEqual(declaredScope({ scope: "regional", regions: ["Ghana"] }).geographies, ["Ghana"]);
assert.deepEqual(declaredScope({}).geographies, ["unknown"]);
// No placeholder drafts: Kate's Class Central "course" was all [questions].
assert.match(String(cannotFill({ claims: [], placeholders: ["[What core skill will students learn from your event management course?]", "[Who teaches it?]"] })), /no fact/);
assert.match(String(cannotFill({ claims: [1], placeholders: ["[a]", "[b]", "[c]"] })), /3 gaps against 1 facts/);
assert.equal(cannotFill({ claims: [1, 2, 3], placeholders: ["[How many guests?]"] }), null, "a gap or two in a draft full of facts is still a draft");

// "Founder" alone is not a startup (2026-12-05). Kate's v4 brief profile, exactly, and the prod rows that leaked to her.
const KATE_V4: FitProfile = { entity_kind: "person", segments: ["agency_consultancy", "local_service", "professional_expert"], regions: ["Ghana"],
  topics: ["event management", "ushering services", "sales", "corporate events"], one_line: "Ghanaian sales professional and founder of ushering agency Glorious-Evince Executive Services." };
const F6S = R("F6S", "https://f6s.com", "listing_directory", ["ai_tool", "developer_tool", "mobile_app", "saas", "startup_founder"], ["startups"]);
const F6S_G = R("F6S Grants", "https://f6s.com/grants", "grant_program", ["startup_founder"], ["startups"]);
const CB = R("Crunchbase", "https://www.crunchbase.com/", "listing_directory", ["startup_founder", "professional_expert"]);
const CB2 = R("Crunchbase", "https://support.crunchbase.com/hc/en-us/articles/115011823988-How-do-I-create-a-Crunchbase-profile", "listing_directory", ["ai_tool", "developer_tool", "mobile_app", "saas", "startup_founder"]);
const SS = R("Startup Stash", "https://startupstash.com", "listing_directory", ["ai_tool", "developer_tool", "mobile_app", "saas", "startup_founder"], ["startups"]);
const SS2 = R("Startup Stash", "https://startupstash.com/add-listing", "launch_showcase", ["ai_tool", "developer_tool", "hardware_maker", "mobile_app", "saas", "startup_founder"], ["saas", "startups"]);
const SLAB = R("Startups Lab", "https://startupslab.site/submit-product", "listing_directory", ["ai_tool", "startup_founder"], ["ai tools", "founders", "saas", "startups"]);
const HFS = R("Hugging Face Startups", "https://huggingface.co/startups", "grant_program", ["ai_tool", "developer_tool", "saas", "startup_founder"], ["startups", "ai"]);
const EIT = R("EIT Urban Mobility - Financial Support to Startups Open Call", "https://www.eiturbanmobility.eu/call-for-proposals/financial-support-to-startups-open-call-3/", "grant_program", ["startup_founder", "professional_expert"]);
const IDEA = R("IDEA Innovation Center - Startup Program Cycle 12", "https://ideacy.net/application", "grant_program", ["startup_founder", "professional_expert", "ai_tool"]);
const HUNT = R("HuntBiz", "https://huntbiz.com/business", "review_platform", ["startup_founder"], ["business listings", "customer reviews", "products and services"]);
for (const p of [F6S, F6S_G, CB, CB2, SS, SS2, SLAB, HFS, EIT, IDEA, HUNT]) {
  const f = placeFit(p, KATE_V4); assert.equal(f.ok, false, `Kate (v4) must not get ${p.name}: ${f.why}`); assert.match(f.why, /^Left out/);
}
assert.match(placeFit(F6S, KATE_V4).why, /startups/, "the reason names the need she does not meet");
assert.deepEqual(localityOf(IDEA).codes, ["CY"], "IDEA Innovation Center (ideacy.net) is a Cyprus programme");
// Her Ghana event places still fit.
for (const p of [JANA]) assert.equal(placeFit(p, KATE_V4).ok, true, `Kate (v4) keeps ${p.name}: ${placeFit(p, KATE_V4).why}`);
// A real SaaS founder still gets every startup place (IDEA stays Cyprus only).
const SAAS_FOUNDER: FitProfile = { entity_kind: "company", segments: ["saas", "startup_founder"], regions: ["Ghana"], topics: ["invoicing software", "small business finance", "startups"],
  one_line: "Founder of a SaaS invoicing app for small businesses in Ghana." };
for (const p of [F6S, F6S_G, CB, CB2, SS, SS2, SLAB, HFS]) assert.equal(placeFit(p, SAAS_FOUNDER).ok, true, `SaaS founder keeps ${p.name}: ${placeFit(p, SAAS_FOUNDER).why}`);
assert.equal(placeFit(IDEA, SAAS_FOUNDER).ok, false, "a Ghana startup does not get a Cyprus programme");
assert.equal(placeFit(IDEA, { ...SAAS_FOUNDER, regions: ["Cyprus"] }).ok, true, "a Cyprus startup does");
// "Founder" plus a tech or funding signal is a startup even without the label; "founder" of a bakery is not.
const TECH_FOUNDER: FitProfile = { entity_kind: "person", segments: ["professional_expert"], regions: ["Germany"], topics: ["fintech", "payments"], one_line: "Co-founder of a fintech that raised a seed round." };
assert.equal(placeFit(F6S, TECH_FOUNDER).ok, true, placeFit(F6S, TECH_FOUNDER).why); assert.equal(placeFit(CB, TECH_FOUNDER).ok, true);
const BAKER: FitProfile = { entity_kind: "company", segments: ["local_service", "food_beverage"], regions: ["Germany"], topics: ["bakery", "bread"], one_line: "Founder of a family bakery in Berlin." };
for (const p of [F6S, CB, SS, HFS]) assert.equal(placeFit(p, BAKER).ok, false, `a bakery founder must not get ${p.name}`);
console.log("place-fit ok");
// scopeFromEvidence (the retag): name/address first, then the page quote; never the how_to.
{ const { scopeFromEvidence } = await import("../src/lib/place-fit.ts");
  assert.equal(scopeFromEvidence(CY_MAP).scope, "regional");
  assert.equal(scopeFromEvidence({ ...PH, evidence_passage: "Makers from around the world launch here every day." }).scope, "global");
  assert.deepEqual(scopeFromEvidence({ ...PH, evidence_passage: "Open to startups based in Nigeria only." }).geographies, ["NG"]);
  const u = scopeFromEvidence({ ...PH, evidence_passage: "Submit your product." }); assert.equal(u.scope, "unknown");
  assert.equal(scopeFromEvidence({ name: "Some Dir", official_url: "https://somedir.com", geographies: ["global"] }).scope, "unknown", "no evidence = unknown, never global");
  console.log("scopeFromEvidence ok"); }
