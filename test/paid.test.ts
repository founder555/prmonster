/**
 * Post-payment handoff (2026-12-04): Stripe success_url -> /app/paid?session_id=... -> signed in, in the app with the scan.
 * Paths: paid + signed in + active (straight into the app; anchored subject -> Today, else the scan's brief); webhook not
 * processed yet (the landing page fulfills from Stripe itself, Stripe's documented pattern; a subscription Stripe still
 * reports incomplete stays "pending" until it turns active); signed out (magic link to the payer's own sign-in email that
 * lands back on /app/paid); signed in as someone else; session still open or expired (back to the brief); unknown or
 * malformed session; billing off; the webhook anchors too and is idempotent with the landing page; the callback's next=.
 * No network: a fake Stripe object, an in-memory store.
 */
import assert from "node:assert/strict";
import { fulfillCheckout, handleEvent, type BillingStore, type SubRow } from "../src/lib/billing.ts";
import { makePaidApi, maskEmail, appTarget } from "../src/routes/paid.ts";
import { PAID_LINE } from "../src/lib/mail.ts";
import { callbackPage, paidPage } from "../src/pages/ui.gen.ts";

type Obj = Record<string, any>;
const UID = "aaaaaaaa-1111-4222-8333-444444444444", OTHER = "bbbbbbbb-1111-4222-8333-444444444444";
const SCAN = "9f0e0000-0000-4000-8000-000000000001", SUBJ = "5b000000-0000-4000-8000-000000000001";
const SID = "cs_test_a1B2c3D4e5F6g7H8", SID2 = "cs_test_openOpenOpen01", SID3 = "cs_test_noScanNoScan01";
const now = Math.floor(Date.now() / 1000);
const subs = new Map<string, Obj>(); const sessions = new Map<string, Obj>(); const calls: string[] = [];
const sub = (id: string, status: string) => ({ id, object: "subscription", customer: "cus_1", status, cancel_at_period_end: false, metadata: { user_id: UID, plan: "starter" },
  items: { data: [{ current_period_end: now + 30 * 86400, price: { lookup_key: "prmonster_starter_monthly" } }] } });
const stripe: any = {
  checkout: { sessions: { retrieve: async (id: string) => { calls.push(`session ${id}`); const s = sessions.get(id); if (!s) throw Object.assign(new Error("No such session"), { statusCode: 404 }); return s; } } },
  subscriptions: { retrieve: async (id: string) => { calls.push(`sub ${id}`); return subs.get(id); } },
};
sessions.set(SID, { id: SID, object: "checkout.session", mode: "subscription", status: "complete", payment_status: "paid", client_reference_id: UID, subscription: "sub_1",
  metadata: { user_id: UID, plan: "starter", scan_id: SCAN }, customer_details: { email: "samuel@stripe-form.example" } });
sessions.set(SID2, { ...sessions.get(SID), id: SID2, status: "open", subscription: null });
sessions.set(SID3, { ...sessions.get(SID), id: SID3, metadata: { user_id: UID, plan: "starter" } });

