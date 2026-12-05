/**
 * App foundation (Phase 1): routes order + difficulty, plan helpers, mandate consent, the approval queue, subject
 * ownership + stop/resume, the Inngest stop switch and approval expiry, and the /api/app routes behind their flag.
 * Everything is mocked: an in-memory PostgREST-shaped store (eq/lte/in filters), a recorded Inngest send, and a fetch
 * stub for the Inngest handlers that go through the real Db client. No network, no database.
 */
import assert from "node:assert/strict";
import { CHANNEL_ROUTES, assessDifficulty, byRoute, routeKindOf, routeRank } from "../src/lib/routes.ts";
import { JOURNALIST_PITCHING, PlanError, assertRouteAllowed, consumeUsage, planAllows } from "../src/lib/plan.ts";
import { MANDATE_CONSENT_PURPOSE, grantMandate, mandateConsentRow, validScopes } from "../src/lib/consent.ts";
import { canMove, decideApproval, expireApproval, expireOverdue, outboundStatus, requestApproval, voidPendingApprovals, type QueueDb } from "../src/lib/approvals.ts";
import { resumeSubject, stopSubject, userOwnsSubject } from "../src/lib/subject.ts";
import { EVENTS, STOP_CANCEL, setRuntimeEnv } from "../src/inngest/client.ts";
import { approvalExpiry, approvalSweep, appFunctions, subjectStop } from "../src/inngest/app.ts";
import { makeAppRoutes } from "../src/routes/app.ts";

let passed = 0;
async function t(name: string, fn: () => unknown | Promise<unknown>) { await fn(); passed++; console.log("ok -", name); }

// ---------- in-memory PostgREST-ish store
type Row = Record<string, any>;
function matches(row: Row, query: string): boolean {
  for (const part of query.split("&")) {
    const [k, raw] = part.split("="); if (!raw || ["select", "limit", "order"].includes(k)) continue;
    const v = decodeURIComponent(raw);
    if (v.startsWith("eq.")) { if (String(row[k]) !== v.slice(3)) return false; }
    else if (v.startsWith("lte.")) { if (row[k] == null || Date.parse(row[k]) > Date.parse(v.slice(4))) return false; }
    else if (v.startsWith("in.(")) { if (!v.slice(4, -1).split(",").includes(String(row[k]))) return false; }
  }
  return true;
}
let idn = 0; const uuid = () => `00000000-0000-4000-8000-${String(++idn).padStart(12, "0")}`;
class MemDb implements QueueDb {
  tables = new Map<string, Row[]>(); rpcs: { fn: string; args: Record<string, unknown> }[] = []; rpcImpl: Record<string, (a: any) => any> = {};
  t(name: string) { if (!this.tables.has(name)) this.tables.set(name, []); return this.tables.get(name)!; }
  async select<T>(table: string, q: string) { return this.t(table).filter((r) => matches(r, q)).map((r) => ({ ...r })) as T[]; }
  async insert<T>(table: string, rows: unknown) { const out = (Array.isArray(rows) ? rows : [rows]).map((r: any) => ({ id: uuid(), state: table === "approvals" ? "pending" : undefined, ...r }));
    this.t(table).push(...out); return out.map((r) => ({ ...r })) as T[]; }
  async update<T>(table: string, q: string, patch: unknown) { const hit = this.t(table).filter((r) => matches(r, q)); hit.forEach((r) => Object.assign(r, patch)); return hit.map((r) => ({ ...r })) as T[]; }
  async rpc<T>(fn: string, args: Record<string, unknown>) { this.rpcs.push({ fn, args }); return (this.rpcImpl[fn]?.(args) ?? null) as T; }
}
const sent: { name: string; data: Record<string, unknown> }[] = [];
const send = async (e: { name: string; data: Record<string, unknown> }) => { sent.push(e); return { ids: ["x"] }; };

const SUBJ = "11111111-1111-4111-8111-111111111111", OTHER_SUBJ = "22222222-2222-4222-8222-222222222222";
const OWNER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", PAYER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", STRANGER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SCAN = "33333333-3333-4333-8333-333333333333";

