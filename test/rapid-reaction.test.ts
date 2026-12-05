/**
 * Rapid Reaction desk (lib/rapid-reaction.ts + the Writer hooks in pitch-service.ts): Pro only and capped per week (Starter
 * and no plan get nothing), topics from the brief, Exa news search (category news, last 36 hours, own site and used stories
 * skipped), the editor's picks bounded and given a deadline, one draft row per pick (item type rapid_reaction, the story on
 * the row, idempotent operation key) and one Writer event, the story as a cited source for the Writer, the approval card
 * expiring at the deadline, a dry run writing and sending nothing, a stopped subject skipped. No network.
 */
import assert from "node:assert/strict";
import { PLAN_CAPS, RAPID_REACTION_KEY } from "../src/lib/plan-caps.ts";
import { PER_RUN, deadlineOf, findStories, outletOf, reactionPlace, runRapidReaction, topicsFor } from "../src/lib/rapid-reaction.ts";
import { draftCard, newsSources, writerInputFrom } from "../src/agents/firm/pitch-service.ts";
import { itemOfRow } from "../src/lib/item-types.ts";

type Obj = Record<string, any>;
const SUBJ = "6769db3d-0000-4000-8000-000000000001", SCAN = "b3e674b2-0000-4000-8000-000000000001", BRIEF = "e0000000-0000-4000-8000-000000000001";
const now = new Date("2026-12-05T08:00:00Z");
const content = { subject: "Aloya CY", firm: { profile: { one_line: "AI transit planning app for Cyprus.", topics: ["public transport", "Public Transport", "mobility"], segments: ["mobile_app"] } },
  sections: { work: [{ evidence_id: "ev1", passage: "Aloya CY plans bus trips across Cyprus in one app.", url: "https://aloya.cy", claim: "x" }], coverage: [{ evidence_id: "ev2", passage: "A namesake", url: "https://x", entity_match: "namesake" }] } };

assert.deepEqual(topicsFor(content, 4), ["public transport", "mobility", "mobile app"], "topics deduped, segments read as words");
assert.deepEqual(topicsFor(content, 0), []);
assert.equal(outletOf("https://www.cyprus-mail.com/2026/12/04/x"), "Cyprus Mail"); assert.equal(outletOf("https://www.bbc.co.uk/news/x"), "BBC");
assert.equal(deadlineOf("2026-12-05T06:00:00Z", now, 24), "2026-12-06T06:00:00.000Z");
assert.equal(deadlineOf("2026-12-04T00:00:00Z", now, 6), "2026-12-05T14:00:00.000Z", "never sooner than 6 hours from now");
assert.equal(deadlineOf(null, now, 999), "2026-12-07T08:00:00.000Z", "48 hours at most");

// ---- search
const calls: Obj[] = [];
const news = [
  { url: "https://www.cyprus-mail.com/2026/12/04/bus-routes", title: "New bus routes \u2014 Nicosia", publishedDate: "2026-12-04T18:00:00Z", highlights: ["The ministry announced 12 new routes."] },
  { url: "https://aloya.cy/blog/x", title: "Our own post", publishedDate: "2026-12-04T10:00:00Z", highlights: [] },
  { url: "https://old.example/a", title: "Old", publishedDate: "2026-11-30T10:00:00Z", highlights: [] },
  { url: "https://used.example/story", title: "Used", publishedDate: "2026-12-05T01:00:00Z", highlights: [] },
];
const search = async (k: string, s: Obj) => { calls.push({ k, ...s }); return news as any; };
const st = await findStories(search, ["public transport"], now, "react:t", { hosts: ["aloya.cy"], urls: new Set(["https://used.example/story"]) });
assert.equal(st.length, 1); assert.equal(st[0].title, "New bus routes, Nicosia", "no dashes"); assert.equal(st[0].outlet, "Cyprus Mail");
assert.equal(calls[0].category, "news"); assert.equal(calls[0].query, "public transport news"); assert.equal(calls[0].startPublishedDate, "2026-12-03T20:00:00.000Z", "last 36 hours"); assert.equal(calls[0].highlights, true);

// ---- the Writer sees the story; the card expires at the deadline
const pick = { story: st[0], why: "Aloya plans bus trips.", angle: "What the new routes mean for riders.", deadline: "2026-12-06T06:00:00.000Z" };
const place = reactionPlace(pick);
assert.equal(place.item_type, "rapid_reaction"); assert.equal(place.type, "podcast_guest"); assert.equal(itemOfRow({ place, place_type: "podcast_guest" }), "rapid_reaction");
assert.ok(!/[\u2013\u2014]/.test(place.fit_reason + place.access));
const ns = newsSources(place as any); assert.equal(ns.length, 1); assert.equal(ns[0].url, st[0].url); assert.equal(ns[0].ref, "N1");
const wi = writerInputFrom(content, [], place as any, SCAN, "Today is 5 December 2026.");
assert.ok(wi.pack.some((p) => p.ref === "N1" && p.text.includes("12 new routes")), "the story is a source the Writer may cite");
assert.ok(wi.pack.some((p) => p.text.includes("plans bus trips")) && !wi.pack.some((p) => p.text === "A namesake"));
const cardRows: Obj[] = [];
await draftCard({ insert: async (t: string, r: Obj) => { cardRows.push({ t, ...r }); return [{ id: "a1", ...r }]; }, update: async () => [], rpc: async () => 1 } as any,
  { id: "o1", subject_id: SUBJ, body_hash: "h1", place, place_type: "podcast_guest" }, async () => null);
