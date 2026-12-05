/**
 * Send desk and "needs you" (2026-12-05): caps, per-recipient dedupe, suppression, follow-up stop on reply, autonomy
 * gating, dry run with the flags off (nothing sent, exact email built and marked "would send"), live gate with both flags,
 * Resend webhook signature and events, opt-out links, quiet hours, and "needs you" bundling. No network.
 */
import assert from "node:assert/strict";
import { PLAN_CAPS, capsFor } from "../src/lib/plan-caps.ts";
import {
  autopilotChecks, buildEmail, decide, followUpDue, followUpRow, handleResendEvent, isEmailItem, markReplied, optOut, optOutUrl, optOutValid, outSummary,
  quietUntil, readAutonomy, recipientHash, recipientOf, runFollowUps, runSendDesk, sendLive, setAutonomy, verifySvix, type DecideIn,
} from "../src/lib/send-desk.ts";
import { ASK, isUrgent, needsHead, needsYouEmail, pickNotify, createAsk, _resetAsksReady, type Ask } from "../src/lib/needs-you.ts";
import { sendPanel, asksMain } from "../src/lib/send-html.ts";

type Obj = Record<string, any>;
const S = PLAN_CAPS.starter, P = PLAN_CAPS.pro;
const SUBJ = "6769db3d-0000-4000-8000-000000000001", OWNER = "d1c5a78f-0000-4000-8000-000000000001";
const id = (n: number) => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const NOW = new Date("2026-12-07T10:00:00Z"); // a Monday, 12:00 in Nicosia

// ---- caps live in plan-caps.ts, Pro is more -------------------------------------------------------------------------
assert.ok(P.emails_per_day > S.emails_per_day && P.emails_per_day <= P.drafts_per_day && S.emails_per_day <= S.drafts_per_day, "email caps: Pro more, never above the drafts cap");
assert.equal(S.follow_ups_max, 1); assert.equal(P.follow_ups_max, 1); assert.ok(S.follow_up_after_days >= 3, "follow-up waits days");
assert.ok(S.recipient_cooldown_days >= 30 && P.needs_you_per_day >= S.needs_you_per_day, "cooldown and needs-you caps");
assert.equal(capsFor("pro"), P); assert.equal(capsFor(null), S);

// ---- item types and recipients --------------------------------------------------------------------------------------
const row = (n: number, over: Obj = {}): Obj => ({ id: id(n), subject_id: SUBJ, origin: "pitch_desk", channel: "email", destination: "https://pod.example", recipient_hash: "placehash",
  subject_line: "A guest for your show", body: "Hi Maria,\n\nI run Aloya CY and think your listeners would like the story behind it.\n\nSam", body_hash: `h${n}`, approved_hash: null,
  state: "awaiting_approval", place: { name: "Tech Pod (EU)", url: "https://pod.example", item_type: "podcast_guest", fit_reason: "covers mobility founders", contact_email: "Maria@Pod.Example" },
  place_type: "podcast_guest", draft: { parts: [], placeholders: [] }, guard: { passed: true, warnings: [] }, provider_receipt: null, created_at: "2026-12-01T10:00:00Z", ...over });
assert.ok(isEmailItem(row(1)), "podcast guest request is an email item");
assert.ok(!isEmailItem(row(2, { place: { name: "Crunchbase", item_type: "listing" }, place_type: "directory_listing" })), "a listing is not");
assert.equal(recipientOf(row(1)).to, "maria@pod.example", "the address given on purpose, normalised");
assert.equal(recipientOf(row(3, { place: { name: "X", item_type: "editor_email", access: "Write to editor@x.example or news@x.example" } })).reason, "several_addresses", "one recipient per email");
assert.equal(recipientOf(row(4, { place: { name: "X", item_type: "editor_email", access: "Pitch via editor@x.example" } })).to, "editor@x.example");
assert.equal(recipientOf(row(5, { place: { name: "X", item_type: "editor_email", contact_email: "noreply@x.example" } })).reason, "no_address", "never a no-reply address");

