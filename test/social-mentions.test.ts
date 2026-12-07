/**
 * Social mentions and signals (2026-12-07): Monid Free Social API client and its budget guard (free endpoints only, maxCost 0,
 * 150 a UTC day, 40 an hour, stop on 429 / BLOCKED / any cost), social hits checked by the same findMention rules, the
 * subject's own profiles and DNS lookup pages never counted, migration 38 pending handled, Rapid Reaction signals.
 * No network: every fetch is a mock.
 */
import assert from "node:assert/strict";
import { isFreeCall, monidConfig, socialItems, socialSearcher, capReason, SOCIAL_DAILY_CAP, SOCIAL_HOURLY_CAP, PURPOSE_CAP, MONID_API, type SocialItem } from "../src/lib/monid.ts";
import { ownMarksFrom, isOwn, isOwnHandle, isJunk, bareHost, loadOwnMarks } from "../src/lib/own-marks.ts";
import { socialRow, socialSweep, socialQuery, sweepSubject, pickCandidates, readCandidate, contextTerms, fullName } from "../src/lib/mentions.ts";
import { signalStories, socialSignals, reactionPlace, engagement } from "../src/lib/rapid-reaction.ts";

type Obj = Record<string, any>;
const NOW = new Date("2026-12-07T21:00:00Z");
const SID = "00000000-0000-4000-8000-00000000b001";

// ---------- 1. only free endpoints; config off without the flag; relay keeps the key off the Worker ----------
{
  assert.ok(isFreeCall("sft", "/free/reddit/search")); assert.ok(isFreeCall("sft", "/free/youtube/search")); assert.ok(isFreeCall("sft", "/free/tiktok/search"));
  assert.ok(!isFreeCall("anyapi", "/reddit.search"), "a paid provider is refused"); assert.ok(!isFreeCall("sft", "/free/reddit/comments"), "only search");
  assert.ok(!isFreeCall("apify", "/free/reddit/search"));
  assert.equal(monidConfig({}), null); assert.equal(monidConfig({ SOCIAL_MENTIONS_ENABLED: "false", MONID_API_KEY: "k" }), null);
  assert.equal(monidConfig({ SOCIAL_MENTIONS_ENABLED: "true" }), null, "no relay and no key: skipped");
  const relay = monidConfig({ SOCIAL_MENTIONS_ENABLED: "true", MONID_RELAY: "true", RUNNER_ENABLED: "true", RUNNER_URL: "https://box.example/", RUNNER_TOKEN: "t" })!;
  assert.equal(relay.via, "relay"); assert.equal(relay.url, "https://box.example/monid/v1/run"); assert.equal(relay.headers.authorization, `Basic ${btoa("prm:t")}`);
  assert.ok(!JSON.stringify(relay).includes("monid_live"), "no Monid key in the Worker config");
  const direct = monidConfig({ SOCIAL_MENTIONS_ENABLED: "true", MONID_API_KEY: "monid_live_x" })!;
  assert.equal(direct.via, "direct"); assert.equal(direct.url, MONID_API);
}

// ---------- 2. normalising answers ----------
{
  const r = socialItems("reddit", { posts: [{ url: "https://www.reddit.com/r/cyprus/comments/1/", title: "Aloya CY launches", subreddit: "cyprus", author: { handle: "bob" }, text: null }, { url: "x" }] });
  assert.equal(r.length, 1); assert.equal(r[0].where, "r/cyprus"); assert.equal(r[0].author, "bob");
  const y = socialItems("youtube", { videos: [{ url: "https://www.youtube.com/watch?v=a", title: "T", text: "d", views: 22733, likes: 12, channel: { name: "Chan" }, postedAt: "2026-12-05T10:00:00Z", author: { handle: "chan" } }] });
  assert.equal(y[0].views, 22733); assert.equal(y[0].where, "Chan");
  assert.deepEqual(socialItems("tiktok", null), []);
}

