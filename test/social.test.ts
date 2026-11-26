import assert from "node:assert/strict";
import { profileRoot, blockedText, followersOf, pageMeta, findSocial, ownHost } from "../src/agents/firm/social.ts";

assert.deepEqual(profileRoot("https://www.instagram.com/aloya.cy/?hl=en"), { platform: "instagram", handle: "aloya.cy", root: "https://www.instagram.com/aloya.cy/" });
assert.equal(profileRoot("https://www.instagram.com/p/C123/"), null);
assert.equal(profileRoot("https://x.com/aloya_cy/status/123")?.root, "https://x.com/aloya_cy");
assert.equal(profileRoot("https://twitter.com/intent/tweet"), null);
assert.equal(profileRoot("https://www.tiktok.com/@TinyRuins/video/7")?.root, "https://www.tiktok.com/@tinyruins");
assert.equal(profileRoot("https://www.youtube.com/@tinyruins/videos")?.root, "https://www.youtube.com/@tinyruins");
assert.equal(profileRoot("https://www.youtube.com/watch?v=abc"), null);
assert.equal(profileRoot("https://www.facebook.com/sharer/sharer.php?u=x"), null);
assert.equal(profileRoot("https://m.facebook.com/aloyacy/")?.root, "https://www.facebook.com/aloyacy");
assert.equal(profileRoot("https://www.crunchbase.com/organization/aloya")?.platform, "crunchbase");
assert.equal(profileRoot("https://www.producthunt.com/products/dreyv")?.root, "https://www.producthunt.com/products/dreyv");
assert.equal(profileRoot("https://www.producthunt.com/@sam")?.platform, "producthunt");
assert.equal(blockedText("Just a moment... Checking your browser before accessing"), "bot_check");
assert.equal(blockedText("short"), "empty");
assert.equal(blockedText("Log in to see photos and videos from friends. Sign up. ".repeat(2)), "login_wall");
assert.equal(blockedText("Aloya is a mobility app in Limassol, Cyprus. Website aloya.cy. 1,204 followers"), null);
assert.deepEqual(followersOf("Aloya • 12.3K followers • 80 posts"), { n: 12300, label: "followers", text: "12.3K followers" });
assert.equal(followersOf("1,204 Followers")?.n, 1204);
assert.equal(followersOf("no numbers"), null);
assert.equal(pageMeta('<html><head><title>T</title><meta property="og:title" content="Tiny Ruins &amp; co"></head></html>').meta["og:title"], "Tiny Ruins & co");
import { nameLike } from "../src/agents/firm/social.ts";
assert.equal(nameLike({ name: "Aloya CY" }, "alaya-8781", "alaya - Crunchbase"), false);
assert.equal(nameLike({ name: "Aloya CY" }, "aloyamobility"), true);
assert.equal(nameLike({ name: "Samuel Adu-Berekorang" }, "samueladuberekorangx"), true);
assert.equal(nameLike({ name: "Tiny Ruins" }, "tiny_ruins"), true);
assert.equal(blockedText("Before you continue to YouTube We use cookies and data to deliver and maintain Google services"), "consent_wall");
assert.equal(blockedText("description: Create an account or log in to Instagram - Share what you're into. Log into Instagram Mobile number, username or email Password Log in " + "Meta About Blog Jobs Help API Privacy ".repeat(60)), "login_wall");
assert.equal(ownHost(null, ["https://www.linkedin.com/in/x", "https://samueladuberekorang.link/"]), "samueladuberekorang.link");

// End to end with a fake Exa and no network: own-site links + search, identity rule applied to the text as read.
const env: any = { EXA_API_KEY: "k", PROFILES_EXA_SOCIAL: "true", PROFILES_OEMBED: "false", PROFILES_YOUTUBE_PAGE: "false", PROFILES_CF_BROWSER: "true" };
const exa: any = {
  contents: async (_op: string, urls: string[], extras?: any) => extras?.links
    ? [{ url: urls[0], text: "Aloya home", extras: { links: ["https://www.instagram.com/aloya.cy/", "https://www.facebook.com/sharer.php?u=x"] } }]
    : urls.map((u) => u.includes("instagram") ? { url: u, title: "Aloya (@aloya.cy)", text: "Log in to see photos and videos from friends." } : { url: u, text: "" }),
  search: async (_op: string, s: any) => s.includeDomains.includes("x.com")
    ? [{ url: "https://x.com/aloya_cy", title: "Aloya", text: "Aloya. Ride sharing in Limassol. aloya.cy Joined 2024. 312 Followers" }, { url: "https://x.com/aloya", title: "Aloya Smith", text: "Aloya Smith, baker in Ohio. Love bread and coffee and sunshine." }]
    : [],
};
const r = await findSocial(env, exa, null, { name: "Aloya", host: "aloya.cy", siteUrl: "https://aloya.cy", profile: { regions: ["Cyprus"] } as any }, { opKey: "t" });
const x = r.hits.find((h) => h.url === "https://x.com/aloya_cy")!;
assert.equal(x.verdict, "matched"); assert.equal(x.basis, "links_to_site"); assert.equal(x.followers?.n, 312); assert.ok(x.passage?.includes("aloya.cy"));
assert.equal(r.hits.find((h) => h.url === "https://x.com/aloya")!.verdict, "rejected");
const ig = r.hits.find((h) => h.platform === "instagram")!;
assert.equal(ig.verdict, "unread"); assert.match(ig.reason, /own site links to it/); assert.deepEqual(ig.tried, [{ via: "exa", result: "login_wall" }]); assert.equal(r.sources.cf_browser.on, false, "no binding in tests");
console.log("social ok");
