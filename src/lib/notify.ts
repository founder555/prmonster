/**
 * "Email me when it's ready" (2026-11-27, Sam's voice note 00:42 EET). A visitor on the scan screen leaves an email; when the
 * brief is ready we send ONE email through Resend (existing RESEND_API_KEY secret and the verified stauniverse.tech domain,
 * same sender as sign-in links) with a server-minted Supabase magic link. The link's redirect carries the scan id and a
 * single-use nonce (only its hash is stored): after sign-in the callback page claims the scan for that email and opens the brief.
 * Supabase links expire after 15 minutes (mailer_otp_exp 900), so an expired link can ask for a fresh one with the same nonce.
 */
import type { Env } from "../env";
import type { Db } from "./db";
import { sendMail } from "./mail";
import { sha256Hex } from "./crypto";

export const PUBLIC_ORIGIN = "https://prmonster.stauniverse.tech";
const base = (env: Env) => env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Masks an address for display: s***@example.com. */
export const maskEmail = (e: string) => { const [u, d] = String(e).split("@"); return d ? `${u.slice(0, 1)}${u.length > 1 ? "***" : ""}@${d}` : ""; };

/** Mints a one-time Supabase sign-in link (creating the user if needed) that lands on `redirect`. */
export async function mintMagicLink(env: Env, email: string, redirect: string): Promise<string | null> {
  const admin = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" };
  const gen = () => fetch(`${base(env)}/admin/generate_link`, { method: "POST", headers: admin, body: JSON.stringify({ type: "magiclink", email, redirect_to: redirect, options: { redirect_to: redirect } }) });
  let r = await gen();
  if (r.status === 404 || r.status === 422 || r.status === 400) { await fetch(`${base(env)}/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, email_confirm: true }) }); r = await gen(); }
  if (!r.ok) return null;
  const j = await r.json<{ action_link?: string; properties?: { action_link?: string } }>();
  return j.action_link ?? j.properties?.action_link ?? null;
}

export function readyEmail(link: string, subject: string, fresh = false) {
  const s = esc(subject);
  const html = `<!doctype html><html><body style="margin:0;background:#F5F3EF;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111111">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:48px 16px">
<table width="480" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:12px;padding:40px">
<tr><td style="font-family:Georgia,serif;font-size:24px;font-weight:600">PRmonster<span style="color:#E8201B">.</span></td></tr>
<tr><td style="padding-top:24px;font-size:20px;font-weight:600">${fresh ? "Here is a fresh link to your brief" : "Your press brief is ready"}</td></tr>
<tr><td style="padding-top:8px;font-size:15px;line-height:1.5;color:#444">Your PR team finished researching ${s}. The button signs you in and opens your brief.</td></tr>
<tr><td style="padding-top:28px"><a href="${esc(link)}" style="display:inline-block;background:#E8201B;color:#FFFFFF;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:999px">Open my brief</a></td></tr>
<tr><td style="padding-top:28px;font-size:12px;color:#888">The button works once within 15 minutes. If it has expired, open it anyway and ask for a fresh one. You asked for this email on PRmonster. We send it once.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${fresh ? "Here is a fresh link to your brief." : "Your press brief is ready."}\n\nYour PR team finished researching ${subject}. Open your brief (signs you in, works once within 15 minutes):\n\n${link}\n\nIf it has expired, open it anyway and ask for a fresh one. You asked for this email on PRmonster. We send it once.`;
  return { subject: fresh ? "A fresh link to your PRmonster brief" : "Your PRmonster brief is ready", html, text };
}

const redirectFor = (origin: string, scanId: string, nonce: string) => `${origin}/auth/callback?notify=${scanId}&n=${nonce}`;

/**
 * notify_claim_hash holds the hashes of the live nonces, newest last, space separated (2026-11-27 dedupe fix). A send from the
 * scan page ("Send it again") adds a nonce instead of replacing it, so the link in an earlier email still claims the scan.
 * A single hash (rows written before this change) is a list of one.
 */
export const KEEP_HASHES = 3;
export const claimHashes = (v: string | null | undefined) => String(v ?? "").split(/\s+/).filter((h) => /^[0-9a-f]{64}$/.test(h));
export const hashMatches = (v: string | null | undefined, h: string) => claimHashes(v).includes(h);
export const addClaimHash = (v: string | null | undefined, h: string) => [...claimHashes(v).filter((x) => x !== h), h].slice(-KEEP_HASHES).join(" ");
/** Seconds between sends of the same scan's link from the scan page. */
export const AGAIN_COOLDOWN_S = 60;

/**
 * Sends the "ready" email for one scan if someone asked for it and it has not gone yet. Safe to call more than once: the row
 * is claimed with notify_sent_at before sending and Resend gets an idempotency key per scan.
 */
export async function sendReadyEmail(env: Env, db: Db, scanId: string, origin = PUBLIC_ORIGIN) {
  const [s] = await db.select<{ notify_email: string | null; notify_sent_at: string | null; input_raw: string; state: string }>("scans", `id=eq.${scanId}&select=notify_email,notify_sent_at,input_raw,state`);
  if (!s?.notify_email || s.notify_sent_at) return { sent: false, reason: s?.notify_sent_at ? "already_sent" : "not_requested" };
  if (!["succeeded", "partial"].includes(s.state)) return { sent: false, reason: "not_ready" };
  const nonce = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  // Claim the send first (only one caller wins), then mint and send.
  const won = await db.update<{ id: string }>("scans", `id=eq.${scanId}&notify_sent_at=is.null`, { notify_sent_at: new Date().toISOString(), notify_claim_hash: await sha256Hex(nonce) });
  if (!won.length) return { sent: false, reason: "already_sent" };
  const [b] = await db.select<{ content: any }>("briefs", `scan_id=eq.${scanId}&select=content->subject&order=version.desc&limit=1`).catch(() => [] as any[]);
  const subject = String((b as any)?.subject ?? s.input_raw).slice(0, 120);
  const link = await mintMagicLink(env, s.notify_email, redirectFor(origin, scanId, nonce));
  const m = link ? await sendMail(env, { to: s.notify_email, ...readyEmail(link, subject), tag: "brief_ready", idempotencyKey: `brief-ready-${scanId}` }) : { ok: false as const, error: "link_failed" };
  if (!m.ok) { await db.update("scans", `id=eq.${scanId}`, { notify_sent_at: null }); return { sent: false, reason: m.error }; }
  return { sent: true, id: (m as any).id as string };
}

/** A fresh link for an expired one: the nonce from the first email proves the request came from that email. */
export async function resendReadyEmail(env: Env, db: Db, scanId: string, nonce: string, origin = PUBLIC_ORIGIN) {
  const [s] = await db.select<{ notify_email: string | null; notify_claim_hash: string | null; input_raw: string }>("scans", `id=eq.${scanId}&select=notify_email,notify_claim_hash,input_raw`);
  if (!s?.notify_email || !hashMatches(s.notify_claim_hash, await sha256Hex(nonce))) return { sent: false, reason: "not_found" };
  const link = await mintMagicLink(env, s.notify_email, redirectFor(origin, scanId, nonce));
  if (!link) return { sent: false, reason: "link_failed" };
  const m = await sendMail(env, { to: s.notify_email, ...readyEmail(link, s.input_raw, true), tag: "brief_ready_fresh" });
  return m.ok ? { sent: true } : { sent: false, reason: m.error };
}

/**
 * "Send it again" on the scan page (2026-11-27 dedupe fix): the visitor already gave an email for this scan, so the sealed brief
 * never asks for one again. The caller proved access to the scan (capability token or owner); the link only ever goes to the
 * stored address, which the page never sees unmasked. Not sent yet: this is the first send. Sent: a fresh link with a new nonce,
 * at most once per AGAIN_COOLDOWN_S per scan (claimed atomically on notify_sent_at, so two taps send once).
 */
export async function sendAgain(env: Env, db: Db, scanId: string, origin = PUBLIC_ORIGIN, now = Date.now()): Promise<{ sent: boolean; reason?: string }> {
  const [s] = await db.select<{ notify_email: string | null; notify_sent_at: string | null; notify_claim_hash: string | null; input_raw: string; state: string }>("scans", `id=eq.${scanId}&select=notify_email,notify_sent_at,notify_claim_hash,input_raw,state`);
  if (!s?.notify_email) return { sent: false, reason: "not_requested" };
  if (!["succeeded", "partial"].includes(s.state)) return { sent: false, reason: "not_ready" };
  if (!s.notify_sent_at) return sendReadyEmail(env, db, scanId, origin);
  if (now - Date.parse(s.notify_sent_at) < AGAIN_COOLDOWN_S * 1000) return { sent: false, reason: "rate_limited" };
  const nonce = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const won = await db.update<{ id: string }>("scans", `id=eq.${scanId}&notify_sent_at=eq.${encodeURIComponent(s.notify_sent_at)}`,
    { notify_sent_at: new Date(now).toISOString(), notify_claim_hash: addClaimHash(s.notify_claim_hash, await sha256Hex(nonce)) });
  if (!won.length) return { sent: false, reason: "rate_limited" };
  const [b] = await db.select<{ content: any }>("briefs", `scan_id=eq.${scanId}&select=content->subject&order=version.desc&limit=1`).catch(() => [] as any[]);
  const subject = String((b as any)?.subject ?? s.input_raw).slice(0, 120);
  const link = await mintMagicLink(env, s.notify_email, redirectFor(origin, scanId, nonce));
  const m = link ? await sendMail(env, { to: s.notify_email, ...readyEmail(link, subject, true), tag: "brief_ready_again", idempotencyKey: `brief-again-${scanId}-${nonce.slice(0, 16)}` }) : { ok: false as const, error: "link_failed" };
  return m.ok ? { sent: true } : { sent: false, reason: m.error };
}
