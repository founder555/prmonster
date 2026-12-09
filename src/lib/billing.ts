/**
 * Billing on Stripe (hosted Checkout, mode subscription, and the Customer Portal). No card forms of our own.
 * Prices are found by lookup_key, never by hardcoded price ids. Everything here is behind BILLING_ENABLED="true"
 * plus a STRIPE_SECRET_KEY; when either is missing the routes report billing off and the pages keep their waitlist.
 *
 * The Stripe client and the subscription store are passed in, so the unit tests run against a local mock of the
 * Stripe API and an in-memory store, with no key.
 */
import Stripe from "stripe";
import type { Env } from "../env";
import { Db, DbError, audit } from "./db";

export type Plan = "starter" | "pro";
export const PLANS: Record<Plan, { lookup_key: string; product_id: string; name: string; unit_amount: number }> = {
  starter: { lookup_key: "prmonster_starter_monthly", product_id: "prmonster_starter", name: "PRmonster Starter", unit_amount: 2500 },
  pro: { lookup_key: "prmonster_pro_monthly", product_id: "prmonster_pro", name: "PRmonster Pro", unit_amount: 10000 },
};
export const isPlan = (p: unknown): p is Plan => p === "starter" || p === "pro";
export const planForLookupKey = (k: string | null | undefined): Plan | null =>
  (Object.keys(PLANS) as Plan[]).find((p) => PLANS[p].lookup_key === k) ?? null;

/** Webhook events this Worker handles. Subscribe the Stripe endpoint to exactly these. */
export const WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
  "invoice.paid", "invoice.payment_failed",
] as const;

export const billingEnabled = (env: Pick<Env, "BILLING_ENABLED" | "STRIPE_SECRET_KEY">) => env.BILLING_ENABLED === "true" && !!env.STRIPE_SECRET_KEY;

/** Workers-compatible client: fetch for HTTP. `opts` points it at a mock in tests. */
export function stripeClient(key: string, opts: { host?: string; port?: number; protocol?: "http" | "https" } = {}) {
  return new Stripe(key, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 2, timeout: 20_000, appInfo: { name: "prmonster" }, ...opts });
}
const crypto = () => Stripe.createSubtleCryptoProvider();

export interface SubRow {
  user_id: string; stripe_customer_id: string | null; stripe_subscription_id: string | null; plan: Plan | null; status: string;
  current_period_end: string | null; cancel_at_period_end: boolean; updated_at?: string;
}
/** What billing needs from the database. DbStore is the Supabase one; tests use an in-memory one. */
export interface BillingStore {
  byUser(userId: string): Promise<SubRow | null>;
  byCustomer(customerId: string): Promise<SubRow | null>;
  upsert(row: Partial<SubRow> & { user_id: string }): Promise<void>;
  /** True when this event id is new (and is now recorded); false when it was already handled. */
  claimEvent(id: string, type: string): Promise<boolean>;
  finishEvent(id: string, ok: boolean): Promise<void>;
  /** Cancel (D10, Sam 2026-11-28): the user's kept scans/subjects go back to 'standard', purged at `purgeAfter`. */
  releaseRetention?(userId: string, purgeAfter: string): Promise<RetentionChange>;
  /** Resubscribe: everything the user owns is kept again as customer data (purge dates cleared). */
  restoreRetention?(userId: string): Promise<RetentionChange>;
  /** Payment for a scan: anchor its subject on that scan (DB anchor_subject) so the app shows it. Null when it cannot be anchored. */
  anchor?(scanId: string, userId: string): Promise<string | null>;
}
export interface RetentionChange { scans: number; subjects: number }
/** Customer data is kept this many days after a subscription ends (Sam, 2026-11-28), then the daily purge removes it. */
export const RETENTION_AFTER_CANCEL_DAYS = 90;
const inList = (ids: string[]) => `in.(${ids.map(encodeURIComponent).join(",")})`;

