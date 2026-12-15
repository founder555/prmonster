import { Hono } from "hono";
import type { Env } from "./env";
import { api } from "./routes/api";
import { v3 } from "./routes/v3";
import { billing } from "./routes/billing";
import { paidApi } from "./routes/paid";
import { appRoutes } from "./routes/app";
import { pitches } from "./routes/pitches";
import { appUi } from "./routes/appui";
import { v3Page, v3BriefPage } from "./pages/v3.gen";
import { homepage, assets } from "./pages/home.gen";
import { emailAssets } from "./pages/email-assets.gen";
import { todayAssets } from "./pages/today.gen";
import { accountPage, callbackPage, paidPage, uiCss, uiJs, scanJs } from "./pages/ui.gen";

import { submissions } from "./routes/submissions";
import { emailRoutes, needsYouUi, sendApp, sendOps } from "./routes/send";
import { proofRoutes } from "./routes/proof";
import { aboutPage, contactPage, privacyPage, termsPage, pricingPage, faqPage, refundsPage, securityPage, notFoundPage, robotsTxt, sitemapXml, securityTxt, webManifest, jsonLd } from "./pages/public";
import { shotAssets } from "./pages/shots.gen";
import { PUBLIC_ORIGIN, OPERATOR_NAME, FOOTER_LINE, PUBLIC_PAGES, OLD_HOST, PUBLIC_SECURITY_HEADERS, isPublicHost } from "./lib/site";
const app = new Hono<{ Bindings: Env }>();
// Old host -> prmonster.app (2026-12-15, Sam's yes 14:19 EET). Only the public marketing pages, only GET/HEAD, and only when
// the request did NOT come through the prmonster.app edge (the edge forwards here with X-Forwarded-Host: prmonster.app, so a
// redirect on that would loop). /api, /auth, /app, /account, /scan, /brief, /proof and Inngest are never redirected.
const REDIRECT_PATHS = new Set<string>(PUBLIC_PAGES);
app.use("*", async (c, next) => {
  const u = new URL(c.req.url);
  if (u.hostname === OLD_HOST && REDIRECT_PATHS.has(u.pathname) && (c.req.method === "GET" || c.req.method === "HEAD")) {
    const fwd = String(c.req.header("x-forwarded-host") ?? "").split(",")[0].trim();
    if (!isPublicHost(fwd)) return new Response(null, { status: 301, headers: { location: PUBLIC_ORIGIN + u.pathname + u.search, "cache-control": "public, max-age=3600" } });
  }
  await next();
});
app.use("*", async (c, next) => {
  await next();
  c.header("x-content-type-options", "nosniff");
  c.header("strict-transport-security", "max-age=31536000; includeSubDomains");
});
app.route("/api/v3", v3);
app.route("/api/billing/checkout", paidApi); // GET /:sid, POST /:sid/link (post-payment handoff)
app.route("/api/billing", billing);
app.route("/api/email", emailRoutes);
app.route("/api/ops", sendOps);
app.route("/api/app", sendApp);
app.route("/api/app", appRoutes);
app.route("/api/pitches", pitches);
app.route("/api/submissions", submissions);
// Site icons (2026-12-04): Google's favicon service answers 404 (with its globe image) for a site without an icon, which
// shows as a console error on the brief. Same image, served from here with 200 and a day of edge cache.
const FAV_DOMAIN = /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const BLANK_PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="), (ch) => ch.charCodeAt(0));
app.get("/api/fav", async (c) => {
  const d = String(c.req.query("domain") ?? "").toLowerCase(); const sz = ["16", "32", "64"].includes(c.req.query("sz") ?? "") ? c.req.query("sz")! : "64";
  const out = (body: BodyInit, type: string) => new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
  if (!FAV_DOMAIN.test(d)) return out(BLANK_PNG, "image/png");
  try {
    const r = await fetch(`https://www.google.com/s2/favicons?sz=${sz}&domain=${encodeURIComponent(d)}`, { cf: { cacheTtl: 86400, cacheEverything: true }, signal: AbortSignal.timeout(4000) } as RequestInit);
    const type = r.headers.get("content-type") ?? "";
    // No icon of its own (Google answers 404 with its stock globe): 404, so Today shows a neutral glyph, never a letter.
    if (!r.ok || !type.startsWith("image/")) return new Response(BLANK_PNG, { status: 404, headers: { "content-type": "image/png", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
    return out(await r.arrayBuffer(), type);
  } catch { return out(BLANK_PNG, "image/png"); }
});
app.route("/api", api);
// After Stripe Checkout (success_url): the handoff page; it works whatever the app flags, and moves the payer into /app.
app.get("/app/paid", (c) => c.html(paidPage, 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" }));
app.route("/app", needsYouUi);
app.route("/app", appUi);
app.route("/proof", proofRoutes); // public proof cards (PROOF_ENABLED + PROOF_SHARE_SECRET), docs/plans/37
// Public pages (2026-12-14): indexable on the public hosts (src/lib/site.ts PUBLIC_HOSTS: prmonster.stauniverse.tech,
// prmonster.app, www.prmonster.app). Any other host this Worker answers on (workers.dev, previews) serves them noindex.
// No redirect between hosts yet: prmonster.app is served as itself once its DNS reaches this Worker.
const home = homepage.replaceAll("{{PUBLIC_ORIGIN}}", PUBLIC_ORIGIN).replaceAll("{{OPERATOR_NAME}}", OPERATOR_NAME)
  .replace("{{FOOTER_LINE}}", FOOTER_LINE).replace("{{JSON_LD}}", jsonLd());
const hostOf = (c: any) => new URL(c.req.url).hostname;
const pub = (c: any, extra: Record<string, string> = {}) => ({ "cache-control": "public, max-age=300", ...PUBLIC_SECURITY_HEADERS, ...(isPublicHost(hostOf(c)) ? {} : { "x-robots-tag": "noindex, nofollow" }), ...extra });
app.get("/", (c) => c.html(home, 200, pub(c, { "cache-control": "no-cache" })));
const pages: Record<string, string> = { "/about": aboutPage(), "/pricing": pricingPage(), "/faq": faqPage(), "/contact": contactPage(),
  "/privacy": privacyPage(), "/terms": termsPage(), "/refunds": refundsPage(), "/security": securityPage() };
const sitemap = sitemapXml(), notFound = notFoundPage(), secTxt = securityTxt(), manifest = webManifest();
for (const [p, html] of Object.entries(pages)) app.get(p, (c) => c.html(html, 200, pub(c)));
// Sign in lives at /account (the email-link form when signed out). Common addresses lead there.
for (const p of ["/login", "/signin", "/sign-in"]) app.get(p, (c) => c.redirect("/account", 301));
app.get("/.well-known/security.txt", (c) => c.text(secTxt, 200, { "cache-control": "public, max-age=86400" }));
app.get("/security.txt", (c) => c.redirect("/.well-known/security.txt", 301));
app.get("/site.webmanifest", (c) => c.body(manifest, 200, { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=86400" }));
app.get("/robots.txt", (c) => c.text(robotsTxt(isPublicHost(hostOf(c))), 200, { "cache-control": "public, max-age=3600" }));
app.get("/sitemap.xml", (c) => c.body(sitemap, 200, { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" }));
// Shared design system + page scripts (served by the Worker; the static-assets binding is not used).
const textAsset = (body: string, type: string) => () => new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=300, must-revalidate" } });
app.get("/a/ui.css", textAsset(uiCss, "text/css; charset=utf-8"));
app.get("/a/ui.js", textAsset(uiJs, "text/javascript; charset=utf-8"));
app.get("/a/scan.js", textAsset(scanJs, "text/javascript; charset=utf-8"));
const bin = new Map<string, Uint8Array>();
app.get("/favicon.ico", () => { const a = assets["favicon.ico"]; return new Response(Uint8Array.from(atob(a[1]), (ch) => ch.charCodeAt(0)), { headers: { "content-type": a[0], "cache-control": "public, max-age=86400" } }); });
app.get("/a/:name", (c) => {
  const n = c.req.param("name"); const a = assets[n] ?? emailAssets[n] ?? todayAssets[n] ?? shotAssets[n]; if (!a) return c.notFound();
  let b = bin.get(n); if (!b) { b = Uint8Array.from(atob(a[1]), (ch) => ch.charCodeAt(0)); bin.set(n, b); }
  return new Response(b, { headers: { "content-type": a[0], "cache-control": "public, max-age=86400" } });
});
// Main address (Sam 2026-11-27 02:58): / is the approved homepage, whose scan hand-off opens the first-3-minutes flow at /scan/:id.
// The flow is one page, client-routed between home and scan. Older (non-firm) briefs keep rendering inside /scan/:id; firm briefs open /brief/:id.
// The legacy scan page (web/scan.html) is retired; /v3 URLs from before the move redirect permanently (the #t= hash survives the redirect).
const v3Html = (c: any) => c.html(v3Page, 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" });
app.get("/scan/:id", v3Html);
// Step 4 for firm briefs (schema v3): the v10 Brief screen.
app.get("/brief/:id", (c) => c.html(v3BriefPage, 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" }));
const moved = (to: (c: any) => string) => (c: any) => { const q = new URL(c.req.url).search; return c.redirect(to(c) + q, 301); };
app.get("/v3", moved(() => "/")); app.get("/v3/", moved(() => "/"));
app.get("/v3/scan/:id", moved((c) => "/scan/" + encodeURIComponent(c.req.param("id"))));
app.get("/v3/brief/:id", moved((c) => "/brief/" + encodeURIComponent(c.req.param("id"))));
const priv = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" };
app.get("/auth/callback", (c) => c.html(callbackPage, 200, priv));
app.get("/account", (c) => c.html(accountPage, 200, priv));
// Branded 404 (status stays 404). API and asset paths keep the plain text answer their callers expect.
app.notFound((c) => {
  const p = new URL(c.req.url).pathname;
  if (p.startsWith("/api/") || p.startsWith("/a/")) return c.text("404 Not Found", 404);
  return c.html(notFound, 404, { ...PUBLIC_SECURITY_HEADERS, "cache-control": "no-store", "x-robots-tag": "noindex" });
});
app.onError((err, c) => { console.error(err); return c.json({ error: "internal_error" }, 500); });
export default app;