// ---------- 3. the guard: maxCost 0, audit rows, caps, empty not counted, hard stops ----------
function ledger(prior: Obj[] = []) {
  const rows: Obj[] = [...prior];
  return { rows, select: async (_t: string, q: string) => { const at = /at=gte\.([^&]+)/.exec(q)?.[1] ?? ""; return rows.filter((r) => r.action === "social.call" && r.at >= at); },
    insert: async (_t: string, r: Obj) => { rows.push({ ...r, at: NOW.toISOString() }); return [r]; } };
}
const answer = (body: Obj, status = 200) => async () => new Response(JSON.stringify(body), { status });
const okBody = (items: Obj[]) => ({ status: "COMPLETED", providerResponse: { httpStatus: 200 }, billing: { reportedCost: { value: 0 } }, output: { posts: items } });
const CFG = { url: "https://box.example/monid/v1/run", headers: { authorization: "Basic x" }, via: "relay" as const };
{
  const db = ledger(); const sent: Obj[] = [];
  const f = async (u: string, i?: RequestInit) => { sent.push({ u, body: JSON.parse(String(i?.body)) }); return new Response(JSON.stringify(okBody([{ url: "https://www.reddit.com/r/a/comments/1/", title: "hi" }]))); };
  const s = socialSearcher(CFG, db as any, "mentions", f, () => NOW);
  const r = await s("reddit", '"Aloya CY"');
  assert.equal(r.status, "ok"); assert.equal(r.items.length, 1); assert.equal(s.calls(), 1);
  assert.equal(sent[0].body.provider, "sft"); assert.equal(sent[0].body.endpoint, "/free/reddit/search"); assert.equal(sent[0].body.maxCost, 0, "free runs only");
  assert.equal(sent[0].body.input.body.limit, 10);
  assert.equal(db.rows.filter((x) => x.action === "social.call").length, 1, "every counted call is an audit row");
  const again = await s("reddit", ' "Aloya CY" '); assert.equal(again.items.length, 1); assert.equal(again.counted, false); assert.equal(sent.length, 1, "same query, same run: no second call"); assert.equal(s.calls(), 1);
  assert.ok(!JSON.stringify(db.rows).includes("Basic"), "no credential in the audit row");
  // empty answer (Monid 404 inside a completed run): not counted, logged as social.empty
  const e = socialSearcher(CFG, db as any, "mentions", answer({ status: "COMPLETED", providerResponse: { httpStatus: 404 } }), () => NOW);
  assert.equal((await e("tiktok", "x y")).status, "empty"); assert.equal(e.calls(), 0); assert.equal(db.rows.filter((x) => x.action === "social.empty").length, 1);
}
{
  // daily cap reached: no request at all
  const prior = Array.from({ length: SOCIAL_DAILY_CAP }, () => ({ action: "social.call", entity: "monid:mentions", at: "2026-12-07T01:00:00.000Z" }));
  let hit = 0; const s = socialSearcher(CFG, ledger(prior) as any, "mentions", async () => { hit++; return new Response("{}"); }, () => NOW);
  const r = await s("youtube", "x y"); assert.equal(r.status, "cap"); assert.equal(r.reason, "daily_cap"); assert.equal(hit, 0);
  assert.equal((await s("tiktok", "x y")).status, "off", "the run stays stopped"); assert.equal(hit, 0);
  assert.equal(capReason({ day: 10, hour: SOCIAL_HOURLY_CAP, purpose: 0 }, "mentions"), "hourly_cap");
  assert.equal(capReason({ day: 10, hour: 1, purpose: PURPOSE_CAP.reaction }, "reaction"), "reaction_cap");
  assert.equal(capReason({ day: 10, hour: 1, purpose: 3 }, "mentions"), null);
  assert.ok(SOCIAL_DAILY_CAP <= 150 && PURPOSE_CAP.mentions + PURPOSE_CAP.reaction <= SOCIAL_DAILY_CAP, "headroom under Monid's 200 a day");
  // yesterday's calls do not count today
  const old = Array.from({ length: SOCIAL_DAILY_CAP }, () => ({ action: "social.call", entity: "monid:mentions", at: "2026-12-06T23:00:00.000Z" }));
  assert.equal((await socialSearcher(CFG, ledger(old) as any, "mentions", answer(okBody([])), () => NOW)("reddit", "x y")).status, "empty");
}
{
  // guard read fails: fail closed
  const bad = { select: async () => { throw new Error("db down"); }, insert: async () => [] };
  let hit = 0; const r = await socialSearcher(CFG, bad as any, "mentions", async () => { hit++; return new Response("{}"); }, () => NOW)("reddit", "x y");
  assert.equal(r.status, "cap"); assert.equal(hit, 0);
}
for (const [name, body, status, stop] of [
  ["429", { code: 429 }, 429, "rate_limited"], ["provider 429", { status: "COMPLETED", providerResponse: { httpStatus: 429 } }, 200, "rate_limited"],
  ["blocked", { status: "BLOCKED", reason: "budget" }, 200, "blocked"], ["402", { errorCode: "WALLET_INSUFFICIENT_FUNDS" }, 402, "blocked"],
  ["unauthorized", { code: 401 }, 401, "unauthorized"],
  ["a cost", { status: "COMPLETED", providerResponse: { httpStatus: 200 }, billing: { reportedCost: { value: 150 } }, output: { posts: [] } }, 200, "cost_reported"],
] as const) {
  const s = socialSearcher(CFG, ledger() as any, "mentions", answer(body as Obj, status), () => NOW);
  await s("reddit", "x y"); assert.equal(s.stopped(), stop, name);
  assert.equal((await s("youtube", "x y")).status, "off", `${name}: no more calls this run`);
}
assert.equal(socialSearcher(null, ledger() as any, "mentions").stopped(), "not_configured");
{
  // the relay route is missing (Caddy's plain 404): stop at once; a 502 too
  const s = socialSearcher(CFG, ledger() as any, "mentions", async () => new Response("not found", { status: 404 }), () => NOW);
  assert.equal((await s("reddit", "x y")).status, "error"); assert.equal(s.stopped(), "relay_missing"); assert.equal((await s("youtube", "x y")).status, "off");
  const t = socialSearcher(CFG, ledger() as any, "mentions", async () => new Response("bad gateway", { status: 502 }), () => NOW);
  await t("reddit", "x y"); assert.equal(t.stopped(), "errors");
  const g = socialSearcher(CFG, ledger() as any, "mentions", async () => new Response("timeout", { status: 504 }), () => NOW);
  await g("reddit", "x y"); assert.equal(g.stopped(), null, "one slow search is retried on the next platform"); await g("youtube", "x y"); assert.equal(g.stopped(), "errors");
}

