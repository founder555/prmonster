/**
 * /api/billing: Stripe Checkout (subscriptions), the Customer Portal, the webhook and the signed-in user's plan.
 * Off unless BILLING_ENABLED="true" and STRIPE_SECRET_KEY is set; then every route but /me and the operator setup answers 404 billing_off.
 */
import { requestOrigin } from "../lib/site";
import { Hono } from "hono";
import type { Env } from "../env";
import { currentUser } from "../lib/auth";
import { Db, audit } from "../lib/db";
import { billingEnabled, changePlan, createCheckout, createPortal, DbStore, ensurePrices, handleEvent, isPlan, planOffer, publicState, stripeClient, verifyEvent, WEBHOOK_EVENTS } from "../lib/billing";
import { debugOk } from "./api";

export const billing = new Hono<{ Bindings: Env }>();
const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const OFF = { error: "billing_off" } as const;
/** Where a payer who cancels goes back to: their brief when they own the scan, else the account page. */
export const briefPath = (scanId: string) => `/brief/${scanId}`;

billing.get("/me", async (c) => {
  if (!billingEnabled(c.env)) return c.json({ enabled: false }, 200, PRIVATE);
  const u = await currentUser(c); if (!u) return c.json({ enabled: true, signed_in: false }, 200, PRIVATE);
  const row = await new DbStore(new Db(c.env)).byUser(u.id);
  const st = publicState(row);
  // offer: the other plan (name and price from PLANS) for the plan area's switch button; null without a live plan.
  return c.json({ enabled: true, signed_in: true, ...st, offer: planOffer(st.plan) }, 200, PRIVATE);
});

billing.post("/checkout", async (c) => {
  if (!billingEnabled(c.env)) return c.json(OFF, 404, PRIVATE);
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `billing:${ip}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const b = await c.req.json<{ plan?: string; scan_id?: string }>().catch(() => ({} as Record<string, string | undefined>));
  if (!isPlan(b.plan)) return c.json({ error: "bad_plan" }, 400, PRIVATE);
  const u = await currentUser(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const db = new Db(c.env);
  let returnPath = "/account"; let scanId: string | null = null;
  if (b.scan_id && /^[0-9a-f-]{36}$/.test(b.scan_id)) {
    const r = await db.select<{ id: string }>("scans", `id=eq.${b.scan_id}&owner_user_id=eq.${u.id}&select=id`);
    if (r[0]) { returnPath = briefPath(r[0].id); scanId = r[0].id; }
  }
  // success_url = the app handoff (/app/paid?session_id=...), cancel_url = returnPath (the brief they paid from).
  const r = await createCheckout(stripeClient(c.env.STRIPE_SECRET_KEY!), new DbStore(db), { user: u, plan: b.plan, origin: requestOrigin(c), returnPath, scanId });
  if (!r.ok) return c.json({ error: r.error }, r.error === "already_subscribed" ? 409 : 503, PRIVATE);
  await audit(db, { actor: `user:${u.id}`, action: "billing.checkout", entity: "plan", detail: { plan: b.plan } });
  return c.json({ url: r.url }, 200, PRIVATE);
});

/**
 * Switch plan (2026-12-09): body {plan, scan_id?}. No live subscription: Checkout, as /checkout. A live subscription on the
 * other plan: a Customer Portal session opened on Stripe's confirm page for that change; back to /account?changed=<plan>.
 * Same plan: 409 same_plan.
 */
billing.post("/change-plan", async (c) => {
  if (!billingEnabled(c.env)) return c.json(OFF, 404, PRIVATE);
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `billing:${ip}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const b = await c.req.json<{ plan?: string; scan_id?: string }>().catch(() => ({} as Record<string, string | undefined>));
  if (!isPlan(b.plan)) return c.json({ error: "bad_plan" }, 400, PRIVATE);
  const u = await currentUser(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const db = new Db(c.env);
  let returnPath = "/account"; let scanId: string | null = null;
  if (b.scan_id && /^[0-9a-f-]{36}$/.test(b.scan_id)) {
    const r = await db.select<{ id: string }>("scans", `id=eq.${b.scan_id}&owner_user_id=eq.${u.id}&select=id`);
    if (r[0]) { returnPath = briefPath(r[0].id); scanId = r[0].id; }
  }
  const origin = requestOrigin(c);
  const r = await changePlan(stripeClient(c.env.STRIPE_SECRET_KEY!), new DbStore(db), { user: u, plan: b.plan, origin, returnPath, scanId, doneUrl: `${origin}/account?changed=${b.plan}` });
  if (!r.ok) return c.json({ error: r.error }, r.error === "same_plan" || r.error === "already_subscribed" ? 409 : r.error === "not_switchable" ? 422 : 503, PRIVATE);
  await audit(db, { actor: `user:${u.id}`, action: r.via === "portal" ? "billing.change_plan" : "billing.checkout", entity: "plan", detail: { plan: b.plan, via: r.via } });
  return c.json({ url: r.url, via: r.via }, 200, PRIVATE);
});

billing.post("/portal", async (c) => {
  if (!billingEnabled(c.env)) return c.json(OFF, 404, PRIVATE);
  const u = await currentUser(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const url = await createPortal(stripeClient(c.env.STRIPE_SECRET_KEY!), new DbStore(new Db(c.env)), u.id, requestOrigin(c) + "/account");
  return url ? c.json({ url }, 200, PRIVATE) : c.json({ error: "no_customer" }, 404, PRIVATE);
});

billing.post("/webhook", async (c) => {
  if (!billingEnabled(c.env) || !c.env.STRIPE_WEBHOOK_SECRET) return c.json(OFF, 404, PRIVATE);
  const sig = c.req.header("stripe-signature"); if (!sig) return c.json({ error: "no_signature" }, 400, PRIVATE);
  const body = await c.req.text();
  const stripe = stripeClient(c.env.STRIPE_SECRET_KEY!);
  let ev;
  try { ev = await verifyEvent(stripe, body, sig, c.env.STRIPE_WEBHOOK_SECRET); }
  catch { return c.json({ error: "bad_signature" }, 400, PRIVATE); }
  const r = await handleEvent(stripe, new DbStore(new Db(c.env)), ev);
  return c.json({ received: true, ...r }, 200, PRIVATE);
});

/** Operator: create or find the two Prices by lookup_key and a default portal configuration. Needs the key, not the flag. */
billing.post("/ops/setup", async (c) => {
  if (!(await debugOk(c as never))) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (!c.env.STRIPE_SECRET_KEY) return c.json({ error: "stripe_key_missing" }, 503, PRIVATE);
  // Test mode only (HANDOFF rule 33): a live key needs ?live=yes, which only Sam's go to live mode may use.
  const mode = /^(sk|rk)_live_/.test(c.env.STRIPE_SECRET_KEY) ? "live" : "test";
  if (mode === "live" && c.req.query("live") !== "yes") return c.json({ error: "live_key_refused", mode }, 409, PRIVATE);
  const report = await ensurePrices(stripeClient(c.env.STRIPE_SECRET_KEY));
  return c.json({ mode, ...report, webhook_events: WEBHOOK_EVENTS, enabled: billingEnabled(c.env) }, 200, PRIVATE);
});