// ---- the email --------------------------------------------------------------------------------------------------------
const url = await optOutUrl({ SUPABASE_SERVICE_ROLE_KEY: "k".repeat(40) }, id(1), "toh");
const e = buildEmail(row(1), { name: "Aloya CY", replyTo: "Sam@Aloya.cy" }, "maria@pod.example", url);
assert.deepEqual(e.to, ["maria@pod.example"], "one recipient"); assert.deepEqual(e.reply_to, ["sam@aloya.cy"], "Reply-To is the customer");
assert.equal(e.from, "Aloya CY via PRmonster <scan@stauniverse.tech>", "sending identity with the customer's name");
assert.ok(e.text.startsWith("Hi Maria,") && e.text.includes(url) && /Replies go straight to Aloya CY/.test(e.text), "plain text first with the opt-out line");
assert.ok(e.headers["List-Unsubscribe"].includes(url) && e.headers["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click", "List-Unsubscribe");
assert.ok(!/<img|track|pixel/i.test(e.html), "no images, no tracking");
assert.ok(!/[\u2013\u2014]/.test(e.text + e.subject), "no dashes");
assert.ok(await optOutValid({ SUPABASE_SERVICE_ROLE_KEY: "k".repeat(40) }, id(1), "toh", new URL(url).searchParams.get("t")!), "opt-out link signs");
assert.ok(!(await optOutValid({ SUPABASE_SERVICE_ROLE_KEY: "k".repeat(40) }, id(1), "other", new URL(url).searchParams.get("t")!)), "and only for its address");

// ---- decide: autonomy gating, suppression, dedupe, caps, quiet hours --------------------------------------------------
const base = (over: Partial<DecideIn> = {}): DecideIn => ({ o: row(1), mode: "ask_first", plan: "starter", stopped: false, live: false, now: NOW, to: "maria@pod.example",
  suppressed: false, recentToSame: false, usedToday: 0, caps: S, ...over });
assert.equal(decide(base()).reason, "waiting_for_you", "Ask me first: no yes, no email");
assert.equal(decide(base({ o: row(1, { state: "approved", approved_hash: "h1" }) })).act, "dry_run", "approved + flags off = dry run");
assert.equal(decide(base({ o: row(1, { state: "approved", approved_hash: "OLD" }) })).reason, "waiting_for_you", "a yes to other words is no yes");
assert.equal(decide(base({ o: row(1, { state: "approved", approved_hash: "h1" }), live: true })).act, "send", "both flags on: send");
const ap = decide(base({ mode: "send_on_my_behalf" })); assert.equal(ap.act, "dry_run"); assert.equal(ap.via, "autopilot", "Send on my behalf: passes every check, goes without asking");
assert.match(decide(base({ mode: "send_on_my_behalf", o: row(1, { guard: { passed: false } }) })).reason, /waiting_for_you:fact_check/, "failed fact check waits for a yes");
assert.match(decide(base({ mode: "send_on_my_behalf", o: row(1, { place: { ...row(1).place, fit_reason: null } }) })).reason, /fit/, "no fit, no autopilot");
assert.match(decide(base({ mode: "send_on_my_behalf", o: row(1, { place: { ...row(1).place, item_type: "journalist_email" }, place_type: "journalist_email" }) })).reason, /journalist_needs_yes/, "journalist emails always wait for a yes");
assert.deepEqual(autopilotChecks(row(1, { draft: { placeholders: ["[x]"] } })).failed, ["gaps_open"]);
const A = (over: Partial<DecideIn>) => decide(base({ o: row(1, { state: "approved", approved_hash: "h1" }), ...over }));
assert.equal(A({ suppressed: true }).reason, "opted_out", "suppressed address: never");
assert.equal(A({ recentToSame: true }).reason, "recently_contacted", "per-recipient dedupe");
assert.equal(A({ usedToday: S.emails_per_day }).reason, "daily_cap", "Starter daily cap");
assert.equal(A({ usedToday: S.emails_per_day, caps: P }).act, "dry_run", "Pro has more room");
assert.equal(A({ to: null, toReason: "no_address" }).reason, "no_address");
assert.equal(A({ stopped: true }).reason, "stopped"); assert.equal(A({ plan: null }).reason, "no_plan");
assert.equal(A({ o: row(1, { state: "approved", approved_hash: "h1", provider_receipt: { send: { status: "would_send", hash: "h1" } } }) }).reason, "already_done", "one dry run per version");
assert.equal(A({ o: row(1, { state: "approved", approved_hash: "h1", provider_receipt: { send: { status: "sent", hash: "h1" } } }), live: true }).reason, "already_done", "never twice");
// quiet hours: 22:00 in Lisbon on a Monday -> 08:00 Tuesday there; unknown zone -> no quiet hours
const late = new Date("2026-12-07T22:00:00Z");
assert.equal(quietUntil(late, "Europe/Lisbon")?.toISOString(), "2026-12-08T08:00:00.000Z", "quiet hours by recipient zone");
assert.equal(quietUntil(late, null), null); assert.equal(quietUntil(NOW, "Europe/Lisbon"), null, "10:00 Lisbon is fine");
assert.equal(quietUntil(new Date("2026-12-05T12:00:00Z"), "Europe/Lisbon")?.toISOString(), "2026-12-07T08:00:00.000Z", "weekends wait for Monday");
const q = A({ o: row(1, { state: "approved", approved_hash: "h1", place: { ...row(1).place, tz: "Europe/Lisbon" } }), now: late }); assert.equal(q.act, "defer"); assert.equal(q.reason, "quiet_hours");
assert.equal(sendLive({ SUBMISSIONS_LIVE: "true" }), false); assert.equal(sendLive({ EMAIL_SEND_LIVE: "true" }), false); assert.equal(sendLive({ SUBMISSIONS_LIVE: "true", EMAIL_SEND_LIVE: "true" }), true, "both flags");

// ---- a tiny PostgREST stand-in ---------------------------------------------------------------------------------------
function fakeDb(T: Record<string, Obj[]>, plan: string | null = "starter") {
  const val = (r: Obj, col: string) => { const m = col.split(/->>|->/); let v: any = r[m[0]]; for (const k of m.slice(1)) v = v == null ? undefined : v[k]; return v; };
  const match = (r: Obj, q: string) => q.split("&").every((kv) => {
    const i = kv.indexOf("="); const k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1));
    if (["select", "order", "limit", "on_conflict"].includes(k)) return true;
    const x = val(r, k);
    if (v.startsWith("eq.")) return String(x) === v.slice(3);
    if (v.startsWith("in.(")) return v.slice(4, -1).split(",").includes(String(x));
    if (v === "not.is.null") return x != null; if (v === "is.null") return x == null; if (v === "is.true") return x === true;
    if (v.startsWith("lte.")) return String(x) <= v.slice(4); if (v.startsWith("gt.")) return String(x) > v.slice(3);
    return true; });
  const events: Obj[] = []; const sent: Obj[] = [];
  const db = {
    events, sent,
    async select(t: string, q: string) { const rows = (T[t] ?? []).filter((r) => match(r, q)); if (t === "audit_log" && q.includes("order=at.desc")) return [...rows].reverse().slice(0, 1); return rows.map((r) => ({ ...r })); },
    async insert(t: string, rows: any, opts?: Obj) { const list = Array.isArray(rows) ? rows : [rows]; T[t] = T[t] ?? []; const out: Obj[] = [];
      for (const r of list) {
        if (t === "outreach" && T.outreach.some((x) => x.operation_key === r.operation_key)) { const e: any = new Error("dup"); e.code = "23505"; throw e; }
        if (t === "suppressions" && T.suppressions.some((x) => x.contact_hash === r.contact_hash && x.channel === r.channel)) continue;
        const n = { id: r.id ?? `f0000000-0000-4000-8000-${String(T[t].length + 1).padStart(12, "0")}`, body_hash: t === "outreach" ? `fu-${r.operation_key}` : undefined, at: new Date().toISOString(), ...r };
        T[t].push(n); out.push({ ...n }); }
      return out; },
    async update(t: string, q: string, p: Obj) { const out: Obj[] = []; for (const r of T[t] ?? []) if (match(r, q)) { Object.assign(r, p); out.push({ ...r }); } return out; },
    async rpc(fn: string, a: Obj) { if (fn === "subject_plan") return plan; if (fn === "append_subject_event") { events.push(a); return 1; } return null; },
  };
  return db;
}
const mailer = (log: Obj[]) => ({ send: async (e: Obj, key: string) => { log.push({ e, key }); return { ok: true, id: `re_${log.length}abcdefgh` }; } });

