import assert from "node:assert/strict";
import { VpsBrowser, RunnerError, publicUrl, privateIp, runnerOn, READ_FN, type Fetcher } from "../src/lib/runner.ts";
import { findSocial, sourcesOn } from "../src/agents/firm/social.ts";
import { pickRenderer, type Renderer } from "../src/agents/firm/verify.ts";

const ENV = { RUNNER_ENABLED: "true", RUNNER_URL: "https://runner.example/", RUNNER_TOKEN: "t0ken-abc" };
type Call = { url: string; init?: RequestInit };
const json = (o: unknown, h: Record<string, string> = {}) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json", ...h } });
function fake(answer: (c: Call) => Response | Promise<Response>): { f: Fetcher; calls: Call[] } {
  const calls: Call[] = []; return { calls, f: async (url, init) => { const c = { url, init }; calls.push(c); return answer(c); } };
}
const page = (o: Record<string, unknown> = {}) => ({ url: "https://aloya.cy/", final_url: "https://aloya.cy/", status: 200, ip: "93.184.215.14", title: "Aloya", text: "Aloya is a mobility app in Limassol, Cyprus. aloya.cy", links: [{ t: "IG", h: "https://www.instagram.com/aloya.cy/" }], forms: [], meta: { "og:description": "Rides in Cyprus" }, error: null, ...o });

// ---- flag
assert.equal(runnerOn(ENV), true);
assert.equal(runnerOn({ ...ENV, RUNNER_ENABLED: "false" }), false);
assert.equal(runnerOn({ RUNNER_ENABLED: "true", RUNNER_URL: "https://x" }), false, "no token, off");

// ---- READ_FN is a valid ES module body
assert.doesNotThrow(() => new Function(READ_FN.replace(/^export default /, "return ")), "READ_FN parses");

// ---- SSRF guard
for (const u of ["http://169.254.169.254/latest/meta-data", "http://100.100.100.200/", "http://127.0.0.1/", "http://127.1/", "http://2130706433/", "http://0x7f000001/", "http://[::1]/", "http://[::ffff:10.0.0.1]/", "http://10.1.2.3/", "http://192.168.1.1/", "http://172.20.0.1/", "http://localhost:8080/", "http://db.internal/", "file:///etc/passwd", "ftp://x.com/", "https://user:pw@x.com/", "https://x.com:22/"])
  assert.ok(publicUrl(u), `blocked: ${u}`);
for (const u of ["https://aloya.cy/", "http://example.com:8080/x", "https://93.184.215.14/"]) assert.equal(publicUrl(u), null, `allowed: ${u}`);
assert.equal(privateIp("172.32.0.1"), false); assert.equal(privateIp("172.31.255.255"), true); assert.equal(privateIp("fd00::1"), true); assert.equal(privateIp("2606:4700::1111"), false);

