/**
 * Public site (2026-12-14, Google for Startups screening): one base URL, the new hosts, indexable marketing pages,
 * robots.txt and sitemap.xml, the /about /privacy /terms /contact pages, software (not agency) wording and honest claims.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import app from "../src/index.ts";
import { PUBLIC_ORIGIN, OPERATOR_NAME, OPERATOR_LINE, FOOTER_LINE, CONTACT_EMAIL, PUBLIC_HOSTS, PUBLIC_PAGES, OLD_HOST, isPublicHost, requestOrigin } from "../src/lib/site.ts";
import { EMAIL_ORIGIN } from "../src/lib/email-layout.ts";
import { ORIGIN } from "../src/lib/send-desk.ts";
import { PUBLIC_ORIGIN as NOTIFY_ORIGIN } from "../src/lib/notify.ts";
import { homepage } from "../src/pages/home.gen.ts";
import { accountPage, paidPage, uiJs } from "../src/pages/ui.gen.ts";
import { v3Page, v3BriefPage } from "../src/pages/v3.gen.ts";

const env: any = {};
const get = (url: string, headers: Record<string, string> = {}) => app.request(url, { headers }, env);

// 1. One base URL: prmonster.app since 2026-12-15 (served through the edge Worker; the old host still answers as itself).
assert.equal(PUBLIC_ORIGIN, "https://prmonster.app");
// requestOrigin: a public host in X-Forwarded-Host wins (the edge), anything else is ignored, other hosts keep their own.
const rq = (url: string, fwd?: string) => ({ req: { url, header: (n: string) => (n.toLowerCase() === "x-forwarded-host" ? fwd : undefined) } });
assert.equal(requestOrigin(rq("https://prmonster.stauniverse.tech/api/auth/start", "prmonster.app")), "https://prmonster.app");
assert.equal(requestOrigin(rq("https://prmonster.stauniverse.tech/api/auth/start", "WWW.prmonster.app:443, x")), "https://www.prmonster.app");
assert.equal(requestOrigin(rq("https://prmonster.stauniverse.tech/api/auth/start", "evil.example")), "https://prmonster.stauniverse.tech");
assert.equal(requestOrigin(rq("https://prmonster.stauniverse.tech/api/auth/start")), "https://prmonster.stauniverse.tech");
assert.equal(requestOrigin(rq("https://prmonster.samueladu1970.workers.dev/x", "evil.example")), "https://prmonster.samueladu1970.workers.dev");
assert.equal(EMAIL_ORIGIN, PUBLIC_ORIGIN); assert.equal(ORIGIN, PUBLIC_ORIGIN); assert.equal(NOTIFY_ORIGIN, PUBLIC_ORIGIN);
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of walk(new URL("../src", import.meta.url).pathname).filter((f) => f.endsWith(".ts") && !f.endsWith(".gen.ts") && !f.endsWith("/lib/site.ts")))
  assert.ok(!readFileSync(f, "utf8").includes("https://prmonster.stauniverse.tech"), `hard-coded base URL in ${f}`);
assert.ok(!readFileSync(new URL("../src/routes/send.ts", import.meta.url), "utf8").includes("Aloya CY"), "ops sample subject is neutral");

// 2. Hosts: prmonster.app and www.prmonster.app are served as themselves. The old host serves the edge (X-Forwarded-Host:
// prmonster.app) and 301s its public pages to prmonster.app for everyone else (2026-12-15); never a loop through the edge.
assert.deepEqual([...PUBLIC_HOSTS], ["prmonster.stauniverse.tech", "prmonster.app", "www.prmonster.app"]);
assert.ok(isPublicHost("prmonster.app") && isPublicHost("WWW.prmonster.app") && isPublicHost("prmonster.app:443") && !isPublicHost("prmonster.samueladu1970.workers.dev") && !isPublicHost(null));
assert.equal(OLD_HOST, "prmonster.stauniverse.tech");
for (const p of PUBLIC_PAGES) {
  const r = await get(`https://${OLD_HOST}${p}?x=1`);
  assert.equal(r.status, 301, `old host ${p} redirects`); assert.equal(r.headers.get("location"), `${PUBLIC_ORIGIN}${p}?x=1`);
}
for (const p of ["/api/health", "/account", "/auth/callback", "/robots.txt", "/scan/00000000-0000-4000-8000-000000000000"])
  assert.notEqual((await get(`https://${OLD_HOST}${p}`)).status, 301, `old host ${p} not redirected`);
assert.notEqual((await app.request(`https://${OLD_HOST}/`, { method: "POST" }, env)).status, 301, "only GET/HEAD redirect");
for (const host of PUBLIC_HOSTS) for (const p of PUBLIC_PAGES) {
  const r = await get(`https://${host}${p}`, host === OLD_HOST ? { "x-forwarded-host": "prmonster.app" } : {});
  assert.equal(r.status, 200, `${host}${p}`); assert.equal(r.headers.get("location"), null, `${host}${p} not redirected`);
  assert.equal(r.headers.get("x-robots-tag"), null, `${host}${p} indexable`);
  const h = await r.text();
  assert.ok(!/<meta name="robots" content="noindex/.test(h), `${host}${p} no noindex meta`);
  assert.ok(h.includes(`<link rel="canonical" href="${PUBLIC_ORIGIN}${p}"`), `${host}${p} canonical`);
}
// Another host (workers.dev, previews): pages work but stay out of search.
const dev = await get("https://prmonster.samueladu1970.workers.dev/about");
assert.equal(dev.status, 200); assert.match(dev.headers.get("x-robots-tag") ?? "", /noindex/);
// App and gated pages keep noindex.
for (const p of ["/account", "/auth/callback", "/scan/00000000-0000-4000-8000-000000000000", "/brief/00000000-0000-4000-8000-000000000000", "/app/paid"])
  assert.match((await get(`https://prmonster.app${p}`)).headers.get("x-robots-tag") ?? "", /noindex/, `${p} stays noindex`);

// 3. robots.txt and sitemap.xml from the base URL.
const robots = await (await get("https://prmonster.app/robots.txt")).text();
assert.ok(robots.includes(`Sitemap: ${PUBLIC_ORIGIN}/sitemap.xml`) && /Allow: \/\n/.test(robots));
for (const d of ["/api/", "/app/", "/scan/", "/brief/", "/account"]) assert.ok(robots.includes(`Disallow: ${d}`), `robots closes ${d}`);
assert.equal(await (await get("https://prmonster.samueladu1970.workers.dev/robots.txt")).text(), "User-agent: *\nDisallow: /\n");
const sm = await get("https://prmonster.app/sitemap.xml");
assert.match(sm.headers.get("content-type") ?? "", /xml/);
const smx = await sm.text();
for (const p of PUBLIC_PAGES) assert.ok(smx.includes(`<loc>${PUBLIC_ORIGIN}${p}</loc>`), `sitemap lists ${p}`);
assert.ok(!/\/app\/|\/scan\/|\/brief\//.test(smx), "sitemap has no private pages");

// 4. New pages: operator, contact, founder links, no StaUniverse, no company number, no dashes.
assert.equal(OPERATOR_NAME, "PRmonster"); assert.equal(CONTACT_EMAIL, "hello@prmonster.app");
assert.equal(OPERATOR_LINE, "PRmonster is operated by Samuel Adu-Berekorang (sole trader), Michael Krasia 16, Kokkinotrimithia 2660, Nicosia, Cyprus. Email: hello@prmonster.app.");
const page = async (p: string) => (await get(`https://prmonster.app${p}`)).text();
const about = await page("/about"), privacy = await page("/privacy"), terms = await page("/terms"), contact = await page("/contact");
const pricing = await page("/pricing"), faq = await page("/faq"), refunds = await page("/refunds"), security = await page("/security");
const opLine = OPERATOR_LINE.replace(CONTACT_EMAIL, `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`);
for (const [k, h] of Object.entries({ privacy, terms, contact, refunds })) assert.ok(h.includes(opLine), `${k} names the operator`);
assert.ok(about.includes("Samuel Adu-Berekorang") && about.includes("Nicosia, Cyprus"));
assert.ok(about.includes('href="https://www.linkedin.com/in/samueladuberekorangx"') && about.includes('href="https://github.com/programmeradu"'));
assert.ok(!/<h[1-3][^>]*>[^<]*Founder/i.test(about), "no Founder headline");
const titles = new Set<string>(), descs = new Set<string>();
for (const [k, h] of Object.entries({ about, privacy, terms, contact, pricing, faq, refunds, security })) {
  assert.ok(h.includes(`mailto:${CONTACT_EMAIL}`), `${k} contact`);
  assert.ok(h.includes(`© 2026 ${OPERATOR_NAME}`) && h.includes(FOOTER_LINE), `${k} footer operator`);
  for (const l of ["/about", "/contact", "/privacy", "/terms", "/refunds", "/pricing", "/faq", "/security", "/account"]) assert.ok(h.includes(`href="${l}"`), `${k} footer links ${l}`);
  for (const t of ['property="og:type" content="website"', 'property="og:site_name" content="PRmonster"', 'name="twitter:card" content="summary_large_image"', 'rel="manifest"'])
    assert.ok(h.includes(t), `${k} has ${t}`);
  titles.add(/<title>([^<]+)/.exec(h)![1]); descs.add(/name="description" content="([^"]+)/.exec(h)![1]);
  assert.ok(!/fonts\.googleapis|aggregateRating/.test(h), `${k}: no third-party font, no ratings`);
  assert.ok(!/staunivers|StaRouter|HE ?458921|TODO|\[Company/i.test(h.replaceAll(PUBLIC_ORIGIN, "")), `${k}: no StaUniverse (beyond the base URL), company number or placeholder`);
  assert.ok(!/[\u2014\u2013]/.test(h.replace(/<style[\s\S]*?<\/style>/, "")), `${k}: no em or en dash`);
  assert.ok(!/box-shadow|gradient/i.test(h), `${k}: flat`);
}
for (const n of ["shot-score.webp", "shot-gaps.webp", "shot-places.webp"]) {
  assert.ok(about.includes(`src="/a/${n}"`), `about shows ${n}`);
  const r = await get(`https://prmonster.app/a/${n}`); assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/webp");
}
assert.equal(titles.size, 8, "unique titles"); assert.equal(descs.size, 8, "unique descriptions");
assert.ok(privacy.includes("data controller") && terms.includes("laws of the Republic of Cyprus"));
// Privacy: GDPR Art. 13/14 items (audit section 5).
for (const t of ["legal obligation", "legitimate interest", "Standard Contractual Clauses", "What you have to give us", "Art. 22", "If someone scanned you", "Hosting request logs", "Cookies and local storage", "no analytics", "https://www.gov.cy/dataprotection/en/"])
  assert.ok(privacy.includes(t), `privacy: ${t}`);
assert.ok(!privacy.includes("dataprotection.gov.cy"), "old Commissioner link gone");
// Terms: withdrawal, promotions, guarantee, DSA, moderation.
for (const t of ["Your right to withdraw", "model withdrawal form", "Promotions", "2-year legal guarantee", "Digital Services Act", "Reporting illegal content", "How we moderate", "Acceptable use"])
  assert.ok(terms.includes(t), `terms: ${t}`);
// Refunds: cancel, 14 days, model form, early start, guarantee, disputes.
for (const t of ["Cancelling", "within 14 days", "Model withdrawal form", "Starting straight away", "2-year legal guarantee", "Disputes", "withdraw from my contract"])
  assert.ok(refunds.includes(t), `refunds: ${t}`);
// Pricing: only plan-caps numbers, USD, no fake checkout, no VAT claim.
assert.ok(pricing.includes("USD 25") && pricing.includes("USD 100") && pricing.includes("Billing opens soon") && !/VAT/i.test(pricing) && !/checkout\.stripe|\/api\/billing/.test(pricing));
assert.ok(pricing.includes('"@type":"SoftwareApplication"') && pricing.includes('"priceCurrency":"USD"'));
assert.ok(faq.includes("Sending on your behalf is not switched on") && security.includes("security.txt"));
// Security headers on public pages; 404 is branded and keeps its status; security.txt, manifest, favicon, sign-in links.
const hr = await get("https://prmonster.app/pricing");
for (const h of ["content-security-policy", "referrer-policy", "x-frame-options", "permissions-policy", "x-content-type-options", "cross-origin-opener-policy", "strict-transport-security"]) assert.ok(hr.headers.get(h), `header ${h}`);
assert.match(hr.headers.get("content-security-policy")!, /frame-ancestors 'none'/); assert.equal(hr.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
const nf = await get("https://prmonster.app/no-such-page"); assert.equal(nf.status, 404); assert.ok((await nf.text()).includes("Page not found"));
assert.equal((await get("https://prmonster.app/api/no-such")).status, 404);
const st = await (await get("https://prmonster.app/.well-known/security.txt")).text();
assert.ok(st.includes(`Contact: mailto:${CONTACT_EMAIL}`) && st.includes("Expires: 2027-12-15"));
assert.equal((await get("https://prmonster.app/site.webmanifest")).status, 200); assert.equal((await get("https://prmonster.app/favicon.ico")).headers.get("content-type"), "image/x-icon");
for (const p of ["/login", "/signin"]) { const r = await get(`https://prmonster.app${p}`); assert.equal(r.status, 301); assert.equal(r.headers.get("location"), "/account"); }

// Homepage: footer links real pages, no StaUniverse, the illustrative quote is gone, software wording.
const home = await page("/");
for (const l of ["/about", "/contact", "/privacy", "/terms", "/refunds", "/pricing", "/faq", "/security", "/account"]) assert.ok(home.includes(`href="${l}"`), `homepage links ${l}`);
assert.ok(home.includes(FOOTER_LINE) && home.includes('"@type":"Organization"') && home.includes('property="og:site_name"') && !home.includes("fonts.googleapis"), "homepage head and footer");
assert.ok(!/aria-hidden="true">\s*<div class="x-obj__shadow"[\s\S]{0,200}x-cta/.test(home) && home.includes('id="x-cta-monster" data-rot="0" role="img"'), "no focusable element inside aria-hidden");
assert.ok(!home.includes('href="#top">Privacy') && !home.includes('href="#top">Terms'));
assert.ok(!home.includes("{{") && home.includes(`© 2026 ${OPERATOR_NAME}`));
assert.ok(!home.replaceAll(PUBLIC_ORIGIN, "").toLowerCase().includes("staunivers"), "homepage: StaUniverse only in the base URL");
assert.ok(!homepage.includes("Sample outcome"), "no made-up outcome quote");

// 5. Agency wording and claims that are not switched on.
const AGENCY = /PR firm|full firm|Hire your|your firm|the firm (?:writes|prepares|checks)|running on its own|We place them|Place it, follow up|PR team/i;
for (const [k, s] of Object.entries({ homepage, accountPage, paidPage, uiJs, v3Page, v3BriefPage }))
  assert.ok(!AGENCY.test(s), `${k}: agency wording: ${(AGENCY.exec(s) ?? [])[0]}`);
const wr = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
if (/"EMAIL_SEND_LIVE": "false"/.test(wr) || /"SUBMISSIONS_LIVE": "false"/.test(wr))
  for (const [k, s] of Object.entries({ homepage, accountPage, v3Page }))
    assert.ok(!/emails to journalists|We place|submits to every/i.test(s), `${k}: claims sending while it is off`);
console.log("public-site.test: ok");