// ---- dry run: flags off, an approved item is built, logged and marked; nothing goes out ------------------------------
{
  const T: Record<string, Obj[]> = { subjects: [{ id: SUBJ, display_name: "Aloya CY", owner_user_id: OWNER, active_scan_id: null }], scans: [], audit_log: [], kill_switches: [], suppressions: [],
    outreach: [row(1, { state: "approved", approved_hash: "h1" }), row(2), row(3, { place: { name: "Crunchbase", item_type: "listing" }, place_type: "directory_listing", state: "approved", approved_hash: "h3" })] };
  const db = fakeDb(T); const out: Obj[] = []; const logs: unknown[] = [];
  const r = await runSendDesk(db as any, {}, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: NOW, log: (x) => logs.push(x) });
  assert.equal(r.live, false); assert.equal(out.length, 0, "dry run sends nothing");
  const o1 = T.outreach[0]; assert.equal(o1.provider_receipt.send.status, "would_send", "marked would send"); assert.equal(o1.state, "approved", "state untouched");
  assert.equal(o1.provider_receipt.send.preview.subject, "A guest for your show"); assert.ok(o1.provider_receipt.send.preview.text.includes("/api/email/opt-out"), "the exact email is kept");
  assert.equal(o1.provider_receipt.send.to_domain, "pod.example"); assert.equal(o1.provider_receipt.send.to_hash, await recipientHash("maria@pod.example"));
  assert.equal(T.outreach[1].provider_receipt, null, "Ask me first: the unapproved item is not touched");
  assert.equal(T.outreach[2].provider_receipt, null, "a listing is not the send desk's");
  assert.equal(logs.length, 1); assert.ok(T.audit_log.some((a) => a.action === "send.dry_run"));
  assert.match(db.events[0].p_message, /ready to send\. Sending starts when your team goes live\./);
  const again = await runSendDesk(db as any, {}, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: NOW, log: () => null });
  assert.equal(again.results[0].reason, "already_done", "idempotent per version");

  // autonomy: Send on my behalf picks the waiting item too (still a dry run)
  await setAutonomy(db as any, SUBJ, OWNER, "send_on_my_behalf");
  assert.equal(await readAutonomy(db as any, SUBJ), "send_on_my_behalf");
  const ar = await runSendDesk(db as any, {}, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: NOW, log: () => null });
  // row 2 has the same recipient as row 1, which was just "written to": per-recipient dedupe holds it.
  assert.deepEqual(ar.results.find((x: Obj) => x.id === id(2)), { id: id(2), act: "hold", reason: "recently_contacted", via: "autopilot" });
  assert.equal(T.outreach[1].provider_receipt.send.status, "held");
  assert.equal(out.length, 0);
}

