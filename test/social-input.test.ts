/**
 * Social profile scans (2026-12-09): a profile link is the account, never the platform; tracking query stripped; platform
 * and help-centre content set aside; Monid read of the account through the shared guard (purpose "scan"); honest
 * "nothing public"; deadline and lease move with the scan. Cases come from prod scans c7fd1dd7 and e94a5c13.
 * No network: every fetch is a mock.
 */
import assert from "node:assert/strict";
import { socialProfileInput, socialHandleInput, platformNoise, isPlatformPage, isPlatformName, namesSubject } from "../src/lib/social-input.ts";
import { parseScanInput } from "../src/lib/input.ts";
import { classifyItem, readSocialAccount, scanPlatforms, socialEvidence, socialSources, distinctiveHandle } from "../src/lib/scan-social.ts";
import { socialSearcher, PURPOSE_CAP, SOCIAL_DAILY_CAP, type SocialItem } from "../src/lib/monid.ts";
import { sweepPlatformNoise } from "../src/lib/platform-sweep.ts";
import { holdFor } from "../src/lib/scan-hold.ts";

type Obj = Record<string, any>;

// ---------- 1. profile links become the account, tracking stripped ----------
{
  const ig = socialProfileInput("https://www.instagram.com/sandrraaaae?hvrq=eW8xYjI1aGpndHl4")!;
  assert.equal(ig.platform, "instagram"); assert.equal(ig.handle, "sandrraaaae"); assert.equal(ig.canonical, "https://www.instagram.com/sandrraaaae/");
  assert.equal(socialProfileInput("instagram.com/Sandrraaaae/?igsh=abc&utm_source=qr")!.canonical, "https://www.instagram.com/sandrraaaae/");
  assert.equal(socialProfileInput("https://www.tiktok.com/@Some.One?_t=8x&is_from_webapp=1")!.canonical, "https://www.tiktok.com/@some.one");
  assert.equal(socialProfileInput("https://twitter.com/domacjon?s=21")!.canonical, "https://x.com/domacjon");
  assert.equal(socialProfileInput("https://mobile.x.com/domacjon/media")!.handle, "domacjon");
  const li = socialProfileInput("https://cy.linkedin.com/in/samueladuberekorangx/?originalSubdomain=cy")!;
  assert.equal(li.canonical, "https://www.linkedin.com/in/samueladuberekorangx/"); assert.equal(li.kind, "person");
  assert.equal(socialProfileInput("https://www.linkedin.com/company/aloya-cy/posts/?feedView=all")!.kind, "org");
  assert.equal(socialProfileInput("https://www.youtube.com/@SomeChannel?si=x")!.canonical, "https://www.youtube.com/@SomeChannel");
  assert.equal(socialProfileInput("https://youtube.com/channel/UC1234567890123456789012")!.handle, "UC1234567890123456789012");
  assert.equal(socialProfileInput("https://m.facebook.com/profile.php?id=100012345678&mibextid=x")!.canonical, "https://www.facebook.com/profile.php?id=100012345678");
  assert.equal(socialProfileInput("https://www.facebook.com/aloyacy?ref=share")!.canonical, "https://www.facebook.com/aloyacy");
  assert.equal(socialProfileInput("https://www.threads.net/@sandrraaaae?xmt=1")!.canonical, "https://www.threads.net/@sandrraaaae");
  // the platform's own pages are not anyone's profile
  for (const u of ["https://www.instagram.com/", "https://www.instagram.com/popular/", "https://www.instagram.com/explore/tags/x", "https://www.instagram.com/p/Cabc/", "https://x.com/home",
    "https://x.com/someone/status/123", "https://www.tiktok.com/discover", "https://www.linkedin.com/feed/", "https://www.youtube.com/watch?v=abc", "https://www.facebook.com/groups/123", "https://example.com/sandra"])
    assert.equal(socialProfileInput(u), null, u);
  assert.deepEqual(socialHandleInput("@SandrRaaaae"), { platform: null, handle: "sandrraaaae", canonical: null, kind: "unknown", label: "@sandrraaaae" });
  assert.equal(socialHandleInput("Sandra"), null); assert.equal(socialHandleInput("@a"), null);
}

// ---------- 2. intake: the scan input is the canonical profile ----------
{
  const p = parseScanInput("https://www.instagram.com/sandrraaaae?hvrq=eW8xYjI1aGpndHl4") as Obj;
  assert.equal(p.kind, "url"); assert.equal(p.normalized, "https://www.instagram.com/sandrraaaae"); assert.ok(!p.normalized.includes("hvrq"));
  const site = parseScanInput("https://aloya.cy/?utm_source=x&ref=1") as Obj; assert.equal(site.normalized, "https://aloya.cy/?ref=1", "ordinary sites keep their query (only utm/fbclid/gclid go)");
}

