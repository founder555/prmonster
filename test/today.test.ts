/**
 * Today, the app home (2026-12-04): view model (needs you from the approvals queue plus older card-less drafts, gaps,
 * questions; the team feed; next from the plan, else what holds the brief back), the v2 markup, the page route
 * (owner only, sign-in, no paid subject -> Brief), the JSON API, nav between tabs, and Review wired to the queue
 * (each draft carries its pending card; decide refuses a draft with open gaps). No network, no writes outside the mock.
 */
import assert from "node:assert/strict";
import { buildToday, loadToday, pickSubject } from "../src/lib/today-view.ts";
import { todayMain } from "../src/lib/today-html.ts";
import { nativeModel, nextRun, splitLine, todayNativePage } from "../src/lib/today-native.ts";
import { decideApproval } from "../src/lib/approvals.ts";
import { reviewData } from "../src/lib/review-view.ts";
import { makeAppUi } from "../src/routes/appui.ts";
import { makeAppRoutes } from "../src/routes/app.ts";
import { appBriefPage, appReviewPage, appTodayPage } from "../src/pages/app1.gen.ts";

type Obj = Record<string, any>;
const U = "d1c5a78f-0000-4000-8000-000000000001", X = "eeeeeeee-0000-4000-8000-000000000002";
const SCAN0 = "a0000000-0000-4000-8000-000000000001", SCAN = "b3e674b2-0000-4000-8000-000000000001", SUBJ = "6769db3d-0000-4000-8000-000000000001", SUBJ2 = "77777777-0000-4000-8000-000000000001";
const id = (n: number) => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const o = (n: number, name: string, url: string, type: string, gaps: number, state = "awaiting_approval") => ({ id: id(n), subject_id: SUBJ, scan_id: SCAN, origin: "pitch_desk", state, place: { name, url }, place_type: type,
  draft: { parts: [], placeholders: Array.from({ length: gaps }, (_, i) => `[gap ${i}]`) }, body_hash: `h${n}`, approved_hash: state === "approved" ? `h${n}` : null, created_at: "2026-11-28T13:51:00Z", approved_at: null });
