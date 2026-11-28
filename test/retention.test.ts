/**
 * Retention after cancel (D10, Sam 2026-11-28): customer.subscription.deleted puts the user's kept scans and subjects
 * back to retention 'standard' with purge_after = now + 90 days; a resubscribe keeps everything again (customer, purge
 * dates cleared). Mocked: a fake Stripe (subscriptions.retrieve only), an in-memory BillingStore, and DbStore against a
 * fake PostgREST (global fetch). No network, no key.
 */
import assert from "node:assert/strict";
import { DbStore, handleEvent, RETENTION_AFTER_CANCEL_DAYS, type BillingStore, type RetentionChange, type SubRow } from "../src/lib/billing.ts";
import { Db } from "../src/lib/db.ts";

type Obj = Record<string, any>;
const subs = new Map<string, Obj>();
const stripe = { subscriptions: { retrieve: async (id: string) => { const s = subs.get(id); if (!s) throw new Error("no sub"); return s; } } } as any;
const user = "aaaaaaaa-1111-2222-3333-444444444444";
const sub = (id: string, status: string) => ({ id, object: "subscription", customer: "cus_1", status, cancel_at_period_end: false, metadata: { user_id: user, plan: "pro" },
  items: { object: "list", data: [{ id: "si_1", current_period_end: Math.floor(Date.now() / 1000) + 86400, price: { id: "price_pro", lookup_key: "prmonster_pro_monthly" } }] } });
const evt = (id: string, type: string, object: Obj) => ({ id, object: "event", type, created: 0, data: { object }, livemode: false }) as any;

class MemStore implements BillingStore {
  rows = new Map<string, SubRow>(); events = new Set<string>();
  released: { userId: string; purgeAfter: string }[] = []; restored: string[] = [];
  async byUser(id: string) { return this.rows.get(id) ?? null; }
  async byCustomer(id: string) { return [...this.rows.values()].find((r) => r.stripe_customer_id === id) ?? null; }
  async upsert(row: Partial<SubRow> & { user_id: string }) { const cur = this.rows.get(row.user_id) ?? { user_id: row.user_id, stripe_customer_id: null, stripe_subscription_id: null, plan: null, status: "none", current_period_end: null, cancel_at_period_end: false }; this.rows.set(row.user_id, { ...cur, ...row }); }
  async claimEvent(id: string) { if (this.events.has(id)) return false; this.events.add(id); return true; }
  async finishEvent() {}
  async releaseRetention(userId: string, purgeAfter: string): Promise<RetentionChange> { this.released.push({ userId, purgeAfter }); return { scans: 2, subjects: 1 }; }
  async restoreRetention(userId: string): Promise<RetentionChange> { this.restored.push(userId); return { scans: 2, subjects: 1 }; }
}

// ---------- handler: subscribe keeps, routine updates do not re-run, cancel releases at +90 days, resubscribe keeps again
const st = new MemStore();
subs.set("sub_1", sub("sub_1", "active"));
await handleEvent(stripe, st, evt("e1", "customer.subscription.created", sub("sub_1", "active")));
assert.deepEqual(st.restored, [user], "first payment keeps everything");
await handleEvent(stripe, st, evt("e2", "customer.subscription.updated", sub("sub_1", "active")));
assert.equal(st.restored.length, 1, "same live subscription: no second restore");
assert.equal(st.released.length, 0);

const t0 = Date.now();
const h = await handleEvent(stripe, st, evt("e3", "customer.subscription.deleted", sub("sub_1", "canceled"))) as any;
assert.equal(st.released.length, 1); assert.equal(st.released[0].userId, user);
const days = (Date.parse(st.released[0].purgeAfter) - t0) / 86_400_000;
assert.equal(RETENTION_AFTER_CANCEL_DAYS, 90);
assert.ok(days > 89.99 && days < 90.01, `purge_after ~ now + 90d (got ${days})`);
assert.deepEqual(h.detail.retention_released, { scans: 2, subjects: 1 }); assert.equal(h.detail.purge_after, st.released[0].purgeAfter);
assert.equal(st.rows.get(user)!.status, "canceled");
// replayed delete: no second release
await handleEvent(stripe, st, evt("e3", "customer.subscription.deleted", sub("sub_1", "canceled")));
assert.equal(st.released.length, 1);

// resubscribe (new subscription after the cancel): restored
subs.set("sub_2", sub("sub_2", "active"));
await handleEvent(stripe, st, evt("e4", "customer.subscription.created", sub("sub_2", "active")));
assert.deepEqual(st.restored, [user, user], "resubscribe keeps everything again");
// past_due -> active on the same subscription is not a transition out of live: no restore
subs.set("sub_2", sub("sub_2", "past_due"));
await handleEvent(stripe, st, evt("e5", "customer.subscription.updated", sub("sub_2", "past_due")));
assert.equal(st.restored.length, 2);
assert.equal(st.released.length, 1, "past_due is still live: nothing released");

