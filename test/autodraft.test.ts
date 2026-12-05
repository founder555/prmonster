/** Phase 2 autodrafts: caps, dedupe, route order, Pro-only journalists, allowlist, cards written by the desks, digest. */
import assert from "node:assert/strict";
import { allowlisted, pickForToday, refitQueued, routeFor, runDispatch, runMatchPlan, seedsFromBrief, briefRewriteAllowed, proSubjects, proFirst, type QueueMatch } from "../src/lib/autodraft.ts";
import { PLAN_CAPS } from "../src/lib/plan-caps.ts";
import { requestItemApproval, closeItemCard, decideApproval } from "../src/lib/approvals.ts";
import { founderGuard } from "../src/agents/firm/brief.ts";
import { digestEmail, localParts, runDigest, type ApprovalNotifier } from "../src/lib/approval-notify.ts";

const SID = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// ---- allowlist: empty = nobody
assert.equal(allowlisted({}, SID), false); assert.equal(allowlisted({ AUTODRAFT_SUBJECTS: "" }, SID), false);
assert.equal(allowlisted({ AUTODRAFT_SUBJECTS: ` x, ${SID.toUpperCase()} ` }, SID), true); assert.equal(allowlisted({ AUTODRAFT_SUBJECTS: "*" }, SID), true);

// ---- seeds: plan order first, then team, then verified bank rows only (dead / pay to play / unverified never match)
const content = {
  strategy: { destinations: [{ name: "Map", url: "https://map.example/x/" }, { name: "Mail", url: "https://mail.example" }] },
  firm: { profile: { entity_kind: "company", segments: ["saas", "professional_expert"], topics: ["developer tools"], regions: ["Germany"], one_line: "Code review SaaS." }, places: {
    team: [{ id: id(1), name: "Mail", url: "https://mail.example", category: "press_outlet" }, { id: id(2), name: "Pod", url: "https://pod.example", category: "podcast" },
      { id: id(3), name: "Map", url: "https://www.map.example/x", category: "listing_directory" }],
    bank: [{ id: id(10), name: "Easy", url: "https://easy.example", category: "listing_directory" }, { id: id(11), name: "Dead", url: "https://dead.example", category: "listing_directory" },
      { id: id(12), name: "Pay", url: "https://pay.example", category: "listing_directory" }, { id: id(13), name: "Map dup", url: "https://map.example/x", category: "listing_directory" },
      { id: id(14), name: "Cyprus Startup Directory", url: "https://cy.example", category: "listing_directory", how_to: "List Samuel's startup" },
      { id: id(15), name: "Expert Voices", url: "https://experts.example", category: "listing_directory" }] } },
};
const dests = new Map<string, any>([
  [id(10), { id: id(10), name: "Easy", official_url: "https://easy.example", category: "listing_directory", verify_status: "verified", difficulty: "easy", submit_url: "https://easy.example/submit", segments: ["saas"], geographies: ["global"] }],
  [id(14), { id: id(14), name: "Cyprus Startup Directory", official_url: "https://cy.example", category: "listing_directory", verify_status: "verified", segments: ["saas", "startup_founder"], geographies: ["global"] }],
  [id(15), { id: id(15), name: "Expert Voices", official_url: "https://experts.example", category: "listing_directory", verify_status: "verified", segments: ["professional_expert"], geographies: ["global"] }],
  [id(11), { id: id(11), category: "listing_directory", verify_status: "dead" }],
  [id(12), { id: id(12), category: "listing_directory", verify_status: "verified", pay_to_play: true }],
  [id(13), { id: id(13), category: "listing_directory", verify_status: "verified" }],
]);
const seeds = seedsFromBrief(content, dests);
assert.deepEqual(seeds.map((s) => s.opportunity_id ?? s.destination_id), [id(3), id(1), id(2), id(10)], "plan order, then team, then verified bank; dup url dropped");
assert.deepEqual(seeds.map((s) => s.route_kind), ["listing", "journalist", "other", "listing"]);
// 2026-12-05 fit gate: a Cyprus place (tagged global) and a row sharing only professional_expert never seed; the bank reason
// is written for this subject, never the row's how_to (another subject's wording).
assert.ok(!seeds.some((x) => x.destination_id === id(14) || x.destination_id === id(15)));
assert.match(String(seeds.find((x) => x.destination_id === id(10))!.reason), /^It takes entries from anywhere/);
assert.equal(seedsFromBrief({ ...content, firm: { ...content.firm, profile: undefined } }, dests).filter((x) => x.destination_id).length, 0, "no profile = no shared places");

