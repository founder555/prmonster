/**
 * Billing (Stripe): the real `stripe` SDK (fetch HTTP client, SubtleCrypto webhook verification) against a local mock of
 * the Stripe API with fixture objects, and an in-memory subscription store. No key, no network.
 * Checks: prices found or created by lookup_key (idempotent, no duplicates on a second run), default portal config;
 * checkout creates the customer once and reuses it, sends the plan's price, promotion codes, metadata and the
 * brief return urls; an existing live subscription gets 409-style already_subscribed; portal session; webhook signature
 * verification (good, tampered, wrong secret); every handled event type syncs the row; a replayed event id is a no-op;
 * a failure releases the event so Stripe's retry reprocesses it; the routes are off when BILLING_ENABLED is not "true".
 */
import assert from "node:assert/strict";
import http from "node:http";
import Stripe from "stripe";
import { billing } from "../src/routes/billing.ts";
import { _clearPriceCache, changePlan, createCheckout, createPortal, ensurePrices, handleEvent, planOffer, PLANS, publicState, rowFromSubscription, stripeClient, verifyEvent, type BillingStore, type SubRow } from "../src/lib/billing.ts";
import { capsOf, PLAN_CAPS } from "../src/lib/plan-caps.ts";

const idOfCust = (s: any) => (typeof s.customer === "string" ? s.customer : s.customer?.id);
// ---------- mock Stripe API (form-encoded requests, JSON responses)
type Obj = Record<string, any>;
const S = { products: new Map<string, Obj>(), prices: [] as Obj[], customers: [] as Obj[], sessions: [] as Obj[], portals: [] as Obj[], portalCfgs: [] as Obj[], subs: new Map<string, Obj>(), cfgUpdates: [] as Obj[], calls: [] as string[], failSubRetrieve: false };
let seq = 0; const nid = (p: string) => `${p}_${++seq}`;
function parseForm(b: string): Obj {
  const out: Obj = {};
  for (const [k, v] of new URLSearchParams(b)) {
    const path = k.replace(/\]/g, "").split("["); let o = out;
    path.forEach((p, i) => { const last = i === path.length - 1; const key = /^\d+$/.test(p) ? Number(p) : p;
      if (last) o[key] = v; else { if (o[key] == null) o[key] = /^\d+$/.test(path[i + 1]) ? [] : {}; o = o[key]; } });
  }
  return out;
}
const list = (data: Obj[]) => ({ object: "list", data, has_more: false, url: "/v1/x" });
const err = (res: http.ServerResponse, code: number, msg: string) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify({ error: { type: "invalid_request_error", message: msg, code: code === 404 ? "resource_missing" : undefined } })); };
const server = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
  const u = new URL(req.url!, "http://x"); const p = u.pathname; const body = parseForm(b); const q = parseForm(u.search.slice(1));
  S.calls.push(`${req.method} ${p}`);
  const ok = (o: Obj) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (req.method === "GET" && p === "/v1/prices") { const keys: string[] = Object.values(q.lookup_keys ?? {}); return ok(list(S.prices.filter((x) => keys.includes(x.lookup_key) && x.active))); }
  if (req.method === "POST" && p === "/v1/prices") { const x = { id: nid("price"), object: "price", active: true, currency: body.currency, unit_amount: Number(body.unit_amount), lookup_key: body.lookup_key, product: body.product, recurring: { interval: body.recurring.interval } }; S.prices.push(x); return ok(x); }
  let m = /^\/v1\/products\/(.+)$/.exec(p);
  if (req.method === "GET" && m) { const x = S.products.get(m[1]); return x ? ok(x) : err(res, 404, "No such product"); }
  if (req.method === "POST" && p === "/v1/products") { const x = { id: body.id ?? nid("prod"), object: "product", name: body.name }; S.products.set(x.id, x); return ok(x); }
  if (req.method === "GET" && p === "/v1/billing_portal/configurations") return ok(list(S.portalCfgs));
  m = /^\/v1\/billing_portal\/configurations\/(.+)$/.exec(p);
  if (req.method === "POST" && m) { const x = S.portalCfgs.find((c) => c.id === m![1]); if (!x) return err(res, 404, "No such configuration"); S.cfgUpdates.push(body); x.features = { ...x.features, ...body.features }; return ok(x); }
  if (req.method === "POST" && p === "/v1/billing_portal/configurations") { const x = { id: nid("bpc"), object: "billing_portal.configuration", is_default: true, features: body.features }; S.portalCfgs.push(x); return ok(x); }
  if (req.method === "GET" && p === "/v1/customers") return ok(list(S.customers.filter((c) => c.email === q.email)));
  if (req.method === "POST" && p === "/v1/customers") { const x = { id: nid("cus"), object: "customer", email: body.email, metadata: body.metadata ?? {} }; S.customers.push(x); return ok(x); }
  if (req.method === "POST" && p === "/v1/checkout/sessions") { const x = { id: nid("cs"), object: "checkout.session", url: `https://checkout.stripe.com/c/pay/${seq}`, ...body }; S.sessions.push(x); return ok(x); }
  if (req.method === "POST" && p === "/v1/billing_portal/sessions") { const x = { id: nid("bps"), object: "billing_portal.session", url: "https://billing.stripe.com/p/session/x", ...body }; S.portals.push(x); return ok(x); }
  m = /^\/v1\/subscriptions\/(.+)$/.exec(p);
  if (req.method === "GET" && m) { if (S.failSubRetrieve) return err(res, 500, "boom"); const x = S.subs.get(m[1]); return x ? ok(x) : err(res, 404, "No such subscription"); }
  err(res, 404, `unmocked ${req.method} ${p}`);
}); });
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const port = (server.address() as any).port;
const stripe = stripeClient("sk_test_mock", { host: "127.0.0.1", port, protocol: "http" });