const T: Record<string, Obj[]> = {
  subjects: [{ id: SUBJ, display_name: "Aloya CY", primary_url: "https://aloya.cy", kind: "company", owner_user_id: null, active_scan_id: SCAN },
    { id: SUBJ2, display_name: "Someone Else", primary_url: "https://else.example", kind: "person", owner_user_id: null, active_scan_id: null }],
  scans: [{ id: SCAN0, subject_id: SUBJ, owner_user_id: U, created_at: "2026-11-20T10:00:00Z", timezone: "Asia/Nicosia" }, { id: SCAN, subject_id: SUBJ, owner_user_id: U, created_at: "2026-11-25T13:00:00Z", timezone: "Asia/Nicosia" },
    { id: "f0000000-0000-4000-8000-000000000009", subject_id: SUBJ2, owner_user_id: X, created_at: "2026-11-25T13:00:00Z", timezone: null }],
  briefs: [1, 2, 6].map((v) => ({ scan_id: SCAN, version: v, created_at: `2026-11-2${v === 6 ? 6 : 5}T${v === 6 ? "21:21" : "13:0" + v}:00Z`,
    content: { firm: { team: { agents: 12, tasks: 29 }, holding_back: [{ issue: "No independent press coverage \u2014 yet", fix: "Pitch a story to local transport reporters." }] } } })),
  scores: [{ scan_id: SCAN, brief_version: 1, total: 22, created_at: "2026-11-25T13:00:17Z" }, { scan_id: SCAN, brief_version: 6, total: 35, created_at: "2026-11-26T21:21:26Z" }],
  approvals: [
    { id: id(101), subject_id: SUBJ, kind: "outreach", ref_id: id(5), state: "pending", title: "Build Stack Tools", route_rank: 14, requested_at: "2026-12-04T04:18:44Z", payload_hash: "h5" },
    { id: id(102), subject_id: SUBJ, kind: "outreach", ref_id: id(4), state: "pending", title: "AgentHub", route_rank: 14, requested_at: "2026-12-04T04:18:16Z", payload_hash: "h4" },
    { id: id(103), subject_id: SUBJ, kind: "outreach", ref_id: id(9), state: "approved", title: "Cyprus Tech Ecosystem Map (TechIsland & Dealroom)", route_rank: 14, requested_at: "2026-12-04T02:14:07Z", decided_at: "2026-12-04T02:20:18Z", payload_hash: "h9" },
  ],
  outreach: [o(1, "IDEA Innovation Center - 12th Cycle", "https://www.ideacy.net/apply", "program_application", 4), o(4, "AgentHub", "https://agent-hub.example/submit", "directory_listing", 2),
    o(5, "Build Stack Tools", "https://buildstacktools.com/submit.html", "directory_listing", 0), o(9, "Cyprus Tech Ecosystem Map (TechIsland & Dealroom)", "https://thetechisland.org/map", "directory_listing", 0, "approved")],
  customer_questions: [{ scan_id: SCAN, state: "open" }, { scan_id: SCAN, state: "open" }, { scan_id: SCAN, state: "answered" }],
  subject_events: [
    { subject_id: SUBJ, seq: 1, kind: "approval", message: "You approved an item.", refs: { approval_id: id(103) }, customer_visible: true, created_at: "2026-12-04T02:20:18Z" },
    { subject_id: SUBJ, seq: 2, kind: "approval", message: "The Pitch Desk drafted a directory listing for AgentHub. It waits for you in Review.", refs: {}, customer_visible: true, created_at: "2026-12-04T04:18:17Z" },
    { subject_id: SUBJ, seq: 3, kind: "internal", message: "internal only", refs: {}, customer_visible: false, created_at: "2026-12-04T05:00:00Z" },
  ],
  matches: [
    { id: id(201), subject_id: SUBJ, state: "queued", route_rank: 14, rank: 13, destinations: { name: "ToolDEX", official_url: "https://tool-dex.com", domain: "tool-dex.com" }, opportunities: null },
    { id: id(202), subject_id: SUBJ, state: "queued", route_rank: 14, rank: 1, destinations: null, opportunities: null },
    { id: id(203), subject_id: SUBJ, state: "skipped", route_rank: 11, rank: 1, destinations: { name: "Skipped Place" }, opportunities: null },
  ],
  placements: [],
  evidence_items: [{ scan_id: SCAN, sources: { domain: "aloya.cy", origin_class: "owned" } }, { scan_id: SCAN, sources: { domain: "linkedin.com", origin_class: "profile" } }, { scan_id: SCAN0, sources: { domain: "aloya.cy", origin_class: "owned" } }],
  audit_log: [],
};
// minimal PostgREST filter matcher (eq, neq, in, not.in, is null, not.is null); select/order/limit ignored, sorted by caller
const unq = (v: string) => decodeURIComponent(v).replace(/^"|"$/g, "");
function match(r: Obj, q: string) {
  for (const part of q.split("&")) { const i = part.indexOf("="); if (i < 0) continue; const k = part.slice(0, i), rest = part.slice(i + 1);
    if (["select", "order", "limit"].includes(k)) continue;
    const neg = rest.startsWith("not."); const body = neg ? rest.slice(4) : rest; const d = body.indexOf("."); const op = body.slice(0, d), v = body.slice(d + 1);
    let t: boolean;
    if (op === "eq") t = String(r[k]) === unq(v); else if (op === "neq") t = String(r[k]) !== unq(v);
    else if (op === "in") t = v.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(r[k]));
    else if (op === "is") t = v === "null" ? r[k] == null : String(r[k]) === v; else t = true;
    if (neg ? t : !t) return false; }
  return true;
}
const writes: string[] = [];
const db: any = {
  select: async (t: string, q: string) => {
    let rows = (T[t] ?? []).filter((r) => match(r, q)).map((r) => ({ ...r }));
    if (t === "briefs" && !q.includes("content")) rows = rows.map(({ content: _c, ...r }) => r);
    const ord = /order=([a-z_]+)\.(asc|desc)/.exec(q); if (ord) rows.sort((a, b) => (String(a[ord[1]]).localeCompare(String(b[ord[1]]), undefined, { numeric: true })) * (ord[2] === "desc" ? -1 : 1));
    const lim = /limit=(\d+)/.exec(q); return lim ? rows.slice(0, +lim[1]) : rows;
  },
  insert: async (t: string, row: Obj) => { writes.push(`insert ${t}`); (T[t] ??= []).push(row); return [row]; },
  update: async (t: string, q: string, p: Obj) => { writes.push(`update ${t}`); const out: Obj[] = []; for (const r of T[t] ?? []) if (match(r, q)) { Object.assign(r, p); out.push({ ...r }); } return out; },
  rpc: async (fn: string) => { writes.push(`rpc ${fn}`); return null; },
};