class Mem implements BillingStore {
  rows = new Map<string, SubRow>(); events = new Set<string>(); anchors: string[] = []; anchorable = true;
  async byUser(id: string) { return this.rows.get(id) ?? null; }
  async byCustomer(id: string) { return [...this.rows.values()].find((r) => r.stripe_customer_id === id) ?? null; }
  async upsert(row: Partial<SubRow> & { user_id: string }) { const cur = this.rows.get(row.user_id) ?? { user_id: row.user_id, stripe_customer_id: null, stripe_subscription_id: null, plan: null, status: "none", current_period_end: null, cancel_at_period_end: false }; this.rows.set(row.user_id, { ...cur, ...row }); }
  async claimEvent(id: string) { if (this.events.has(id)) return false; this.events.add(id); return true; }
  async finishEvent() {}
  async anchor(scan: string, user: string) { this.anchors.push(`${scan}:${user}`); return this.anchorable && scan === SCAN && user === UID ? SUBJ : null; }
}
let store = new Mem();
const env: any = { BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_x" };
let user: Obj | null = null; const minted: Obj[] = []; const mails: Obj[] = [];
const api = makePaidApi({ stripe: () => stripe, store: () => store, user: async () => user as any,
  userEmail: async (_e, id) => (id === UID ? "samuel@signin.example" : null),
  mint: async (_e, email, redirect) => { minted.push({ email, redirect }); return "https://auth.example/verify?token=t"; },
  mail: async (_e, m) => { mails.push(m); return { ok: true }; } });
const get = async (sid: string, e = env) => { const r = await api.request(`https://prm.test/${sid}`, {}, e); return { s: r.status, j: await r.json() as Obj }; };
const link = async (sid: string) => { const r = await api.request(`https://prm.test/${sid}/link`, { method: "POST" }, env); return { s: r.status, j: await r.json() as Obj }; };

// helpers
assert.equal(maskEmail("samuel@signin.example"), "s***@signin.example"); assert.equal(maskEmail("bad"), null);
assert.equal(appTarget({ subject_id: SUBJ, scan_id: SCAN }), "/app/today"); assert.equal(appTarget({ subject_id: null, scan_id: SCAN }), `/app/brief/${SCAN}`);

// 1. webhook not processed yet, Stripe already active: the landing page fulfills itself, anchors the scan, opens Today
subs.set("sub_1", sub("sub_1", "active"));
user = { id: UID, email: "samuel@signin.example" };
let x = await get(SID);
assert.equal(x.s, 200); assert.equal(x.j.state, "active"); assert.equal(x.j.mine, true); assert.equal(x.j.next, "/app/today");
assert.equal(store.rows.get(UID)!.status, "active", "row synced from Stripe without the webhook"); assert.deepEqual(store.anchors, [`${SCAN}:${UID}`]);
assert.equal(x.j.back, `/brief/${SCAN}`);
// a second poll does not read the subscription again (already in step)
calls.length = 0; x = await get(SID); assert.equal(x.j.state, "active"); assert.ok(!calls.some((c) => c.startsWith("sub ")), "no second subscription read");

// 2. webhook arrives after: same result, idempotent (no duplicate state), it anchors too
const ev: any = { id: "evt_1", type: "checkout.session.completed", data: { object: sessions.get(SID) } };
const h = await handleEvent(stripe, store, ev); assert.equal(h.duplicate, false); assert.equal((h as any).detail.subject_id, SUBJ);
assert.equal((await handleEvent(stripe, store, ev)).duplicate, true, "replayed event is a no-op");

// 3. pending: Stripe still says incomplete -> pending, then active on a later poll
store = new Mem(); subs.set("sub_1", sub("sub_1", "incomplete"));
x = await get(SID); assert.equal(x.j.state, "pending"); assert.equal(x.j.next, "/app/today", "the payer knows where they will land");
subs.set("sub_1", sub("sub_1", "active"));
x = await get(SID); assert.equal(x.j.state, "active");

// 4. could not anchor (e.g. someone else holds the subject): the paid scan's brief inside the app
store = new Mem(); store.anchorable = false;
x = await get(SID); assert.equal(x.j.next, `/app/brief/${SCAN}`);
// no scan on the session (paid from the account page): the app home
store = new Mem(); x = await get(SID3); assert.equal(x.j.next, "/app/today"); assert.deepEqual(store.anchors, [], "nothing to anchor");

// 5. signed out: no destination leaks, masked email, one tap sends the magic link to the payer's own sign-in address
store = new Mem(); user = null;
x = await get(SID); assert.equal(x.j.signed_in, false); assert.equal(x.j.mine, false); assert.equal(x.j.next, undefined); assert.equal(x.j.back, "/account");
assert.equal(x.j.email_hint, "s***@stripe-form.example");
let l = await link(SID);
assert.equal(l.s, 200); assert.equal(l.j.email_hint, "s***@signin.example");
assert.equal(minted.at(-1)!.email, "samuel@signin.example", "the account that paid, not the address typed into Stripe");
assert.equal(minted.at(-1)!.redirect, `https://prm.test/auth/callback?next=${encodeURIComponent(`/app/paid?session_id=${SID}`)}`);
assert.equal(mails.at(-1)!.to, "samuel@signin.example"); assert.ok(mails.at(-1)!.html.includes(PAID_LINE)); assert.equal(mails.at(-1)!.tag, "auth");
assert.ok(!/[\u2013\u2014]/.test(mails.at(-1)!.html + mails.at(-1)!.text), "no dashes in the email");
// signed in as the payer: no email, the page just polls on
user = { id: UID, email: "samuel@signin.example" }; const nm = mails.length;
l = await link(SID); assert.equal(l.j.signed_in, true); assert.equal(mails.length, nm);

// 6. signed in as someone else: told so, no destination, no scan
user = { id: OTHER, email: "other@example.com" };
x = await get(SID); assert.equal(x.j.mine, false); assert.equal(x.j.signed_in, true); assert.equal(x.j.next, undefined); assert.equal(x.j.back, "/account");
l = await link(SID); assert.equal(l.s, 200, "a link to the payer (never to the signed-in stranger)"); assert.equal(minted.at(-1)!.email, "samuel@signin.example");

// 7. not paid: open session goes back to the brief; link refused
user = { id: UID }; x = await get(SID2); assert.equal(x.j.state, "open"); assert.equal(x.j.back, `/brief/${SCAN}`);
l = await link(SID2); assert.equal(l.s, 409);

// 8. unknown / malformed session, billing off
x = await get("cs_test_doesNotExist999"); assert.equal(x.s, 404); assert.equal(x.j.state, "not_found");
x = await get("not-a-session"); assert.equal(x.s, 404);
x = await get(SID, { ...env, BILLING_ENABLED: "false" }); assert.equal(x.s, 404); assert.equal(x.j.error, "billing_off");

// 9. fulfillCheckout direct: expired session
sessions.set("cs_test_expiredExpired1", { ...sessions.get(SID), id: "cs_test_expiredExpired1", status: "expired" });
assert.equal((await fulfillCheckout(stripe, new Mem(), "cs_test_expiredExpired1")).state, "expired");

// 10. pages: the handoff page polls the API and offers the link; the callback honours next=/app/... only
assert.ok(paidPage.includes("/api/billing/checkout/") && paidPage.includes("/link") && paidPage.includes("location.replace(j.next)"));
assert.ok(!/[\u2013\u2014]/.test(paidPage.replace(/<style>[\s\S]*?<\/style>/, "")), "no dashes in the handoff page");
assert.ok(!paidPage.includes('class="steps"'), "no scan step bar after payment");
const re = callbackPage.match(/NEXT = (\/\^\\\/app\\\/.*?\$\/)\.test/);
assert.ok(re, "callback has the next= rule");
const rx = new RegExp(re![1].slice(1, -1));
const ok = (v: string) => rx.test(v) && !v.includes("//");
assert.ok(ok(`/app/paid?session_id=${SID}`)); assert.ok(ok("/app/today"));
for (const bad of ["https://evil.example/app/x", "//evil.example/app/x", "/app//evil.example", "/account", "/app/x\"><script>", "javascript:alert(1)"]) assert.ok(!ok(bad), bad);
assert.ok(callbackPage.includes('location.replace("/app/today")'), "a plain sign-in opens the app");
console.log("paid.test: ok");