// ---------- in-memory store
class MemStore implements BillingStore {
  rows = new Map<string, SubRow>(); events = new Map<string, { type: string; done: boolean }>();
  async byUser(id: string) { return this.rows.get(id) ?? null; }
  async byCustomer(id: string) { return [...this.rows.values()].find((r) => r.stripe_customer_id === id) ?? null; }
  async upsert(row: Partial<SubRow> & { user_id: string }) { const cur = this.rows.get(row.user_id) ?? { user_id: row.user_id, stripe_customer_id: null, stripe_subscription_id: null, plan: null, status: "none", current_period_end: null, cancel_at_period_end: false }; this.rows.set(row.user_id, { ...cur, ...row }); }
  async claimEvent(id: string, type: string) { if (this.events.has(id)) return false; this.events.set(id, { type, done: false }); return true; }
  async finishEvent(id: string, ok: boolean) { if (ok) this.events.get(id)!.done = true; else this.events.delete(id); }
}
const store = new MemStore();
const user = { id: "aaaaaaaa-1111-2222-3333-444444444444", email: "sam@example.com" };

// ---------- prices + portal config, idempotent
let rep = await ensurePrices(stripe);
assert.equal(rep.prices.starter.created, true); assert.equal(rep.prices.pro.created, true); assert.equal(rep.portal.created, true);
assert.deepEqual(S.prices.map((x) => [x.lookup_key, x.unit_amount, x.currency, x.recurring.interval]).sort(), [["prmonster_pro_monthly", 10000, "usd", "month"], ["prmonster_starter_monthly", 2500, "usd", "month"]]);
assert.equal(S.portalCfgs[0].features.subscription_cancel.enabled, "true");
// plan switching is on in a new default configuration: price only, both products with their lookup_key price, always_invoice
{
  const su = S.portalCfgs[0].features.subscription_update;
  assert.equal(su.enabled, "true"); assert.deepEqual(su.default_allowed_updates, ["price"]); assert.equal(su.proration_behavior, "always_invoice");
  const want = S.prices.map((x) => `${x.product}:${x.id}`).sort();
  assert.deepEqual(su.products.map((x: Obj) => `${x.product}:${x.prices.join("+")}`).sort(), want);
}
rep = await ensurePrices(stripe);
assert.equal(rep.prices.starter.created || rep.prices.pro.created || rep.portal.created || rep.portal.updated, false);
assert.equal(S.cfgUpdates.length, 0, "a configuration that already switches plans is left alone");
// an older default configuration (made before 2026-12-09, no subscription_update) is updated once, then left alone
{
  const saved = S.portalCfgs.splice(0);
  S.portalCfgs.push({ id: "bpc_old", object: "billing_portal.configuration", is_default: true, features: { subscription_cancel: { enabled: true }, subscription_update: { enabled: false, default_allowed_updates: [], proration_behavior: "none", products: [] } } });
  const r1 = await ensurePrices(stripe);
  assert.deepEqual(r1.portal, { id: "bpc_old", created: false, updated: true });
  assert.equal(S.cfgUpdates.length, 1);
  const su = S.cfgUpdates[0].features.subscription_update;
  assert.deepEqual([su.enabled, su.default_allowed_updates, su.proration_behavior], ["true", ["price"], "always_invoice"]);
  assert.equal(su.products.length, 2);
  assert.equal(S.cfgUpdates[0].features.subscription_cancel, undefined, "only subscription_update is sent");
  const r2 = await ensurePrices(stripe);
  assert.deepEqual(r2.portal, { id: "bpc_old", created: false, updated: false }); assert.equal(S.cfgUpdates.length, 1);
  S.portalCfgs.splice(0, S.portalCfgs.length, ...saved);
}
assert.equal(rep.prices.starter.amount_ok && rep.prices.pro.amount_ok, true);
assert.equal(S.prices.length, 2); assert.equal(S.products.size, 2); assert.equal(S.portalCfgs.length, 1);
const starterPrice = S.prices.find((x) => x.lookup_key === "prmonster_starter_monthly")!.id;
const proPrice = S.prices.find((x) => x.lookup_key === "prmonster_pro_monthly")!.id;

