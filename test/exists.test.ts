import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siteLinkProfile, classify, htmlObservation, checkExists, namesAccount, ownSiteEligible, OWN_SITE_LINK_LABEL } from "../src/agents/firm/exists.ts";
import { findSocial } from "../src/agents/firm/social.ts";

const fx = (n: string) => readFileSync(new URL(`./fixtures/own-site/${n}`, import.meta.url), "utf8");

// ---- Parser: own-site links normalized ----
assert.deepEqual(siteLinkProfile("https://www.instagram.com/tiny_ruins/?igsh=abc&utm_source=site"), { platform: "instagram", handle: "tiny_ruins", root: "https://www.instagram.com/tiny_ruins/", link: "https://www.instagram.com/tiny_ruins/?igsh=abc&utm_source=site" });
assert.equal((siteLinkProfile("https://twitter.com/stapolar?ref_src=twsrc%5Etfw") as any).root, "https://x.com/stapolar");
assert.equal((siteLinkProfile("https://x.com/stapolar/status/1799") as any).root, "https://x.com/stapolar");
assert.equal((siteLinkProfile("https://l.facebook.com/l.php?u=https%3A%2F%2Fwww.instagram.com%2Ftiny_ruins%2F&h=AT0") as any).handle, "tiny_ruins");
assert.equal((siteLinkProfile("https://m.facebook.com/tinyruins/?fbclid=x") as any).root, "https://www.facebook.com/tinyruins");
assert.equal((siteLinkProfile("https://www.facebook.com/profile.php?id=100064512345678") as any).handle, "100064512345678");
assert.equal((siteLinkProfile("https://www.youtube.com/channel/UC8SaWfSdN882rT_uCMBKnjQ?si=x") as any).root, "https://www.youtube.com/channel/UC8SaWfSdN882rT_uCMBKnjQ");
assert.equal((siteLinkProfile("https://www.tiktok.com/@TinyRuins?lang=en") as any).root, "https://www.tiktok.com/@tinyruins");
for (const [u, why] of [
  ["https://www.facebook.com/sharer/sharer.php?u=https://tinyruins.com", /share/], ["https://twitter.com/intent/tweet?text=hi&url=https://x.y", /share/],
  ["https://twitter.com/share?url=https://tinyruins.com", /share/], ["https://www.instagram.com/", /homepage/], ["https://x.com", /homepage/],
  ["https://www.facebook.com/2008/fbml", /not an account|handle/], ["https://www.facebook.com/abc", /valid facebook handle/],
  ["https://www.instagram.com/p/C123xyz/", /not an account/], ["https://www.youtube.com/watch?v=abc", /not an account/], ["mailto:hi@tinyruins.com", /not a (URL|web link)/],
] as [string, RegExp][]) { const r = siteLinkProfile(u) as any; assert.ok(r.reject, `${u} should be rejected`); assert.match(r.reject, why, u); }