// ---------- routes
await t("route kinds: listings, other, journalist; unknown channel is other", () => {
  assert.equal(routeKindOf("listing_directory"), "listing"); assert.equal(routeKindOf("podcast"), "other");
  assert.equal(routeKindOf("press_outlet"), "journalist"); assert.equal(routeKindOf("brand_new_type"), "other"); assert.equal(routeKindOf(null), "other");
  assert.ok(Object.values(CHANNEL_ROUTES).every((k) => ["listing", "other", "journalist"].includes(k)));
});
await t("route rank: easy listing < hard listing < unknown listing < easy other < easy journalist", () => {
  const r = [routeRank("listing", "easy"), routeRank("listing", "hard"), routeRank("listing", null), routeRank("other", "easy"), routeRank("journalist", "easy")];
  assert.deepEqual(r, [11, 13, 14, 21, 31]); assert.deepEqual([...r].sort((a, b) => a - b), r);
});
await t("difficulty from observed signals; nothing observed stays unknown", () => {
  assert.deepEqual(assessDifficulty({}), { difficulty: null, reasons: ["unknown_form"] });
  assert.equal(assessDifficulty({ formFields: 5 }).difficulty, "easy");
  assert.equal(assessDifficulty({ formFields: 5, editorialReview: true }).difficulty, "easy");
  assert.equal(assessDifficulty({ formFields: 12 }).difficulty, "medium");
  assert.equal(assessDifficulty({ formFields: 5, accountRequired: true }).difficulty, "medium");
  assert.equal(assessDifficulty({ paidOnly: true }).difficulty, "hard");
  assert.equal(assessDifficulty({ manualOnly: true, formFields: 3 }).difficulty, "hard");
  assert.equal(assessDifficulty({ loginRequired: true, captcha: true }).difficulty, "hard");
  assert.equal(assessDifficulty({ accountRequired: true, feeRequired: true, reciprocalLink: true }).difficulty, "hard");
  assert.ok(assessDifficulty({ paidOnly: true, feeRequired: true }).reasons.includes("paid_only"));
  assert.ok(!assessDifficulty({ paidOnly: true, feeRequired: true }).reasons.includes("fee"));
});
await t("byRoute: route rank, then planner rank, then deadline (dated first), then oldest", () => {
  const items = [
    { id: "j", route_rank: 31, rank: 1 }, { id: "l2", route_rank: 11, rank: 2 }, { id: "l1", route_rank: 11, rank: 1 },
    { id: "o-late", route_rank: 21, expires_at: "2026-12-10T00:00:00Z" }, { id: "o-soon", route_rank: 21, expires_at: "2026-12-01T00:00:00Z" },
    { id: "o-none-new", route_rank: 21, created_at: "2026-11-02" }, { id: "o-none-old", route_rank: 21, created_at: "2026-11-01" }, { id: "x" },
  ];
  assert.deepEqual([...items].sort(byRoute).map((i) => i.id), ["l1", "l2", "o-soon", "o-late", "o-none-old", "o-none-new", "j", "x"]);
});

// ---------- plan
await t("plan: journalist routes need the plan feature, other routes never ask", async () => {
  const db = new MemDb(); db.rpcImpl.plan_allows = (a) => a.p_key === JOURNALIST_PITCHING && a.p_subject === SUBJ;
  assert.equal(await planAllows(db, SUBJ, JOURNALIST_PITCHING), true);
  assert.equal(await planAllows(db, OTHER_SUBJ, JOURNALIST_PITCHING), false);
  await assertRouteAllowed(db, SUBJ, "journalist");
  const before = db.rpcs.length; await assertRouteAllowed(db, OTHER_SUBJ, "listing"); await assertRouteAllowed(db, OTHER_SUBJ, "other");
  assert.equal(db.rpcs.length, before, "listing/other do not hit the DB");
  await assert.rejects(assertRouteAllowed(db, OTHER_SUBJ, "journalist"), (e: unknown) => e instanceof PlanError && e.code === "journalist_pitching_not_on_plan");
});
await t("plan: planAllows is strict true (null/undefined from the RPC means no)", async () => {
  const db = new MemDb(); db.rpcImpl.plan_allows = () => "true";
  assert.equal(await planAllows(db, SUBJ, "x"), false);
});
await t("usage: passes through usage_consume's first row; empty answer throws", async () => {
  const db = new MemDb(); db.rpcImpl.usage_consume = (a) => [{ ok: a.p_n <= 2, used: a.p_n, cap: 2, reason: a.p_n <= 2 ? "ok" : "limit_reached" }];
  assert.deepEqual(await consumeUsage(db, SUBJ, "pitches_per_month"), { ok: true, used: 1, cap: 2, reason: "ok" });
  assert.equal((await consumeUsage(db, SUBJ, "pitches_per_month", 3)).reason, "limit_reached");
  assert.deepEqual(db.rpcs.at(-1)!.args, { p_subject: SUBJ, p_key: "pitches_per_month", p_n: 3 });
  db.rpcImpl.usage_consume = () => []; await assert.rejects(consumeUsage(db, SUBJ, "k"), /returned nothing/);
});

