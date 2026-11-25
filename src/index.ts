import { Hono } from "hono";
import type { Env } from "./env";
import { api } from "./routes/api";
import { v3 } from "./routes/v3";
import { v3Page, v3BriefPage } from "./pages/v3.gen";
import { homepage, assets } from "./pages/home.gen";
import { scanPage, accountPage, callbackPage, uiCss, uiJs, scanJs } from "./pages/ui.gen";

const app = new Hono<{ Bindings: Env }>();
app.use("*", async (c, next) => {
  await next();
  c.header("x-content-type-options", "nosniff");
  c.header("strict-transport-security", "max-age=31536000; includeSubDomains");
});
app.route("/api/v3", v3);
app.route("/api", api);
app.get("/", (c) => c.html(homepage, 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "no-cache" }));
// Shared design system + page scripts (served by the Worker; the static-assets binding is not used).
const textAsset = (body: string, type: string) => () => new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=300, must-revalidate" } });
app.get("/a/ui.css", textAsset(uiCss, "text/css; charset=utf-8"));
app.get("/a/ui.js", textAsset(uiJs, "text/javascript; charset=utf-8"));
app.get("/a/scan.js", textAsset(scanJs, "text/javascript; charset=utf-8"));
const bin = new Map<string, Uint8Array>();
app.get("/a/:name", (c) => {
  const n = c.req.param("name"); const a = assets[n]; if (!a) return c.notFound();
  let b = bin.get(n); if (!b) { b = Uint8Array.from(atob(a[1]), (ch) => ch.charCodeAt(0)); bin.set(n, b); }
  return new Response(b, { headers: { "content-type": a[0], "cache-control": "public, max-age=86400" } });
});
app.get("/scan/:id", (c) => { c.header("x-robots-tag", "noindex, nofollow"); c.header("cache-control", "no-store"); c.header("referrer-policy", "no-referrer"); return c.html(scanPage); });
// First-3-minutes flow (docs/28-29): one page, client-routed between home and scan. Not linked from the live site until approved.
const v3Html = (c: any) => c.html(v3Page, 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" });
// Sam 2026-11-24 18:25: the homepage is not to be redesigned. /v3 home is the existing approved homepage; only its scan hand-off goes into the /v3 flow.
const v3Home = homepage.split('location.href = "/scan/"').join('location.href = "/v3/scan/"');
const v3HomeHtml = (c: any) => c.html(v3Home, 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" });
app.get("/v3", v3HomeHtml); app.get("/v3/", v3HomeHtml); app.get("/v3/scan/:id", v3Html);
// Step 4 for firm briefs (schema v3): the v10 Brief screen. Older briefs keep rendering inside /v3/scan/:id.
app.get("/v3/brief/:id", (c) => c.html(v3BriefPage, 200, { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" }));
const priv = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" };
app.get("/auth/callback", (c) => c.html(callbackPage, 200, priv));
app.get("/account", (c) => c.html(accountPage, 200, priv));
app.onError((err, c) => { console.error(err); return c.json({ error: "internal_error" }, 500); });
export default app;