// ---- Classifier fixtures ----
const ig = "https://www.instagram.com/tiny_ruins/", fb = "https://www.facebook.com/tinyruins", x = "https://x.com/stapolar";
// existing page (rendered, identity metadata)
let v = classify("facebook", "tinyruins", fb, htmlObservation("cf_browser", 200, "https://www.facebook.com/tinyruins/", fx("existing_facebook.html")));
assert.equal(v.exists, true); assert.match(v.reason, /names the account/); assert.equal(v.via, "cf_browser");
// login wall WITH identity metadata: counts
v = classify("instagram", "tiny_ruins", ig, htmlObservation("cf_browser", 200, "https://www.instagram.com/accounts/login/?next=%2Ftiny_ruins%2F", fx("login_wall_with_identity_instagram.html")));
assert.equal(v.exists, true); assert.match(v.reason, /behind a login wall/); assert.match(v.evidence!, /@tiny_ruins/);
// login wall WITHOUT identity metadata: no proof, not definitive (the next signal may still prove it)
v = classify("instagram", "tiny_ruins", ig, htmlObservation("plain_fetch", 200, "https://www.instagram.com/accounts/login/?next=https%3A%2F%2Fwww.instagram.com%2Ftiny_ruins%2F", fx("login_wall_without_identity_instagram.html")));
assert.equal(v.exists, false); assert.equal(v.definitive, false); assert.match(v.reason, /login page with no account identity/);
// 404
v = classify("instagram", "zzqq_none", "https://www.instagram.com/zzqq_none/", htmlObservation("plain_fetch", 404, "https://www.instagram.com/zzqq_none/", fx("not_found_404.html")));
assert.equal(v.exists, false); assert.equal(v.definitive, true); assert.match(v.reason, /404/);
// "this page isn't available" with HTTP 200 is a definitive no too
v = classify("instagram", "zzqq_none", "https://www.instagram.com/zzqq_none/", htmlObservation("cf_browser", 200, "https://www.instagram.com/zzqq_none/", fx("not_found_404.html")));
assert.equal(v.exists, false); assert.equal(v.definitive, true);
v = classify("facebook", "tinyruins", fb, htmlObservation("cf_browser", 200, fb, fx("facebook_unavailable.html")));
assert.equal(v.exists, false); assert.equal(v.definitive, true);
// suspended: no even though the title names the account
v = classify("x", "stapolar", x, htmlObservation("cf_browser", 200, x, fx("suspended_x.html")));
assert.equal(v.exists, false); assert.equal(v.definitive, true); assert.match(v.reason, /suspended/);
// 403 / 429 alone prove nothing
assert.equal(classify("x", "stapolar", x, { via: "cf_browser", status: 403, title: "", text: "" }).exists, null);
assert.equal(classify("instagram", "tiny_ruins", ig, { via: "plain_fetch", status: 429, title: "", text: "" }).exists, null);
// generic home redirect
assert.equal(classify("facebook", "tinyruins", fb, { via: "plain_fetch", status: 200, finalUrl: "https://www.facebook.com/", title: "Facebook", meta: { "og:title": "Facebook" }, text: "Connect with friends" }).exists, false);
// public embeds
assert.equal(classify("x", "stapolar", x, { via: "x_oembed", status: 200, json: { url: "https://x.com/stapolar", html: "<a>Posts by stapolar</a>" } }).exists, true);
assert.match(classify("x", "elonjet", "https://x.com/elonjet", { via: "x_oembed", status: 200, json: { url: "https://x.com/ElonJet" } }).reason, /@ElonJet/);
assert.equal(classify("x", "zzqq", "https://x.com/zzqq", { via: "x_oembed", status: 404 }).definitive, true);
assert.equal(classify("x", "stapolar", x, { via: "x_oembed", status: 200, json: { url: "https://x.com/someoneelse" } }).exists, null);
assert.equal(classify("tiktok", "tallyforms", "https://www.tiktok.com/@tallyforms", { via: "tiktok_oembed", status: 200, json: { author_url: "https://www.tiktok.com/@tallyforms", author_name: "tally" } }).exists, true);
assert.equal(classify("tiktok", "zzqq", "https://www.tiktok.com/@zzqq", { via: "tiktok_oembed", status: 400 }).exists, false);
// YouTube RSS
assert.equal(classify("youtube", "UC8SaWfSdN882rT_uCMBKnjQ", "https://www.youtube.com/channel/UC8SaWfSdN882rT_uCMBKnjQ",
  { via: "youtube_rss", status: 200, text: "<feed><yt:channelId>8SaWfSdN882rT_uCMBKnjQ</yt:channelId><author>\n<name>tinyruins</name></author></feed>" }).exists, true);
// Exa copy of the exact URL whose title names the account, even with login-wall text
assert.equal(classify("instagram", "aloya.cy", "https://www.instagram.com/aloya.cy/", { via: "exa", finalUrl: "https://www.instagram.com/aloya.cy/", title: "Aloya (@aloya.cy) • Instagram photos and videos", text: "Log in to see photos and videos from friends." }).exists, true);
assert.equal(namesAccount("Instagram", "tiny_ruins"), false);
assert.equal(namesAccount("Tiny Ruins | Facebook", "tinyruins"), true);
assert.equal(namesAccount("Tiny | Facebook", "tinyruins"), false);
// eligibility: name-like, or the only link to that platform
const m = new Map<any, Set<string>>([["x", new Set(["https://x.com/stapolar"])], ["instagram", new Set(["a", "b"])]]);
assert.equal(ownSiteEligible("x", "https://x.com/stapolar", m, false).ok, true);
assert.equal(ownSiteEligible("instagram", "b", m, false).ok, false);