// ---------- consent
await t("consent: mandate consent uses outreach_on_behalf (the value the DB check allows)", () => {
  assert.equal(MANDATE_CONSENT_PURPOSE, "outreach_on_behalf");
  const row = mandateConsentRow({ subjectId: SUBJ, userId: OWNER, contactHash: "h", scopes: ["list_submit"], ruleText: "Rule v1", policyVersion: "p1" });
  assert.equal(row.purpose, "outreach_on_behalf"); assert.equal(row.action, "granted"); assert.equal(row.channel, "web");
  assert.deepEqual(row.evidence, { rule_text: "Rule v1", scopes: ["list_submit"], request_id: null });
});
await t("consent: scopes validated (known, non-empty, no duplicates)", () => {
  assert.ok(validScopes(["list_submit", "send_pitches"]));
  assert.ok(!validScopes([])); assert.ok(!validScopes(["act_on_behalf"])); assert.ok(!validScopes(["list_submit", "list_submit"]));
});
await t("consent: grantMandate writes consent first, then the mandate pointing at it; bad scopes write nothing", async () => {
  const db = new MemDb();
  const r = await grantMandate(db, { subjectId: SUBJ, userId: OWNER, contactHash: "h", scopes: ["list_submit", "draft_pitches"], ruleText: "R", policyVersion: "p" }, "rule-1");
  const [c] = db.t("consent_records"); const [m] = db.t("mandates");
  assert.equal(r.consentId, c.id); assert.equal(r.mandateId, m.id); assert.equal(m.consent_id, c.id); assert.equal(m.rule_version, "rule-1");
  await assert.rejects(grantMandate(db, { subjectId: SUBJ, userId: OWNER, contactHash: "h", scopes: ["bogus"], ruleText: "R", policyVersion: "p" }, "r"), /bad_scopes/);
  assert.equal(db.t("consent_records").length, 1);
});