// ---------- view model
const rows = (await loadToday(db, SUBJ, U))!;
assert.deepEqual(writes, [], "Today only reads");
const v = buildToday(rows);
assert.equal(v.subject.name, "Aloya CY"); assert.equal(v.subject.site, "aloya.cy"); assert.equal(v.headline.outside, 0);
assert.equal(v.lead, "Since your first scan on 25 Nov, your score went from 22 to\u00a035. No outside site we checked names you yet.");
assert.deepEqual(v.base.map((b) => [b.label, b.when, b.value, b.was]), [["First scan", "25 Nov", "22", null], ["Last read", "26 Nov", "35", null], ["Outside mentions", null, "0", "0"]]);
// needs: queue cards in queue order first (same rank: oldest request first), then the older draft without a card
assert.deepEqual(v.needs.rows.map((r) => [r.place, r.gaps, r.dom]), [["AgentHub", 2, "agent-hub.example"], ["Build Stack Tools", 0, "buildstacktools.com"], ["IDEA Innovation Center", 4, "ideacy.net"]]);
// 2026-12-05 (vision fix 1): each row is named by its type and place
assert.deepEqual(v.needs.rows.map((r) => r.label), ["Listing \u00b7 AgentHub", "Listing \u00b7 Build Stack Tools", "Application \u00b7 IDEA Innovation Center"]);
assert.equal(v.needs.drafts, 3); assert.equal(v.needs.questions, 2);
assert.equal(v.needs.line, "Three items are ready for your approval, and two questions wait in your brief. Each one is a chance at your first outside listing or feature.");
assert.equal(buildToday({ ...rows, questions: [], approvals: rows.approvals.filter((a: any) => a.ref_id === id(4) || a.state !== "pending"), outreach: rows.outreach.filter((o: any) => o.id === id(4) || o.state === "approved") }).needs.line,
  "One item is ready for your approval. Each one is a chance at your first outside listing or feature.", "singular");
assert.equal(v.needs.brief_href, `/app/brief/${SCAN}`);
// feed: newest first, the generic approval line names its place, hidden events stay hidden, brief versions and first scan
assert.deepEqual(v.did.feed.map((f) => f.text), [
  "Your team prepared a listing for AgentHub. It is ready for your approval.", // an old desk line, read in today's words
  "You approved Cyprus Tech Ecosystem Map. It goes out when live submissions start.",
  "Brief version 6. Score 35.", "First scan of aloya.cy. Score 22."]);
assert.equal(v.did.sub, "12 agents, 29 tasks since your first scan.");
// next: plan places nothing started on (named only), then what holds the brief back (dash removed)
assert.deepEqual(v.next.map((n) => [n.title, n.dom]), [["ToolDEX", "tool-dex.com"], ["No independent press coverage, yet", null]]);
assert.equal(v.presence[1].body, "One item is approved and goes out when live submissions start. 2 places in your plan fit you.");

