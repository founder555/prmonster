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
import { dateline, renderEmail } from "./email-layout";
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

/** Brief ready ("First edition") or a fresh link to it ("Reprint"). Subject and plain text unchanged. */
export function readyEmail(link: string, subject: string, fresh = false, now = new Date()) {
  const s = esc(subject);
  const html = renderEmail({
    title: fresh ? "A fresh link to your brief" : "Your press brief is ready",
    preheader: fresh ? "Here is a new link. It works once within 15 minutes." : `Your PR team finished researching ${s}.`,
    date: esc(dateline(now)), edition: fresh ? "Reprint" : "First edition",
    headline: fresh ? "A fresh link to your brief" : "Your press brief is ready",
    lede: fresh ? `Here is a new link to your brief on ${s}. The button signs you in and opens it.` : `Your PR team finished researching ${s}. The button signs you in and opens your brief.`,
    cta: { label: "Open my brief", href: esc(link), width: 176 },
    under: "Works once within 15 minutes. If it has expired, open it anyway and ask for a fresh one.", showLink: true,
    footer: fresh ? "You got this because you asked for a fresh link to your brief." : "You asked for this email on PRmonster. We send it once.",
  });
  const text = `${fresh ? "Here is a fresh link to your brief." : "Your press brief is ready."}\n\nYour PR team finished researching ${subject}. Open your brief (signs you in, works once within 15 minutes):\n\n${link}\n\nIf it has expired, open it anyway and ask for a fresh one. You asked for this email on PRmonster. We send it once.`;
  return { subject: fresh ? "A fresh link to your PRmonster brief" : "Your PRmonster brief is ready", html, text };
}

const redirectFor = (origin: string, scanId: string, nonce: string) => `${origin}/auth/callback?notify=${scanId}&n=${nonce}`;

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
  if (!s?.notify_email || !s.notify_claim_hash || s.notify_claim_hash !== (await sha256Hex(nonce))) return { sent: false, reason: "not_found" };
  const link = await mintMagicLink(env, s.notify_email, redirectFor(origin, scanId, nonce));
  if (!link) return { sent: false, reason: "link_failed" };
  const m = await sendMail(env, { to: s.notify_email, ...readyEmail(link, s.input_raw, true), tag: "brief_ready_fresh" });
  return m.ok ? { sent: true } : { sent: false, reason: m.error };
}