export class DbStore implements BillingStore {
  constructor(private db: Db) {}
  async byUser(id: string) { return (await this.db.select<SubRow>("subscriptions", `user_id=eq.${id}&select=*`))[0] ?? null; }
  async byCustomer(id: string) { return (await this.db.select<SubRow>("subscriptions", `stripe_customer_id=eq.${encodeURIComponent(id)}&select=*`))[0] ?? null; }
  async upsert(row: Partial<SubRow> & { user_id: string }) { await this.db.insert("subscriptions", { ...row, updated_at: new Date().toISOString() }, { upsertOn: "user_id" }); }
  async claimEvent(id: string, type: string) {
    try { await this.db.insert("billing_events", { id, type }); return true; }
    catch (e) { if (e instanceof DbError && e.code === "23505") return false; throw e; }
  }
  async finishEvent(id: string, ok: boolean) {
    // A failed event is released so Stripe's retry processes it again.
    if (ok) await this.db.update("billing_events", `id=eq.${encodeURIComponent(id)}`, { processed_at: new Date().toISOString() });
    else await this.db.delete("billing_events", `id=eq.${encodeURIComponent(id)}`);
  }
  async releaseRetention(userId: string, purgeAfter: string): Promise<RetentionChange> {
    const u = encodeURIComponent(userId);
    const scans = await this.db.select<{ id: string; subject_id: string | null }>("scans", `owner_user_id=eq.${u}&retention=in.(claimed,customer)&select=id,subject_id`);
    const owned = await this.db.select<{ id: string }>("subjects", `owner_user_id=eq.${u}&retention=neq.standard&select=id`);
    const scanIds = scans.map((x) => x.id);
    if (scanIds.length) {
      await this.db.update("scans", `id=${inList(scanIds)}`, { retention: "standard", purge_after: purgeAfter });
      await this.db.update("evidence_items", `scan_id=${inList(scanIds)}`, { purge_after: purgeAfter });
      await this.db.update("scan_files", `scan_id=${inList(scanIds)}`, { purge_after: purgeAfter });
    }
    // A subject stays kept while someone else's kept scan still points at it.
    const cands = [...new Set([...owned.map((x) => x.id), ...scans.map((x) => x.subject_id).filter((x): x is string => !!x)])];
    const subjects: string[] = [];
    for (const id of cands) {
      const other = await this.db.select("scans", `subject_id=eq.${encodeURIComponent(id)}&retention=neq.standard&select=id&limit=1`);
      if (!other.length) subjects.push(id);
    }
    if (subjects.length) {
      await this.db.update("subjects", `id=${inList(subjects)}`, { retention: "standard", purge_after: purgeAfter });
      await this.db.update("evidence_items", `subject_id=${inList(subjects)}`, { purge_after: purgeAfter });
    }
    if (scanIds.length || subjects.length) await audit(this.db, { actor: "system:billing", action: "retention.released", entity: "user", entity_id: userId, detail: { scans: scanIds.length, subjects: subjects.length, purge_after: purgeAfter } });
    return { scans: scanIds.length, subjects: subjects.length };
  }
  async anchor(scanId: string, userId: string): Promise<string | null> {
    try {
      // Already anchored on this scan: no second write.
      const [sc] = await this.db.select<{ subject_id: string | null }>("scans", `id=eq.${scanId}&owner_user_id=eq.${userId}&select=subject_id`);
      if (!sc?.subject_id) return null;
      const [sj] = await this.db.select<{ active_scan_id: string | null }>("subjects", `id=eq.${sc.subject_id}&select=active_scan_id`);
      if (sj?.active_scan_id === scanId) return sc.subject_id;
      const r = await this.db.rpc<{ subject_id: string }[] | { subject_id: string }>("anchor_subject", { p_scan: scanId, p_user: userId });
      const row = Array.isArray(r) ? r[0] : r; return row?.subject_id ?? null;
    } catch (e) { if (e instanceof DbError && /^PM4/.test(e.code ?? "")) return null; throw e; }
  }
  async restoreRetention(userId: string): Promise<RetentionChange> {
    // Same effect as the subscriptions_retain trigger (app.retain_user); kept here so a resubscribe never depends on it alone.
    const u = encodeURIComponent(userId);
    const scans = await this.db.select<{ id: string; subject_id: string | null }>("scans", `owner_user_id=eq.${u}&select=id,subject_id`);
    const scanIds = scans.map((x) => x.id);
    if (scanIds.length) {
      await this.db.update("scans", `id=${inList(scanIds)}`, { retention: "customer", purge_after: null });
      await this.db.update("evidence_items", `scan_id=${inList(scanIds)}&purge_after=not.is.null`, { purge_after: null });
      await this.db.update("scan_files", `scan_id=${inList(scanIds)}&purge_after=not.is.null`, { purge_after: null });
    }
    const owned = await this.db.select<{ id: string }>("subjects", `owner_user_id=eq.${u}&select=id`);
    const subjects = [...new Set([...owned.map((x) => x.id), ...scans.map((x) => x.subject_id).filter((x): x is string => !!x)])];
    if (subjects.length) {
      await this.db.update("subjects", `id=${inList(subjects)}`, { retention: "customer", purge_after: null });
      await this.db.update("evidence_items", `subject_id=${inList(subjects)}&purge_after=not.is.null`, { purge_after: null });
    }
    return { scans: scanIds.length, subjects: subjects.length };
  }
}