// ---- success: /function read, Basic auth, body shape
{
  const { f, calls } = fake(() => json(page()));
  const r = await new VpsBrowser(ENV, f).browse("https://aloya.cy/", 5000);
  assert.equal(r.ok, true); assert.equal(r.status, 200); assert.equal(r.title, "Aloya"); assert.equal(r.links?.[0].h, "https://www.instagram.com/aloya.cy/");
  assert.equal(calls.length, 1); assert.equal(calls[0].url, "https://runner.example/function");
  const h = new Headers(calls[0].init?.headers); assert.equal(h.get("authorization"), `Basic ${btoa("prm:t0ken-abc")}`);
  const body = JSON.parse(String(calls[0].init?.body)); assert.equal(body.context.url, "https://aloya.cy/"); assert.equal(body.context.maxChars, 5000); assert.match(body.code, /export default async function/);
}
// ---- a {data, type} wrapper from browserless is unwrapped
{
  const r = await new VpsBrowser(ENV, fake(() => json({ data: page(), type: "application/json" })).f).browse("https://aloya.cy/");
  assert.equal(r.ok, true); assert.equal(r.title, "Aloya");
  const bad = await new VpsBrowser(ENV, fake(() => json({ nope: 1 })).f).browse("https://aloya.cy/");
  assert.equal(bad.ok, false); assert.match(bad.error ?? "", /bad_answer/);
}
// ---- SSRF: blocked before any call; a page that resolved to a private IP is discarded
{
  const { f, calls } = fake(() => json(page()));
  const r = await new VpsBrowser(ENV, f).browse("http://169.254.169.254/");
  assert.equal(r.ok, false); assert.equal(r.blocked, true); assert.match(r.error ?? "", /blocked_url/); assert.equal(calls.length, 0, "never called");
  const r2 = await new VpsBrowser(ENV, fake(() => json(page({ ip: "10.0.0.5" }))).f).browse("https://rebind.example/");
  assert.equal(r2.ok, false); assert.equal(r2.blocked, true);
  await assert.rejects(new VpsBrowser(ENV, fake(() => new Response("<html/>", { headers: { "x-response-ip": "127.0.0.1" } })).f).content("https://rebind.example/"), (e: any) => e instanceof RunnerError && e.kind === "blocked_url");
}
// ---- auth failure, busy, timeout, off
{
  const auth = await new VpsBrowser(ENV, fake(() => new Response("Unauthorized", { status: 401 })).f).browse("https://aloya.cy/");
  assert.equal(auth.ok, false); assert.equal(auth.blocked, false); assert.match(auth.error ?? "", /runner_auth/);
  await assert.rejects(new VpsBrowser(ENV, fake(() => new Response("queue full", { status: 429 })).f).read("https://aloya.cy/"), (e: any) => e.kind === "busy" && e.status === 429);
  const hang: Fetcher = (_u, init) => new Promise((_, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))));
  const t0 = Date.now(); await assert.rejects(new VpsBrowser(ENV, hang, 50).read("https://aloya.cy/"), (e: any) => e instanceof RunnerError && e.kind === "timeout");
  assert.ok(Date.now() - t0 < 25_000);
  const off = await new VpsBrowser({ ...ENV, RUNNER_ENABLED: "false" }, fake(() => json(page())).f).browse("https://aloya.cy/");
  assert.equal(off.ok, false); assert.match(off.error ?? "", /runner_off/);
}
// ---- /content and /screenshot read browserless's X-Response-* headers
{
  const c = await new VpsBrowser(ENV, fake(() => new Response("<html><title>A</title></html>", { headers: { "x-response-code": "200", "x-response-url": "https://aloya.cy/en", "x-response-ip": "93.184.215.14" } })).f).content("https://aloya.cy/");
  assert.equal(c.status, 200); assert.equal(c.final_url, "https://aloya.cy/en"); assert.match(c.html, /<title>A/);
  const { f, calls } = fake(() => new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { "content-type": "image/jpeg", "x-response-code": "200" } }));
  const s = await new VpsBrowser(ENV, f).screenshot("https://aloya.cy/", { fullPage: true });
  assert.equal(s.bytes.length, 3); assert.equal(s.type, "image/jpeg"); assert.equal(JSON.parse(String(calls[0].init?.body)).options.fullPage, true);
}

// ---- verifier renderer: VPS first, Cloudflare on failure, Cloudflare alone when off
{
  const cfCalls: string[] = []; const cf: Renderer = { render: async (u) => { cfCalls.push(u); return { status: 200, final_url: u, html: "<p>cf</p>" }; }, spentMs: () => 7, close: async () => {} };
  const ok = pickRenderer(ENV, 60_000, new VpsBrowser(ENV, fake(() => new Response("<p>vps</p>", { headers: { "x-response-code": "200" } })).f), cf);
  assert.equal((await ok.render("https://a.example/"))?.html, "<p>vps</p>"); assert.equal(cfCalls.length, 0);
  const down = pickRenderer(ENV, 60_000, new VpsBrowser(ENV, fake(() => new Response("bad gateway", { status: 502 })).f), cf);
  assert.equal((await down.render("https://a.example/"))?.html, "<p>cf</p>"); assert.equal(cfCalls.length, 1); assert.equal(down.spentMs(), 7);
  const offR = pickRenderer({ RUNNER_ENABLED: "false" }, 60_000, null, cf); assert.equal((await offR.render("https://b.example/"))?.html, "<p>cf</p>");
  assert.equal(await pickRenderer({}, 60_000, null, null).render("https://b.example/"), null);
}

