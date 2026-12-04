import type { Env } from "../env";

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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** After a payment: same email, a line that says where the link goes. */
export const PAID_LINE = "Your payment went through. Open this link to sign in and go straight to your PRmonster app. It works once and expires in 15 minutes.";
export function signInEmail(link: string, line = "Open it to save your scan and pick up where you left off. It works once and expires in 15 minutes.") {
  const html = `<!doctype html><html><body style="margin:0;background:#F5F3EF;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111111">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:48px 16px">
<table width="480" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:12px;padding:40px">
<tr><td style="font-family:Georgia,serif;font-size:24px;font-weight:600">PRmonster<span style="color:#E8201B">.</span></td></tr>
<tr><td style="padding-top:24px;font-size:20px;font-weight:600">Your sign-in link</td></tr>
<tr><td style="padding-top:8px;font-size:15px;line-height:1.5;color:#444">${esc(line)}</td></tr>
<tr><td style="padding-top:28px"><a href="${esc(link)}" style="display:inline-block;background:#E8201B;color:#FFFFFF;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:8px">Sign in</a></td></tr>
<tr><td style="padding-top:28px;font-size:12px;color:#888">If you didn't ask for this, ignore it. Nobody can sign in without this link.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Your PRmonster sign-in link (works once, expires in 15 minutes):\n\n${link}\n\nIf you didn't ask for this, ignore this email.`;
  return { subject: "Your PRmonster sign-in link", html, text };
}