// ---------- 4. own marks and junk ----------
const own = ownMarksFrom([
  { url: "https://aloya.cy", kind: "site" }, { url: "https://github.com/programmeradu", kind: "profile" }, { url: "https://linkedin.com/in/samueladuberekorangx", kind: "profile" },
  { url: "https://tinyruins.bandcamp.com/music", kind: "profile" }, { url: "https://foundersbase.com/me/Algorithmx", kind: "profile" }, { url: "https://dreyv.com/about", kind: "owned" },
  { url: "https://www.youtube.com/@aloyacy", kind: "profile" }, { url: "https://github.com/", kind: "profile" }, { url: "https://www.reddit.com/r/cyprus/", kind: "profile" },
]);
{
  assert.ok(isOwn("https://github.com/programmeradu/programmeradu", own)); assert.ok(isOwn("https://github.com/programmeradu", own));
  assert.ok(!isOwn("https://github.com/someoneelse/repo", own), "never all of github.com"); assert.ok(!isOwn("https://github.com/programmeradux", own));
  assert.ok(isOwn("https://cy.linkedin.com/in/samueladuberekorangx", own)); assert.ok(isOwn("https://www.linkedin.com/posts/samueladuberekorangx_web3-activity-1", own));
  assert.ok(!isOwn("https://www.linkedin.com/posts/nathen-coelho_sharktank", own));
  assert.ok(isOwn("https://tinyruins.bandcamp.com/album/ceremony", own), "their own Bandcamp subdomain");
  assert.ok(isOwn("https://foundersbase.com/me/Algorithmx", own)); assert.ok(!isOwn("https://foundersbase.com/me/other", own));
  assert.ok(isOwn("https://dreyv.com/", own), "a host labelled owned is theirs");
  assert.ok(isOwn("https://www.youtube.com/@aloyacy/videos", own)); assert.ok(isOwnHandle("@AloyaCY", own)); assert.ok(isOwnHandle("programmeradu", own)); assert.ok(!isOwnHandle("bob", own));
  assert.ok(!isOwn("https://www.reddit.com/r/cyprus/comments/1/", own), "a subreddit is never one person's");
  assert.equal(bareHost("https://cy.linkedin.com/in/x"), "linkedin.com");
  assert.ok(isJunk("https://dns.ninja/en/dns-lookup/com/kelpworks")); assert.ok(isJunk("https://robtex.com/en/dns-lookup/com/kelpweave"));
  assert.ok(isJunk("https://example.org/whois/stauniverse.tech")); assert.ok(isJunk("https://whois.example.net/x"));
  assert.ok(!isJunk("https://www.bbc.com/sport/football/articles/c7vj2l4rlrjo")); assert.ok(!isJunk("https://news.ycombinator.com/item?id=1"));
  // loadOwnMarks: confirmed identities and own-labelled matched sources only
  const db = { select: async (t: string) => t === "identities" ? [{ kind: "profile", url: "https://github.com/KelpWrap" }] :
    [{ sources: { url: "https://kelpwrap.example/about", origin_class: "owned" } }, { sources: { url: "https://press.example/kelpwrap", origin_class: "earned_reported" } }] };
  const m = await loadOwnMarks(db as any, SID, null);
  assert.ok(isOwn("https://github.com/KelpWrap/", m)); assert.ok(isOwn("https://kelpwrap.example/team", m)); assert.ok(!isOwn("https://press.example/kelpwrap", m), "earned pages stay mentions");
}
{
  const s = { id: SID, name: "KelpWrap", domains: ["kelpwrap.example"], own: ownMarksFrom([{ url: "https://github.com/KelpWrap", kind: "profile" }]) };
  const c = pickCandidates([[{ url: "https://github.com/KelpWrap/", title: null, via: "exa" }, { url: "https://dns.ninja/en/dns-lookup/com/kelpworks", title: null, via: "exa" },
    { url: "https://press.example/kelp", title: null, via: "exa" }]], s, new Set());
  assert.deepEqual(c.map((x) => x.url), ["https://press.example/kelp"], "own profile and lookup page never read");
  const page = (u: string, text: string) => ({ url: u, final_url: u, status: 200, text, links: [], title: "t", parked: false });
  assert.equal(await readCandidate({ read: async (u: string) => ({ ...page(u, "KelpWrap"), final_url: "https://github.com/KelpWrap" }), fetch: fetch } as any, { url: "https://gh.example/r", title: null, via: "exa" }, s, NOW), null, "a redirect to their own profile is not a mention");
  assert.ok(await readCandidate({ read: async (u: string) => page(u, "Packaging startup KelpWrap raised a round."), fetch: fetch } as any, { url: "https://press.example/kelp", title: null, via: "exa" }, s, NOW));
}