// a desk's run of drafts becomes one line; a planned place that already has a draft is not "next"
const ev2 = [...rows.events, { subject_id: SUBJ, seq: 4, kind: "approval", message: "Your team prepared a listing for Build Stack Tools. It is ready for your approval.", refs: {}, customer_visible: true, created_at: "2026-12-04T04:18:44Z" }];
const v2 = buildToday({ ...rows, events: ev2, matches: [...rows.matches, { state: "queued", route_rank: 11, rank: 1, destinations: { name: "AgentHub", official_url: "https://agent-hub.example" } }] });
assert.equal(v2.did.feed[0].text, "Your team prepared 2 listings: Build Stack Tools and AgentHub. They are ready for your approval.");
{ const ev3 = [{ subject_id: SUBJ, seq: 7, kind: "approval", message: "Your team prepared an application for EIT. It is ready for your approval.", refs: {}, customer_visible: true, created_at: "Fri 2026-12-04 6:20 AM EET (UTC+02:00)" },
    { subject_id: SUBJ, seq: 8, kind: "approval", message: "Your team prepared an application for Seedcamp. It is ready for your approval.", refs: {}, customer_visible: true, created_at: "Fri 2026-12-04 6:19 AM EET (UTC+02:00)" }];
  assert.equal(buildToday({ ...rows, events: ev3 }).did.feed[0].text, "Your team prepared 2 applications: EIT and Seedcamp. They are ready for your approval."); }
assert.equal(v2.next[0].title, "ToolDEX", "AgentHub already has a draft");

// ---------- markup (v2 structure), no dashes, escaping
const H = todayMain(v);
for (const k of ['class="td"', 'class="now"', 'class="base"', 'class="pls"', 'class="nd"', 'class="tm"', 'class="nx"', 'href="/app/review">Open Review</a>'])
  assert.ok(H.includes(k), k);
assert.ok(H.includes("Aloya&nbsp;CY is known only through <b>its own pages</b>"));
assert.ok(H.includes(`href="/app/brief/${SCAN}">Answer 2 questions in your brief</a>`));
assert.ok(!/[\u2013\u2014]/.test(H), "no dashes");
assert.equal((H.match(/class="btn"/g) ?? []).length, 1, "one primary button");
const evil = buildToday({ ...rows, subject: { ...rows.subject, display_name: "<img src=x onerror=alert(1)>" } });
assert.ok(!todayMain(evil).includes("<img src=x"), "names are escaped");
// empty state: nothing waits
const empty = buildToday({ ...rows, approvals: [], outreach: [], questions: [], events: [] });
assert.equal(empty.needs.line, "Nothing needs you right now."); assert.equal(empty.needs.review, false);
assert.ok(!todayMain(empty).includes('class="btn"'), "no button when nothing waits");

// ---------- subject choice
assert.equal(await pickSubject(db, U), SUBJ); assert.equal(await pickSubject(db, U, SUBJ2), SUBJ, "someone else's subject is never picked");
assert.equal(await pickSubject(db, X), null, "no paid subject");

// ---------- page route
const env: any = { APP_APPROVALS_ENABLED: "true", PITCH_DESK_ENABLED: "true" };
let user: Obj | null = null;
const ui = makeAppUi({ db: () => db, user: async () => user as any });
let r = await ui.request("/today", {}, env); assert.equal(r.status, 302); assert.equal(r.headers.get("location"), "/account");
user = { id: X }; r = await ui.request("/today", {}, env); assert.equal(r.status, 302); assert.equal(r.headers.get("location"), "/app/brief", "no paid subject: the newest brief");
user = { id: U }; r = await ui.request("/", {}, env); assert.equal(r.headers.get("location"), "/app/today");
r = await ui.request(`/today?s=${SUBJ2}`, {}, env); assert.equal(r.status, 200); const page = await r.text();
assert.ok(page.includes("Aloya CY") && !page.includes("Someone Else"));
assert.ok(!page.includes("__APP_") && page.includes("Intl.DateTimeFormat"));
// 2026-12-05 (plan 39 A3): the native Today: status with the mascot, Ready for you, the first item inline, tabs, system font
// 2026-12-06: the impact redesign (lab/today-impact): the first item is a pass, the section is "Ready for your approval"
for (const k of ['class="stat', "/a/today-monster-body.png", "Your team is on", "Ready for your approval", 'class="pass open"', "data-approve", 'class="tabs"', `data-subject="${SUBJ}"`, "Swipe left to skip.", 'class="rail"'])
  assert.ok(page.includes(k), `native Today: ${k}`);