// ---------- 3. the guard: platform facts out, the subject in ----------
{
  const sandrik = { name: "Sandrik", aliases: [] as string[], handle: null, host: null };
  // e94a5c13: Instagram help-centre facts marked matched
  for (const [claim, url] of [
    ["Instagram allows creators to switch their account to a Creator profile under Settings and activity > Account type and tools > Switch to professional account.", "https://my.workplace.com/help/instagram/502981923235522"],
    ["On Instagram profiles, users can display or hide their category label and contact info via Edit profile > Profile display below Public business information.", "https://my.workplace.com/help/instagram/502981923235522"],
    ["Instagram allows users to add up to 5 links natively to their profile bio without a subscription by going to Edit profile and tapping Links.", "https://www.meta.com/help/subscriptions/29142271265407659/"],
    ["Instagram photos support alternative text added via More options > Accessibility > Write Alt Text before sharing.", "https://alttext.ai/blog/instagram-alt-text"],
  ]) assert.ok(platformNoise({ claim, passage: claim, url }, sandrik), claim);
  // c7fd1dd7: the platform's own account and corporate pages
  const sandra = { name: "sandrraaaae", aliases: [], handle: "sandrraaaae", host: null };
  assert.equal(platformNoise({ claim: "46,000,000 followers on instagram, as of 2026-12-09", url: "https://www.instagram.com/popular/" }, sandra), "platform_account");
  assert.equal(platformNoise({ claim: "instagram profile popular", url: "https://www.instagram.com/popular/" }, sandra), "platform_account");
  assert.ok(platformNoise({ name: "Instagram", claim: "same name at Meta", url: "https://www.meta.com/instagram/" }, sandra));
  assert.ok(platformNoise({ name: "Instagram", url: "https://wiza.co/d/instagram/ffe8" }, sandra));
  assert.ok(isPlatformPage("https://www.meta.com/instagram/")); assert.ok(isPlatformPage("https://help.instagram.com/123")); assert.ok(!isPlatformPage("https://www.instagram.com/sandrraaaae/"));
  // the subject stays
  assert.equal(platformNoise({ claim: "Sandra (@sandrraaaae) shares cake designs from Limassol", url: "https://www.instagram.com/sandrraaaae/" }, sandra), null);
  assert.equal(platformNoise({ claim: "Sandrik won the 2025 Paphos dog show", passage: "Sandrik won", url: "https://cyprus-mail.com/x" }, sandrik), null);
  assert.equal(platformNoise({ claim: "Ships to 30 countries", passage: "We ship to 30 countries", url: "https://aloya.cy/help/shipping" }, { name: "Aloya CY", host: "aloya.cy" }), null, "own site FAQ stays");
  assert.equal(platformNoise({ claim: "Founded in 2010, it has 2 billion users", url: "https://en.wikipedia.org/wiki/Instagram" }, { name: "Instagram" }), null, "a scan about Instagram itself keeps Instagram facts");
  assert.equal(platformNoise({ claim: "Raised a seed round in 2026", passage: "raised a seed round", url: "https://techcrunch.com/2026/aloya" }, { name: "Aloya CY" }), null, "ordinary press is untouched");
  assert.equal(platformNoise({ claim: "instagram profile aloyacy", passage: "Aloya CY, Nicosia", url: "https://www.instagram.com/aloyacy/" }, { name: "Aloya CY", host: "aloya.cy" }), null, "a matched profile of the subject stays");
  assert.equal(platformNoise({ claim: "1,200 followers on instagram, as of 2026-12-09", url: "https://www.instagram.com/aloyacy/" }, { name: "Aloya CY" }), null, "its follower figure stays");
  assert.equal(platformNoise({ claim: "Instagram reel of the launch event", url: "https://www.instagram.com/reel/Cxyz/" }, { name: "Aloya CY" }), null, "a user's post is the identity rule's call");
  assert.ok(isPlatformName("instagram.com") && isPlatformName("Meta") && !isPlatformName("Sandra"));
  assert.ok(namesSubject("Follow @sandrraaaae for more", sandra)); assert.ok(!namesSubject("Instagram is a photo app", sandra));
}