// an older subscription ending while a newer one is live releases nothing
subs.set("sub_2", sub("sub_2", "active"));
await handleEvent(stripe, st, evt("e6", "customer.subscription.updated", sub("sub_2", "active")));
await handleEvent(stripe, st, evt("e7", "customer.subscription.deleted", sub("sub_1", "canceled")));
assert.equal(st.released.length, 1, "older subscription ending does not release kept data");
assert.equal(st.rows.get(user)!.stripe_subscription_id, "sub_2");

// unknown user: nothing released
const st2 = new MemStore();
await handleEvent(stripe, st2, evt("e8", "customer.subscription.deleted", { ...sub("sub_9", "canceled"), metadata: {}, customer: "cus_unknown" }));
assert.equal(st2.released.length, 0);

// ---------- DbStore against a fake PostgREST
type Call = { method: string; path: string; body: any };
const calls: Call[] = [];
const db = { scans: [
  { id: "s1", subject_id: "j1", owner_user_id: user, retention: "claimed" },
  { id: "s2", subject_id: "j2", owner_user_id: user, retention: "customer" },
  { id: "s3", subject_id: "j2", owner_user_id: "other", retention: "claimed" }, // someone else's kept scan of j2
  { id: "s4", subject_id: "j3", owner_user_id: user, retention: "standard" },
], subjects: [{ id: "j1", owner_user_id: user, retention: "customer" }, { id: "j2", owner_user_id: null, retention: "customer" }] };
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: string, init: RequestInit) => {
  const u = new URL(url); const table = u.pathname.split("/").pop()!; const q = u.searchParams; const method = init.method ?? "GET";
  calls.push({ method, path: `${table}?${decodeURIComponent(u.search.slice(1))}`, body: init.body ? JSON.parse(String(init.body)) : null });
  const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
  if (method === "GET" && table === "scans") {
    let r = db.scans;
    if (q.get("owner_user_id")) r = r.filter((x) => x.owner_user_id === q.get("owner_user_id")!.slice(3));
    if (q.get("subject_id")) r = r.filter((x) => x.subject_id === q.get("subject_id")!.slice(3));
    if (q.get("retention") === "in.(claimed,customer)") r = r.filter((x) => x.retention !== "standard");
    if (q.get("retention") === "neq.standard") r = r.filter((x) => x.retention !== "standard");
    return json(r);
  }
  if (method === "GET" && table === "subjects") return json(db.subjects.filter((x) => x.owner_user_id === q.get("owner_user_id")!.slice(3) && (q.get("retention") !== "neq.standard" || x.retention !== "standard")));
  if (method === "PATCH" && table === "scans") { const ids = q.get("id")!.slice(4, -1).split(","); for (const s of db.scans) if (ids.includes(s.id)) Object.assign(s, JSON.parse(String(init.body))); return json([]); }
  if (method === "PATCH" && table === "subjects") { const ids = q.get("id")!.slice(4, -1).split(","); for (const s of db.subjects) if (ids.includes(s.id)) Object.assign(s, JSON.parse(String(init.body))); return json([]); }
  if (method === "PATCH" || method === "POST") return json([]);
  return new Response("{}", { status: 404 });
}) as typeof fetch;

const ds = new DbStore(new Db({ SUPABASE_URL: "http://127.0.0.1:1", SUPABASE_SERVICE_ROLE_KEY: "service" } as any));
const when = "2027-02-26T10:00:00.000Z";
const rel = await ds.releaseRetention(user, when);
assert.deepEqual(rel, { scans: 2, subjects: 1 }, "s1,s2 released; j1 released; j2 kept (another user's kept scan)");
assert.deepEqual(db.scans.map((s) => [s.id, s.retention, (s as any).purge_after ?? null]), [["s1", "standard", when], ["s2", "standard", when], ["s3", "claimed", null], ["s4", "standard", null]]);
assert.deepEqual(db.subjects.map((s) => [s.id, s.retention]), [["j1", "standard"], ["j2", "customer"]]);
assert.ok(calls.some((c) => c.method === "PATCH" && c.path.startsWith("evidence_items?scan_id=in.(s1,s2)") && c.body.purge_after === when), "evidence of released scans gets the date");
assert.ok(calls.some((c) => c.method === "PATCH" && c.path.startsWith("scan_files?scan_id=in.(s1,s2)") && c.body.purge_after === when), "files of released scans get the date");
assert.ok(calls.some((c) => c.method === "PATCH" && c.path.startsWith("evidence_items?subject_id=in.(j1)")), "subject evidence gets the date");
assert.ok(calls.some((c) => c.method === "POST" && c.path.startsWith("audit_log") && c.body.action === "retention.released"), "audited");
assert.ok(!calls.some((c) => c.method === "DELETE"), "nothing deleted");

calls.length = 0;
const res = await ds.restoreRetention(user);
assert.equal(res.scans, 3);
assert.deepEqual(db.scans.filter((s) => s.owner_user_id === user).map((s) => [s.retention, (s as any).purge_after]), [["customer", null], ["customer", null], ["customer", null]]);
assert.equal(db.subjects.find((s) => s.id === "j1")!.retention, "customer");
assert.ok(!calls.some((c) => c.method === "DELETE"));
globalThis.fetch = realFetch;

console.log("retention.test: ok");