// ---------- checkout: customer once, reused; plan price; promo codes; metadata; return urls
_clearPriceCache();
let r = await createCheckout(stripe, store, { user, plan: "pro", origin: "https://prmonster.stauniverse.tech", returnPath: "/brief/9f0e" });
assert.equal(r.ok, true); assert.match((r as any).url, /^https:\/\/checkout\.stripe\.com\//);
let cs = S.sessions.at(-1)!;
assert.equal(cs.mode, "subscription"); assert.equal(cs.line_items[0].price, proPrice); assert.equal(cs.line_items[0].quantity, "1");
assert.equal(cs.allow_promotion_codes, "true"); assert.equal(cs.client_reference_id, user.id);
assert.equal(cs.subscription_data.metadata.user_id, user.id); assert.equal(cs.subscription_data.metadata.plan, "pro");
// success lands in the app handoff with Stripe's {CHECKOUT_SESSION_ID} template (filled by Stripe); cancel goes back to the brief
assert.equal(cs.success_url, "https://prmonster.stauniverse.tech/app/paid?session_id={CHECKOUT_SESSION_ID}"); assert.equal(cs.cancel_url, "https://prmonster.stauniverse.tech/brief/9f0e");
assert.equal(cs.automatic_tax, undefined);
assert.equal(S.customers.length, 1); assert.equal(S.customers[0].metadata.user_id, user.id);
const cus = S.customers[0].id; assert.equal(cs.customer, cus); assert.equal(store.rows.get(user.id)!.stripe_customer_id, cus);
r = await createCheckout(stripe, store, { user, plan: "starter", origin: "https://x.test", returnPath: "/account" });
assert.equal(S.customers.length, 1, "customer reused"); assert.equal(S.sessions.at(-1)!.line_items[0].price, starterPrice);
assert.equal(S.sessions.at(-1)!.success_url, "https://x.test/app/paid?session_id={CHECKOUT_SESSION_ID}"); assert.equal(S.sessions.at(-1)!.cancel_url, "https://x.test/account");
// a lost row still finds the customer by metadata (no duplicate customer)
const store2 = new MemStore();
await createCheckout(stripe, store2, { user, plan: "starter", origin: "https://x.test", returnPath: "/account" });
assert.equal(S.customers.length, 1); assert.equal(store2.rows.get(user.id)!.stripe_customer_id, cus);

// ---------- portal
assert.equal(await createPortal(stripe, store, user.id, "https://x.test/account"), "https://billing.stripe.com/p/session/x");
assert.equal(S.portals.at(-1)!.customer, cus); assert.equal(S.portals.at(-1)!.return_url, "https://x.test/account");
assert.equal(await createPortal(stripe, store, "bbbbbbbb-0000-0000-0000-000000000000", "https://x.test/account"), null);

// ---------- webhook verification (SubtleCrypto)
const secret = "whsec_test_secret";
const sign = async (ev: Obj) => { const payload = JSON.stringify(ev); return { payload, header: await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret }) }; };
const now = Math.floor(Date.now() / 1000), end = now + 30 * 86400;
const sub = (id: string, status: string, price: Obj, extra: Obj = {}) => ({ id, object: "subscription", customer: cus, status, cancel_at_period_end: false, metadata: { user_id: user.id, plan: "pro" },
  items: { object: "list", data: [{ id: "si_1", object: "subscription_item", current_period_end: end, price: { id: price.id, object: "price", lookup_key: price.lookup_key } }] }, ...extra });