assert.ok(!/Geist|"Inter"/.test(page), "system font, not Geist or Inter (HANDOFF rule 13)");
assert.ok(!page.includes("prefers-color-scheme") && !page.includes("invert("), "light only");
assert.ok(!page.includes('href="/app/results"'), "no Results tab while PROOF_ENABLED is off");
assert.equal(r.headers.get("cache-control"), "no-store");
{ const rv = await ui.request("/review", {}, env); assert.equal(rv.status, 200); const h = await rv.text(); assert.ok(!h.includes("__APP_"), "review: every slot filled");
  assert.ok(h.includes("Listing \u00b7 AgentHub") || h.includes("Listing \\u00b7 AgentHub"), "review data carries labels"); }
r = await ui.request("/today", {}, { ...env, APP_APPROVALS_ENABLED: "false" }); assert.equal(r.status, 404);

// ---------- nav: Today, Review and Brief link to each other from every app page; the other tabs stay inert
for (const [nm, p, cur] of [["today", appTodayPage, "/app/today"], ["review", appReviewPage, "/app/review"], ["brief", appBriefPage, "/app/brief"]] as const) {
  const nav = p.slice(p.indexOf('<nav class="an"'), p.indexOf("</nav>"));
  for (const href of ["/app/today", "/app/review", "/app/brief"]) assert.ok(nav.includes(`href="${href}"`), `${nm} links ${href}`);
  assert.ok(new RegExp(`href="${cur}" aria-current="page"`).test(nav), `${nm} is current`);
  assert.ok(!nav.includes('href="/today"') && !nav.includes('href="/app-brief"') && !nav.includes("this lab"), `${nm}: no lab links`);
  assert.ok(/aria-disabled="true"[^]*Out the door/.test(nav), `${nm}: Out the door inert`);
  assert.ok(!/[\u2013\u2014]/.test(p.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<script>[\s\S]*?<\/script>/g, "")), `${nm}: no dashes in copy`);
  assert.ok(!p.includes("prefers-color-scheme") && !p.includes("invert("), `${nm}: light only`);
}

// ---------- JSON API
const app = makeAppRoutes({ db: () => db, user: async () => user as any, send: () => async () => null });
user = { id: U }; r = await app.request(`/subjects/${SUBJ}/today`, {}, env); assert.equal(r.status, 200); const j: Obj = await r.json(); assert.equal(j.needs.drafts, 3);
user = { id: X }; r = await app.request(`/subjects/${SUBJ}/today`, {}, env); assert.equal(r.status, 404, "owner only");
user = null; r = await app.request(`/subjects/${SUBJ}/today`, {}, env); assert.equal(r.status, 401);

// ---------- Review wired to the queue: each waiting draft carries its card (only when the card is for the words shown)
user = { id: U };
T.approvals.find((a) => a.id === id(101))!.payload_hash = "stale";
r = await ui.request("/review", {}, env); const rh = await r.text();
const D = JSON.parse(rh.match(/<script>var D=(.*?);<\/script>/s)![1]);
const byPlace = Object.fromEntries(D.items.map((it: Obj) => [it.place, it]));
assert.deepEqual(byPlace["AgentHub"].card, { id: id(102) }); assert.equal(byPlace["AgentHub"].subject_id, SUBJ);
assert.equal(byPlace["Build Stack Tools"].card, null, "card for other words is not used");
assert.equal(byPlace["IDEA Innovation Center"].card, null, "older draft without a card");
assert.ok(appReviewPage.includes("/api/app/approvals/") && appReviewPage.includes("/decide") && appReviewPage.includes("shown_hash"), "Review approves through the card");
// decide refuses a draft with open gaps; approves one without
r = await app.request(`/approvals/${id(102)}/decide`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision: "approved", shown_hash: "h4" }) }, env);
assert.equal(r.status, 422); assert.equal((await r.json() as Obj).error, "placeholders_open");
T.outreach.find((x) => x.id === id(4))!.draft.placeholders = [];
r = await app.request(`/approvals/${id(102)}/decide`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision: "approved", shown_hash: "h4" }) }, env);
assert.equal(r.status, 200); assert.equal(T.approvals.find((a) => a.id === id(102))!.state, "approved"); assert.equal(T.outreach.find((x) => x.id === id(4))!.state, "approved");
// Review order (vision fix 5 / HANDOFF rule 29): listings first, other routes next, journalist emails last; labels by type
{ const mk = (i: number, place_type: string, channel_type: string, name: string) => ({ id: id(300 + i), state: "awaiting_approval", place_type, place: { name, channel_type }, created_at: `2026-12-0${i}T00:00:00Z` });
  const d = reviewData([mk(1, "journalist_email", "press_outlet", "Daily"), mk(2, "podcast_guest", "podcast", "Show"), mk(3, "directory_listing", "listing_directory", "Dir"),
    mk(4, "podcast_guest", "contributed_article", "Trade Weekly"), mk(5, "program_application", "grant_program", "EIT")], { name: "X", site: "x.com" });
  assert.deepEqual(d.items.map((i: any) => i.label), ["Listing \u00b7 Dir", "Application \u00b7 EIT", "Podcast \u00b7 Show", "Article \u00b7 Trade Weekly", "Journalist email \u00b7 Daily"]);
  assert.deepEqual(d.items.map((i: any) => i.type), ["Directory listing", "Application", "Podcast guest request", "Article proposal", "Journalist email"]); }

