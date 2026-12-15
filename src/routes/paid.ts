/**
 * Post-payment handoff (Sam 2026-12-04): Stripe Checkout's success_url is /app/paid?session_id={CHECKOUT_SESSION_ID}.
 * The page asks GET /api/billing/checkout/:sid and moves the payer, signed in, into the app with their scan:
 *   - paid, signed in as the payer, plan active      -> straight into the app (/app/today, or /app/brief/:scan)
 *   - paid, plan not active yet (webhook not in)     -> fulfills from Stripe right here (Stripe's documented pattern:
 *                                                       the same idempotent fulfillment runs from the webhook and the
 *                                                       landing page), then "pending" and the page polls until active
 *   - paid, signed out (other device, cookie gone)   -> one tap emails a magic link (Resend) to the payer's own sign-in
 *                                                       address; the link signs them in and lands back here, then the app
 *   - paid, signed in as someone else                -> says so; signing out offers the link to the payer
 *   - not paid (session open/expired)                -> back to the page they paid from (cancel_url goes there too)
 * The session id is Stripe's own unguessable id; nothing here reveals more than a masked email and a state.
 */
import { requestOrigin } from "../lib/site";
import { Hono, type Context } from "hono";
import type Stripe from "stripe";
import type { Env } from "../env";
import { currentUser, type User } from "../lib/auth";
import { Db } from "../lib/db";
import { billingEnabled, DbStore, fulfillCheckout, publicState, SESSION_ID, stripeClient, type BillingStore } from "../lib/billing";
import { mintMagicLink } from "../lib/notify";
import { PAID_LINE, sendMail, signInEmail } from "../lib/mail";

type C = Context<{ Bindings: Env }>;
export interface PaidDeps {
  stripe: (env: Env) => Stripe; store: (env: Env) => BillingStore; user: (c: C) => Promise<User | null>;
  /** The payer's sign-in address (auth.users), never one typed into the page. */
  userEmail: (env: Env, userId: string) => Promise<string | null>;
  mint: (env: Env, email: string, redirect: string) => Promise<string | null>;
  mail: (env: Env, m: { to: string; subject: string; html: string; text: string; tag: string }) => Promise<{ ok: boolean }>;
}
async function authUserEmail(env: Env, userId: string): Promise<string | null> {
  const r = await fetch(`${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
    { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } });
  if (!r.ok) return null;
  const u = (await r.json()) as { email?: string };
  return u.email ? u.email.toLowerCase() : null;
}
export const defaultPaidDeps: PaidDeps = {
  stripe: (env) => stripeClient(env.STRIPE_SECRET_KEY!), store: (env) => new DbStore(new Db(env)), user: currentUser,
  userEmail: authUserEmail, mint: mintMagicLink, mail: (env, m) => sendMail(env, m),
};

const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
/** s***@domain.com: enough to recognise your own address, not enough to learn someone else's. */
export const maskEmail = (e: string | null | undefined) => {
  const m = /^([^@\s])[^@\s]*@([^@\s]+)$/.exec(String(e ?? "")); return m ? `${m[1]}***@${m[2]}` : null;
};
/** Where the app opens: Today when the paid scan's subject is anchored, else that scan's brief inside the app. */
export const appTarget = (f: { subject_id: string | null; scan_id: string | null }) =>
  f.subject_id ? "/app/today" : f.scan_id ? `/app/brief/${f.scan_id}` : "/app/today";
const backTo = (scanId: string | null) => (scanId ? `/brief/${scanId}` : "/account");
export const paidPath = (sid: string) => `/app/paid?session_id=${sid}`;

export function makePaidApi(deps: PaidDeps = defaultPaidDeps) {
  const r = new Hono<{ Bindings: Env }>();
  const limited = async (c: C, key: string) => {
    if (!c.env.SCAN_LIMITER) return false;
    const { success } = await c.env.SCAN_LIMITER.limit({ key }); return !success;
  };
  const load = async (c: C) => {
    if (!billingEnabled(c.env)) return { res: c.json({ error: "billing_off" }, 404, PRIVATE) };
    const sid = c.req.param("sid") ?? "";
    if (!SESSION_ID.test(sid)) return { res: c.json({ state: "not_found" }, 404, PRIVATE) };
    const f = await fulfillCheckout(deps.stripe(c.env), deps.store(c.env), sid);
    return { sid, f };
  };

  r.get("/:sid", async (c) => {
    const x = await load(c); if ("res" in x) return x.res;
    const { f } = x;
    if (f.state === "not_found" || f.state === "not_subscription") return c.json({ state: "not_found", back: "/account" }, 404, PRIVATE);
    if (f.state !== "complete") return c.json({ state: f.state, back: backTo(f.scan_id) }, 200, PRIVATE);
    const u = await deps.user(c);
    const mine = !!u && !!f.user_id && u.id === f.user_id;
    const active = f.user_id ? publicState(await deps.store(c.env).byUser(f.user_id)).active : false;
    return c.json({
      state: active ? "active" : "pending", signed_in: !!u, mine,
      email_hint: maskEmail(f.email),
      // Where to go is only told to the payer; anyone else holding the link learns nothing about the scan.
      ...(mine ? { next: appTarget(f) } : {}), back: mine ? backTo(f.scan_id) : "/account",
    }, 200, PRIVATE);
  });

  r.post("/:sid/link", async (c) => {
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    if (await limited(c, `paidlink:${ip}`)) return c.json({ error: "rate_limited" }, 429, PRIVATE);
    const x = await load(c); if ("res" in x) return x.res;
    const { sid, f } = x;
    if (f.state !== "complete" || !f.user_id) return c.json({ error: "not_paid" }, 409, PRIVATE);
    if (await limited(c, `paidlink:${sid}`)) return c.json({ error: "rate_limited" }, 429, PRIVATE);
    const u = await deps.user(c);
    if (u && u.id === f.user_id) return c.json({ ok: true, signed_in: true }, 200, PRIVATE);
    // The account that paid signs in, whatever address Stripe's form was given.
    const email = await deps.userEmail(c.env, f.user_id);
    if (!email) return c.json({ error: "no_account" }, 409, PRIVATE);
    const origin = requestOrigin(c);
    const link = await deps.mint(c.env, email, `${origin}/auth/callback?next=${encodeURIComponent(paidPath(sid))}`);
    if (!link) return c.json({ error: "link_failed" }, 502, PRIVATE);
    const sent = await deps.mail(c.env, { to: email, ...signInEmail(link, PAID_LINE), tag: "auth" });
    return sent.ok ? c.json({ ok: true, email_hint: maskEmail(email) }, 200, PRIVATE) : c.json({ error: "send_failed" }, 502, PRIVATE);
  });
  return r;
}
export const paidApi = makePaidApi();