// ---------- prices (idempotent setup, run by the operator endpoint or tools/stripe-setup.ts)
export interface SetupReport {
  prices: Record<Plan, { id: string; created: boolean; amount_ok: boolean }>;
  /** updated: the existing default configuration was changed so customers can switch plans (2026-12-09). */
  portal: { id: string; created: boolean; updated: boolean };
}
/**
 * Plan switching in the Customer Portal (2026-12-09: a paying customer could not move Starter to Pro or back).
 * Only the price may change, between our two products; always_invoice bills an upgrade's difference at once and credits a
 * downgrade, so nobody gets Pro for free until the next invoice. The webhook (customer.subscription.updated) then stores
 * the plan from the new price's lookup_key, and every cap reads that row.
 */
export const PORTAL_PRORATION = "always_invoice" as const;
export function subscriptionUpdateFeature(prices: Record<Plan, { price: string; product: string }>) {
  return {
    enabled: true,
    default_allowed_updates: ["price"] as Stripe.BillingPortal.ConfigurationUpdateParams.Features.SubscriptionUpdate.DefaultAllowedUpdate[],
    proration_behavior: PORTAL_PRORATION,
    products: (Object.keys(PLANS) as Plan[]).map((p) => ({ product: prices[p].product, prices: [prices[p].price] })),
  };
}
/** True when a configuration already lets customers switch between exactly these prices the way we want. */
export function portalAllowsSwitch(cfg: Stripe.BillingPortal.Configuration, want: ReturnType<typeof subscriptionUpdateFeature>): boolean {
  const su = cfg.features?.subscription_update;
  if (!su?.enabled || su.proration_behavior !== want.proration_behavior) return false;
  if (!(su.default_allowed_updates ?? []).includes("price")) return false;
  const have = su.products; if (!have) return false; // not expanded or unset: update to be sure (the update is idempotent)
  const norm = (xs: { product: string; prices: string[] }[]) => xs.map((x) => `${x.product}:${[...x.prices].sort().join("+")}`).sort().join(",");
  return norm(have) === norm(want.products);
}
export async function ensurePrices(stripe: Stripe): Promise<SetupReport> {
  const keys = (Object.keys(PLANS) as Plan[]).map((p) => PLANS[p].lookup_key);
  const found = await stripe.prices.list({ lookup_keys: keys, active: true, limit: 10 });
  const out = {} as SetupReport["prices"];
  const ids = {} as Record<Plan, { price: string; product: string }>;
  for (const plan of Object.keys(PLANS) as Plan[]) {
    const P = PLANS[plan];
    const have = found.data.find((x) => x.lookup_key === P.lookup_key);
    if (have) {
      out[plan] = { id: have.id, created: false, amount_ok: have.unit_amount === P.unit_amount && have.currency === "usd" && have.recurring?.interval === "month" };
      ids[plan] = { price: have.id, product: typeof have.product === "string" ? have.product : have.product.id };
      continue;
    }
    let product: Stripe.Product;
    try { product = await stripe.products.retrieve(P.product_id); }
    catch (e) { if ((e as { statusCode?: number }).statusCode !== 404) throw e;
      product = await stripe.products.create({ id: P.product_id, name: P.name, metadata: { app: "prmonster", plan } }, { idempotencyKey: `pm-product-${P.product_id}` }); }
    const price = await stripe.prices.create({ product: product.id, currency: "usd", unit_amount: P.unit_amount, recurring: { interval: "month" }, lookup_key: P.lookup_key,
      nickname: `${P.name} monthly`, metadata: { app: "prmonster", plan } }, { idempotencyKey: `pm-price-${P.lookup_key}-${P.unit_amount}` });
    out[plan] = { id: price.id, created: true, amount_ok: true };
    ids[plan] = { price: price.id, product: product.id };
  }
  // The Customer Portal needs a configuration; create a default one if the account has none, and make sure the default
  // lets a customer switch between Starter and Pro (an older default made before 2026-12-09 had no subscription_update).
  const switching = subscriptionUpdateFeature(ids);
  const cfgs = await stripe.billingPortal.configurations.list({ is_default: true, limit: 1, expand: ["data.features.subscription_update.products"] });
  const cur = cfgs.data[0];
  let portal = { id: cur?.id ?? "", created: false, updated: false };
  if (!cur) {
    const c = await stripe.billingPortal.configurations.create({
      business_profile: { headline: "PRmonster billing" },
      features: {
        customer_update: { enabled: true, allowed_updates: ["email", "address", "tax_id"] },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end", cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "unused", "other"] } },
        subscription_update: switching,
      },
    }, { idempotencyKey: `pm-portal-config-v2-${ids.starter.price}-${ids.pro.price}` });
    portal = { id: c.id, created: true, updated: false };
  } else if (!portalAllowsSwitch(cur, switching)) {
    await stripe.billingPortal.configurations.update(cur.id, { features: { subscription_update: switching } });
    portal = { id: cur.id, created: false, updated: true };
  }
  return { prices: out, portal };
}