// ---------- 4. Monid read of the account: own posts, mentions, nothing else ----------
const item = (o: Partial<SocialItem>): SocialItem => ({ platform: "tiktok", url: "https://www.tiktok.com/@x/video/1", title: null, text: null, author: null, author_name: null, where: null, posted_at: null, likes: null, comments: null, views: null, shares: null, ...o });
{
  const tt = socialProfileInput("https://www.tiktok.com/@sandrraaaae")!;
  assert.deepEqual(scanPlatforms(tt), ["tiktok", "youtube", "reddit"]);
  assert.deepEqual(scanPlatforms(socialProfileInput("https://www.instagram.com/sandrraaaae")!), ["tiktok", "youtube", "reddit"]);
  assert.equal(classifyItem(item({ author: "sandrraaaae", title: "my cakes" }), tt)!.kind, "own_post");
  assert.equal(classifyItem(item({ platform: "youtube", author: "sandrraaaae", title: "x" }), tt), null, "same handle on another platform is not proven to be them");
  assert.equal(classifyItem(item({ author: "bob", title: "Loved the cake by @sandrraaaae!" }), tt)!.kind, "mention");
  assert.equal(classifyItem(item({ platform: "reddit", author: "bob", text: "see instagram.com/sandrraaaae for more" }), socialProfileInput("https://www.instagram.com/sandrraaaae")!)!.why, "links to the profile");
  assert.equal(classifyItem(item({ author: "bob", title: "sandra baking tips" }), tt), null, "a shared word is not them");
  const short = socialProfileInput("https://www.instagram.com/cake")!;
  assert.equal(classifyItem(item({ author: "bob", title: "best cake ever" }), short), null, "a common-word handle needs the @"); assert.ok(!distinctiveHandle("cake")); assert.ok(distinctiveHandle("sandrraaaae"));
}
function ledger() { const rows: Obj[] = []; return { rows, select: async (_t: string, q: string) => { const at = /at=gte\.([^&]+)/.exec(q)?.[1] ?? ""; return rows.filter((r) => r.action === "social.call" && r.at >= at); },
  insert: async (_t: string, r: Obj) => { rows.push({ ...r, at: new Date().toISOString() }); return [r]; } }; }
const CFG = { url: "https://box.example/monid/v1/run", headers: { authorization: "Basic x" }, via: "relay" as const };
const done = (out: Obj) => new Response(JSON.stringify({ status: "COMPLETED", providerResponse: { httpStatus: 200 }, billing: { reportedCost: { value: 0 } }, output: out }));
{
  // found: own TikTok post + a Reddit mention, through the real guard with purpose "scan"
  const db = ledger(); const sent: Obj[] = [];
  const f = async (_u: string, i?: RequestInit) => { const b = JSON.parse(String(i?.body)); sent.push(b);
    if (b.endpoint === "/free/tiktok/search") return done({ videos: [{ url: "https://www.tiktok.com/@sandrraaaae/video/9", title: "Birthday cake", author: { handle: "sandrraaaae" }, views: 1200 }, { url: "https://www.tiktok.com/@other/video/2", title: "random", author: { handle: "other" } }] });
    if (b.endpoint === "/free/reddit/search") return done({ posts: [{ url: "https://www.reddit.com/r/cyprus/comments/1/", title: "Who made this? @sandrraaaae did", subreddit: "cyprus", author: { handle: "bob" } }] });
    return new Response(JSON.stringify({ status: "COMPLETED", providerResponse: { httpStatus: 404 } })); };
  const si = socialProfileInput("https://www.tiktok.com/@sandrraaaae")!;
  const r = await readSocialAccount(socialSearcher(CFG, db as any, "scan", f), si);
  assert.equal(r.status, "found"); assert.equal(r.own.length, 1); assert.equal(r.mentions.length, 1); assert.ok(r.calls <= 3);
  assert.ok(sent.every((b) => b.provider === "sft" && b.maxCost === 0 && b.input.body.query === "sandrraaaae"), "free search for the handle only");
  assert.ok(db.rows.filter((x) => x.action === "social.call").every((x) => x.entity === "monid:scan"), "counted under the shared daily guard as purpose scan");
  const src = socialSources(r); assert.deepEqual(src.map((x) => x.origin_class), ["profile", "unknown"], "own posts are their profile; others' posts are not earned proof");
  const ev = socialEvidence(r, si, { scanId: "s1", subjectId: null }, () => "src1");
  assert.equal(ev[0].section, "presence"); assert.equal(ev[0].identity_basis, "user_confirmed"); assert.match(ev[0].claim, /Public TikTok post by @sandrraaaae/); assert.match(ev[0].claim, /1,200 views/);
  assert.equal(ev[1].section, "coverage"); assert.equal(ev[1].identity_basis, null); assert.ok(ev.every((e) => e.supporting_passage && e.source_id), "every fact has a passage and a source");
  assert.ok(ev.every((e) => !/[\u2013\u2014]/.test(e.claim)), "no dashes in customer copy");
}
{
  // a private Instagram account: nothing public, said plainly, no platform facts
  const db = ledger(); const si = socialProfileInput("https://www.instagram.com/sandrraaaae?hvrq=x")!;
  const r = await readSocialAccount(socialSearcher(CFG, db as any, "scan", async () => done({ posts: [{ url: "https://www.reddit.com/r/Instagram/comments/2/", title: "Instagram now lets you add 5 links", author: { handle: "mod" } }], videos: [] })), si);
  assert.equal(r.status, "nothing_public"); assert.equal(r.own.length + r.mentions.length, 0);
  assert.match(r.line, /^Nothing public found for @sandrraaaae on Instagram\. The account may be private or behind a login/);
  assert.ok(!/[\u2013\u2014]/.test(r.line));
  // social search off: skipped, still honest
  const off = await readSocialAccount(null, si); assert.equal(off.status, "skipped"); assert.equal(off.calls, 0);
  // the shared daily cap is honoured: no request at all when the day is used up
  const full = ledger(); for (let i = 0; i < SOCIAL_DAILY_CAP; i++) full.rows.push({ action: "social.call", entity: "monid:mentions", at: new Date().toISOString() });
  let hits = 0; const capped = await readSocialAccount(socialSearcher(CFG, full as any, "scan", async () => { hits++; return done({}); }), si);
  assert.equal(hits, 0); assert.equal(capped.status, "nothing_public"); assert.equal(capped.reason, "daily_cap"); assert.match(capped.line, /social search was not available/);
  assert.ok(PURPOSE_CAP.scan > 0 && PURPOSE_CAP.mentions === 100 && PURPOSE_CAP.reaction === 45, "existing purpose caps unchanged");
}

