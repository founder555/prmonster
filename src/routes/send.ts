/**
 * Send desk and "needs you" routes.
 *   /api/email/resend-webhook   POST  Resend events (svix signed with RESEND_WEBHOOK_SECRET): delivered, bounced, complained, opened
 *   /api/email/opt-out          GET   a page with one button; POST (also RFC 8058 one-click) suppresses the address for good
 *   /api/app/subjects/:id/autonomy  POST {mode: ask_first | send_on_my_behalf}  owner only
 *   /api/app/outreach/:id/replied   POST  owner marks "They replied": the thread stops, no follow-up goes
 *   /api/app/subjects/:id/asks      GET   open asks (empty until migration 34 is applied)
 *   /api/app/asks/:id/answer        POST  JSON {answer} or multipart (answer, file): files go through the scan upload pipeline
 *   /app/needs-you                  GET   the answer page
 *   /api/ops/send-desk/dry-run      POST  operator: the exact email of one item (or a sample) mailed to founder@stauniverse.tech ONLY
 *   /api/ops/needs-you/dry-run      POST  operator: a "needs you" email (sample asks) to founder@stauniverse.tech ONLY
 */
import { Hono, type Context } from "hono";
import type { Env } from "../env";
import { Db } from "../lib/db";
import { currentUser, type User } from "../lib/auth";
import { userOwnsSubject } from "../lib/subject";
import { subjectActive, readOnlyBody } from "../lib/workspaces";
import { inngest, setRuntimeEnv } from "../inngest/client";
import { resendMailer, SEND_REQUESTED } from "../inngest/send";
import { OPS_TO, buildEmail, handleResendEvent, isAutonomy, markReplied, optOut, optOutUrl, receiptOf, recipientHash, recipientOf, sendLive, setAutonomy, verifySvix } from "../lib/send-desk";
import { ASK_ANSWERED, answerAsk, asksReady, needsYouNotifier, type Ask } from "../lib/needs-you";
import { MAX_FILE_BYTES, putUpload, safeName, sha256, sniffFile } from "../lib/files";
import { asksMain } from "../lib/send-html";
import { appTodayPage } from "../pages/app1.gen";
import { debugOk } from "./api";
import { PUBLIC_ORIGIN } from "../lib/site";

type Any = Record<string, any>;
const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const send = (env: Env) => (e: { name: string; data: Record<string, unknown> }) => { setRuntimeEnv(env); return inngest.send(e); };