// ---- social chain: Source vps_browser, after Cloudflare and before Daytona; Daytona only when the VPS read did not settle it
{
  const base: any = { EXA_API_KEY: "k", PROFILES_EXA_SOCIAL: "true", PROFILES_OEMBED: "false", PROFILES_YOUTUBE_PAGE: "false", PROFILES_CF_BROWSER: "true", PROFILES_DAYTONA_BROWSE: "true", DAYTONA_API_KEY: "d", PROFILES_VPS_BROWSER: "true", ...ENV };
  assert.equal(sourcesOn(base).vps_browser.on, true); assert.equal(sourcesOn({ ...base, PROFILES_VPS_BROWSER: "false" }).vps_browser.on, false);
  assert.equal(sourcesOn({ ...base, RUNNER_ENABLED: "false" }).vps_browser.on, false);
  const order = Object.keys(sourcesOn(base)); assert.ok(order.indexOf("cf_browser") < order.indexOf("vps_browser") && order.indexOf("vps_browser") < order.indexOf("daytona"));
  const exa: any = { contents: async (_o: string, urls: string[], extras?: any) => extras?.links ? [{ url: urls[0], text: "Aloya home", extras: { links: ["https://x.com/aloya_cy"] } }] : [], search: async () => [] };
  const subj = { name: "Aloya", host: "aloya.cy", siteUrl: "https://aloya.cy", profile: { regions: ["Cyprus"] } as any };
  const dayCalls: string[] = []; const daytona: any = { browse: async (u: string) => { dayCalls.push(u); return { ok: true, url: u, final_url: u, status: 200, title: "Aloya (@aloya_cy)", text: "Aloya. Rides in Limassol. aloya.cy 312 Followers", links: [] }; } };
  // VPS reads the profile and it matches: Daytona is never asked.
  const good = new VpsBrowser(base, fake(() => json(page({ url: "https://x.com/aloya_cy", final_url: "https://x.com/aloya_cy", title: "Aloya (@aloya_cy)", text: "Aloya. Ride sharing in Limassol. aloya.cy Joined 2024. 312 Followers" }))).f);
  const r1 = await findSocial(base, exa, daytona, subj, { opKey: "t1", platforms: ["x"], vps: good });
  const h1 = r1.hits.find((h) => h.url === "https://x.com/aloya_cy")!;
  assert.equal(h1.verdict, "matched"); assert.equal(h1.read_via, "vps_browser"); assert.equal(dayCalls.length, 0);
  assert.deepEqual(h1.tried.map((t) => t.via).filter((v) => v !== "exa"), ["vps_browser"]);
  // VPS down (502): the chain falls through to Daytona.
  const bad = new VpsBrowser(base, fake(() => new Response("bad gateway", { status: 502 })).f);
  const r2 = await findSocial(base, exa, daytona, subj, { opKey: "t2", platforms: ["x"], vps: bad });
  const h2 = r2.hits.find((h) => h.url === "https://x.com/aloya_cy")!;
  assert.deepEqual(h2.tried.map((t) => t.via).filter((v) => v !== "exa"), ["vps_browser", "daytona"]); assert.match(h2.tried[h2.tried.length - 2].result, /runner_http/);
  assert.equal(h2.verdict, "matched"); assert.equal(dayCalls.length, 1);
  // maxBrowser is shared: with one browser read allowed, Daytona is not reached after the VPS try.
  dayCalls.length = 0;
  const r3 = await findSocial(base, exa, daytona, subj, { opKey: "t3", platforms: ["x"], vps: bad, maxBrowser: 1 });
  assert.equal(r3.browser_reads, 1); assert.equal(dayCalls.length, 0);
}
console.log("runner ok");