// ---- live: both flags, approved item goes out once through the mailer; autopilot writes the approval first -----------
{
  const T: Record<string, Obj[]> = { subjects: [{ id: SUBJ, display_name: "Aloya CY", owner_user_id: OWNER, active_scan_id: null }], scans: [], audit_log: [], kill_switches: [], suppressions: [], approvals: [],
    outreach: [row(1, { state: "approved", approved_hash: "h1" }), row(2, { place: { ...row(1).place, contact_email: "other@show.example" } })] };
  const db = fakeDb(T, "pro"); const out: Obj[] = [];
  await setAutonomy(db as any, SUBJ, OWNER, "send_on_my_behalf");
  const env = { SUBMISSIONS_LIVE: "true", EMAIL_SEND_LIVE: "true", SUPABASE_SERVICE_ROLE_KEY: "k".repeat(40) };
  const r = await runSendDesk(db as any, env, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: NOW, log: () => null });
  assert.equal(r.live, true); assert.equal(out.length, 2, "two emails, one each");
  assert.deepEqual(out.map((x) => x.e.to[0]).sort(), ["maria@pod.example", "other@show.example"]);
  assert.ok(out.every((x) => x.key.startsWith("send-")), "idempotency key per item and version");
  assert.equal(T.outreach[0].state, "sent"); assert.equal(T.outreach[1].state, "sent");
  assert.equal(T.outreach[1].approved_hash, "h2", "autopilot recorded the approval of these exact words");
  assert.ok(T.audit_log.some((a) => a.action === "send.autopilot_approved"));
  const again = await runSendDesk(db as any, env, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: NOW, log: () => null });
  assert.equal(out.length, 2, "never twice"); assert.equal(again.items, 0);

  // ---- follow-ups: one, after N days, never after a reply
  assert.equal(followUpDue(T.outreach[0], S, NOW), false, "not before N days");
  const later = new Date(NOW.getTime() + (S.follow_up_after_days + 1) * 86400e3);
  assert.equal(followUpDue(T.outreach[0], S, later), true);
  const reqs: Obj[] = [];
  const fr = await runFollowUps(db as any, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: later }, async (e) => { reqs.push(e); });
  assert.equal(fr.results.filter((x: Obj) => x.follow_up).length, 2, "one follow-up per thread");
  const fu = T.outreach.filter((x) => x.origin === "follow_up"); assert.equal(fu.length, 2);
  assert.match(fu[0].subject_line, /^Re: /); assert.ok(!/[\u2013\u2014]/.test(fu[0].body), "follow-up has no dashes");
  assert.ok(T.approvals.length === 2 && T.approvals.every((a) => a.kind === "follow_up"), "Ask me first card for each follow-up");
  const fr2 = await runFollowUps(db as any, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: later }, async () => null);
  assert.equal(fr2.results.filter((x: Obj) => x.follow_up).length, 0, "at most one follow-up");
  // a reply on thread 1 stops its follow-up
  await markReplied(db as any, T.outreach[0], "manual", later);
  assert.equal(T.outreach[0].provider_receipt.send.status, "replied");
  assert.equal(fu.find((x) => x.place.follow_up_of === id(1))!.state, "cancelled", "reply withdraws the follow-up");
  assert.equal(followUpDue(T.outreach[0], S, new Date(later.getTime() + 30 * 86400e3)), false, "no follow-up after a reply");
  // the other follow-up goes out (autopilot, live) in a later run; dedupe lets the same thread through
  const fr3 = await runSendDesk(db as any, env, { emailOf: async () => "sam@aloya.cy", mailer: mailer(out), now: later, log: () => null });
  assert.equal(out.length, 3, "the one remaining follow-up went out"); assert.ok(fr3.results.some((x: Obj) => x.act === "sent"));
  assert.match(out[2].e.subject, /^Re: /);

  // ---- webhooks: bounce suppresses, and a suppressed address is never written to again
  const pid = T.outreach[1].provider_receipt.send.provider_id;
  await handleResendEvent(db as any, { type: "email.bounced", created_at: later.toISOString(), data: { email_id: pid, bounce: { type: "Permanent" } } });
  assert.equal(T.outreach[1].provider_receipt.send.status, "bounced");
  assert.ok(T.suppressions.some((s) => s.contact_hash === T.outreach[1].provider_receipt.send.to_hash && s.reason === "bounce"), "bounce suppresses");
  assert.equal((await handleResendEvent(db as any, { type: "email.delivered", data: { email_id: "re_not_ours_123" } })).ignored, "not_ours");
  const sum = outSummary(T.outreach); assert.ok(sum.sent >= 2 && sum.replied === 1 && sum.bounced === 1, "summary counts");
  assert.ok(!/[\u2013\u2014]/.test(sum.line));
  // opt-out via the signed link
  const T2: Record<string, Obj[]> = { outreach: [row(9, { provider_receipt: { send: { status: "sent", to_hash: "abc" } } })], suppressions: [] };
  const db2 = fakeDb(T2); const u = await optOutUrl(env, id(9), "abc");
  assert.equal(await optOut(db2 as any, env, id(9), "wrong"), false);
  assert.equal(await optOut(db2 as any, env, id(9), new URL(u).searchParams.get("t")!), true);
  assert.equal(T2.suppressions[0].reason, "unsubscribe");
}

