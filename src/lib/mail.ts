import type { Env } from "../env";
import { esc, renderEmail } from "./email-layout";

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

/** After a payment: same email, a line that says where the link goes. */
export const PAID_LINE = "Your payment went through. Open this link to sign in and go straight to your PRmonster app. It works once and expires in 15 minutes.";
export function signInEmail(link: string, line = "Open it to save your scan and pick up where you left off. It works once and expires in 15 minutes.") {
  const html = renderEmail({
    title: "Your sign-in link", preheader: "It works once and expires in 15 minutes.",
    paragraphs: [esc(line)], cta: { label: "Sign in", href: esc(link) }, showLink: true,
    note: "If you didn&#39;t ask for this, ignore it. Nobody can sign in without this link.",
    footer: "You got this because a sign-in to PRmonster was requested with this address.",
  });
  const text = `Your PRmonster sign-in link (works once, expires in 15 minutes):\n\n${link}\n\nIf you didn't ask for this, ignore this email.`;
  return { subject: "Your PRmonster sign-in link", html, text };
}