// ---------- 5. social hits: same rules as web pages ----------
const item = (o: Partial<SocialItem>): SocialItem => ({ platform: "reddit", url: "https://www.reddit.com/r/cyprus/comments/9/", title: null, text: null, author: "bob", author_name: null, where: "r/cyprus", posted_at: null, likes: null, comments: null, views: null, shares: null, ...o });
const CTX = contextTerms({ topics: ["public transport", "mobility"], regions: ["Cyprus", "global"], one_line: "A bus and ride app for Cyprus." }, "CY");
{
  assert.ok(CTX.includes("transport") && CTX.includes("cyprus") && CTX.includes("mobility")); assert.ok(!CTX.includes("global"), "global places nothing");
  assert.ok(fullName("Has anyone tried Aloya CY?", "Aloya CY")); assert.ok(!fullName("Aloya festival recap", "Aloya CY"));
  const s = { id: SID, name: "Aloya CY", domains: ["aloya.cy"], own, context: CTX };
  assert.equal(socialQuery(s), '"Aloya CY"');
  // namesakes: an alias alone, or the full name with nothing that places the subject, never count
  assert.equal(socialRow(item({ platform: "tiktok", text: "we just can't stop at aloya fest #ALOYA #music" }), s, NOW), null, "the Aloya festival is not Aloya CY");
  assert.equal(socialRow(item({ platform: "youtube", title: "StaUniverse let's build #3", text: "minecraft" }), { id: SID, name: "StaUniverse", domains: ["stauniverse.tech"], context: ["software", "cyprus"] }, NOW), null, "a gamer called StaUniverse");
  assert.equal(socialRow(item({ title: "Aloya CY" }), { ...s, context: [] }, NOW), null, "no context, no name match");
  const kelp = { id: SID, name: "KelpWrap", domains: ["kelpwrap.ie"], context: contextTerms({ topics: ["seaweed packaging"], regions: ["Ireland"], one_line: "Home-compostable packaging film made from farmed kelp." }) };
  assert.ok(!kelp.context.includes("home") && !kelp.context.includes("made"), "generic words place nothing");
  assert.equal(socialRow(item({ platform: "youtube", title: "Home-cooked meal mukbang", text: "#KoreanFood #BeefSoup #KelpWrap #packaging" }), kelp, NOW), null, "a hashtag is not a mention");
  assert.ok(socialRow(item({ platform: "tiktok", title: "KelpWrap packaging from Ireland #KelpWrap" }), kelp, NOW), "the name outside the tag still counts");
  const r = socialRow(item({ title: "Has anyone tried Aloya CY for buses in Nicosia, Cyprus?" }), s, NOW)!;
  assert.equal(r.found_via, "reddit"); assert.equal(r.match, "name"); assert.equal(r.host, "reddit.com"); assert.match(r.snippet!, /Aloya/);
  assert.equal(socialRow(item({ title: "Cyprus buses are late again" }), s, NOW), null, "no name, no mention");
  assert.equal(socialRow(item({ title: "Aloya CY update for Cyprus", author: "aloyacy" }), s, NOW), null, "their own account");
  assert.equal(socialRow(item({ platform: "youtube", url: "https://www.youtube.com/@aloyacy/shorts", title: "Aloya CY" }), s, NOW), null, "their own channel");
  const l = socialRow(item({ platform: "tiktok", url: "https://www.tiktok.com/@x/video/1", text: "new app https://aloya.cy/app." }), s, NOW)!;
  assert.equal(l.match, "link"); assert.equal(l.link_rel, "ugc", "links in posts are user content");
  // one-word plain name: only a link counts, and the query is the domain
  const w = { id: SID, name: "samuel", domains: ["samueladu.dev"] };
  assert.equal(socialQuery(w), "samueladu.dev"); assert.equal(socialQuery({ id: SID, name: "samuel", domains: [] }), "");
  assert.equal(socialRow(item({ title: "samuel said hi" }), w, NOW), null);
  assert.ok(socialRow(item({ text: "see https://samueladu.dev" }), w, NOW));
}
{
  // a sweep: one search per platform, known pages skipped, a cap stops the rest
  const s = { id: SID, name: "Aloya CY", domains: ["aloya.cy"], own, context: CTX };
  const seen: string[] = []; let calls = 0;
  const fake: any = async (p: string, q: string) => { seen.push(`${p}:${q}`); calls++; return { status: "ok", counted: true, items: [item({ platform: p as any, url: `https://${p}.example/${p}`, title: "Aloya CY is great for Cyprus buses" }), item({ platform: p as any, url: "https://known.example/x", title: "Aloya CY in Cyprus" })] }; };
  fake.calls = () => calls; fake.stopped = () => null;
  const r = await socialSweep(fake, s, new Set(["https://known.example/x"]), NOW);
  assert.deepEqual(seen, ['reddit:"Aloya CY"', 'youtube:"Aloya CY"', 'tiktok:"Aloya CY"']); assert.equal(r.rows.length, 3); assert.equal(r.stats.calls, 3);
  let n = 0; const capped: any = async () => { n++; return { status: "cap", items: [], counted: false, reason: "daily_cap" }; }; capped.calls = () => 0; capped.stopped = () => "daily_cap";
  const c = await socialSweep(capped, s, new Set(), NOW); assert.equal(n, 1, "a cap ends the platforms loop"); assert.equal(c.stats.stopped, "daily_cap");
}
{
  // migration 38 not applied: social rows are refused (23514) and reported, the web rows stay
  const inserted: Obj[][] = [];
  const db = { select: async () => [], insert: async (_t: string, rows: Obj[]) => { if (rows.some((r) => ["reddit", "youtube", "tiktok"].includes(r.found_via))) { const e: any = new Error("check"); e.code = "23514"; throw e; } inserted.push(rows); return rows; } };
  const s = { id: SID, name: "Aloya CY", domains: ["aloya.cy"], own, context: CTX };
  const page = (u: string) => ({ url: u, final_url: u, status: 200, text: "Aloya CY runs buses", links: [], title: "t", parked: false });
  const fetchHn = async (u: string) => new Response(JSON.stringify(u.includes("algolia") ? { hits: [{ objectID: "77", title: "Aloya CY" }] } : {}));
  const social: any = async (p: string) => ({ status: "ok", counted: true, items: [item({ platform: p as any, url: `https://${p}.example/1`, title: "Aloya CY in Cyprus" })] }); social.calls = () => 3; social.stopped = () => null;
  const r = await sweepSubject(db as any, { fetch: fetchHn as any, read: async (u: string) => page(u) as any, social }, s, { now: NOW });
  assert.equal(inserted.length, 1, "the HN row went in"); assert.equal(r.social?.store, "migration_pending"); assert.equal(r.social?.found, 3);
  const db2 = { select: async () => [], insert: async (_t: string, rows: Obj[]) => rows };
  assert.equal((await sweepSubject(db2 as any, { fetch: fetchHn as any, read: async (u: string) => page(u) as any, social }, s, { now: NOW })).social?.store, "stored");
  // other insert errors still surface
  const db3 = { select: async () => [], insert: async (_t: string, rows: Obj[]) => { if (rows[0]?.found_via === "reddit") { const e: any = new Error("boom"); e.code = "XX000"; throw e; } return rows; } };
  await assert.rejects(sweepSubject(db3 as any, { fetch: fetchHn as any, read: async (u: string) => page(u) as any, social }, s, { now: NOW }));
  // no social dep: same as before
  assert.equal((await sweepSubject(db2 as any, { fetch: fetchHn as any, read: async (u: string) => page(u) as any }, s, { now: NOW })).social, undefined);
}