// ---------- 5. the sweep before the Brief Editor ----------
{
  const ev = [
    { id: "a", claim: "Instagram allows users to add up to 5 links natively to their profile bio", supporting_passage: "add up to 5 links", identity_basis: null, sources: { url: "https://www.meta.com/help/subscriptions/1/" } },
    { id: "b", claim: "46,000,000 followers on instagram", supporting_passage: "46M", identity_basis: "name_and_location", sources: { url: "https://www.instagram.com/popular/" } },
    { id: "c", claim: "Sandrik won the Paphos dog show", supporting_passage: "Sandrik won", identity_basis: null, sources: { url: "https://cyprus-mail.com/x" } },
    { id: "d", claim: "The file is a photograph of a smiling woman", supporting_passage: "photo", identity_basis: "self_supplied", sources: { url: "file:///x/y.jpeg" } },
  ];
  const hc = [{ id: "h1", source_url: "https://www.meta.com/instagram/", match_basis: "pending_user", match_evidence: "Image on the page for option 1: Instagram" }, { id: "h2", source_url: "https://cyprus-mail.com/x", match_basis: "name_and_location", match_evidence: "Sandrik" }];
  const updates: Obj[] = [];
  const db = { select: async (t: string) => (t === "evidence_items" ? ev : hc), update: async (t: string, q: string, p: Obj) => { updates.push({ t, q, p }); return []; } };
  const r = await sweepPlatformNoise(db, "s1", { name: "Sandrik" });
  assert.equal(r.evidence, 2); assert.equal(r.heroes, 1);
  assert.deepEqual(updates[0], { t: "evidence_items", q: 'id=in.("a","b")', p: { entity_match: "namesake", verification: "contradicted" } });
  assert.deepEqual(updates[1], { t: "hero_candidates", q: 'id=in.("h1")', p: { rejected_reason: "platform", chosen: false } });
}

// ---------- 6. deadline and lease move with the scan ----------
{
  const now = Date.parse("2026-12-09T14:33:08Z"); const h = holdFor(45, now);
  assert.equal(h.deadline_at, "2026-12-09T15:18:08.000Z"); assert.equal(h.lease_until, h.deadline_at);
  // the sweeper expires scans 60 minutes past deadline_at: a scan waiting 30 minutes at a stop is never expired while alive
  assert.ok(Date.parse(holdFor(30 + 15, now).deadline_at) + 60 * 60_000 > now + 30 * 60_000 + 45 * 60_000);
}
{
  // 2026-12-09: scan-originated Monid calls carry their scan_id into audit_log; the sweep (no ctx) keeps it NULL.
  const SID = "22615bce-ea53-46a1-a594-27b32ab41197";
  const f = async () => done({ posts: [], videos: [] });
  const scanDb = ledger(); await socialSearcher(CFG, scanDb as any, "scan", f, () => new Date(), { scanId: SID })("reddit", "domacjon");
  assert.ok(scanDb.rows.length >= 1 && scanDb.rows.every((x) => x.scan_id === SID), "scan read logs its scan_id");
  const sweepDb = ledger(); await socialSearcher(CFG, sweepDb as any, "mentions", f)("reddit", "domacjon");
  assert.ok(sweepDb.rows.length >= 1 && sweepDb.rows.every((x) => !("scan_id" in x)), "Monday sweep rows keep scan_id NULL");
  const badDb = ledger(); await socialSearcher(CFG, badDb as any, "scan", f, () => new Date(), { scanId: "not-a-uuid" })("reddit", "x domacjon");
  assert.ok(badDb.rows.every((x) => !("scan_id" in x)), "a malformed id is never written");
}
console.log("social-input tests passed");
