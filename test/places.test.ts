import assert from "node:assert/strict";
import { placeKey, siteKey, domainColumn, normUrl } from "../src/agents/firm/placekey.ts";
import { parseMarkdown, parseSource, mergeCandidates, seedRow, categoryFor, isPlaceUrl, type SeedSource } from "../src/agents/firm/seedlists.ts";
import { decide, quoteOn, parkedReason, verdictPatch, type Gathered, type PageRead } from "../src/agents/firm/verify.ts";
import { mixOrder, weightsFor, placeScore } from "../src/agents/firm/mix.ts";

// ---- place keys
assert.equal(placeKey("https://www.Example.com/submit/?utm_source=x#top"), "example.com/submit");
assert.equal(placeKey("http://example.com/index.html"), "example.com");
assert.equal(placeKey("https://reddit.com/r/SideProject/comments/abc"), "reddit.com/r/sideproject");
assert.equal(placeKey("https://github.com/owner/list/blob/main/README.md"), "github.com/owner/list");
assert.equal(placeKey("not a url at all"), null);
assert.equal(siteKey("https://example.com/a/b"), "example.com");
assert.equal(siteKey("https://reddit.com/r/startups/new"), "reddit.com/r/startups");
assert.equal(domainColumn("https://www.example.com/x"), "example.com");
assert.equal(domainColumn("https://github.com/a/b"), null, "shared platforms carry domain null");
assert.equal(normUrl("ftp://x.com"), null);

// ---- list parsers
const MD: SeedSource = { id: "someone/awesome-list", url: "x", format: "md", category: "listing_directory" };
const md = `# Awesome
[![badge](https://img.shields.io/badge/x.svg)](https://github.com/someone/awesome-list)

## Podcasts
- [Indie Hackers Podcast](https://www.indiehackers.com/podcasts) - founders talk
- [Twitter](https://twitter.com/author)

## Directories
| Name | Price |
|---|---|
| [SaaSHub](https://www.saashub.com/) | Free |
| [BetaList](https://betalist.com) | Paid $129 |

## Subreddits
- [r/SideProject](https://reddit.com/r/SideProject)
`;
const c = parseMarkdown(MD, md);
const by = Object.fromEntries(c.map((x) => [x.place_key, x]));
assert.ok(!c.some((x) => /shields|twitter|someone\/awesome-list/.test(x.url)), "badges, the list's own repo and social profiles are not places");
assert.equal(by["indiehackers.com/podcasts"].category, "podcast");
assert.equal(by["saashub.com"].category, "listing_directory"); assert.equal(by["saashub.com"].pricing, "free");
assert.equal(by["betalist.com"].pricing, "paid");
assert.equal(by["reddit.com/r/sideproject"].category, "community"); assert.equal(by["reddit.com/r/sideproject"].place_type, "subreddit");
assert.equal(c.length, 4);
assert.deepEqual(categoryFor("Call for Papers", { category: "listing_directory" }), { category: "speaking_event", place_type: null });
assert.equal(isPlaceUrl("https://example.com/logo.png", "a/b"), false);

const SUB: SeedSource = { id: "alvinunreal/awesome-submitlist", url: "x", format: "submitlist", category: "listing_directory" };
const sub = parseSource(SUB, JSON.stringify({ destinations: [
  { name: "r/startups", type: "subreddit", website_url: "https://reddit.com", submission_url: "https://www.reddit.com/r/startups/", pricing: "free" },
  { name: "AlternativeTo", type: "directory", website_url: "https://alternativeto.net", submission_url: "https://alternativeto.net/manage-item/", pricing: "free" } ] }));
assert.equal(sub[0].place_key, "reddit.com/r/startups"); assert.equal(sub[0].category, "community");
assert.equal(sub[1].submit_url, "https://alternativeto.net/manage-item");

const DEV: SeedSource = { id: "scraly/developers-conferences-agenda", url: "x", format: "devevents", category: "speaking_event", place_type: "cfp" };
const now = Date.parse("2026-11-26T12:00:00Z");
const dev = parseSource(DEV, JSON.stringify([
  { link: "https://sessionize.com/open-conf", untilDate: now + 10 * 864e5, conf: { name: "OpenConf", location: "Berlin (Germany)" } },
  { link: "https://sessionize.com/old-conf", untilDate: now - 864e5, conf: { name: "Old" } } ]), now);
assert.equal(dev.length, 1, "closed CFPs are skipped"); assert.equal(dev[0].place_type, "cfp"); assert.ok(dev[0].deadline_at);

const merged = mergeCandidates([...c, { ...by["saashub.com"], url: "https://saashub.com/submit", place_key: "saashub.com/submit", source_list: "other/list", submit_url: null }]);
const sh = merged.find((x) => x.site_key === "saashub.com")!;
assert.deepEqual(sh.source_lists, ["someone/awesome-list", "other/list"]); assert.equal(sh.place_key, "saashub.com");
const row = seedRow(sh); assert.equal(row.counted, false); assert.equal(row.freshness_state, "seed_unverified"); assert.equal(row.submission_kind, "free_listing");

// ---- verifier status rules
const page = (o: Partial<PageRead> = {}): PageRead => ({ url: "https://p.example/", final_url: "https://p.example/", status: 200, error: null, title: "P", text: "Submit your startup to our directory. Free listing for SaaS tools. ".repeat(8),
  links: [{ href: "https://p.example/submit", text: "Submit" }], via: "fetch", shell: false, blocked: null, parked: null, ...o });