const priceCache = new Map<Plan, { id: string; at: number }>();
export async function priceFor(stripe: Stripe, plan: Plan): Promise<string | null> {
  const c = priceCache.get(plan); if (c && Date.now() - c.at < 10 * 60_000) return c.id;
  const r = await stripe.prices.list({ lookup_keys: [PLANS[plan].lookup_key], active: true, limit: 1 });
  const id = r.data[0]?.id ?? null; if (id) priceCache.set(plan, { id, at: Date.now() });
  return id;
}
export const _clearPriceCache = () => priceCache.clear();

// ---------- customers + checkout + portal
export async function ensureCustomer(stripe: Stripe, store: BillingStore, user: { id: string; email: string }): Promise<string> {
  const row = await store.byUser(user.id);
  if (row?.stripe_customer_id) return row.stripe_customer_id;
  // Reuse a customer made for this user earlier (e.g. the row write failed), matched on metadata, not on email alone.
  const list = await stripe.customers.list({ email: user.email, limit: 10 });
  const mine = list.data.find((x) => !("deleted" in x && x.deleted) && x.metadata?.user_id === user.id);
  const id = mine?.id ?? (await stripe.customers.create({ email: user.email, metadata: { user_id: user.id, app: "prmonster" } }, { idempotencyKey: `pm-customer-${user.id}` })).id;
  await store.upsert({ user_id: user.id, stripe_customer_id: id, ...(row ? {} : { status: "none", cancel_at_period_end: false }) });
  return id;
}

export const LIVE = new Set(["active", "trialing", "past_due"]);
export interface CheckoutArgs { user: { id: string; email: string }; plan: Plan; origin: string; returnPath: string; scanId?: string | null }
/**
 * Where Stripe sends the payer back (Stripe's documented {CHECKOUT_SESSION_ID} template, filled in by Stripe):
 * success lands in the app's handoff page, which signs them in if needed, waits for the subscription and opens the app;
 * cancel goes back to the page they paid from (their brief) unchanged.
 */
