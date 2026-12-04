import type { Env } from "../env";
import { dateline, esc, renderEmail } from "./email-layout";

export const FROM = "PRmonster <scan@stauniverse.tech>";

export async function sendMail(env: Env, m: { to: string; subject: string; html: string; text: string; tag?: string; idempotencyKey?: string }) {
  if (!env.RESEND_API_KEY) return { ok: false as const, error: "mail_not_configured" };
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", ...(m.idempotencyKey ? { "idempotency-key": m.idempotencyKey } : {}) },
    body: JSON.stringify({ from: FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text, tags: m.tag ? [{ name: "kind", value: m.tag }] : undefined }),
  });
  if (!r.ok) return { ok: false as const, error: `resend_${r.status}` };
  const j = await r.json<{ id: string }>();
  return { ok: true as const, id: j.id };
}

/** After a payment: the "Extra" edition of the sign-in email, a line that says where the link goes. */
export const PAID_LINE = "Open this link to sign in and go straight to your PRmonster app.";
export const SIGNIN_LINE = "Open it to save your scan and pick up where you left off.";
/** Sign-in link email ("Stop press" edition; "Extra" when `line` is PAID_LINE). Subject and plain text unchanged. */
export function signInEmail(link: string, line = SIGNIN_LINE, now = new Date()) {
  const paid = line === PAID_LINE;
  const html = renderEmail({
    title: paid ? "Your payment went through" : "Your sign-in link",
    preheader: paid ? "This link signs you in to your PRmonster app. It works once and expires in 15 minutes." : "It works once and expires in 15 minutes.",
    date: esc(dateline(now)), edition: paid ? "Extra" : "Stop press",
    headline: paid ? "Your payment went through" : "Your sign-in link is here",
    lede: esc(line), cta: { label: paid ? "Open my app" : "Sign in", href: esc(link), width: paid ? 168 : 120 },
    under: "Works once. Expires in 15 minutes. If you didn&#39;t ask for it, ignore this email: nobody can sign in without it.", showLink: true,
    footer: paid ? "You got this because you paid for PRmonster with this account." : "You got this because a sign-in to PRmonster was requested with this address.",
  });
  const text = `Your PRmonster sign-in link (works once, expires in 15 minutes):\n\n${link}\n\nIf you didn't ask for this, ignore this email.`;
  return { subject: "Your PRmonster sign-in link", html, text };
}
