import assert from "node:assert/strict";
import { audienceFor, missionAudience, AUDIENCE_VERSION } from "../src/agents/firm/audience.ts";
import { seedRow } from "../src/agents/firm/seedlists.ts";
import { MISSIONS, missionRow } from "../src/agents/firm/missions.ts";
import { Db } from "../src/lib/db.ts";
import { matchBank } from "../src/agents/firm/brief.ts";

// ---- audience tags (Sam 2026-11-26 23:09: seeded places get segments so they can match briefs)
const dir = audienceFor({ category: "listing_directory", source_lists: ["volodstaimi/Startup-Launch-List"], name: "Tekpon", description: "Tekpon is a SaaS procurement and software marketplace." });
for (const s of ["saas", "startup_founder"]) assert.ok(dir.segments.includes(s), `directory -> ${s}`);
assert.ok(dir.topics.includes("saas"));
const pod = audienceFor({ category: "podcast", source_lists: ["rShetty/awesome-podcasts"], section: "Security", name: "Open Source Security Podcast" });
assert.deepEqual(pod.segments, ["developer_tool", "professional_expert"], "tech podcast lists replace the base");
assert.ok(pod.topics.includes("security") && pod.topics.includes("open source") && pod.topics.includes("software development"));
const sub = audienceFor({ category: "community", place_type: "subreddit", source_lists: ["alvinunreal/awesome-submitlist"], name: "r/iosgaming",
  description: "iOS Gaming News, Discussion and Recommendations. Gaming community. Relevant to creators working in this subject; community posting restrictions apply." });
assert.ok(sub.segments.includes("game_studio") && sub.segments.includes("mobile_app"), "a subreddit fits only what its topic says");
assert.ok(!sub.segments.includes("creator"), "list boilerplate is not a signal");
assert.ok(sub.topics.includes("iosgaming"));
const aw = audienceFor({ category: "backlink_resource", place_type: "awesome_list", name: "brillout/awesome-react-components", description: "Curated List of React Components & Libraries." });
assert.deepEqual(aw.segments, ["developer_tool"]); assert.ok(aw.topics.includes("react") && aw.topics.includes("react components"));
const cs = audienceFor({ category: "grant_program", source_lists: ["anu0012/awesome-computer-science-opportunities"], name: "CodeCrafters" });
assert.ok(!cs.segments.includes("startup_founder") && cs.segments.includes("researcher_academic"));
assert.ok(audienceFor({ category: "award", name: "State of the art awards" }).segments.every((s) => s !== "artist_visual"), "'state of the art' is not art");
assert.deepEqual(missionAudience(MISSIONS.find((m) => m.id === "press_outlet:music")!).segments, ["musician"]);
assert.ok(missionAudience(MISSIONS.find((m) => m.id === "podcast:guest")!).segments.includes("professional_expert"));
for (const c of [null, "unknown_cat"]) assert.deepEqual(audienceFor({ category: c }).segments, []);

const row = seedRow({ name: "Indie Hackers", url: "https://www.indiehackers.com", submit_url: null, category: "community", place_type: null, pricing: "free", description: "A community of founders building profitable online businesses",
  source_list: "soGeneri/awesome-launch", section: "Communities", deadline_at: null, regions: ["global"], place_key: "indiehackers.com", site_key: "indiehackers.com", domain: "indiehackers.com", source_lists: ["soGeneri/awesome-launch"] });
assert.ok(row.segments.includes("startup_founder")); assert.equal(row.audience_source, AUDIENCE_VERSION); assert.equal(row.counted, false);
const mr = missionRow({ name: "Indie Music Blog", url: "https://x.example/submit", category: "press_outlet", place_type: "music_blog", mission: "press_outlet:music", via: "search", from: null, region: null, place_key: "x.example/submit", site_key: "x.example", domain: "x.example" });
assert.ok(mr.segments.includes("musician")); assert.equal(mr.audience_source, AUDIENCE_VERSION);

// ---- Db.selectAll pages past PostgREST's 1,000-row cap by Range header
const all = Array.from({ length: 2345 }, (_, i) => ({ id: `id${String(i).padStart(5, "0")}` }));
const seenRanges: string[] = []; const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: string, init: any) => {
  const [a, b] = String(init.headers.range).split("-").map(Number); seenRanges.push(init.headers.range);
  if (a >= all.length) return new Response("", { status: 416, headers: { "content-range": `*/${all.length}` } });
  const end = Math.min(b, a + 999, all.length - 1); const body = all.slice(a, end + 1);
  return new Response(JSON.stringify(body), { status: 206, headers: { "content-range": `${a}-${end}/${init.headers.prefer === "count=exact" ? all.length : "*"}` } });
}) as any;
const db = new Db({ SUPABASE_URL: "https://db.example", SUPABASE_SERVICE_ROLE_KEY: "k" } as any);
const got = await db.selectAll<{ id: string }>("destinations", "select=id");
assert.equal(got.length, 2345); assert.equal(new Set(got.map((r) => r.id)).size, 2345); assert.equal(seenRanges[0], "0-999");
assert.equal((await db.selectAll("destinations", "select=id", { max: 1500 })).length, 1500);
assert.equal(await db.count("destinations"), 2345);
globalThis.fetch = realFetch;

// ---- matchBank: shown = counted places; locked = unverified seeded places that fit, never a gated status
const R = (id: string, extra: any = {}) => ({ id, name: id, official_url: `https://${id}.example`, domain: `${id}.example`, category: "listing_directory", channel_type: "listing_directory", submission_kind: "free_listing",
  how_to: null, cost_note: null, geographies: ["global"], freshness_state: "checked", times_matched: 0, place_type: null, verify_status: null, audience_match: null, deadline_at: null, segments: ["saas"], ...extra });
const fake = { selectAll: async (_t: string, q: string) => q.includes("counted=is.true")
  ? [R("curated"), R("seedok", { verify_status: "verified" }), R("deadone", { verify_status: "dead" })]
  : [R("pending"), R("review", { verify_status: "needs_review" }), R("closed1", { verify_status: "closed" }), R("p2p", { verify_status: "pay_to_play" }), R("noroute", { verify_status: "no_route" }), R("curated")] } as any;
const m = await matchBank(fake, { entity_kind: "company", segments: ["saas"], topics: ["ai"], regions: ["global"], one_line: "" }, { verified: true, mix: true });
assert.deepEqual(m.places.map((r) => r.id).sort(), ["curated", "seedok"]);
assert.deepEqual(m.locked.map((r) => r.id).sort(), ["pending", "review"], "locked: unverified or needs_review only, deduped against shown");
assert.equal(m.pool_total, 4);
const off = await matchBank(fake, { entity_kind: "company", segments: ["saas"], topics: [], regions: ["global"], one_line: "" }, { verified: false, mix: false });
assert.equal(off.locked.length, 0, "flag off: no locked pool");
console.log("audience ok");