// ---------- 6. Rapid Reaction signals ----------
{
  const its: SocialItem[] = [
    item({ platform: "youtube", url: "https://www.youtube.com/watch?v=old", title: "old", views: 1e6, posted_at: "2026-11-01T00:00:00Z" }),
    item({ platform: "youtube", url: "https://www.youtube.com/watch?v=a", title: "Cyprus transport strike", views: 5000, posted_at: "2026-12-06T10:00:00Z", where: "Chan" }),
    item({ platform: "youtube", url: "https://www.youtube.com/watch?v=b", title: "Bus app review", views: 90000, posted_at: "2026-12-05T10:00:00Z", where: null }),
    item({ platform: "youtube", url: "https://www.youtube.com/@aloyacy/x", title: "our own video", views: 9e6, posted_at: "2026-12-06T10:00:00Z" }),
    item({ platform: "reddit", url: "https://www.reddit.com/r/cyprus/comments/2/", title: "Buses in Limassol", posted_at: null }),
    item({ platform: "tiktok", url: "https://www.tiktok.com/@c/video/2", text: "Nicosia traffic", likes: 400, posted_at: "2026-12-07T08:00:00Z" }),
    item({ platform: "tiktok", url: "https://www.tiktok.com/@c/video/3", text: "used", likes: 9, posted_at: "2026-12-07T08:00:00Z" }),
  ];
  const st = signalStories(its, NOW, own, new Set(["https://www.tiktok.com/@c/video/3"]));
  assert.deepEqual(st.map((x) => x.url), ["https://www.reddit.com/r/cyprus/comments/2/", "https://www.youtube.com/watch?v=b", "https://www.youtube.com/watch?v=a", "https://www.tiktok.com/@c/video/2"],
    "fresh, popular first, never their own, never used, Reddit without a date allowed");
  assert.equal(st[1].outlet, "YouTube"); assert.equal(st[2].outlet, "YouTube Chan"); assert.equal(st[0].outlet, "Reddit r/cyprus"); assert.equal(st[1].platform, "youtube");
  assert.match(st[1].highlight, /^Trending on YouTube \(90\.0K views\)/);
  assert.ok(engagement(its[2]) > engagement(its[1]));
  for (const x of st) assert.ok(!/[\u2013\u2014]/.test(x.title + x.highlight + x.outlet), "no dashes in customer copy");
  const place = reactionPlace({ story: st[1], why: "w".repeat(12), angle: "a".repeat(12), deadline: "2026-12-08T21:00:00.000Z" });
  assert.match(place.access, /trending YouTube video/); assert.equal(place.story.platform, "youtube"); assert.equal(place.item_type, "rapid_reaction");
  const news = reactionPlace({ story: { ...st[1], platform: undefined }, why: "w".repeat(12), angle: "a".repeat(12), deadline: "2026-12-08T21:00:00.000Z" });
  assert.match(news.access, /^A comment for the reporter or editor/);
  let n = 0; const fake: any = async (p: string) => { n++; return p === "youtube" ? { status: "cap", items: [], counted: false } : { status: "ok", counted: true, items: [its[4]] }; };
  fake.calls = () => n; fake.stopped = () => (n >= 2 ? "reaction_cap" : null);
  const sig = await socialSignals(fake, "public transport", NOW, own, new Set());
  assert.equal(n, 2, "stops at the cap, TikTok not called"); assert.equal(sig.stopped, "reaction_cap"); assert.equal(sig.stories.length, 1);
}
// ---------- 7. profiles named exactly like the subject; own marks pooled across same-name subjects ----------
{
  const { isNamedProfile, squash } = await import("../src/lib/own-marks.ts");
  assert.equal(squash("Tiny Ruins"), "tinyruins");
  assert.ok(isNamedProfile("https://github.com/KelpWrap/", "KelpWrap")); assert.ok(isNamedProfile("https://www.linkedin.com/company/stauniverse", "StaUniverse"));
  assert.ok(!isNamedProfile("https://github.com/KelpWrap/", "Kelp")); assert.ok(!isNamedProfile("https://kelpwrap.example/", "KelpWrap"), "only shared platforms");
  assert.ok(!isNamedProfile("https://www.linkedin.com/posts/nathen-coelho_kelpwrap", "KelpWrap"));
  assert.ok(!isNamedProfile("https://www.cbinsights.com/company/stauniverse", "StaUniverse"), "a directory listing stays a listing");
  const s = { id: SID, name: "KelpWrap", domains: [] as string[] };
  assert.deepEqual(pickCandidates([[{ url: "https://github.com/KelpWrap/", title: null, via: "exa" }, { url: "https://press.example/k", title: null, via: "exa" }]], s, new Set()).map((x) => x.url), ["https://press.example/k"]);
  assert.equal(socialRow(item({ title: "KelpWrap demo, kelp packaging", author: "kelpwrap" }), { ...s, context: ["packaging"] }, NOW), null, "an account named like them is theirs");
  const other = "00000000-0000-4000-8000-00000000b002"; const qs: string[] = [];
  const db = { select: async (t: string, q: string) => { qs.push(`${t}?${q}`);
    if (t === "subjects") return [{ id: SID, primary_url: null }, { id: other, primary_url: null }];
    if (t === "identities") return q.includes(other) ? [{ kind: "profile", url: "https://foundersbase.com/me/Algorithmx" }] : [];
    return []; } };
  const m = await loadOwnMarks(db as any, SID, null, "Samuel Adu-Berekorang");
  assert.ok(isOwn("https://foundersbase.com/me/Algorithmx", m), "a repeat scan's own profile is pooled");
  assert.ok(qs.some((q) => q.startsWith("subjects?display_name=ilike.")));
}
console.log("social-mentions.test: ok");