// ---------- native Today: model and markup (plan 39 A3)
{ const now = new Date("2026-12-05T18:30:00Z"); // 20:30 in Nicosia
  assert.equal(nextRun(now, "starter").toISOString(), "2026-12-06T04:00:00.000Z", "Starter: tomorrow 06:00 Nicosia");
  assert.equal(nextRun(new Date("2026-12-06T10:00:00Z"), "pro").toISOString(), "2026-12-06T12:00:00.000Z", "Pro: the 14:00 afternoon run");
  assert.deepEqual(splitLine("Brief version 6. Score 35."), ["Brief version 6.", "Score 35."]);
  const vv = buildToday(rows);
  const m = nativeModel(vv, { now, tier: "starter", readOnly: false });
  assert.equal(m.status.title, "Your team is on"); assert.ok(m.status.line.includes("tomorrow 06:00"));
  assert.equal(m.top?.title, "You approved Cyprus Tech Ecosystem Map", "top story: what you approved, while nothing is live");
  assert.equal(m.sinceTitle, "Latest from your team", "nothing in the last day");
  assert.ok(m.coming.some((x) => x.t === "ToolDEX") && m.coming.some((x) => x.t === "2 questions open" && x.act), "coming up: plan places and questions");
  assert.ok(!m.coming.some((x) => /No independent press/.test(x.t)), "what holds the brief back is not 'coming up'");
  const live = nativeModel({ ...vv, live: [{ place: "Startup Map", url: "https://map.example/aloya", at: "2026-12-05T10:00:00Z" }] }, { now, tier: "pro", readOnly: false });
  assert.equal(live.top?.title, "You are live on Startup Map"); assert.equal(live.top?.href, "https://map.example/aloya");
  assert.equal(nativeModel({ ...vv, stopped: true }, { now, tier: "starter", readOnly: false }).status.title, "Your team is paused");
  assert.equal(nativeModel(vv, { now, tier: "free", readOnly: true }).status.line, "This workspace is view only.");
  const H2 = todayNativePage(vv, { now, tier: "starter", readOnly: false, proof: true });
  assert.ok(H2.includes('href="/app/results"'), "Results tab once PROOF_ENABLED is on");
  const copy = H2.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<script>[\s\S]*?<\/script>/g, "");
  assert.ok(!/[\u2013\u2014]/.test(copy), "no dashes in Today copy");
  assert.ok(!/illustrative/i.test(copy), "nothing illustrative ships");
  assert.ok(!todayNativePage(buildToday({ ...rows, subject: { ...rows.subject, display_name: "<img src=x onerror=alert(1)>" } }), { now, tier: "starter", readOnly: false }).includes("<img src=x"), "escaped");
  // the first ready item opens inline with its hash; one line to write becomes a field
  const one = buildToday({ ...rows, approvals: rows.approvals.filter((a: any) => a.state !== "pending"), outreach: [{ ...rows.outreach[0], id: id(7), body_hash: "h7", origin: "pitch_desk",
    draft: { parts: [{ key: "tagline", text: "Every bus in one app" }, { key: "category", text: "[Which category fits Aloya?]" }], placeholders: ["[Which category fits Aloya?]"] } }] });
  const r0 = one.needs.rows[0];
  assert.deepEqual([r0.field, r0.gap?.q, r0.gap?.key, r0.hash, r0.card], [{ label: "Tagline", text: "Every bus in one app" }, "Which category fits Aloya?", "category", "h7", null]);
  const H3 = todayNativePage(one, { now, tier: "starter", readOnly: false });
  assert.ok(H3.includes("Only you can write this") && H3.includes("Add it and approve") && H3.includes(`data-ref="${id(7)}"`) && H3.includes('data-key="category"'));
  // a card carries its id and the hash it binds to
  const withCard = buildToday(rows).needs.rows.find((x) => x.place === "AgentHub")!;
  assert.deepEqual(withCard.card, { id: id(102), hash: "h4" });
  // empty: nothing waits, no primary button
  const H4 = todayNativePage(buildToday({ ...rows, approvals: [], outreach: [], questions: [], events: [] }), { now, tier: "starter", readOnly: false });
  assert.ok(H4.includes("Nothing needs your yes right now") && !H4.includes("btn p"), "empty state");
}