// ---------- approvals
await t("approvals: state moves mirror app.approvals_guard", () => {
  assert.ok(canMove("pending", "approved")); assert.ok(canMove("pending", "expired")); assert.ok(canMove("pending", "voided"));
  assert.ok(canMove("pending", "pending")); // same state is a no-op
  assert.ok(canMove("approved", "stale")); assert.ok(canMove("approved", "voided"));
  assert.ok(!canMove("approved", "rejected")); assert.ok(!canMove("rejected", "approved")); assert.ok(!canMove("expired", "pending")); assert.ok(!canMove("voided", "approved"));
});
await t("approvals: outbound status vocabulary", () => {
  assert.equal(outboundStatus("outreach", "awaiting_approval"), "waiting_for_you"); assert.equal(outboundStatus("outreach", "uncertain"), "sent");
  assert.equal(outboundStatus("outreach", "suppressed"), "opted_out"); assert.equal(outboundStatus("submission", "submitted_unconfirmed"), "submitted_unconfirmed");
  assert.equal(outboundStatus("submission", "stopped"), "waiting_for_you"); assert.equal(outboundStatus("submission", "nope"), null);
});
async function seededQueue() {
  const db = new MemDb(); sent.length = 0;
  db.t("outreach").push({ id: "o1", body_hash: "h1", state: "awaiting_approval" });
  const a = await requestApproval(db, send, { subjectId: SUBJ, kind: "outreach", refId: "o1", payloadHash: "h1", routeKind: "listing", expiresAt: "2099-01-01T00:00:00Z" });
  return { db, a };
}
await t("approvals: request inserts a pending card and emits approval.requested with the deadline", async () => {
  const { db, a } = await seededQueue();
  assert.equal(a.state, "pending"); assert.equal(db.t("approvals")[0].requested_by, "system");
  assert.deepEqual(sent[0], { name: EVENTS.approvalRequested, data: { approval_id: a.id, subject_id: SUBJ, kind: "outreach", expires_at: "2099-01-01T00:00:00Z" } });
});
await t("approvals: approve binds to the shown hash, sets outreach approved_hash, audits, logs, emits decided", async () => {
  const { db, a } = await seededQueue(); sent.length = 0;
  const r = await decideApproval(db, send, { approvalId: a.id, userId: OWNER, decision: "approved", shownHash: "h1", via: "app" });
  assert.ok(r.ok); assert.equal(db.t("approvals")[0].state, "approved"); assert.equal(db.t("approvals")[0].decided_by, OWNER);
  const o = db.t("outreach")[0]; assert.equal(o.approved_hash, "h1"); assert.equal(o.state, "approved"); assert.equal(o.approved_by, OWNER);
  assert.equal(db.t("audit_log")[0].action, "approval.approved"); assert.equal(db.rpcs[0].fn, "append_subject_event");
  assert.equal(sent[0].name, EVENTS.approvalDecided); assert.equal(sent[0].data.approval_id, a.id);
});
await t("approvals: wrong shown hash refused; second decision refused", async () => {
  const { db, a } = await seededQueue();
  assert.deepEqual(await decideApproval(db, send, { approvalId: a.id, userId: OWNER, decision: "approved", shownHash: "other", via: "app" }), { ok: false, error: "hash_mismatch" });
  assert.ok((await decideApproval(db, send, { approvalId: a.id, userId: OWNER, decision: "rejected", shownHash: "h1", via: "app" })).ok);
  assert.deepEqual(await decideApproval(db, send, { approvalId: a.id, userId: OWNER, decision: "approved", shownHash: "h1", via: "app" }), { ok: false, error: "not_pending" });
  assert.equal(db.t("outreach")[0].approved_hash ?? null, null, "rejection never approves the outreach");
  // 2026-12-05: a skip withdraws the draft with its card, so it never shows again as a draft without a card
  assert.equal(db.t("outreach")[0].state, "cancelled", "the skipped draft is cancelled");
});
await t("approvals: outreach edited after the card was shown -> card goes stale, nothing approved", async () => {
  const { db, a } = await seededQueue(); db.t("outreach")[0].body_hash = "h2"; sent.length = 0;
  assert.deepEqual(await decideApproval(db, send, { approvalId: a.id, userId: OWNER, decision: "approved", shownHash: "h1", via: "app" }), { ok: false, error: "stale" });
  assert.equal(db.t("approvals")[0].state, "stale"); assert.equal(db.t("outreach")[0].approved_hash, undefined); assert.equal(sent.length, 0);
});
await t("approvals: past deadline refused as expired; unknown id not_found", async () => {
  const { db, a } = await seededQueue(); db.t("approvals")[0].expires_at = "2000-01-01T00:00:00Z";
  assert.deepEqual(await decideApproval(db, send, { approvalId: a.id, userId: OWNER, decision: "approved", shownHash: "h1", via: "app" }), { ok: false, error: "expired" });
  assert.deepEqual(await decideApproval(db, send, { approvalId: "nope", userId: OWNER, decision: "approved", shownHash: "h1", via: "app" }), { ok: false, error: "not_found" });
});
await t("approvals: expire only pending cards past the deadline; sweep; void pending of one subject", async () => {
  const db = new MemDb(); const A = db.t("approvals");
  A.push({ id: "p-past", subject_id: SUBJ, state: "pending", expires_at: "2000-01-01T00:00:00Z" },
         { id: "p-future", subject_id: SUBJ, state: "pending", expires_at: "2099-01-01T00:00:00Z" },
         { id: "p-none", subject_id: SUBJ, state: "pending", expires_at: null },
         { id: "approved-past", subject_id: SUBJ, state: "approved", expires_at: "2000-01-01T00:00:00Z" },
         { id: "other-subj", subject_id: OTHER_SUBJ, state: "pending", expires_at: null });
  assert.equal(await expireApproval(db, "p-future"), false); assert.equal(await expireApproval(db, "approved-past"), false);
  assert.equal(await expireApproval(db, "p-past"), true); assert.equal(A[0].state, "expired");
  A[0].state = "pending"; assert.equal(await expireOverdue(db), 1);
  assert.equal(await voidPendingApprovals(db, SUBJ, ""), 2);
  assert.deepEqual(A.map((r) => r.state), ["expired", "voided", "voided", "approved", "pending"]); assert.equal(A[1].reason, "stopped");
});