export const SUCCESS_PATH = "/app/paid?session_id={CHECKOUT_SESSION_ID}";
export const successUrl = (origin: string) => origin + SUCCESS_PATH;
export const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;
export type CheckoutResult = { ok: true; url: string } | { ok: false; error: "price_missing" | "already_subscribed" };
export async function createCheckout(stripe: Stripe, store: BillingStore, a: CheckoutArgs): Promise<CheckoutResult> {
  const row = await store.byUser(a.user.id);
  if (row && row.stripe_subscription_id && LIVE.has(row.status)) return { ok: false, error: "already_subscribed" };
  const price = await priceFor(stripe, a.plan); if (!price) return { ok: false, error: "price_missing" };
  const customer = await ensureCustomer(stripe, store, a.user);
  const back = a.origin + a.returnPath;
  const s = await stripe.checkout.sessions.create({
    mode: "subscription", customer, client_reference_id: a.user.id,
    line_items: [{ price, quantity: 1 }], allow_promotion_codes: true,
    subscription_data: { metadata: { user_id: a.user.id, plan: a.plan } },
    metadata: { user_id: a.user.id, plan: a.plan, ...(a.scanId ? { scan_id: a.scanId } : {}) },
    success_url: successUrl(a.origin),
    cancel_url: back,
  });
  return s.url ? { ok: true, url: s.url } : { ok: false, error: "price_missing" };
}
export async function createPortal(stripe: Stripe, store: BillingStore, userId: string, returnUrl: string): Promise<string | null> {
  const row = await store.byUser(userId); if (!row?.stripe_customer_id) return null;
  const s = await stripe.billingPortal.sessions.create({ customer: row.stripe_customer_id, return_url: returnUrl });
  return s.url;
}

/**
 * Switch plan (2026-12-09). No live subscription: the usual Checkout. A live one on the other plan: a Customer Portal
 * session that opens straight on Stripe's "confirm this update" page for the one item, moving it to the target price;
 * Stripe shows the prorated amount, the customer confirms there, and after_completion brings them back to returnPath.
 * The plan in our row changes only when the webhook (customer.subscription.updated) reads the new price.
 */
export type ChangePlanResult =
  | { ok: true; url: string; via: "checkout" | "portal" }
  | { ok: false; error: "price_missing" | "same_plan" | "not_switchable" | "already_subscribed" };
export async function changePlan(stripe: Stripe, store: BillingStore, a: CheckoutArgs & { doneUrl?: string }): Promise<ChangePlanResult> {
  const row = await store.byUser(a.user.id);
  if (!(row?.stripe_subscription_id && LIVE.has(row.status))) {
    const r = await createCheckout(stripe, store, a);
    return r.ok ? { ok: true, url: r.url, via: "checkout" } : r;
  }
  // Read the subscription fresh: the row may lag a webhook.
  const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
  if (!LIVE.has(sub.status)) {
    // The row lagged (its webhook not handled yet): store Stripe's state, then a fresh Checkout.
    await syncSubscription(stripe, store, sub.id, { userId: a.user.id, snapshot: sub });
    const r = await createCheckout(stripe, store, a); return r.ok ? { ok: true, url: r.url, via: "checkout" } : r;
  }
  const items = sub.items?.data ?? [];
  if (items.length !== 1) return { ok: false, error: "not_switchable" }; // the portal flow updates exactly one item
  const item = items[0];
  const current = planForLookupKey(item.price?.lookup_key) ?? (isPlan(sub.metadata?.plan) ? sub.metadata.plan : null);
  if (current === a.plan) return { ok: false, error: "same_plan" };
  const price = await priceFor(stripe, a.plan); if (!price) return { ok: false, error: "price_missing" };
  const customer = idOf(sub.customer) ?? row.stripe_customer_id; if (!customer) return { ok: false, error: "not_switchable" };
  const back = a.origin + a.returnPath;
  const s = await stripe.billingPortal.sessions.create({
    customer, return_url: back,
    flow_data: {
      type: "subscription_update_confirm",
      subscription_update_confirm: { subscription: sub.id, items: [{ id: item.id, price, quantity: 1 }] },
      after_completion: { type: "redirect", redirect: { return_url: a.doneUrl ?? back } },
    },
  });
  return { ok: true, url: s.url, via: "portal" };
}
/** What the plan area offers next: the other plan, with its name and price from PLANS (never typed into copy). */
export function planOffer(plan: Plan | null) {
  if (!plan) return null;
  const to: Plan = plan === "starter" ? "pro" : "starter";
  return { plan: to, name: PLANS[to].name.replace(/^PRmonster\s+/, ""), usd_month: PLANS[to].unit_amount / 100, direction: to === "pro" ? "upgrade" as const : "downgrade" as const };
}

// ---------- webhook
export async function verifyEvent(stripe: Stripe, body: string, sig: string, secret: string): Promise<Stripe.Event> {
  return stripe.webhooks.constructEventAsync(body, sig, secret, undefined, crypto());
}
const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : x?.id ?? null);