// ---- pick: route order (easy listing first, journalists last), cap, busy places skipped, journalists only on Pro
const q = (n: number, kind: any, diff: any, state = "queued", extra: Partial<QueueMatch> = {}): QueueMatch => ({ id: id(n), route_kind: kind, difficulty: diff, state, destination_id: null, opportunity_id: id(n), rank: n, ...extra });
const queue = [q(1, "journalist", null), q(2, "other", null), q(3, "listing", "hard"), q(4, "listing", "easy"), q(5, "other", "easy")];
let r = pickForToday(queue, { left: 3, journalists: false, busy: () => false });
assert.deepEqual(r.pick.map((m) => m.id), [id(4), id(3), id(5)], "easy listing, hard listing, then other routes");
r = pickForToday(queue, { left: 10, journalists: false, busy: (m) => m.id === id(4) });
assert.ok(!r.pick.some((m) => m.route_kind === "journalist"), "Starter: no journalist drafts");
assert.ok(r.skipped.some((s) => s.id === id(1) && s.why === "journalist_pro_only"));
assert.ok(r.skipped.some((s) => s.id === id(4) && s.why === "already_drafted"), "dedupe: a place with a live draft is skipped");
r = pickForToday(queue, { left: 10, journalists: true, busy: () => false });
assert.equal(r.pick[r.pick.length - 1].route_kind, "journalist", "Pro: journalists, last");
assert.equal(pickForToday(queue, { left: 0, journalists: true, busy: () => false }).pick.length, 0);
// own scan finds before shared bank places (Sam 2026-12-05): a team podcast beats an easy bank listing; journalists stay last
{ const mixed = [q(30, "listing", "easy", "queued", { destination_id: id(30), opportunity_id: null }), q(31, "other", null), q(32, "journalist", null)];
  assert.deepEqual(pickForToday(mixed, { left: 3, journalists: true, busy: () => false }).pick.map((m) => m.id), [id(31), id(30), id(32)]); }

// ---- route: verified form listing -> Submission Desk (dry run), else Pitch Desk; desk off -> Pitch Desk
const ml = q(10, "listing", "easy", "queued", { destination_id: id(10), opportunity_id: null });
assert.equal(routeFor(ml, dests.get(id(10)), true), "submission");
assert.equal(routeFor(ml, dests.get(id(10)), false), "pitch");
assert.equal(routeFor(ml, { ...dests.get(id(10)), verify_status: "needs_review" }, true), "pitch");
assert.equal(routeFor(q(2, "other", null), undefined, true), "pitch");