const proP = S.prices.find((x) => x.id === proPrice)!;
S.subs.set("sub_1", sub("sub_1", "active", proP));
const evt = (id: string, type: string, object: Obj) => ({ id, object: "event", type, api_version: Stripe.API_VERSION, created: now, data: { object }, livemode: false, pending_webhooks: 1, request: null });

let s1 = await sign(evt("evt_1", "checkout.session.completed", { id: "cs_x", object: "checkout.session", mode: "subscription", subscription: "sub_1", customer: cus, client_reference_id: user.id, metadata: {} }));
const ev1 = await verifyEvent(stripe, s1.payload, s1.header, secret);
assert.equal(ev1.type, "checkout.session.completed");
await assert.rejects(verifyEvent(stripe, s1.payload.replace("sub_1", "sub_9"), s1.header, secret));
await assert.rejects(verifyEvent(stripe, s1.payload, s1.header, "whsec_other"));

// ---------- events sync the row
let h = await handleEvent(stripe, store, ev1);
assert.equal(h.duplicate, false);
let row = store.rows.get(user.id)!;
assert.deepEqual([row.plan, row.status, row.stripe_subscription_id, row.cancel_at_period_end], ["pro", "active", "sub_1", false]);
assert.equal(row.current_period_end, new Date(end * 1000).toISOString());
assert.deepEqual(publicState(row), { plan: "pro", status: "active", active: true, current_period_end: row.current_period_end, cancel_at_period_end: false, can_manage: true });
// replay: no-op
S.subs.set("sub_1", sub("sub_1", "canceled", proP));
assert.deepEqual(await handleEvent(stripe, store, ev1), { duplicate: true });
assert.equal(store.rows.get(user.id)!.status, "active");
// already subscribed: checkout refuses
S.subs.set("sub_1", sub("sub_1", "active", proP));
assert.deepEqual(await createCheckout(stripe, store, { user, plan: "starter", origin: "https://x.test", returnPath: "/account" }), { ok: false, error: "already_subscribed" });
// updated: cancel at period end (state read fresh from Stripe, not from the event body)
S.subs.set("sub_1", sub("sub_1", "active", proP, { cancel_at_period_end: true }));
await handleEvent(stripe, store, evt("evt_2", "customer.subscription.updated", sub("sub_1", "active", proP)) as any);
assert.equal(store.rows.get(user.id)!.cancel_at_period_end, true);
// invoice.payment_failed -> past_due (subscription id from invoice.parent)
S.subs.set("sub_1", sub("sub_1", "past_due", proP));
await handleEvent(stripe, store, evt("evt_3", "invoice.payment_failed", { id: "in_1", object: "invoice", customer: cus, parent: { type: "subscription_details", subscription_details: { subscription: "sub_1", metadata: {} } } }) as any);
assert.equal(store.rows.get(user.id)!.status, "past_due"); assert.equal(publicState(store.rows.get(user.id)!).active, false);
// invoice.paid -> active again
S.subs.set("sub_1", sub("sub_1", "active", proP));
await handleEvent(stripe, store, evt("evt_4", "invoice.paid", { id: "in_2", object: "invoice", customer: cus, parent: { type: "subscription_details", subscription_details: { subscription: "sub_1", metadata: {} } } }) as any);
assert.equal(store.rows.get(user.id)!.status, "active");
// created, with no user metadata: the user is found by customer id
const starterP = S.prices.find((x) => x.id === starterPrice)!;
S.subs.set("sub_1", sub("sub_1", "active", starterP, { metadata: {} }));
await handleEvent(stripe, store, evt("evt_5", "customer.subscription.created", sub("sub_1", "active", starterP, { metadata: {} })) as any);
assert.equal(store.rows.get(user.id)!.plan, "starter");
// deleted: final snapshot from the event
await handleEvent(stripe, store, evt("evt_6", "customer.subscription.deleted", sub("sub_1", "canceled", starterP)) as any);
row = store.rows.get(user.id)!; assert.equal(row.status, "canceled");
assert.deepEqual([publicState(row).plan, publicState(row).active, publicState(row).can_manage], [null, false, true]);
// unhandled type is ignored without recording
assert.deepEqual(await handleEvent(stripe, store, evt("evt_7", "charge.succeeded", { id: "ch_1" }) as any), { duplicate: false, handled: false });
assert.equal(store.events.has("evt_7"), false);
// failure releases the event id so the retry runs it
S.failSubRetrieve = true;
const evF = evt("evt_8", "customer.subscription.updated", sub("sub_1", "active", starterP)) as any;
await assert.rejects(handleEvent(stripe, store, evF));
assert.equal(store.events.has("evt_8"), false);
S.failSubRetrieve = false; S.subs.set("sub_1", sub("sub_1", "active", starterP));
assert.equal((await handleEvent(stripe, store, evF) as any).handled, true);
// older subscription ending does not overwrite a newer live one
S.subs.set("sub_2", sub("sub_2", "active", proP)); await handleEvent(stripe, store, evt("evt_9", "customer.subscription.created", sub("sub_2", "active", proP)) as any);
await handleEvent(stripe, store, evt("evt_10", "customer.subscription.deleted", sub("sub_1", "canceled", starterP)) as any);
assert.deepEqual([store.rows.get(user.id)!.stripe_subscription_id, store.rows.get(user.id)!.status], ["sub_2", "active"]);
// legacy shape: period end on the subscription
assert.equal(rowFromSubscription({ id: "s", customer: "c", status: "active", cancel_at_period_end: false, current_period_end: end, items: { data: [] }, metadata: { plan: "starter" } } as any).current_period_end, new Date(end * 1000).toISOString());
// scheduled cancellation from the Customer Portal on newer API versions: cancel_at set, cancel_at_period_end false
{
  const pe = end; const ca = end; // portal "at period end" = cancel_at on the period end
  const portalSub = { ...sub("sub_c", "active", starterP), cancel_at: ca, cancel_at_period_end: false } as any;
  portalSub.items.data[0].current_period_end = pe;
  const r = rowFromSubscription(portalSub);
  assert.equal(r.cancel_at_period_end, true, "cancel_at counts as scheduled");
  assert.equal(r.current_period_end, new Date(ca * 1000).toISOString());
  // cancel_at before the period end: the row holds the day access ends
  const early = { ...portalSub, cancel_at: pe - 86_400 } as any;
  assert.equal(rowFromSubscription(early).current_period_end, new Date((pe - 86_400) * 1000).toISOString());
  // the classic flag still works; no cancel at all stays false; an ended subscription is not "scheduled"
  assert.equal(rowFromSubscription({ ...portalSub, cancel_at: null, cancel_at_period_end: true } as any).cancel_at_period_end, true);
  assert.equal(rowFromSubscription({ ...portalSub, cancel_at: null, cancel_at_period_end: false } as any).cancel_at_period_end, false);
  assert.equal(rowFromSubscription({ ...portalSub, status: "canceled" } as any).cancel_at_period_end, false);
  // through the webhook (customer.subscription.updated re-reads the subscription from Stripe)
  const u2 = { id: "u_cancel", email: "c@example.com" };
  await store.upsert({ user_id: u2.id, stripe_customer_id: idOfCust(portalSub), status: "active", cancel_at_period_end: false } as any);
  S.subs.set("sub_c", { ...portalSub, metadata: { ...portalSub.metadata, user_id: u2.id } });
  await handleEvent(stripe, store, evt("evt_cancel_at", "customer.subscription.updated", S.subs.get("sub_c")) as any);
  const cr = store.rows.get(u2.id)!;
  assert.deepEqual([cr.cancel_at_period_end, cr.current_period_end, cr.status], [true, new Date(ca * 1000).toISOString(), "active"]);
  const ps = publicState(cr); assert.deepEqual([ps.active, ps.cancel_at_period_end], [true, true]);
}

