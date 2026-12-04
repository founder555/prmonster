import { sendMail, signInEmail } from "./mail";
import type { Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Env } from "../env";

type C = Context<{ Bindings: Env }>;
export interface User { id: string; email: string }
const AT = "pm_at", RT = "pm_rt";
const base = (env: Env) => env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1";
const hdr = (env: Env, bearer?: string) => ({ apikey: env.SUPABASE_SERVICE_ROLE_KEY, "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) });
const cookieOpts = (maxAge: number) => ({ httpOnly: true, secure: true, sameSite: "Lax" as const, path: "/", maxAge });

export const validEmail = (e: unknown): e is string => typeof e === "string" && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

/** Sends a one-time sign-in link (Supabase Auth, passwordless). New emails get an account. */
export async function startSignIn(env: Env, email: string, origin: string) {
  const redirect = origin + "/auth/callback";
  if (env.RESEND_API_KEY) return startSignInViaResend(env, email, redirect);
  const r = await fetch(`${base(env)}/otp?redirect_to=${encodeURIComponent(redirect)}`, {
    method: "POST", headers: hdr(env), body: JSON.stringify({ email, create_user: true }) });
  if (r.status === 429) return { ok: false as const, error: "email_rate_limited" };
  if (!r.ok) return { ok: false as const, error: "send_failed" };
  return { ok: true as const };
}

// Branded path: mint the magic link with the admin API, send it ourselves through Resend.
async function startSignInViaResend(env: Env, email: string, redirect: string) {
  const admin = hdr(env, env.SUPABASE_SERVICE_ROLE_KEY);
  const gen = () => fetch(`${base(env)}/admin/generate_link`, { method: "POST", headers: admin,
    body: JSON.stringify({ type: "magiclink", email, redirect_to: redirect, options: { redirect_to: redirect } }) });
  let r = await gen();
  if (r.status === 404 || r.status === 422 || r.status === 400) {
    await fetch(`${base(env)}/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, email_confirm: true }) });
    r = await gen();
  }
  if (r.status === 429) return { ok: false as const, error: "email_rate_limited" };
  if (!r.ok) return { ok: false as const, error: "link_failed" };
  const j = await r.json<{ action_link?: string; properties?: { action_link?: string } }>();
  const link = j.action_link ?? j.properties?.action_link;
  if (!link) return { ok: false as const, error: "link_failed" };
  const m = signInEmail(link);
  const sent = await sendMail(env, { to: email, ...m, tag: "auth" });
  return sent.ok ? { ok: true as const } : { ok: false as const, error: "send_failed" };
}

/**
 * One page load asks "who is this?" three or four times (page, /api/me, the brief, billing). The answer for one access
 * token is kept for 30 seconds in this isolate (keyed by a hash of the token, never the token), so those calls share
 * one Supabase check. A refused token is never kept.
 */
const USER_TTL = 30_000; const userMemo = new Map<string, { at: number; u: User }>();
async function tokenKey(at: string) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(at)); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
async function fetchUser(env: Env, at: string): Promise<User | null> {
  const k = await tokenKey(at); const hit = userMemo.get(k);
  if (hit && Date.now() - hit.at < USER_TTL) return hit.u;
  const r = await fetch(`${base(env)}/user`, { headers: hdr(env, at) });
  if (!r.ok) { userMemo.delete(k); return null; }
  const u = (await r.json()) as { id?: string; email?: string };
  const user = u.id && u.email ? { id: u.id, email: u.email.toLowerCase() } : null;
  if (user) { if (userMemo.size > 500) userMemo.clear(); userMemo.set(k, { at: Date.now(), u: user }); }
  return user;
}

export async function setSession(c: C, at: string, rt: string, expiresIn = 3600): Promise<User | null> {
  const u = await fetchUser(c.env, at); if (!u) return null;
  setCookie(c, AT, at, cookieOpts(Math.max(60, Math.min(expiresIn, 3600))));
  setCookie(c, RT, rt, cookieOpts(60 * 60 * 24 * 30));
  return u;
}

/** Current user from the session cookie; refreshes the access token when it has expired. */
export async function currentUser(c: C): Promise<User | null> {
  const at = getCookie(c, AT);
  if (at) { const u = await fetchUser(c.env, at); if (u) return u; }
  const rt = getCookie(c, RT); if (!rt) return null;
  const r = await fetch(`${base(c.env)}/token?grant_type=refresh_token`, { method: "POST", headers: hdr(c.env), body: JSON.stringify({ refresh_token: rt }) });
  if (!r.ok) { clearSession(c); return null; }
  const t = (await r.json()) as { access_token: string; refresh_token: string; expires_in?: number };
  return setSession(c, t.access_token, t.refresh_token, t.expires_in);
}

export function clearSession(c: C) { deleteCookie(c, AT, { path: "/" }); deleteCookie(c, RT, { path: "/" }); }

/** Ownership of the scanned site is only granted when the email's domain is that site (or a subdomain of it). */
export function emailMatchesHost(email: string, url: string): boolean {
  let host = ""; try { host = new URL(url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return false; }
  const d = email.split("@")[1]?.toLowerCase() ?? "";
  return !!host && !!d && (d === host || d.endsWith("." + host) || host.endsWith("." + d));
}