// ---- an in-memory PostgREST + the DB functions the dispatcher calls (usage_consume mirrors migration 29's rules)
type Row = Record<string, any>;
function makeDb(plan: string | null, T: Record<string, Row[]>) {
  const val = (v: string) => decodeURIComponent(v).replace(/^"|"$/g, "");
  const matchQ = (r: Row, qs: string) => {
    for (const part of qs.split("&")) { const i = part.indexOf("="); if (i < 0) continue; const k = part.slice(0, i); const rest = part.slice(i + 1);
      if (["select", "order", "limit", "or"].includes(k)) continue;
      const [op, ...vv] = rest.split("."); let v = vv.join(".");
      if (op === "eq" && String(r[k]) !== val(v)) return false;
      if (op === "is" && v === "null" && r[k] != null) return false; if (op === "is" && v === "true" && r[k] !== true) return false;
      if (op === "not" && v.startsWith("is.null") && r[k] == null) return false;
      if (op === "in" && !v.replace(/^\(|\)$/g, "").split(",").includes(String(r[k]))) return false;
      if (op === "not" && v.startsWith("in.")) { v = v.slice(3); if (v.replace(/^\(|\)$/g, "").split(",").includes(String(r[k]))) return false; } }
    return true; };
  let seq = 100; const sends: any[] = [];
  const db: any = {
    T, sends,
    select: async (t: string, qs: string) => (T[t] ?? []).filter((r) => matchQ(r, qs)).map((r) => ({ ...r })),
    insert: async (t: string, row: any) => { const rows = Array.isArray(row) ? row : [row]; const out: Row[] = [];
      for (const x0 of rows) { const x = { id: id(++seq), ...x0 };
        if (t === "matches" && (T.matches ?? []).some((m) => m.subject_id === x.subject_id && ((x.destination_id && m.destination_id === x.destination_id) || (x.opportunity_id && m.opportunity_id === x.opportunity_id)))) throw Object.assign(new Error("dup"), { code: "23505" });
        if (t === "matches" && x.route_kind === "journalist" && x.state === "queued" && plan !== "pro") throw Object.assign(new Error("PM007"), { code: "PM007" });
        if (t === "outreach" && (T.outreach ?? []).some((o) => o.operation_key === x.operation_key)) throw Object.assign(new Error("dup"), { code: "23505" });
        if (t === "approvals" && (T.approvals ?? []).some((a) => a.kind === x.kind && a.ref_id === x.ref_id && a.state === "pending")) throw Object.assign(new Error("dup"), { code: "23505" });
        if (t === "approval_digests" && (T.approval_digests ?? []).some((a) => a.subject_id === x.subject_id && a.local_day === x.local_day)) throw Object.assign(new Error("dup"), { code: "23505" });
        if (t === "approvals") x.state ??= "pending";
        (T[t] ??= []).push(x); out.push({ ...x }); }
      return out; },
    update: async (t: string, qs: string, p: any) => { const out: Row[] = []; for (const r of T[t] ?? []) if (matchQ(r, qs)) { Object.assign(r, p); out.push({ ...r }); } return out; },
    rpc: async (fn: string, a: any) => {
      if (fn === "subject_plan") return plan;
      if (fn === "plan_allows") return plan === "pro" && a.p_key === "journalist_pitching";
      if (fn === "append_subject_event") { (T.subject_events ??= []).push({ subject_id: a.p_subject, actor: a.p_actor, message: a.p_message }); return 1; }
      if (fn === "usage_consume") {
        if (!plan) return [{ ok: false, used: null, cap: null, reason: "no_active_plan" }];
        const cap = (T.plan_limits ?? []).find((l) => l.plan === plan && l.key === a.p_key)?.value;
        let c = (T.usage_counters ??= []).find((u) => u.subject_id === a.p_subject && u.key === a.p_key && u.period_start === a.p_period_start);
        if (!c) { c = { subject_id: a.p_subject, key: a.p_key, period_start: a.p_period_start, used: 0 }; T.usage_counters.push(c); }
        if (cap != null && c.used + a.p_n > cap) return [{ ok: false, used: c.used, cap, reason: "limit_reached" }];
        c.used += a.p_n; return [{ ok: true, used: c.used, cap: cap ?? null, reason: cap == null ? "no_cap_set" : "ok" }];
      }
      throw new Error(`rpc ${fn}`);
    },
  };
  const send = async (e: any) => { sends.push(e); return null; };
  return { db, send };
}
const LIMITS = [
  { plan: "starter", key: "drafts_per_day", value: 3 }, { plan: "pro", key: "drafts_per_day", value: 5 },
  { plan: "starter", key: "drafts_per_month", value: 30 }, { plan: "pro", key: "drafts_per_month", value: 80 },
  { plan: "starter", key: "brief_rewrites_per_day", value: 3 }, { plan: "pro", key: "brief_rewrites_per_day", value: 3 },
];
const bigBrief = { strategy: { destinations: [] }, firm: { places: { team: [
  { id: id(1), name: "Newsroom", url: "https://news.example", category: "press_outlet" },
  ...[2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: id(n), name: `Pod ${n}`, url: `https://pod${n}.example`, category: "podcast" })),
], bank: [{ id: id(20), name: "Easy dir", url: "https://easy.example", category: "listing_directory" }] },
  profile: { entity_kind: "company", segments: ["saas"], topics: ["developer tools"], regions: ["global"], one_line: "A SaaS." } } };