const G = (pages: PageRead[], cat = "listing_directory"): Gathered => ({ place: { id: "x", name: "P", url: "https://p.example/", category: cat }, pages, main: pages[0], method: ["fetch"], exa_pages: 0, browser_ms: 0, dates: [] as any, prices: [] });
const J = (o: any = {}) => ({ live_content: true, takes_submissions: "yes", quote: "Submit your startup to our directory", category_match: true, audience_match: "yes", open_state: "open", red_flags: [], cost_kind: "free", submit_url: "https://p.example/submit", ...o });
const today = new Date("2026-11-26T12:00:00Z");
assert.equal(decide(G([page()]), J(), today).status, "verified");
assert.equal(decide(G([page()]), J(), today).submit_url, "https://p.example/submit");
assert.equal(decide(G([page()]), J({ quote: "words that are not on the page anywhere" }), today).status, "needs_review", "a made-up quote never verifies");
assert.equal(decide(G([page({ status: 404, text: "" })]), null, today).status, "dead");
assert.equal(decide(G([page({ status: null, error: "timeout", text: "" })]), null, today).status, "dead");
assert.equal(decide(G([page({ parked: "redirects to sedoparking.com" })]), J(), today).status, "parked");
assert.equal(decide(G([page()]), J({ takes_submissions: "no" }), today).status, "no_route");
assert.equal(decide(G([page()]), J({ pay_to_play: true }), today).status, "pay_to_play");
assert.equal(decide(G([page()]), J({ open_state: "closed" }), today).status, "closed");
assert.equal(decide(G([page()]), J({ red_flags: ["spam_link_farm"] }), today).status, "spam");
assert.equal(decide(G([page({ status: 403, text: "You've been blocked by network security." })]), J({ live_content: false, red_flags: ["error_page"] }), today).status, "needs_review", "a bot wall is never dead");
assert.equal(decide(G([page({ text: "Rendered as Markdown for AI agents." })]), J({ live_content: false, quote: "Rendered as Markdown for AI agents" }), today).status, "needs_review", "a stub page is never dead");
assert.equal(decide(G([page()]), J({ takes_submissions: "no", open_state: "closed" }), today).status, "closed", "a closed edition is closed, not no_route");
assert.equal(decide(G([page()]), J({ category_match: false, suggested_category: "podcast" }), today).status, "needs_review");
assert.equal(decide(G([page()]), J({ red_flags: ["login_wall"] }), today).status, "needs_review");
assert.equal(decide(G([page()]), null, today).status, "needs_review", "no model answer: never verified");
assert.equal(decide(G([page()]), J({ submit_url: "https://elsewhere.example/form" }), today).submit_url, null, "submit links must be seen on the pages");
assert.ok(quoteOn("Submit your startup to our directory.", [page()]));
assert.match(String(parkedReason("https://www.sedoparking.com/x", "", "")), /sedoparking/);
assert.match(String(parkedReason(null, "x.com", "This domain is for sale! Make an offer")), /for sale/);
const vp: any = verdictPatch(decide(G([page()]), J(), today)); assert.equal(vp.counted, true); assert.equal(vp.freshness_state, "checked");
const dp: any = verdictPatch(decide(G([page({ status: 404, text: "" })]), null, today)); assert.equal(dp.freshness_state, "dead"); assert.equal(dp.counted, undefined);

// ---- category mix
const R = (category: string, verify_status: string | null, times_matched = 0, extra: any = {}) => ({ category, channel_type: category, verify_status, times_matched, ...extra });
const rows = [
  ...Array.from({ length: 30 }, (_, i) => R("listing_directory", i < 5 ? "verified" : null, i)),
  R("podcast", "verified"), R("podcast", null), R("speaking_event", "verified"), R("press_outlet", null), R("grant_program", "verified"),
  R("listing_directory", "dead", 99), R("podcast", "spam", 99), R("community", "no_route"), R("award", "parked"),
];
const founder = { entity_kind: "person", segments: ["startup_founder"] };
const out = mixOrder(rows, founder);
assert.ok(!out.some((r) => ["dead", "spam", "no_route", "parked"].includes(r.verify_status ?? "")), "gating statuses never appear");
assert.equal(out.length, 35);
const top6 = out.slice(0, 6).map((r) => r.category);
assert.ok(top6.filter((c) => c === "listing_directory").length <= 2, `directories no longer dominate the top: ${top6}`);
for (const c of ["podcast", "speaking_event", "grant_program", "press_outlet"]) assert.ok(top6.includes(c), `${c} in the top 6`);
const dirs = out.filter((r) => r.category === "listing_directory");
assert.ok(dirs.slice(0, 5).every((r) => r.verify_status === "verified"), "verified first inside a category");
const musician = weightsFor({ entity_kind: "person", segments: ["musician"] });
assert.ok(musician.press_outlet > musician.launch_showcase);
assert.ok(placeScore(R("podcast", null, 0, { place_type: "playlist" }), { segments: ["saas"] }) < placeScore(R("podcast", null, 0, { place_type: "playlist" }), { segments: ["musician"] }));
assert.ok(placeScore(R("award", "verified", 0, { deadline_at: "2026-01-01T00:00:00Z" }), { segments: [] }, now) < placeScore(R("award", "verified"), { segments: [] }, now), "past deadlines sink");
assert.equal(mixOrder(rows, founder, 3).length, 3);
console.log("places ok");