// ---------- switch plan (2026-12-09): Starter <-> Pro through the portal's confirm flow; no live plan -> Checkout
{
  const u3 = { id: "cccccccc-3333-3333-3333-333333333333", email: "switch@example.com" };
  const st3 = new MemStore();
  _clearPriceCache();
  // no subscription yet: plain Checkout
  let c3 = await changePlan(stripe, st3, { user: u3, plan: "pro", origin: "https://x.test", returnPath: "/account", doneUrl: "https://x.test/account?changed=pro" });
  assert.equal(c3.ok && c3.via, "checkout"); assert.equal(S.sessions.at(-1)!.line_items[0].price, proPrice);
  const cus3 = st3.rows.get(u3.id)!.stripe_customer_id!;
  const sw = (price: Obj, items?: Obj[]) => ({ id: "sub_sw", object: "subscription", customer: cus3, status: "active", cancel_at_period_end: false, metadata: { user_id: u3.id },
    items: { object: "list", data: items ?? [{ id: "si_sw", object: "subscription_item", current_period_end: end, price: { id: price.id, object: "price", lookup_key: price.lookup_key } }] } });
  // a live Starter subscription (the row says starter)
  S.subs.set("sub_sw", sw(starterP));
  await handleEvent(stripe, st3, evt("evt_sw_1", "customer.subscription.created", sw(starterP)) as any);
  assert.equal(st3.rows.get(u3.id)!.plan, "starter");
  assert.deepEqual(planOffer("starter"), { plan: "pro", name: "Pro", usd_month: PLANS.pro.unit_amount / 100, direction: "upgrade" });
  assert.deepEqual(planOffer("pro"), { plan: "starter", name: "Starter", usd_month: PLANS.starter.unit_amount / 100, direction: "downgrade" });
  assert.equal(planOffer(null), null);
  // the old route still refuses a second Checkout
  assert.deepEqual(await createCheckout(stripe, st3, { user: u3, plan: "pro", origin: "https://x.test", returnPath: "/account" }), { ok: false, error: "already_subscribed" });
  // upgrade: a portal session on the confirm page for that one item, moving it to the Pro price
  c3 = await changePlan(stripe, st3, { user: u3, plan: "pro", origin: "https://x.test", returnPath: "/account", doneUrl: "https://x.test/account?changed=pro" });
  assert.equal(c3.ok && c3.via, "portal"); assert.equal((c3 as any).url, "https://billing.stripe.com/p/session/x");
  let ps = S.portals.at(-1)!;
  assert.equal(ps.customer, cus3); assert.equal(ps.return_url, "https://x.test/account");
  assert.equal(ps.flow_data.type, "subscription_update_confirm");
  assert.equal(ps.flow_data.subscription_update_confirm.subscription, "sub_sw");
  assert.deepEqual(ps.flow_data.subscription_update_confirm.items, [{ id: "si_sw", price: proPrice, quantity: "1" }]);
  assert.deepEqual(ps.flow_data.after_completion, { type: "redirect", redirect: { return_url: "https://x.test/account?changed=pro" } });
  // same plan: refused
  assert.deepEqual(await changePlan(stripe, st3, { user: u3, plan: "starter", origin: "https://x.test", returnPath: "/account" }), { ok: false, error: "same_plan" });
  // the customer confirms in Stripe; the webhook reads the subscription fresh and stores Pro from the new price's lookup_key
  S.subs.set("sub_sw", sw(proP));
  await handleEvent(stripe, st3, evt("evt_sw_2", "customer.subscription.updated", sw(starterP)) as any); // stale body: state is read from Stripe
  let r3 = st3.rows.get(u3.id)!;
  assert.deepEqual([r3.plan, r3.status, r3.stripe_subscription_id], ["pro", "active", "sub_sw"]);
  assert.equal(publicState(r3).plan, "pro"); assert.equal(capsOf(r3.plan), PLAN_CAPS.pro, "Pro caps apply at once");
  // downgrade: Pro -> Starter the same way, and the caps follow
  c3 = await changePlan(stripe, st3, { user: u3, plan: "starter", origin: "https://x.test", returnPath: "/account", doneUrl: "https://x.test/account?changed=starter" });
  assert.equal(c3.ok && c3.via, "portal"); ps = S.portals.at(-1)!;
  assert.deepEqual(ps.flow_data.subscription_update_confirm.items, [{ id: "si_sw", price: starterPrice, quantity: "1" }]);
  S.subs.set("sub_sw", sw(starterP));
  await handleEvent(stripe, st3, evt("evt_sw_3", "customer.subscription.updated", sw(proP)) as any);
  r3 = st3.rows.get(u3.id)!;
  assert.equal(r3.plan, "starter"); assert.equal(capsOf(r3.plan), PLAN_CAPS.starter);
  // a subscription with two items cannot go through the one-item flow
  S.subs.set("sub_sw", sw(starterP, [{ id: "si_a", price: { id: starterPrice, lookup_key: starterP.lookup_key } }, { id: "si_b", price: { id: proPrice, lookup_key: proP.lookup_key } }]));
  assert.deepEqual(await changePlan(stripe, st3, { user: u3, plan: "pro", origin: "https://x.test", returnPath: "/account" }), { ok: false, error: "not_switchable" });
  // the row says live but Stripe says canceled: back to Checkout
  S.subs.set("sub_sw", { ...sw(starterP), status: "canceled" });
  c3 = await changePlan(stripe, st3, { user: u3, plan: "pro", origin: "https://x.test", returnPath: "/account" });
  assert.equal(c3.ok && c3.via, "checkout");
}