const card = cardRows.find((r) => r.t === "approvals")!;
assert.equal(card.expires_at, pick.deadline, "the card expires at the story's deadline"); assert.equal(card.requested_by, "desk:rapid_reaction"); assert.match(card.summary, /^Rapid reaction \u00b7 Cyprus Mail$/);

// ---- the run
const T: Record<string, Obj[]> = {
  kill_switches: [], usage_counters: [], subjects: [{ id: SUBJ, display_name: "Aloya CY", primary_url: "https://aloya.cy", active_scan_id: SCAN }],
  briefs: [{ id: BRIEF, scan_id: SCAN, content }], outreach: [{ destination: "https://used.example/story" }], voice_lines: [{ text: "We want every bus trip to be easy." }],
};
const writes: Obj[] = []; const sent: Obj[] = []; let consumed = 0;
const db = { select: async (t: string) => T[t] ?? [], insert: async (t: string, r: Obj) => { writes.push({ t, r }); return [{ id: `o${writes.length}`, ...r }]; },
  rpc: async (fn: string, a: Obj) => { if (fn === "usage_consume") { consumed++; assert.equal(a.p_key, RAPID_REACTION_KEY); assert.equal(a.p_period_start, "2026-11-30"); return [{ ok: true, used: consumed }]; } return null; } };
let asked: Obj | null = null;
const llm = { configured: true, json: async (req: Obj) => { asked = req; return { data: { picks: [{ index: 0, why: "They plan bus trips.", angle: "What it means for riders", hours: 24 }, { index: 0, why: "dup", angle: "dup", hours: 24 }, { index: 7, why: "no such story here", angle: "something long enough", hours: 9 }, { index: 0, why: "cut", angle: "", hours: 24 }] }, model: "m", downgraded: false }; } };
const deps = { search, llm: llm as any, send: async (e: Obj) => { sent.push(e); } };
const pro = new Map([[SUBJ, "pro"]]);
const dry = await runRapidReaction(db as any, deps, [SUBJ], { now, plans: pro, dryRun: true });
assert.equal(dry[0].started.length, 1); assert.equal(writes.length + sent.length + consumed, 0, "a dry run writes, sends and counts nothing");
assert.ok(String(asked!.messages[0].content).startsWith("WHO WE ARE"), "the editor carries the mission block");
assert.ok(String(asked!.messages[1].content).includes("In their words: We want every bus trip to be easy."));
const out = await runRapidReaction(db as any, deps, [SUBJ], { now, plans: pro });
assert.equal(out[0].started.length, 1, "duplicates and bad indexes dropped");
const row = writes.find((w) => w.t === "outreach")!.r;
assert.equal(row.origin, "pitch_desk"); assert.equal(row.state, "draft"); assert.equal(row.place.deadline, "2026-12-05T18:00:00.000Z"); assert.match(row.operation_key, /^reaction:6769db3d-[^:]+:[0-9a-f]{32}$/);
assert.equal(sent.length, 1); assert.equal(sent[0].name, "prmonster/pitch.requested"); assert.equal(consumed, 1);
// Starter, no plan, stopped, week cap
assert.equal((await runRapidReaction(db as any, deps, [SUBJ], { now, plans: new Map([[SUBJ, "starter"]]) }))[0].skipped, "not_on_plan", "Starter gets no rapid reactions");
assert.equal(PLAN_CAPS.starter.rapid_reactions_per_week, 0);
assert.equal((await runRapidReaction(db as any, deps, [SUBJ], { now, plans: new Map([[SUBJ, null]]) }))[0].skipped, "not_on_plan");
T.usage_counters = [{ used: PLAN_CAPS.pro.rapid_reactions_per_week }];
assert.equal((await runRapidReaction(db as any, deps, [SUBJ], { now, plans: pro }))[0].skipped, "week_cap");
T.usage_counters = []; T.kill_switches = [{ key: SUBJ }];
assert.equal((await runRapidReaction(db as any, deps, [SUBJ], { now, plans: pro }))[0].skipped, "stopped");
assert.ok(PER_RUN <= PLAN_CAPS.pro.rapid_reactions_per_week);
console.log("rapid-reaction.test: ok");