// ---- Resend (svix) signature --------------------------------------------------------------------------------------
{
  const secretRaw = crypto.getRandomValues(new Uint8Array(24)); const secret = "whsec_" + btoa(String.fromCharCode(...secretRaw));
  const body = JSON.stringify({ type: "email.delivered", data: { email_id: "x" } }); const ts = String(Math.floor(NOW.getTime() / 1000));
  const k = await crypto.subtle.importKey("raw", secretRaw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`msg_1.${ts}.${body}`)))));
  assert.equal(await verifySvix(secret, { id: "msg_1", ts, sig: `v1,${sig}` }, body, NOW.getTime()), true, "valid signature");
  assert.equal(await verifySvix(secret, { id: "msg_1", ts, sig: `v1,${sig}` }, body + " ", NOW.getTime()), false, "tampered body");
  assert.equal(await verifySvix(secret, { id: "msg_1", ts, sig: `v1,${sig}` }, body, NOW.getTime() + 3600e3), false, "old timestamp");
  assert.equal(await verifySvix("", { id: "a", ts, sig: "v1,x" }, body), false, "no secret, no entry");
}

// ---- "needs you": urgency, bundling, caps, email copy -----------------------------------------------------------------
{
  const a = (n: number, over: Partial<Ask> = {}): Ask => ({ id: id(n), subject_id: SUBJ, kind: "proof", title: `Thing ${n}`, dedupe_key: `k${n}`, state: "open", created_at: `2026-12-0${n}T00:00:00Z`, ...over });
  assert.equal(isUrgent({ due_at: new Date(NOW.getTime() + 24 * 3600e3).toISOString() }, NOW), true, "due inside 48 hours is urgent");
  assert.equal(isUrgent({ due_at: new Date(NOW.getTime() + 72 * 3600e3).toISOString() }, NOW), false);
  const open = [a(1), a(2, { kind: "manual_step" })];
  assert.equal(pickNotify(open, { all: 0, urgent: 0 }, S, 14, NOW), null, "not urgent: waits for the digest hour");
  assert.equal(pickNotify(open, { all: 0, urgent: 0 }, S, 9, NOW)!.asks.length, 2, "bundled into one email at the digest hour");
  assert.equal(pickNotify(open, { all: S.needs_you_per_day, urgent: 0 }, S, 9, NOW), null, "daily cap");
  const withUrgent = [...open, a(3, { kind: "deadline", urgent: true })];
  const u = pickNotify(withUrgent, { all: S.needs_you_per_day, urgent: 0 }, S, 14, NOW)!;
  assert.equal(u.urgent, true); assert.equal(u.asks.length, 3, "urgent goes at once and takes the waiting ones along"); assert.equal(u.asks[0].kind, "deadline", "urgent first");
  assert.equal(pickNotify(withUrgent, { all: 0, urgent: S.needs_you_urgent_per_day }, S, 14, NOW), null, "urgent cap");
  assert.equal(pickNotify([a(4, { notified_at: "2026-12-07T09:00:00Z" })], { all: 0, urgent: 0 }, S, 9, NOW), null, "never mailed twice");
  const m = needsYouEmail({ subjectName: "Aloya CY", asks: withUrgent, link: "https://prmonster.stauniverse.tech/app/needs-you", urgent: true }, NOW);
  assert.equal(m.subject, "Your team needs you for three things"); assert.equal(needsHead(1), "Your team needs you for one thing");
  assert.ok(m.html.includes("Stop press") && m.html.includes("Open Today") && m.html.includes(ASK.deadline.kicker), "Front Page layout, kicker per kind");
  assert.ok(!/[\u2013\u2014]/.test(m.text + m.subject + m.html.replace(/<style[\s\S]*?<\/style>/g, "")), "no dashes in the needs-you email");
  assert.ok(!/pitch/i.test(m.text), "VISION wording");
  // the asks table is not there yet: createAsk answers migration_pending and nothing breaks
  _resetAsksReady();
  const none = { select: async () => { const e: any = new Error("relation does not exist"); e.code = "PGRST205"; throw e; }, insert: async () => [], update: async () => [] };
  assert.deepEqual(await createAsk(none as any, null, { subject_id: SUBJ, kind: "proof", title: "Your logo", dedupe_key: "logo" }), { ok: false, error: "migration_pending" });
  _resetAsksReady();
  assert.match(asksMain([{ ...a(1), id: id(1) }], false), /Send it/); assert.match(asksMain([], true), /Nothing needs you right now/);
}

// ---- Review panel copy ----------------------------------------------------------------------------------------------
{
  const h = sendPanel(SUBJ, "ask_first", [row(1, { provider_receipt: { send: { status: "would_send" } } })], "starter", false);
  assert.ok(h.includes("Ask me first") && h.includes("Send on my behalf") && h.includes(`Up to ${S.emails_per_day} a day.`) && h.includes('value="ask_first" checked'), "autonomy options, default ask first");
  assert.ok(h.includes("Out the door") && h.includes("Sending starts when your team goes live"), "out the door with VISION wording");
  assert.ok(!/[\u2013\u2014]/.test(h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, "")), "no dashes in the panel");
  assert.equal(sendPanel(null, "ask_first", [], null, false), "");
}
console.log("send-desk.test: ok");