// ---------- subject
function ownedDb() {
  const db = new MemDb();
  db.t("subjects").push({ id: SUBJ, owner_user_id: OWNER, active_scan_id: null }, { id: OTHER_SUBJ, owner_user_id: null, active_scan_id: SCAN });
  db.t("scans").push({ id: SCAN, owner_user_id: PAYER });
  return db;
}
await t("subject: owner, active-scan owner, stranger, bad id, missing subject", async () => {
  const db = ownedDb();
  assert.equal(await userOwnsSubject(db, SUBJ, OWNER), true); assert.equal(await userOwnsSubject(db, SUBJ, STRANGER), false);
  assert.equal(await userOwnsSubject(db, OTHER_SUBJ, PAYER), true); assert.equal(await userOwnsSubject(db, OTHER_SUBJ, OWNER), false);
  assert.equal(await userOwnsSubject(db, "not-a-uuid", OWNER), false);
  assert.equal(await userOwnsSubject(db, "99999999-9999-4999-8999-999999999999", OWNER), false);
});
await t("subject: stop runs the DB stop first, then sends subject.stopped with db_done", async () => {
  const db = new MemDb(); sent.length = 0; const order: string[] = [];
  db.rpcImpl.stop_subject = () => { order.push("db"); return { approvals_voided: 2 }; };
  const s = async (e: any) => { order.push("send"); sent.push(e); };
  const c = await stopSubject(db, s, SUBJ, "revoked", "user:x");
  assert.deepEqual(order, ["db", "send"]); assert.equal(c.approvals_voided, 2);
  assert.deepEqual(db.rpcs[0].args, { p_subject: SUBJ, p_reason: "revoked", p_actor: "user:x" });
  assert.deepEqual(sent[0], { name: EVENTS.subjectStopped, data: { subject_id: SUBJ, reason: "revoked", actor: "user:x", db_done: true } });
});
await t("subject: a failed DB stop sends nothing", async () => {
  const db = new MemDb(); sent.length = 0; db.rpcImpl.stop_subject = () => { throw new Error("db down"); };
  await assert.rejects(stopSubject(db, send, SUBJ, "r", "a"), /db down/); assert.equal(sent.length, 0);
});
await t("subject: resume sends subject.resumed only when a kill switch was cleared", async () => {
  const db = new MemDb(); sent.length = 0;
  db.rpcImpl.resume_subject = () => false; assert.equal(await resumeSubject(db, send, SUBJ, "a"), false); assert.equal(sent.length, 0);
  db.rpcImpl.resume_subject = () => true; assert.equal(await resumeSubject(db, send, SUBJ, "a"), true); assert.equal(sent[0].name, EVENTS.subjectResumed);
});