/** Fake judge (judgeBatch's llm.json): keeps every shared place at fit 4 unless its name is in `drop`. */
const judge = (drop: string[] = []) => ({ configured: true, json: async (o: any) => { const u = String(o.messages[1].content);
  const ids = [...u.matchAll(/^### (\d+)\n([^|]+)\|/gm)].map((m) => ({ id: m[1], name: m[2].trim() }));
  return { data: { ratings: ids.map((x) => ({ id: x.id, keep: !drop.includes(x.name), fit_score: drop.includes(x.name) ? 1 : 4, reason: drop.includes(x.name) ? "It lists AI tools only; you are an usher." : "Takes SaaS listings from anywhere.", quote: "", open_state: "unknown", open_quote: "", requirements: [] })) } }; } }) as any;
const world = (plan: string | null) => {
  const T: Record<string, Row[]> = {
    subjects: [{ id: SID, active_scan_id: "scan-1", owner_user_id: null, display_name: "Acme" }],
    scans: [{ id: "scan-1", owner_user_id: "user-1", timezone: "Asia/Nicosia" }],
    briefs: [{ id: "brief-1", scan_id: "scan-1", version: 3, content: bigBrief }],
    destinations: [{ id: id(20), name: "Easy dir", category: "listing_directory", verify_status: "verified", difficulty: "easy", submit_url: "https://easy.example/submit", official_url: "https://easy.example", segments: ["saas"], geographies: ["global"] }],
    plan_limits: LIMITS.map((l) => ({ ...l })), usage_counters: [], llm_usage_day: [], llm_caps: [{ key: "daily", value: 3000 }], kill_switches: [],
    matches: [], outreach: [], submissions: [], approvals: [], subject_events: [],
  };
  return makeDb(plan, T);
};
const ENV = { AUTODRAFT_SUBJECTS: SID, PITCH_DESK_ENABLED: "true", SUBMISSION_DESK_ENABLED: "true", AUTODRAFT_SUBMISSION_ROUTE: "true" };
const NOW = new Date("2026-12-02T06:00:00Z");

(async () => {
  // match-plan: idempotent; journalists stay proposed on Starter
  { const { db } = world("starter");
    const a0 = await runMatchPlan(db, SID);
    assert.equal(a0.created, 8, "no judge: the shared place is not queued"); assert.equal((a0 as any).deferred, 1, "...it waits for a judged run");
    const a = await runMatchPlan(db, SID, { llm: judge() }); const b = await runMatchPlan(db, SID, { llm: judge() });
    assert.equal(a.created, 1); assert.equal(b.created, 0, "second plan adds nothing (dedupe by subject x place)");
    assert.equal(db.T.matches.find((m: Row) => m.destination_id === id(20)).reason, "Takes SaaS listings from anywhere.", "the judge's reason, for this subject");
    assert.equal(db.T.matches.find((m: Row) => m.opportunity_id === id(1)).state, "proposed", "Starter journalist match waits as proposed");
    // dispatch: Starter cap 3 a day, easy listing first and to the Submission Desk, no journalist
    const d1: any = await runDispatch(db, (await world("starter")).send, ENV, SID, NOW);
    assert.equal(d1.started.length, 3, "Starter: 3 a day"); assert.ok(d1.started.every((x: any) => x.route === "pitch"), "own scan finds first (team podcasts), before the shared listing");
    assert.ok(!db.T.outreach.some((o: Row) => o.place_type === "journalist_email"), "no journalist draft on Starter");
    assert.ok(db.T.outreach.every((o: Row) => o.operation_key.startsWith("match:") && o.match_id), "draft rows carry match id");
    const d2: any = await runDispatch(db, async () => null, ENV, SID, NOW);
    assert.equal(d2.skipped, "cap_reached", "same day: cap holds");
    const d3: any = await runDispatch(db, async () => null, ENV, SID, new Date("2026-12-03T06:00:00Z"));
    assert.equal(d3.started.length, 3, "next day: 3 more");
    const places = db.T.outreach.map((o: Row) => o.destination); assert.equal(new Set(places).size, places.length, "never two drafts for one place");
    // month cap: 30 for Starter
    db.T.usage_counters.find((u: Row) => u.key === "drafts_per_month").used = 30;
    const d4: any = await runDispatch(db, async () => null, ENV, SID, new Date("2026-12-04T06:00:00Z"));
    assert.equal(d4.skipped, "cap_reached", "month cap holds");
  }
  // default (no AUTODRAFT_SUBMISSION_ROUTE): listings are drafted by the Pitch Desk so Review shows them; a community place
  // is a community post (Starter)
  { const { db } = world("starter"); (db.T.briefs[0].content as any) = { ...bigBrief, firm: { ...bigBrief.firm, places: { team: [], bank: bigBrief.firm.places.bank } } };
    await runMatchPlan(db, SID, { llm: judge() });
    const d: any = await runDispatch(db, async () => null, { ...ENV, AUTODRAFT_SUBMISSION_ROUTE: undefined }, SID, NOW);
    assert.equal(d.started[0].route, "pitch"); assert.equal(db.T.outreach[0].place_type, "directory_listing"); assert.equal(db.T.submissions.length, 0); }
  // a verified form listing goes to the Submission Desk in dry run when the route is on
  { const { db } = world("starter"); (db.T.briefs[0].content as any) = { ...bigBrief, firm: { ...bigBrief.firm, places: { team: [], bank: bigBrief.firm.places.bank } } };
    await runMatchPlan(db, SID, { llm: judge() }); const d: any = await runDispatch(db, async () => null, ENV, SID, NOW);
    assert.equal(d.started[0].route, "submission"); assert.equal(db.T.submissions[0].mode, "dry_run"); assert.equal(db.T.submissions[0].match_id, d.started[0].match_id); }
  // the judge rules a shared place out for this subject: kept as a skipped match with its reason, never queued or drafted
  { const { db } = world("starter"); (db.T.briefs[0].content as any) = { ...bigBrief, firm: { ...bigBrief.firm, places: { team: [], bank: bigBrief.firm.places.bank } } };
    await runMatchPlan(db, SID, { llm: judge(["Easy dir"]) }); const m = db.T.matches.find((x: Row) => x.destination_id === id(20));
    assert.equal(m.state, "skipped"); assert.equal(m.blocked_reason, "not_a_fit"); assert.match(m.reason, /^Left out: It lists AI tools only/);
    assert.equal(((await runDispatch(db, async () => null, ENV, SID, NOW)) as any).skipped, "nothing_queued"); }
  // a shared place queued before the gate (Kate's) is checked again at dispatch and skipped, not drafted
  { const { db } = world("starter"); db.T.briefs[0].content = { ...bigBrief, firm: { ...bigBrief.firm, places: { team: [], bank: [] }, profile: { entity_kind: "person", segments: ["professional_expert", "fintech"], topics: ["event support"], regions: ["Ghana"], one_line: "Usher in Accra." } } } as any;
    db.T.destinations.push({ id: id(21), name: "Alchemy Dapp Store", official_url: "https://www.alchemy.com/dapps/submit", category: "listing_directory", verify_status: "verified", segments: ["startup_founder", "professional_expert", "fintech"], geographies: ["global"] });
    db.T.matches.push({ id: id(60), subject_id: SID, destination_id: id(21), opportunity_id: null, route_kind: "listing", difficulty: null, rank: 1, state: "queued" });
    const d: any = await runDispatch(db, async () => null, ENV, SID, NOW);
    assert.equal(d.skipped, "nothing_queued"); assert.deepEqual(d.not_a_fit, [id(60)], "the whole queue is re-checked before picking");
    assert.equal(db.T.matches.find((x: Row) => x.id === id(60)).state, "skipped"); assert.equal(db.T.outreach.length, 0, "nothing drafted"); }
  // Kate (2026-12-05): Cyprus Startup Directory, tagged global, queued before the gate, against a Ghana subject, even with the
  // v3 profile that wrongly said startup_founder: skipped at dispatch with a reason written for her, never drafted; a fitting
  // Ghana place in the same queue still drafts.
  { const { db } = world("starter"); const kate = { entity_kind: "person", segments: ["professional_expert", "startup_founder"], topics: ["sales", "financial services", "event management", "customer retention"], regions: ["Ghana"],
      one_line: "Sales retention officer and founder of Glorious-Evince Executive Services based in Ghana." };
    db.T.briefs[0].content = { ...bigBrief, firm: { ...bigBrief.firm, places: { team: [], bank: [{ id: id(23), name: "Ghana Events Awards", url: "https://gea.example", category: "award" }] }, profile: kate } } as any;
    db.T.destinations.push({ id: id(22), name: "Cyprus Startup Directory", official_url: "https://cyprusstartups.example", category: "listing_directory", verify_status: "verified", segments: ["startup_founder", "professional_expert", "fintech"], geographies: ["global"] },
      { id: id(23), name: "Ghana Events Awards", official_url: "https://gea.example", category: "award", verify_status: "verified", segments: ["local_service"], audience_topics: ["event management"], geographies: ["GH"] });
    db.T.matches.push({ id: id(61), subject_id: SID, destination_id: id(22), opportunity_id: null, route_kind: "listing", difficulty: null, rank: 1, state: "queued" },
      { id: id(62), subject_id: SID, destination_id: id(23), opportunity_id: null, route_kind: "other", difficulty: null, rank: 2, state: "queued" });
    const d: any = await runDispatch(db, async () => null, ENV, SID, NOW);
    const m = db.T.matches.find((x: Row) => x.id === id(61));
    assert.equal(m.state, "skipped"); assert.equal(m.blocked_reason, "not_a_fit"); assert.match(m.reason, /CY/); assert.match(m.reason, /you are based in GH/);
    assert.ok(d.skipped.some((x: any) => x.id === id(61) && x.why === "not_a_fit")); assert.ok(!db.T.outreach.some((o: Row) => o.match_id === id(61)), "never drafted");
    assert.deepEqual(d.started.map((x: any) => x.match_id), [id(62)], "the Ghana place she fits still drafts");
    // recompose sweep: the same gate over every waiting shared place, team finds untouched
    db.T.matches.push({ id: id(63), subject_id: SID, destination_id: id(21), opportunity_id: null, route_kind: "listing", difficulty: null, rank: 3, state: "proposed" },
      { id: id(64), subject_id: SID, destination_id: null, opportunity_id: id(9), route_kind: "other", difficulty: null, rank: 4, state: "queued" });
    db.T.destinations.push({ id: id(21), name: "CSS Weekly", official_url: "https://css-weekly.com", category: "newsletter", verify_status: "verified", segments: ["creator", "education", "professional_expert"], geographies: ["global"] });
    const r = await refitQueued(db, SID, kate);
    assert.deepEqual(r.skipped.map((x) => x.name), ["CSS Weekly"]); assert.match(r.skipped[0].why, /developers and code/);
    assert.equal(db.T.matches.find((x: Row) => x.id === id(64)).state, "queued", "the subject's own team finds are not re-gated");
    assert.deepEqual(await refitQueued(db, SID, null), { checked: 0, kept: 0, skipped: [] }, "no profile = no change"); }
  // A skipped card takes its match out of awaiting_approval
  { const { db, send } = world("starter");
    db.T.matches.push({ id: id(70), subject_id: SID, destination_id: id(20), opportunity_id: null, route_kind: "listing", state: "awaiting_approval" });
    db.T.approvals.push({ id: id(71), subject_id: SID, kind: "outreach", ref_id: id(72), payload_hash: "h1", state: "pending", match_id: id(70) });
    const r: any = await decideApproval(db, send, { approvalId: id(71), userId: "user-1", decision: "rejected", shownHash: "h1", via: "app", reason: "not for me" });
    assert.equal(r.ok, true); const m = db.T.matches.find((x: Row) => x.id === id(70));
    assert.equal(m.state, "skipped"); assert.equal(m.blocked_reason, "customer_rejected"); assert.match(m.reason, /not for me/);
    db.T.matches.push({ id: id(73), subject_id: SID, destination_id: id(20), opportunity_id: null, route_kind: "listing", state: "awaiting_approval" });
    db.T.approvals.push({ id: id(74), subject_id: SID, kind: "outreach", ref_id: id(75), payload_hash: "h2", state: "pending", match_id: id(73) });
    db.T.outreach.push({ id: id(75), body_hash: "h2" });
    await decideApproval(db, send, { approvalId: id(74), userId: "user-1", decision: "approved", shownHash: "h2", via: "app" });
    assert.equal(db.T.matches.find((x: Row) => x.id === id(73)).state, "awaiting_approval", "approving leaves the match to the send path"); }
  // the classifier keeps startup_founder only with startup evidence (Kate's v3)
  { const ev = "Kate Adu-Frimpong is the Convenor and Founder of Glorious - Evince Executive Services (GEES), an event support and ushering agency for corporate and social events.";
    assert.deepEqual(founderGuard({ segments: ["professional_expert", "startup_founder"], one_line: "Sales retention officer and founder of Glorious-Evince Executive Services based in Ghana." }, ev), ["professional_expert", "local_service"]);
    assert.deepEqual(founderGuard({ segments: ["startup_founder", "fintech"] }, "Founder of a fintech startup that raised $2M seed round."), ["startup_founder", "fintech"]);
    assert.deepEqual(founderGuard({ segments: ["startup_founder", "mobile_app"] }, "Founder of Aloya."), ["startup_founder", "mobile_app"], "a product segment is evidence enough");
    assert.deepEqual(founderGuard({ segments: ["startup_founder"] }, "Founder of a family bakery."), ["local_service"]);
    assert.deepEqual(founderGuard({ segments: ["startup_founder"] }, "Founder."), ["professional_expert"]); }
  { const { db } = world("starter"); (db.T.briefs[0].content as any) = { strategy: {}, firm: { places: { team: [{ id: id(9), name: "Forum", url: "https://forum.example", category: "community" }], bank: [] } } };
    await runMatchPlan(db, SID); const d: any = await runDispatch(db, async () => null, ENV, SID, NOW);
    // 2026-12-05 (Sam, vision fix 3): only real journalist emails are Pro only; a community post stays on Starter.
    assert.equal(d.started.length, 1, "community post: drafted on Starter"); assert.ok(!d.skipped.some((x: any) => x.why === "journalist_pro_only"));
    assert.equal(db.T.outreach[0].place_type, "podcast_guest", "email-shaped format, not journalist_email"); assert.equal(db.T.outreach[0].place.item_type, "community_post"); }
  // Pro: 5 a day, journalists allowed (last)
  { const { db, send } = world("pro"); await runMatchPlan(db, SID, { llm: judge() });
    const d: any = await runDispatch(db, send, ENV, SID, NOW);
    assert.equal(d.started.length, 5, "Pro: 5 a day");
    assert.equal(db.T.matches.find((m: Row) => m.opportunity_id === id(1)).state, "queued", "Pro journalist match is queued");
    assert.ok(send && db.sends.every((e: Row) => e.id === `match:${e.data.match_id}`), "events carry idempotency id match:<id>");
    // all 9 over two days: the journalist comes last
    const d2: any = await runDispatch(db, send, ENV, SID, new Date("2026-12-03T06:00:00Z"));
    assert.equal(d2.started.length, 4); assert.equal(db.T.outreach[db.T.outreach.length - 1].place_type, "journalist_email", "journalists last");
  }
  // gates: not allowlisted, no plan, stopped, StaRouter day room
  { const { db } = world("starter"); await runMatchPlan(db, SID);
    assert.equal(((await runDispatch(db, async () => null, { ...ENV, AUTODRAFT_SUBJECTS: "" }, SID, NOW)) as any).skipped, "not_allowlisted");
    db.T.kill_switches.push({ scope: "tenant", key: SID, active: true });
    assert.equal(((await runDispatch(db, async () => null, ENV, SID, NOW)) as any).skipped, "stopped");
    db.T.kill_switches = [];
    db.T.llm_usage_day.push({ day: "2026-12-02", calls: 2992 });
    const d: any = await runDispatch(db, async () => null, ENV, SID, NOW);
    assert.equal(d.left_before, 1, "StaRouter daily cap: only the room for one more draft (5 calls)");
    db.T.llm_usage_day[0].calls = 3000;
    assert.equal(((await runDispatch(db, async () => null, ENV, SID, NOW)) as any).skipped, "cap_reached");
  }
  { const { db } = world(null); await runMatchPlan(db, SID);
    assert.equal(((await runDispatch(db, async () => null, ENV, SID, NOW)) as any).skipped, "no_active_plan"); }

  // brief rewrites: 3 a day for a paying subject, never capped without a plan
  { const { db } = world("starter");
    const rs = [];
    for (let i = 0; i < 4; i++) rs.push(await briefRewriteAllowed(db, SID, NOW));
    assert.deepEqual(rs, [true, true, true, false], "S7: 3 brief rewrites a day");
    assert.equal(await briefRewriteAllowed(db, SID, new Date("2026-12-03T01:00:00Z")), true, "next UTC day resets");
    const free = world(null); assert.equal(await briefRewriteAllowed(free.db, SID, NOW), true, "free briefs are not capped"); }
  // Pro is more of everything: 6 brief rewrites a day (PLAN_CAPS.pro), counted under its own key, capped in code
  { const { db } = world("pro"); const rs = [];
    for (let i = 0; i < PLAN_CAPS.pro.brief_rewrites_per_day + 1; i++) rs.push(await briefRewriteAllowed(db, SID, NOW));
    assert.deepEqual(rs, [...Array(PLAN_CAPS.pro.brief_rewrites_per_day).fill(true), false], "Pro: more brief rewrites than Starter");
    assert.ok(PLAN_CAPS.pro.brief_rewrites_per_day > PLAN_CAPS.starter.brief_rewrites_per_day);
    const ids = [id(1), id(2), id(3)]; const pdb: any = { rpc: async (_f: string, x: any) => (x.p_subject === id(3) ? "pro" : "starter") };
    const pro = await proSubjects(pdb, ids); assert.deepEqual([...pro], [id(3)]);
    assert.deepEqual(proFirst(ids, pro), [id(3), id(1), id(2)], "Pro subjects are planned first"); }

  // desks write cards: idempotent, match moves on, event logged; deciding on the item screen closes the card
  { const { db, send } = world("starter"); db.T.matches.push({ id: id(50), subject_id: SID, state: "drafting" });
    const it = { subjectId: SID, kind: "outreach" as const, refId: id(60), payloadHash: "h1", matchId: id(50), routeKind: "other", title: "Pod", type: "podcast_guest", desk: "pitch" as const };
    const a = await requestItemApproval(db, send, it); const b = await requestItemApproval(db, send, it);
    assert.ok(a.ok && a.id); assert.ok(b.ok && (b as any).already, "one pending card per item");
    assert.equal(db.T.approvals.length, 1); assert.equal(db.T.approvals[0].requested_by, "desk:pitch");
    assert.equal(db.T.matches[0].state, "awaiting_approval"); assert.equal(db.T.subject_events[0].actor, "desk:pitch", "the event is credited to the desk that did it");
    assert.ok(!/[\u2013\u2014]/.test(db.T.subject_events[0].message));
    assert.equal(db.T.approvals[0].summary, "Podcast \u00b7 Pod", "the card keeps its type as a label");
    assert.equal(db.T.subject_events[0].message, "Your team prepared a podcast guest request for Pod. It is ready for your approval.");
    assert.equal(db.sends.filter((e: Row) => e.name === "prmonster/approval.requested").length, 1);
    assert.equal(await closeItemCard(db, "outreach", id(60), "approved", "user-1", "other-hash"), 0, "a card for other words stays open");
    assert.equal(await closeItemCard(db, "outreach", id(60), "approved", "user-1", "h1"), 1); assert.equal(db.T.approvals[0].state, "approved"); }

  // digest: off by default; 09:00 local only; once a local day; allowlisted only; nothing sends while off
  { const { db } = world("starter");
    db.T.approvals.push({ subject_id: SID, title: "Pod 2", kind: "outreach", state: "pending", route_rank: 24 }, { subject_id: SID, title: "Easy dir", kind: "submission", state: "pending", route_rank: 11 });
    db.T.approval_prefs = []; db.T.approval_digests = [];
    const sent: any[] = []; const n: ApprovalNotifier = { provider: "resend", digest: async (to, d, key) => { sent.push({ to, d, key }); return { ok: true, id: "re_1" }; } };
    const email = async () => "owner@example.com";
    const at9 = new Date("2026-12-02T07:00:00Z"); // 09:00 in Nicosia (UTC+2)
    assert.equal(((await runDigest(db, { AUTODRAFT_SUBJECTS: SID }, n, email, at9)) as any).skipped, "APPROVAL_DIGEST_ENABLED off"); assert.equal(sent.length, 0);
    const on = { APPROVAL_DIGEST_ENABLED: "true", AUTODRAFT_SUBJECTS: SID };
    await runDigest(db, on, n, email, new Date("2026-12-02T08:00:00Z")); assert.equal(sent.length, 0, "10:00 local: no mail");
    await runDigest(db, on, n, email, at9); await runDigest(db, on, n, email, at9);
    assert.equal(sent.length, 1, "one digest a local day"); assert.equal(sent[0].key, `digest-${SID}-2026-12-02`);
    assert.equal(sent[0].d.link, "https://prmonster.stauniverse.tech/app/review");
    // vision fix 1: every item in the payload has a type kicker and a "Type · Place" label (never "Pitch")
    assert.ok(sent[0].d.items.length && sent[0].d.items.every((i: any) => i.kicker && i.kicker !== "Pitch" && / \u00b7 /.test(i.label)), JSON.stringify(sent[0].d.items));
    await runDigest(db, { ...on, AUTODRAFT_SUBJECTS: "" }, n, email, new Date("2026-12-03T07:00:00Z")); assert.equal(sent.length, 1, "not allowlisted: no mail");
    db.T.approval_prefs.push({ subject_id: SID, cadence: "daily_digest", digest_hour: 9, tz: "America/New_York" });
    await runDigest(db, on, n, email, new Date("2026-12-03T07:00:00Z")); assert.equal(sent.length, 1, "owner tz wins over Nicosia");
    await runDigest(db, on, n, email, new Date("2026-12-03T14:00:00Z")); assert.equal(sent.length, 2, "09:00 New York");
    const m = digestEmail(sent[0].d); assert.equal(m.subject, "Two items are ready for your approval"); assert.ok(m.html.includes("Open Review"));
    for (const x of [m.subject, m.html, m.text]) assert.ok(!/[\u2013\u2014]/.test(x), "no em or en dashes"); }
  assert.deepEqual(localParts(new Date("2026-12-02T07:30:00Z"), "Bad/Zone"), { day: "2026-12-02", hour: 9, tz: "Europe/Nicosia" });
  console.log("autodraft tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