// ---------- routes are off unless the flag AND the key are set
const req = (path: string, env: Obj, init: RequestInit = {}) => billing.request(path, init, env);
const base = { SUPABASE_URL: "http://127.0.0.1:1", SUPABASE_SERVICE_ROLE_KEY: "x" };
assert.deepEqual(await (await req("/me", base)).json(), { enabled: false });
assert.deepEqual(await (await req("/me", { ...base, BILLING_ENABLED: "true" })).json(), { enabled: false });
assert.deepEqual(await (await req("/me", { ...base, STRIPE_SECRET_KEY: "sk_test_x", BILLING_ENABLED: "false" })).json(), { enabled: false });
for (const p of ["/checkout", "/change-plan", "/portal", "/webhook"]) {
  const x = await req(p, { ...base, STRIPE_SECRET_KEY: "sk_test_x" }, { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
  assert.equal(x.status, 404); assert.deepEqual(await x.json(), { error: "billing_off" });
}
// on: webhook rejects a bad signature before touching anything
const on = { ...base, STRIPE_SECRET_KEY: "sk_test_x", BILLING_ENABLED: "true", STRIPE_WEBHOOK_SECRET: secret };
assert.equal((await req("/webhook", on, { method: "POST", body: s1.payload })).status, 400);
assert.equal((await req("/webhook", on, { method: "POST", body: s1.payload, headers: { "stripe-signature": "t=1,v1=bad" } })).status, 400);
assert.equal((await req("/checkout", on, { method: "POST", body: JSON.stringify({ plan: "gold" }), headers: { "content-type": "application/json" } })).status, 400);
assert.equal((await req("/change-plan", on, { method: "POST", body: JSON.stringify({ plan: "gold" }), headers: { "content-type": "application/json" } })).status, 400);
assert.equal((await req("/ops/setup", on, { method: "POST" })).status, 404);

server.closeAllConnections(); server.close();
console.log("billing.test: ok");
process.exit(0); // the SDK keeps an idle keep-alive agent open