/**
 * Subscription state in our row's shape. Period end lives on the item in current API versions.
 * Scheduled cancellation (2026-12-04): the Customer Portal on newer API versions cancels "at period end" by setting
 * `cancel_at` (a timestamp) and leaving `cancel_at_period_end` false (seen on a test subscription cancelled in the
 * portal). Either one on a live subscription counts as scheduled: cancel_at_period_end is stored true and
 * current_period_end holds the day access ends (cancel_at when it comes before the period end). No new column.
 */
export function rowFromSubscription(sub: Stripe.Subscription): Omit<SubRow, "user_id"> {
  const item = sub.items?.data?.[0];
  const end = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end ?? null;
  const cancelAt = typeof sub.cancel_at === "number" && sub.cancel_at > 0 ? sub.cancel_at : null;
  const scheduled = LIVE.has(sub.status) && (!!sub.cancel_at_period_end || cancelAt !== null);
  const until = scheduled && cancelAt !== null && (end === null || cancelAt < end) ? cancelAt : end;
  return {
    stripe_customer_id: idOf(sub.customer), stripe_subscription_id: sub.id,
    plan: planForLookupKey(item?.price?.lookup_key) ?? (isPlan(sub.metadata?.plan) ? sub.metadata.plan : null),
    status: sub.status, current_period_end: until ? new Date(until * 1000).toISOString() : null, cancel_at_period_end: scheduled,
  };
}

async function syncSubscription(stripe: Stripe, store: BillingStore, subId: string, hint: { userId?: string | null; snapshot?: Stripe.Subscription } = {}) {
  // Read the current state instead of trusting event order; a deleted subscription keeps its final snapshot.
  const sub = hint.snapshot ?? await stripe.subscriptions.retrieve(subId);
  const row = rowFromSubscription(sub);
  let userId: string | null = hint.userId ?? sub.metadata?.user_id ?? null;
  if (!userId && row.stripe_customer_id) userId = (await store.byCustomer(row.stripe_customer_id))?.user_id ?? null;
  if (!userId) return { skipped: "unknown_user" as const };
  const cur = await store.byUser(userId);
  // A user with a newer live subscription is not overwritten by an older one ending.
  if (cur?.stripe_subscription_id && cur.stripe_subscription_id !== sub.id && LIVE.has(cur.status) && !LIVE.has(row.status)) return { skipped: "older_subscription" as const };
  await store.upsert({ user_id: userId, ...row });
  let retention: RetentionChange | undefined;
  // Back to paying after a cancel (or first payment): keep everything again.
  if (LIVE.has(row.status) && !(cur && cur.stripe_subscription_id === sub.id && LIVE.has(cur.status)) && store.restoreRetention)
    retention = await store.restoreRetention(userId);
  return { user_id: userId, status: row.status, plan: row.plan, ...(retention ? { retention } : {}) };
}

/**
 * Stripe's fulfillment pattern: one idempotent function called from BOTH the webhook (checkout.session.completed) and the
 * success page, so the payer never waits on webhook delivery. Reads the session fresh from Stripe, syncs the subscription
 * row (same code as the webhook) and anchors the paid scan's subject so the app opens on it.
 */
export type CheckoutState = "open" | "expired" | "complete" | "not_found" | "not_subscription";
export interface Fulfilled { state: CheckoutState; user_id: string | null; scan_id: string | null; subject_id: string | null; email: string | null; synced?: boolean }
export async function fulfillCheckout(stripe: Stripe, store: BillingStore, sessionId: string, opts: { session?: Stripe.Checkout.Session } = {}): Promise<Fulfilled> {
  let s = opts.session;
  if (!s) {
    try { s = await stripe.checkout.sessions.retrieve(sessionId); }
    catch (e) { if ((e as { statusCode?: number }).statusCode === 404) return { state: "not_found", user_id: null, scan_id: null, subject_id: null, email: null }; throw e; }
  }
  const userId = s.client_reference_id ?? s.metadata?.user_id ?? null;
  const scanId = s.metadata?.scan_id && /^[0-9a-f-]{36}$/.test(s.metadata.scan_id) ? s.metadata.scan_id : null;
  const email = s.customer_details?.email ?? (typeof s.customer_email === "string" ? s.customer_email : null);
  const base = { user_id: userId, scan_id: scanId, subject_id: null as string | null, email };
  if (s.mode !== "subscription") return { ...base, state: "not_subscription" };
  if (s.status === "open") return { ...base, state: "open" };
  if (s.status === "expired") return { ...base, state: "expired" };
  const sid = idOf(s.subscription as string | Stripe.Subscription | null);
  let synced = false;
  if (sid && userId) {
    const cur = await store.byUser(userId);
    // Already in step (the webhook got here first): no second Stripe read.
    if (!(cur?.stripe_subscription_id === sid && LIVE.has(cur.status))) { await syncSubscription(stripe, store, sid, { userId }); synced = true; }
  }
  const subject = scanId && userId && store.anchor ? await store.anchor(scanId, userId) : null;
  return { ...base, subject_id: subject, state: "complete", synced };
}