// ---------- Inngest stop switch + expiry (handlers run with a fake step and a fetch stub behind the real Db client)
await t("inngest: stop cancel expression matches on subject_id; expiry cancels on stop and on its own decision", () => {
  assert.deepEqual(STOP_CANCEL, { event: "prmonster/subject.stopped", if: "async.data.subject_id == event.data.subject_id" });
  const o = (approvalExpiry as any).opts;
  assert.deepEqual(o.cancelOn, [STOP_CANCEL, { event: EVENTS.approvalDecided, if: "async.data.approval_id == event.data.approval_id" }]);
  assert.deepEqual(o.triggers, [{ event: EVENTS.approvalRequested }]);
  assert.deepEqual((subjectStop as any).opts.triggers, [{ event: EVENTS.subjectStopped }]);
  assert.ok((approvalSweep as any).opts.triggers[0].cron);
  assert.equal(new Set(appFunctions.map((f: any) => f.opts.id)).size, 3);
});
const calls: { method: string; url: string; body: any }[] = [];
let fetchReply: (method: string, url: string) => unknown = () => [];
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = String(input); const method = init.method ?? "GET"; calls.push({ method, url, body: init.body ? JSON.parse(init.body) : undefined });
  return new Response(JSON.stringify(fetchReply(method, url)), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;
setRuntimeEnv({ SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_x" } as any);
const sleeps: { id: string; until: Date }[] = [];
const step = { run: async (_id: string, fn: () => unknown) => fn(), sleepUntil: async (id: string, until: Date) => { sleeps.push({ id, until }); } };
const run = (fn: any, data: Record<string, unknown>) => fn.fn({ event: { name: "x", data, ts: Date.now() }, step });

await t("inngest stop: producer already stopped in DB -> only voids pending cards left by the race", async () => {
  calls.length = 0; fetchReply = (m) => (m === "PATCH" ? [{ id: "late" }] : []);
  const r = await run(subjectStop, { subject_id: SUBJ, reason: "revoked", db_done: true });
  assert.equal(calls.length, 1); assert.equal(calls[0].method, "PATCH");
  assert.ok(calls[0].url.startsWith(`https://db.test/rest/v1/approvals?subject_id=eq.${SUBJ}&state=eq.pending`));
  assert.deepEqual(calls[0].body, { state: "voided", reason: "revoked" }); assert.equal(r.voided_after, 1); assert.equal(r.counts, null);
});
await t("inngest stop: event from elsewhere (billing/ops) -> runs stop_subject, then voids", async () => {
  calls.length = 0; fetchReply = (m, u) => (u.includes("/rpc/stop_subject") ? { approvals_voided: 3 } : []);
  const r = await run(subjectStop, { subject_id: SUBJ, reason: "subscription ended" });
  assert.deepEqual(calls.map((c) => c.method + " " + c.url.split("?")[0]), ["POST https://db.test/rest/v1/rpc/stop_subject", "PATCH https://db.test/rest/v1/approvals"]);
  assert.deepEqual(calls[0].body, { p_subject: SUBJ, p_reason: "subscription ended", p_actor: "system:inngest" }); assert.deepEqual(r.counts, { approvals_voided: 3 });
});
await t("inngest stop: bad subject id does nothing", async () => {
  calls.length = 0; assert.deepEqual(await run(subjectStop, { subject_id: "x" }), { skipped: "bad_subject" }); assert.equal(calls.length, 0);
});
await t("inngest expiry: sleeps until the deadline, then expires only if still pending", async () => {
  calls.length = 0; sleeps.length = 0; fetchReply = () => [{ id: "a1" }];
  const id = "44444444-4444-4444-8444-444444444444";
  const r = await run(approvalExpiry, { approval_id: id, subject_id: SUBJ, expires_at: "2026-12-01T10:00:00.000Z" });
  assert.equal(sleeps[0].until.toISOString(), "2026-12-01T10:00:00.000Z"); assert.equal(r.expired, true);
  assert.ok(calls[0].url.includes(`approvals?id=eq.${id}&state=eq.pending&expires_at=lte.`)); assert.deepEqual(calls[0].body, { state: "expired", reason: "deadline passed" });
  fetchReply = () => []; assert.equal((await run(approvalExpiry, { approval_id: id, expires_at: "2026-12-01T10:00:00Z" })).expired, false);
});
await t("inngest expiry: no deadline -> no sleep, no write", async () => {
  calls.length = 0; sleeps.length = 0;
  assert.deepEqual(await run(approvalExpiry, { approval_id: "44444444-4444-4444-8444-444444444444", expires_at: null }), { skipped: "no_deadline" });
  assert.deepEqual(await run(approvalExpiry, { approval_id: "44444444-4444-4444-8444-444444444444", expires_at: "soon" }), { skipped: "no_deadline" });
  assert.equal(sleeps.length + calls.length, 0);
});
await t("inngest sweep: expires every overdue pending card", async () => {
  calls.length = 0; fetchReply = () => [{ id: 1 }, { id: 2 }];
  assert.deepEqual(await run(approvalSweep, {}), { expired: 2 });
  assert.ok(calls[0].url.startsWith("https://db.test/rest/v1/approvals?state=eq.pending&expires_at=lte."));
});

// ---------- /api/app routes
function appUnder(db: MemDb, user: string | null) {
  sent.length = 0;
  return makeAppRoutes({ db: () => db, user: async () => (user ? { id: user, email: "x@y.z" } : null), send: () => send });
}
const ON = { APP_APPROVALS_ENABLED: "true" } as any;
const post = (body: unknown) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
await t("routes: off by default (flag unset or not exactly 'true')", async () => {
  const r = appUnder(ownedDb(), OWNER);
  for (const env of [{}, { APP_APPROVALS_ENABLED: "1" }]) {
    const res = await r.request(`/subjects/${SUBJ}/approvals`, {}, env as any); assert.equal(res.status, 404); assert.deepEqual(await res.json(), { error: "app_off" });
  }
});
await t("routes: queue is owner-only and sorted listings first", async () => {
  const db = ownedDb();
  db.t("approvals").push({ id: "j", subject_id: SUBJ, state: "pending", route_rank: 31, requested_at: "2026-11-01" },
    { id: "l", subject_id: SUBJ, state: "pending", route_rank: 11, requested_at: "2026-11-02" },
    { id: "done", subject_id: SUBJ, state: "approved", route_rank: 11 }, { id: "else", subject_id: OTHER_SUBJ, state: "pending", route_rank: 11 });
  assert.equal((await appUnder(db, null).request(`/subjects/${SUBJ}/approvals`, {}, ON)).status, 401);
  assert.equal((await appUnder(db, STRANGER).request(`/subjects/${SUBJ}/approvals`, {}, ON)).status, 404);
  assert.equal((await appUnder(db, OWNER).request(`/subjects/bad/approvals`, {}, ON)).status, 400);
  const res = await appUnder(db, OWNER).request(`/subjects/${SUBJ}/approvals`, {}, ON);
  assert.equal(res.status, 200); const j = await res.json() as any; assert.deepEqual(j.items.map((i: any) => i.id), ["l", "j"]);
  assert.equal(res.headers.get("cache-control"), "no-store");
});
await t("routes: decide validates input, checks ownership through the card's subject, maps errors", async () => {
  const db = ownedDb(); db.t("outreach").push({ id: "o1", body_hash: "h1", state: "awaiting_approval" });
  const a = await requestApproval(db, send, { subjectId: SUBJ, kind: "outreach", refId: "o1", payloadHash: "h1" });
  assert.equal((await appUnder(db, OWNER).request(`/approvals/${a.id}/decide`, post({ decision: "maybe", shown_hash: "h1" }), ON)).status, 400);
  assert.equal((await appUnder(db, OWNER).request(`/approvals/${a.id}/decide`, post({ decision: "approved" }), ON)).status, 400);
  assert.equal((await appUnder(db, STRANGER).request(`/approvals/${a.id}/decide`, post({ decision: "approved", shown_hash: "h1" }), ON)).status, 404);
  assert.equal((await appUnder(db, OWNER).request(`/approvals/${a.id}/decide`, post({ decision: "approved", shown_hash: "zz" }), ON)).status, 409);
  const ok = await appUnder(db, OWNER).request(`/approvals/${a.id}/decide`, post({ decision: "approved", shown_hash: "h1" }), ON);
  assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { ok: true, state: "approved" }); assert.equal(sent.at(-1)!.name, EVENTS.approvalDecided);
  assert.equal((await appUnder(db, OWNER).request(`/approvals/${a.id}/decide`, post({ decision: "approved", shown_hash: "h1" }), ON)).status, 409);
});
await t("routes: stop and resume are owner-only and go through the DB then Inngest", async () => {
  const db = ownedDb(); db.rpcImpl.stop_subject = () => ({ approvals_voided: 1 }); db.rpcImpl.resume_subject = () => true;
  assert.equal((await appUnder(db, STRANGER).request(`/subjects/${SUBJ}/stop`, post({}), ON)).status, 404);
  assert.equal(db.rpcs.length, 0, "a stranger triggers nothing");
  const r = appUnder(db, OWNER); const res = await r.request(`/subjects/${SUBJ}/stop`, post({ reason: "done" }), ON);
  assert.equal(res.status, 200); assert.deepEqual(await res.json(), { ok: true, counts: { approvals_voided: 1 } });
  assert.deepEqual(db.rpcs[0].args, { p_subject: SUBJ, p_reason: "done", p_actor: `user:${OWNER}` }); assert.equal(sent[0].name, EVENTS.subjectStopped);
  const rs = await appUnder(db, OWNER).request(`/subjects/${SUBJ}/resume`, post({}), ON);
  assert.deepEqual(await rs.json(), { ok: true }); assert.equal(sent[0].name, EVENTS.subjectResumed);
  const def = await appUnder(db, PAYER).request(`/subjects/${OTHER_SUBJ}/stop`, { method: "POST" }, ON);
  assert.equal(def.status, 200); assert.equal(db.rpcs.at(-1)!.args.p_reason, "revoked by customer");
});

console.log(`\nfoundation: ${passed} passed`);