// ---------- 2026-12-05: a skipped item stays gone (approvals.ts closed the card but not the draft; today-view showed it again)
{ const OUT = id(11), SUB = id(12);
  T.outreach.push({ ...o(11, "Startup Stash", "https://startupstash.com/add", "directory_listing", 0), body_hash: "h11" });
  T.submissions = [{ id: SUB, subject_id: SUBJ, state: "awaiting_approval" }];
  T.approvals.push({ id: id(111), subject_id: SUBJ, kind: "outreach", ref_id: OUT, state: "pending", title: "Startup Stash", route_rank: 14, requested_at: "2026-12-05T06:00:00Z", payload_hash: "h11" },
    { id: id(112), subject_id: SUBJ, kind: "submission", ref_id: SUB, state: "pending", title: "Product Hunt", route_rank: 20, requested_at: "2026-12-05T06:00:00Z", payload_hash: "s12" });
  assert.ok(buildToday((await loadToday(db, SUBJ, U))!).needs.rows.some((r) => r.place === "Startup Stash"), "waiting before the skip");
  r = await app.request(`/approvals/${id(111)}/decide`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision: "rejected", shown_hash: "h11", reason: "Not a fit" }) }, env);
  assert.equal(r.status, 200);
  const ox = T.outreach.find((x) => x.id === OUT)!;
  assert.equal(ox.state, "cancelled", "the draft is withdrawn with its card"); assert.equal(ox.reject_reason, "Not a fit");
  assert.ok(!buildToday((await loadToday(db, SUBJ, U))!).needs.rows.some((r) => r.place === "Startup Stash"), "a skipped item does not come back on Today");
  // a submission card skipped: the submission is cancelled too
  const res = await decideApproval(db, (async () => null) as any, { approvalId: id(112), userId: U, decision: "rejected", shownHash: "s12", via: "app" });
  assert.ok(res.ok); assert.equal(T.submissions[0].state, "cancelled");
  // older rows: a draft whose card was rejected before this fix (draft still awaiting_approval) stays hidden
  T.outreach.push({ ...o(13, "Old Skip", "https://oldskip.example", "directory_listing", 0), body_hash: "h13" });
  T.approvals.push({ id: id(113), subject_id: SUBJ, kind: "outreach", ref_id: id(13), state: "rejected", title: "Old Skip", route_rank: 14, requested_at: "2026-12-01T06:00:00Z", decided_at: "2026-12-01T07:00:00Z", payload_hash: "h13" });
  assert.ok(!buildToday((await loadToday(db, SUBJ, U))!).needs.rows.some((r) => r.place === "Old Skip"), "an older rejected draft without a cancel stays gone");
  // nothing approved is touched by a skip elsewhere
  assert.equal(T.outreach.find((x) => x.id === id(9))!.state, "approved");
}
console.log("today.test: ok");
