/**
 * The app screens for signed-in owners (lab app1, approved by Sam 2026-11-28). Only Brief and Review are live; the other four
 * tabs show but do nothing. Owner only: signed out -> /account (sign in), someone else's brief -> 404. Nothing here sends.
 *   GET /app/brief        -> 302 to the owner's newest scan that has a brief
 *   GET /app/brief/:id    the live brief design inside the app (data from the page's own GET /api/v3/scans/:id/brief)
 *   GET /app/review       the owner's Pitch Desk drafts waiting for approval; approve uses POST /api/pitches/:id/(edit|)approve
 * Off unless APP_APPROVALS_ENABLED and PITCH_DESK_ENABLED are "true".
 */
import { Hono, type Context } from "hono";
import type { Env } from "../env";
import { currentUser, type User } from "../lib/auth";
import { Db } from "../lib/db";
import { appBriefPage, appReviewPage } from "../pages/app1.gen";
import { host, inlineJson, reviewData } from "../lib/review-view";

type Any = Record<string, any>;
export interface AppUiDeps { db: (env: Env) => Pick<Db, "select">; user: (c: Context<{ Bindings: Env }>) => Promise<User | null> }
const PRIV = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store", "referrer-policy": "no-referrer" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmt = (iso: string, tz?: string | null) => {
  const o = (z: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: z });
  let s: string; try { s = o(tz || "UTC"); } catch { s = o("UTC"); }
  return s.replace(/^(\d+ \w+),? /, "$1, ");
};

// Version times in the viewer's own zone (same "26 Nov, 21:21" shape); the server's fmt stays as the fallback.
export const LOCAL_WHEN = ";(function(h){try{var f=new Intl.DateTimeFormat(\"en-GB\",{day:\"numeric\",month:\"short\",hour:\"2-digit\",minute:\"2-digit\",hour12:false});" +
  "h.forEach(function(x){var d=new Date(x.at);if(x.at&&!isNaN(d))x.when=f.format(d).replace(/^(\\d+ \\w+),? /,\"$1, \");});}catch(e){}})(window.__HIST||[])";

export function makeAppUi(deps: AppUiDeps = { db: (env) => new Db(env), user: currentUser }) {
  const r = new Hono<{ Bindings: Env }>();
  r.use("*", async (c, next) => { if (c.env.APP_APPROVALS_ENABLED !== "true" || c.env.PITCH_DESK_ENABLED !== "true") return c.notFound(); await next(); });
  const signIn = (c: Context) => c.redirect("/account", 302);

  r.get("/brief", async (c) => {
    const u = await deps.user(c); if (!u) return signIn(c);
    const db = deps.db(c.env);
    const scans = await db.select<Any>("scans", `owner_user_id=eq.${u.id}&select=id&order=created_at.desc&limit=50`);
    if (!scans.length) return c.redirect("/", 302);
    const [b] = await db.select<Any>("briefs", `scan_id=in.(${scans.map((s) => s.id).join(",")})&select=scan_id&order=created_at.desc&limit=1`);
    return b ? c.redirect(`/app/brief/${b.scan_id}`, 302) : c.redirect("/", 302);
  });

  r.get("/brief/:id", async (c) => {
    const id = c.req.param("id"); const u = await deps.user(c); if (!u) return signIn(c);
    if (!UUID.test(id)) return c.notFound();
    const db = deps.db(c.env);
    const [s] = await db.select<Any>("scans", `id=eq.${id}&owner_user_id=eq.${u.id}&select=id,timezone`);
    if (!s) return c.notFound();
    const vs = await db.select<Any>("briefs", `scan_id=eq.${id}&select=version,created_at&order=version.asc&limit=100`);
    const hist = vs.map((v) => ({ v: v.version, when: fmt(v.created_at, s.timezone), at: v.created_at }));
    return c.html(appBriefPage.replace("__APP_HIST__", () => inlineJson(hist) + LOCAL_WHEN), 200, PRIV);
  });

  r.get("/review", async (c) => {
    const u = await deps.user(c); if (!u) return signIn(c);
    const db = deps.db(c.env);
    const scans = await db.select<Any>("scans", `owner_user_id=eq.${u.id}&select=id,subject_id,timezone&order=created_at.desc&limit=50`);
    let rows: Any[] = []; let subject = { name: "", site: "" }; const tz = scans[0]?.timezone ?? null;
    if (scans.length) {
      rows = await db.select<Any>("outreach", `origin=eq.pitch_desk&scan_id=in.(${scans.map((s) => s.id).join(",")})&state=in.(awaiting_approval,approved)` +
        `&select=id,scan_id,state,place,place_type,draft,claims,guard,body_hash,approved_hash,approved_at,created_at&order=created_at.asc&limit=100`);
      const sid = (rows.length ? scans.find((s) => s.id === rows[rows.length - 1].scan_id) : scans[0])?.subject_id;
      if (sid) { const [sj] = await db.select<Any>("subjects", `id=eq.${sid}&select=display_name,primary_url`); if (sj) subject = { name: sj.display_name ?? "", site: host(sj.primary_url) }; }
    }
    return c.html(appReviewPage.replace("__APP_D__", () => inlineJson(reviewData(rows, subject, tz))), 200, PRIV);
  });
  return r;
}
export const appUi = makeAppUi();
