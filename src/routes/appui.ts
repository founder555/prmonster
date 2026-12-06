/**
 * The app screens for signed-in owners (lab app1, approved by Sam 2026-11-28). Only Brief and Review are live; the other four
 * tabs show but do nothing. Owner only: signed out -> /account (sign in), someone else's brief -> 404. Nothing here sends.
 *   GET /app/brief        -> 302 to the owner's newest scan that has a brief
 *   GET /app/brief/:id    the live brief design inside the app (data from the page's own GET /api/v3/scans/:id/brief)
 *   GET /app/review       the owner's Pitch Desk drafts waiting for approval. A draft with a pending card in the approvals
 *                         queue is approved through that card (POST /api/app/approvals/:id/decide, bound to the hash shown);
 *                         a draft without a card (older rows) keeps POST /api/pitches/:id/approve. Filled gaps go through
 *                         /api/pitches/:id/edit first (new words, new card). Nothing sends.
 *   GET /app/today        the app home: the native Today (plan 39 A3, 2026-12-05, src/lib/today-native.ts) from the same rows
 *                         (src/lib/today-view.ts). Approve and skip in place go through the approvals queue, bound to the hash.
 *   GET /app/results      Placement Proof (PROOF_ENABLED, docs/plans/37): what is live, with link, date, passage and
 *                         screenshot; what is still being checked; AI answers trend and fixes on Pro (AI_CITATIONS_ENABLED).
 *   GET /app/results/shot/:placement  the screenshot of a found page (owner only, private storage).
 *   GET /app              -> /app/today
 *   GET /app/w?k=&next=   switch workspace (2026-12-04): remembers the choice (cookie pm_ws) and opens next for it.
 *                         Today, Review and Brief are scoped to the selected workspace (src/lib/workspaces.ts).
 * Off unless APP_APPROVALS_ENABLED and PITCH_DESK_ENABLED are "true".
 */