export type HandleResult = { duplicate: true } | { duplicate: false; handled: boolean; detail?: unknown };
export async function handleEvent(stripe: Stripe, store: BillingStore, ev: Stripe.Event): Promise<HandleResult> {
  if (!(WEBHOOK_EVENTS as readonly string[]).includes(ev.type)) return { duplicate: false, handled: false };
  if (!(await store.claimEvent(ev.id, ev.type))) return { duplicate: true };
  try {
    let detail: unknown = null;
    switch (ev.type) {
      case "checkout.session.completed": {
        const s = ev.data.object as Stripe.Checkout.Session;
        if (s.mode !== "subscription") break;
        const sid = idOf(s.subscription as string | Stripe.Subscription | null); if (!sid) break;
        const userId = s.client_reference_id ?? s.metadata?.user_id ?? null;
        detail = await syncSubscription(stripe, store, sid, { userId });
        // Same anchor as the success page (fulfillCheckout); whichever arrives first does it, the second is a no-op.
        const scanId = s.metadata?.scan_id && /^[0-9a-f-]{36}$/.test(s.metadata.scan_id) ? s.metadata.scan_id : null;
        if (scanId && userId && store.anchor) detail = { ...(detail as object), subject_id: await store.anchor(scanId, userId) };
        break;
      }
      case "customer.subscription.created": case "customer.subscription.updated": {
        detail = await syncSubscription(stripe, store, (ev.data.object as Stripe.Subscription).id);
        break;
      }
      case "customer.subscription.deleted": {
        const sub = ev.data.object as Stripe.Subscription;
        const d = await syncSubscription(stripe, store, sub.id, { snapshot: sub });
        detail = d;
        // Subscription over and no other live one: kept data is purged after RETENTION_AFTER_CANCEL_DAYS.
        if ("user_id" in d && !LIVE.has(d.status) && store.releaseRetention) {
          const now2 = await store.byUser(d.user_id);
          if (!(now2 && LIVE.has(now2.status) && now2.stripe_subscription_id !== sub.id)) {
            const purgeAfter = new Date(Date.now() + RETENTION_AFTER_CANCEL_DAYS * 86_400_000).toISOString();
            detail = { ...d, retention_released: await store.releaseRetention(d.user_id, purgeAfter), purge_after: purgeAfter };
          }
        }
        break;
      }
      case "invoice.paid": case "invoice.payment_failed": {
        const inv = ev.data.object as Stripe.Invoice;
        const sid = idOf(inv.parent?.subscription_details?.subscription as string | Stripe.Subscription | null | undefined)
          ?? idOf((inv as unknown as { subscription?: string | null }).subscription);
        if (sid) detail = await syncSubscription(stripe, store, sid);
        break;
      }
    }
    await store.finishEvent(ev.id, true);
    return { duplicate: false, handled: true, detail };
  } catch (e) {
    await store.finishEvent(ev.id, false).catch(() => {});
    throw e;
  }
}

/** What the pages show: the plan and whether it is running. */
export function publicState(row: SubRow | null) {
  const live = !!row?.stripe_subscription_id && LIVE.has(row.status);
  return { plan: live ? row!.plan : null, status: row?.stripe_subscription_id ? row.status : "none", active: live && row!.status !== "past_due",
    current_period_end: row?.current_period_end ?? null, cancel_at_period_end: !!row?.cancel_at_period_end, can_manage: !!row?.stripe_customer_id };
}