// ---- checkExists with a fake network ----
const realFetch = globalThis.fetch;
const routes: [RegExp, () => Response][] = [];
globalThis.fetch = (async (u: any) => { const s = String(u); for (const [re, f] of routes) if (re.test(s)) return f(); return new Response("", { status: 599 }); }) as any;
routes.push([/publish\.twitter\.com\/oembed.*stapolar/, () => new Response(JSON.stringify({ url: "https://x.com/stapolar", html: "Posts by stapolar" }), { status: 200 })]);
routes.push([/publish\.twitter\.com\/oembed.*ghost/, () => new Response("<html>X / ?</html>", { status: 404 })]);
routes.push([/instagram\.com\/tiny_ruins/, () => { const r = new Response(fx("login_wall_without_identity_instagram.html"), { status: 200 }); Object.defineProperty(r, "url", { value: "https://www.instagram.com/accounts/login/?next=%2Ftiny_ruins%2F" }); return r; }]);
let e = await checkExists("x", "stapolar", x);
assert.equal(e.exists, true); assert.equal(e.signal, "x_oembed");
e = await checkExists("x", "ghost", "https://x.com/ghost");
assert.equal(e.exists, false); assert.match(e.reason, /404/);
// Instagram: plain fetch is a login wall with no identity; the render the finder already made names the account.
e = await checkExists("instagram", "tiny_ruins", ig, { prior: [{ url: ig, title: "Tiny Ruins (@tiny_ruins) • Instagram photos and videos", text: "Log in", via: "cf_browser", date: null, finalUrl: "https://www.instagram.com/accounts/login/", meta: {} }] });
assert.equal(e.exists, true); assert.equal(e.signal, "cf_browser"); assert.equal(e.checks[0].via, "plain_fetch"); assert.match(e.checks[0].result, /no proof/);
// Nothing proves it: kept unconfirmed.
e = await checkExists("instagram", "tiny_ruins", ig, { prior: [{ url: ig, title: "Instagram", text: "Log into Instagram ".repeat(5), via: "cf_browser", date: null, finalUrl: "https://www.instagram.com/accounts/login/", meta: {} }] });
assert.equal(e.exists, false); assert.equal(e.signal, null);

// ---- findSocial end to end: flag off keeps the old rule; flag on accepts "Linked from your site" with identity only ----
routes.push([/^https:\/\/aloya\.cy/, () => new Response(`<a href="https://www.instagram.com/aloya.cy/?igsh=1">IG</a><a href="https://www.facebook.com/sharer.php?u=x">share</a>`, { status: 200 })]);
const exa: any = { contents: async (_op: string, urls: string[], extras?: any) => extras?.links ? [{ url: urls[0], text: "", extras: { links: [] } }]
  : urls.map((u) => ({ url: u, title: "Aloya (@aloya.cy) • Instagram photos and videos", text: "Log in to see photos and videos from friends. 9,999 followers" })), search: async () => [] };
const base: any = { EXA_API_KEY: "k", PROFILES_EXA_SOCIAL: "true", PROFILES_OEMBED: "false", PROFILES_YOUTUBE_PAGE: "false", PROFILES_CF_BROWSER: "false" };
const subj: any = { name: "Aloya", host: "aloya.cy", siteUrl: "https://aloya.cy", profile: { regions: ["Cyprus"] } };
let r = await findSocial(base, exa, null, subj, { opKey: "t", platforms: ["instagram"] });
assert.equal(r.own_site_link.on, false); assert.equal(r.hits[0].verdict, "unread");
r = await findSocial({ ...base, PROFILES_OWN_SITE_LINK_ENABLED: "true" }, exa, null, subj, { opKey: "t", platforms: ["instagram"] });
const h = r.hits[0];
assert.equal(h.verdict, "matched"); assert.equal(h.basis, "own_site_link"); assert.equal(h.label, OWN_SITE_LINK_LABEL); assert.equal(h.existence?.signal, "exa");
assert.equal(h.followers, null, "identity only: no follower figure"); assert.equal(h.text, undefined); assert.match(h.passage!, /^Linked from aloya\.cy: https:\/\/www\.instagram\.com\/aloya\.cy\//);
globalThis.fetch = realFetch;
console.log("exists ok");