// ---- public: webhook and opt-out ---------------------------------------------------------------------------------------
export const emailRoutes = new Hono<{ Bindings: Env }>();
emailRoutes.post("/resend-webhook", async (c) => {
  const body = await c.req.text();
  const ok = await verifySvix(c.env.RESEND_WEBHOOK_SECRET ?? "", { id: c.req.header("svix-id"), ts: c.req.header("svix-timestamp"), sig: c.req.header("svix-signature") }, body);
  if (!ok) return c.json({ error: "bad_signature" }, 401, PRIVATE);
  let ev: Any; try { ev = JSON.parse(body); } catch { return c.json({ error: "json" }, 400, PRIVATE); }
  return c.json(await handleResendEvent(new Db(c.env), ev), 200, PRIVATE);
});
const page = (h: string, p: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${h}</title>` +
  `<style>body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#111;background:#fff}main{max-width:560px;margin:15vh auto 0;padding:0 24px}h1{font-family:Georgia,serif;font-weight:600;font-size:28px;margin:0}h1 span{color:#E8201B}p{font-size:16px;line-height:26px;color:#2B2B2B}button{background:#E8201B;color:#fff;border:0;font:inherit;font-weight:600;padding:12px 20px;cursor:pointer}</style></head>` +
  `<body><main><h1>${h}<span>.</span></h1>${p}</main></body></html>`;
emailRoutes.get("/opt-out", (c) => {
  const o = c.req.query("o") ?? "", t = c.req.query("t") ?? "";
  if (!UUID.test(o) || !t) return c.html(page("This link does not work", "<p>Reply to the email with the word stop and you will not hear from us again.</p>"), 400, PRIVATE);
  return c.html(page("Stop these emails", `<p>Press the button and nobody from PRmonster will write to this address again, for any customer.</p><form method="post" action="/api/email/opt-out?o=${encodeURIComponent(o)}&amp;t=${encodeURIComponent(t)}"><button type="submit">Stop emails to me</button></form>`), 200, PRIVATE);
});
emailRoutes.post("/opt-out", async (c) => {
  const o = c.req.query("o") ?? "", t = c.req.query("t") ?? "";
  const ok = await optOut(new Db(c.env), c.env, o, t);
  return c.html(ok ? page("Done", "<p>You will not hear from PRmonster again at this address.</p>") : page("This link does not work", "<p>Reply to the email with the word stop and you will not hear from us again.</p>"), ok ? 200 : 400, PRIVATE);
});

// ---- the app: autonomy, replied, asks -----------------------------------------------------------------------------------
export const sendApp = new Hono<{ Bindings: Env }>();
sendApp.use("*", async (c, next) => { if (c.env.APP_APPROVALS_ENABLED !== "true") return c.json({ error: "app_off" }, 404, PRIVATE); await next(); });
const who = (c: Context<{ Bindings: Env }>) => currentUser(c) as Promise<User | null>;
sendApp.post("/subjects/:id/autonomy", async (c) => {
  const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const u = await who(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const b = await c.req.json<{ mode?: string }>().catch(() => ({} as { mode?: string }));
  if (!isAutonomy(b.mode)) return c.json({ error: "bad_mode" }, 400, PRIVATE);
  const db = new Db(c.env);
  if (!(await userOwnsSubject(db, id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (!(await subjectActive(db as never, id, u.id))) return c.json(await readOnlyBody(db as never, u.id), 402, PRIVATE);
  await setAutonomy(db, id, u.id, b.mode);
  if (b.mode === "send_on_my_behalf") await send(c.env)({ name: SEND_REQUESTED, data: { subject_id: id } }).catch(() => null);
  return c.json({ ok: true, mode: b.mode }, 200, PRIVATE);
});
sendApp.post("/outreach/:id/replied", async (c) => {
  const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const u = await who(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const db = new Db(c.env);
  const [o] = await db.select<Any>("outreach", `id=eq.${id}&select=id,subject_id,provider_receipt`);
  if (!o || !(await userOwnsSubject(db, o.subject_id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (!receiptOf(o)) return c.json({ error: "not_sent" }, 409, PRIVATE);
  return c.json({ ok: true, ...(await markReplied(db, o, "manual")) }, 200, PRIVATE);
});
sendApp.get("/subjects/:id/asks", async (c) => {
  const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const u = await who(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const db = new Db(c.env);
  if (!(await userOwnsSubject(db, id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (!(await asksReady(db))) return c.json({ asks: [], pending_migration: true }, 200, PRIVATE);
  return c.json({ asks: await db.select<Any>("asks", `subject_id=eq.${id}&state=eq.open&select=id,kind,title,why,answer_type,urgent,due_at,action_url,created_at&order=created_at.asc&limit=50`) }, 200, PRIVATE);
});
sendApp.post("/asks/:id/answer", async (c) => {
  const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const u = await who(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const db = new Db(c.env);
  if (!(await asksReady(db))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const [a] = await db.select<Ask & Any>("asks", `id=eq.${id}&select=*`);
  if (!a || !(await userOwnsSubject(db, a.subject_id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
  let answer = ""; let file: Any | null = null;
  if ((c.req.header("content-type") ?? "").startsWith("multipart/form-data")) {
    if (Number(c.req.header("content-length") ?? 0) > MAX_FILE_BYTES + 64 * 1024) return c.json({ error: "file_too_large", detail: "Files can be up to 25 MB." }, 413, PRIVATE);
    let form: Record<string, unknown>; try { form = await c.req.parseBody(); } catch { return c.json({ error: "multipart_invalid" }, 400, PRIVATE); }
    answer = String(form["answer"] ?? "");
    const f = form["file"];
    if (f instanceof File && f.size > 0) {
      const buf = new Uint8Array(await f.arrayBuffer()); const name = String(f.name || "file").replace(/[\u0000-\u001f<>]/g, "").slice(-200) || "file";
      const sn = await sniffFile(buf, name, f.type);
      if (!sn.ok) return c.json({ error: sn.error, detail: sn.detail }, sn.error === "file_too_large" ? 413 : 415, PRIVATE);
      const path = `asks/${a.subject_id}/${a.id}-${safeName(name)}`;
      try { await putUpload(c.env, path, buf, sn.mime); } catch { return c.json({ error: "file_store_failed", detail: "Could not store the file. Try again." }, 502, PRIVATE); }
      file = { path, name, mime: sn.mime, size: buf.byteLength, sha256: await sha256(buf) };
    }
  } else { const b = await c.req.json<{ answer?: string }>().catch(() => ({} as { answer?: string })); answer = String(b.answer ?? ""); }
  const r = await answerAsk(db, a, { answer, file, userId: u.id });
  if (!r.ok) return c.json({ error: r.error, detail: r.error === "empty_answer" ? "Write an answer or add the file first." : "This one is already answered." }, r.error === "empty_answer" ? 422 : 409, PRIVATE);
  await db.insert("audit_log", { actor: `user:${u.id}`, action: "ask.answered", entity: "ask", entity_id: a.id, detail: { kind: a.kind, file: !!file } }).catch(() => null);
  await send(c.env)({ name: ASK_ANSWERED, data: { ask_id: a.id, subject_id: a.subject_id, ref: a.ref ?? {} } }).catch(() => null);
  return c.json({ ok: true, state: r.ask.state }, 200, PRIVATE);
});

export const needsYouUi = new Hono<{ Bindings: Env }>();
needsYouUi.get("/needs-you", async (c) => {
  if (c.env.APP_APPROVALS_ENABLED !== "true" || c.env.PITCH_DESK_ENABLED !== "true") return c.notFound();
  const u = await who(c); if (!u) return c.redirect("/account", 302);
  const db = new Db(c.env);
  const scans = await db.select<Any>("scans", `owner_user_id=eq.${u.id}&select=subject_id&limit=50`);
  const owned = await db.select<Any>("subjects", `owner_user_id=eq.${u.id}&select=id&limit=50`);
  const ids = [...new Set([...scans.map((s) => s.subject_id), ...owned.map((s) => s.id)].filter((x) => UUID.test(String(x))))];
  const ready = await asksReady(db);
  const asks = ready && ids.length ? await db.select<Any>("asks", `subject_id=in.(${ids.join(",")})&state=eq.open&select=*&order=created_at.asc&limit=50`) : [];
  const head = `<a class="lg" href="/app/today" aria-label="PRmonster"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a>`;
  return c.html(appTodayPage.replace("__APP_HEAD__", () => head).replace("__APP_JS__", () => "").replace("__APP_MAIN__", () => asksMain(asks as never, !ready)), 200, PRIVATE);
});

// ---- operator dry runs: always and only to founder@stauniverse.tech ------------------------------------------------------
export const sendOps = new Hono<{ Bindings: Env }>();
sendOps.post("/send-desk/dry-run", async (c) => {
  if (!(await debugOk(c as never))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const b = await c.req.json<{ outreach_id?: string }>().catch(() => ({} as { outreach_id?: string }));
  const db = new Db(c.env);
  let o: Any | null = null;
  if (b.outreach_id && UUID.test(b.outreach_id)) [o] = await db.select<Any>("outreach", `id=eq.${b.outreach_id}&select=id,subject_id,subject_line,body,body_hash,place,place_type,draft,provider_receipt,origin`);
  const sample = !o;
  if (!o) o = { id: "00000000-0000-4000-8000-000000000000", subject_line: "Sample: a guest request for your show", place: { name: "Sample Podcast", item_type: "podcast_guest", contact_email: "host@example-podcast.test" },
    body: "Hi,\n\nThis is a sample body for the send desk dry run. A real run carries the approved draft, word for word.\n\nThanks,\nSam", body_hash: "sample" };
  const [s] = o.subject_id ? await db.select<Any>("subjects", `id=eq.${o.subject_id}&select=display_name`) : [];
  const rc = recipientOf(o); const realTo = rc.to;
  const toHash = await recipientHash(realTo ?? OPS_TO);
  // The exact email the desk would build, then the recipient swapped for the operator inbox. Nothing else changes.
  const e = buildEmail(o, { name: String(s?.display_name ?? "Sample workspace"), replyTo: OPS_TO }, OPS_TO, await optOutUrl(c.env, o.id, toHash));
  e.to = [OPS_TO]; e.subject = `[Dry run] ${e.subject}`; e.tags = [{ name: "kind", value: "send_desk_dry_run" }];
  const r = await resendMailer(c.env).send(e, `send-dry-run-${o.id}-${Date.now()}`);
  return c.json({ to: OPS_TO, would_go_to_domain: realTo ? realTo.split("@")[1] : null, recipient_reason: rc.reason ?? null, sample, live: sendLive(c.env), from: e.from, subject: e.subject, ...r }, r.ok ? 200 : 502, PRIVATE);
});
sendOps.post("/needs-you/dry-run", async (c) => {
  if (!(await debugOk(c as never))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const now = new Date();
  const asks = [
    { kind: "deadline" as const, title: "Approve or skip the Startup Grind listing before it lapses", due_at: new Date(now.getTime() + 30 * 3600e3).toISOString(), urgent: true },
    { kind: "proof" as const, title: "Your logo as a PNG for the EU Startups directory", due_at: null },
    { kind: "manual_step" as const, title: "Sign in to Product Hunt so your team can finish the launch page", due_at: null },
  ];
  const n = needsYouNotifier(c.env);
  const r = await n.notify(OPS_TO, { subjectName: "Sample workspace", asks, link: `${PUBLIC_ORIGIN}/app/needs-you`, urgent: true, perDay: 1 }, `needs-you-dry-run-${Date.now()}`);
  return c.json({ to: OPS_TO, provider: n.provider, asks: asks.length, ...r }, r.ok ? 200 : 502, PRIVATE);
});
