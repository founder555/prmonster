import { Hono } from "hono";
import type { Env } from "./env";
import { api } from "./routes/api";
import { homepage } from "./pages/home";
import { scanPage } from "./pages/scan";
import { accountPage, callbackPage } from "./pages/auth";

const app = new Hono<{ Bindings: Env }>();
app.use("*", async (c, next) => {
  await next();
  c.header("x-content-type-options", "nosniff");
  c.header("strict-transport-security", "max-age=31536000; includeSubDomains");
});
app.route("/api", api);
app.get("/", (c) => c.html(homepage));
app.get("/scan/:id", (c) => { c.header("x-robots-tag", "noindex, nofollow"); c.header("cache-control", "no-store"); c.header("referrer-policy", "no-referrer"); return c.html(scanPage); });
const priv = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" };
app.get("/auth/callback", (c) => c.html(callbackPage, 200, priv));
app.get("/account", (c) => c.html(accountPage, 200, priv));
app.onError((err, c) => { console.error(err); return c.json({ error: "internal_error" }, 500); });
export default app;