import { Hono, type Context } from "hono";
import type { Env } from "../env";
import { currentUser, type User } from "../lib/auth";
import { Db } from "../lib/db";
import { appBriefPage, appReviewPage, appTodayPage } from "../pages/app1.gen";
import { buildToday, loadToday, pickSubject } from "../lib/today-view";
import { todayNativePage } from "../lib/today-native";
import { buildImpact, loadImpact } from "../lib/impact-view";
import { userOwnsSubject } from "../lib/subject";
import { host, inlineJson, reviewData } from "../lib/review-view";
import { listWorkspaces, pickWorkspace, readCookie, setCookie, workspaceOfScan, workspaceOfSubject, type Workspace, type Workspaces } from "../lib/workspaces";
import { switcherHtml, viewOnlyLine, WS_JS } from "../lib/workspace-html";
import { personName } from "../lib/names";
import { readAutonomy, sendLive } from "../lib/send-desk";
import { sendPanel } from "../lib/send-html";
import { loadResults } from "../lib/results-view";
import { RESULTS_CSS, asResultsPage, resultsMain } from "../lib/results-html";
import { getUpload } from "../lib/files";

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

  r.get("/", (c) => c.redirect("/app/today", 302));
  // The user's workspaces and the selected one (?w= key, else the remembered cookie, else the first active one).
  const wsFor = async (c: Context<{ Bindings: Env }>, db: Pick<Db, "select">, userId: string) => {
    const ws = await listWorkspaces(db, userId).catch(() => null as Workspaces | null);
    const cur = ws ? pickWorkspace(ws, c.req.query("w"), readCookie(c.req.header("cookie"))) : null;
    return { ws, cur };
  };
  const NEXT = new Set(["/app/today", "/app/review", "/app/brief", "/app/results"]);
  r.get("/w", async (c) => {
    const u = await deps.user(c); if (!u) return signIn(c);
    const k = c.req.query("k") ?? ""; const next = NEXT.has(c.req.query("next") ?? "") ? c.req.query("next")! : "/app/today";
    const ws = await listWorkspaces(deps.db(c.env), u.id);
    const w = ws.items.find((x) => x.key === k);
    if (!w) return c.redirect(next, 302);
    return new Response(null, { status: 302, headers: { location: next, "set-cookie": setCookie(w.key), ...PRIV } });
  });

  r.get("/today", async (c) => {
    const u = await deps.user(c); if (!u) return signIn(c);
    const db = deps.db(c.env);
    const { ws, cur: picked } = await wsFor(c, db, u.id);
    const want = c.req.query("s"); const wantS = want && UUID.test(want) ? want : null;
    const cur: Workspace | null = (ws && wantS ? workspaceOfSubject(ws, wantS) : null) ?? picked;
    // The selected workspace's subject the app can act on; older links with ?s= keep working.
    const sid = cur ? (wantS && cur.subjectIds.includes(wantS) ? wantS : cur.todaySubjectId) : await pickSubject(db, u.id, wantS);
    // No paid subject in this workspace yet: its newest brief (the existing app Brief), else the homepage.
    if (!sid || !(await userOwnsSubject(db, sid, u.id))) return c.redirect("/app/brief", 302);
    const rows = await loadToday(db, sid, u.id); if (!rows) return c.redirect("/app/brief", 302);
    if (cur && rows.subject?.display_name && (rows.subject as Any).kind === "person") rows.subject.display_name = personName(rows.subject.display_name);
    const v = buildToday(rows);
    const sw = ws ? switcherHtml(ws, cur, "/app/today") : "";
    const ro = ws ? viewOnlyLine(ws, cur).replace(/^<p[^>]*>|<\/p>$/g, "") : "";
    const autonomy = await readAutonomy(db as never, sid).catch(() => "ask_first" as const);
    // What the team earned (lab/today-impact): read only, every table best effort; a row shows only when its job has data.
    const now = new Date();
    const flags = { proof: c.env.PROOF_ENABLED === "true", authority: c.env.AUTHORITY_ENABLED === "true", mentions: c.env.MENTIONS_ENABLED === "true", aiCitations: c.env.AI_CITATIONS_ENABLED === "true" };
    const impact = await loadImpact(db as never, sid, { name: v.subject.name, site: v.subject.site, tz: v.tz, firstScanAt: rows.scans[0]?.created_at ?? null,
      scores: rows.scores.map((x) => ({ total: Number(x.total), created_at: String(x.created_at) })), outsideFirst: rows.outside.first ?? rows.outside.now,
      placements: rows.placements, planPlaces: rows.matchCount }, flags, now).then(buildImpact).catch(() => null);
    return c.html(todayNativePage(v, { now, tier: ws?.tier ?? null, readOnly: !!cur?.readOnly, roLine: ro, switcher: sw, autonomy,
      proof: flags.proof, impact }), 200, PRIV);
  });

  // Results: Placement Proof (and AI answers on Pro). Same subject choice as Today.
  r.get("/results", async (c) => {
    if (c.env.PROOF_ENABLED !== "true") return c.notFound();
    const u = await deps.user(c); if (!u) return signIn(c);
    const db = deps.db(c.env);
    const { ws, cur } = await wsFor(c, db, u.id);
    const sid = cur ? cur.todaySubjectId : await pickSubject(db, u.id, null);
    if (!sid || !(await userOwnsSubject(db, sid, u.id))) return c.redirect("/app/brief", 302);
    const d = await loadResults(db as any, sid, { citations: c.env.AI_CITATIONS_ENABLED === "true", shareSecret: c.env.PROOF_SHARE_SECRET ?? null });
    if (!d) return c.redirect("/app/brief", 302);
    const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
    const head = `<a class="lg" href="/app/today" aria-label="PRmonster"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a>` +
      (ws ? switcherHtml(ws, cur, "/app/results") : "") + `<span class="who">${d.site ? `<img class="fv" src="/api/fav?sz=64&amp;domain=${encodeURIComponent(d.site)}" width="20" height="20" alt="">` : ""}<b>${esc(d.name)}</b></span>`;
    return c.html(asResultsPage(appTodayPage).replace("__APP_HEAD__", () => head).replace("__APP_JS__", () => RESULTS_CSS + (ws ? `<script>${WS_JS}</script>` : ""))
      .replace("__APP_MAIN__", () => (ws ? viewOnlyLine(ws, cur) : "") + resultsMain(d.name, d.proof, d.cite, d.share)), 200, PRIV);
  });
  r.get("/results/shot/:id", async (c) => {
    if (c.env.PROOF_ENABLED !== "true") return c.notFound();
    const id = c.req.param("id"); const u = await deps.user(c); if (!u) return signIn(c);
    if (!UUID.test(id)) return c.notFound();
    const db = deps.db(c.env);
    const [p] = await db.select<Any>("placements", `id=eq.${id}&select=id,subject_id`);
    if (!p || !(await userOwnsSubject(db, p.subject_id, u.id))) return c.notFound();
    const [e] = await db.select<Any>("subject_events", `subject_id=eq.${p.subject_id}&kind=eq.result&refs->>placement_id=eq.${id}&select=refs&limit=1`);
    const path = String(e?.refs?.screenshot ?? ""); if (!/^proof\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png)$/.test(path)) return c.notFound();
    const bytes = await getUpload(c.env, path).catch(() => null); if (!bytes) return c.notFound();
    return new Response(bytes, { headers: { "content-type": path.endsWith(".png") ? "image/png" : "image/jpeg", ...PRIV } });
  });

  r.get("/brief", async (c) => {
    const u = await deps.user(c); if (!u) return signIn(c);
    const db = deps.db(c.env);
    const { cur } = await wsFor(c, db, u.id);
    if (cur?.briefScanId) return c.redirect(`/app/brief/${cur.briefScanId}`, 302);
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
    const [vs, ws] = await Promise.all([db.select<Any>("briefs", `scan_id=eq.${id}&select=version,created_at&order=version.asc&limit=100`),
      listWorkspaces(db, u.id).catch(() => null as Workspaces | null)]);
    const hist = vs.map((v) => ({ v: v.version, when: fmt(v.created_at, s.timezone), at: v.created_at }));
    // The workspace switcher slot (2026-12-05: it was left as literal "__APP_WS__" text in the header).
    const cur = ws ? pickWorkspace(ws, c.req.query("w"), readCookie(c.req.header("cookie"))) : null;
    return c.html(appBriefPage.replace("__APP_WS__", () => (ws ? switcherHtml(ws, cur, "/app/brief") : "")).replace("__APP_HIST__", () => inlineJson(hist) + LOCAL_WHEN), 200, PRIV);
  });

  r.get("/review", async (c) => {
    const u = await deps.user(c); if (!u) return signIn(c);
    const db = deps.db(c.env);
    const { ws, cur } = await wsFor(c, db, u.id);
    const scans = await db.select<Any>("scans", `owner_user_id=eq.${u.id}&select=id,subject_id,timezone&order=created_at.desc&limit=50`);
    let rows: Any[] = []; let subject = { name: "", site: "" }; const tz = scans[0]?.timezone ?? null;
    if (scans.length) {
      rows = await db.select<Any>("outreach", `origin=in.(pitch_desk,follow_up)&scan_id=in.(${scans.map((s) => s.id).join(",")})&state=in.(awaiting_approval,approved)` +
        `&select=id,scan_id,subject_id,state,place,place_type,draft,claims,guard,body_hash,approved_hash,approved_at,created_at&order=created_at.asc&limit=100`);
      // The one approval queue: each draft's pending card (Phase 2 desks write one per draft; older drafts may have none).
      const waiting = rows.filter((o) => o.state === "awaiting_approval").map((o) => o.id);
      if (waiting.length) {
        const cards = await db.select<Any>("approvals", `kind=eq.outreach&state=eq.pending&ref_id=in.(${waiting.join(",")})&select=id,ref_id,payload_hash,subject_id&limit=200`);
        const byRef = new Map(cards.map((a) => [a.ref_id, a]));
        for (const o of rows) { const a = byRef.get(o.id); if (a && a.payload_hash === o.body_hash) o.card = { id: a.id, subject_id: a.subject_id }; }
      }
      const sid = (rows.length ? scans.find((s) => s.id === rows[rows.length - 1].scan_id) : scans[0])?.subject_id;
      if (sid) { const [sj] = await db.select<Any>("subjects", `id=eq.${sid}&select=display_name,primary_url`); if (sj) subject = { name: sj.display_name ?? "", site: host(sj.primary_url) }; }
    }
    // Workspace slots (2026-12-05: they were left as literal "__APP_WS..." text): the switcher goes in through the template, its
    // script runs from the page (a script inside innerHTML never runs), and the view-only line when the workspace is read only.
    // Send desk panel (2026-12-05): how your team sends emails, and Out the door. Best effort; the queue works without it.
    let panel = "";
    try {
      const psid = cur?.todaySubjectId ?? (rows.length ? rows[rows.length - 1].subject_id : scans[0]?.subject_id) ?? null;
      if (psid && UUID.test(psid)) {
        const [mode, sent, plan] = await Promise.all([readAutonomy(db, psid),
          db.select<Any>("outreach", `subject_id=eq.${psid}&provider_receipt=not.is.null&select=id,origin,place,place_type,provider_receipt,updated_at&order=updated_at.desc&limit=30`),
          ((db as any).rpc ? (db as any).rpc("subject_plan", { p_subject: psid }) : Promise.resolve(null)).catch(() => null)]);
        panel = sendPanel(psid, mode, sent.filter((o) => o?.provider_receipt?.send), plan, sendLive(c.env));
      }
    } catch { panel = ""; }
    return c.html(appReviewPage.replace("__APP_WSRO__", () => (ws ? viewOnlyLine(ws, cur) : "") + panel).replace("__APP_WS__", () => (ws ? switcherHtml(ws, cur, "/app/review") : ""))
      .replace("__APP_WSJS__", () => (ws ? `<script>${WS_JS}</script>` : "")).replace("__APP_D__", () => inlineJson(reviewData(rows, subject, tz))), 200, PRIV);
  });
  return r;
}
export const appUi = makeAppUi();
