/**
 * Pitch Desk angle plan + no-repeat wiring (2026-11-28): facts, plan check, repeat check, the writer's one repeat retry,
 * the final drop pass, the Copy Desk revert, gap questions, the subject-line limit, the sense rules, and the writer model
 * alias. StaRouter is a mocked OpenAI-compatible server on 127.0.0.1 (run with proxies unset, NO_PROXY=127.0.0.1).
 * Fixtures are a made-up bakery: no customer's facts.
 */
import assert from "node:assert/strict";
import http from "node:http";
import { checkPlan, dropRepeats, factsFrom, gapQuestions, planBlock, planPrompt, repeats, type PlacePlan } from "../src/agents/firm/pitch-plan.ts";
import { copyDeskPrompt, guardDraft, partsFor, SENSE_RULES, writerPrompt, type DraftIn, type Place, type Source } from "../src/agents/firm/pitch-desk.ts";
import { planPitches, runPitchWriter } from "../src/agents/firm/pitch-writer.ts";
import { askGapQuestions } from "../src/agents/firm/pitch-service.ts";

const src = (ref: string, text: string): Source => ({ ref, id: ref, kind: ref.startsWith("V") ? "voice_line" : "evidence", text, quote: text, url: ref.startsWith("V") ? null : "https://crumb.example/about", label: "x" });
const pack: Source[] = [
  src("V1", "Fresh bread at your door before 7am."),
  src("E1", "Crumb bakes overnight and delivers before 7am across Leeds."),
  src("E2", "Crumb bakes overnight and delivers before 7am across Leeds. Free delivery for the first month."),
  src("E3", "Crumb was founded by Ana Peeters, a night-shift nurse, in 2025."),
  src("E4", "Order at crumb.example by 10pm."),
];
const names = ["Crumb", "Ana Peeters"];
const seg = (text: string, kind: any = "claim", sources: string[] = []) => ({ text, kind, sources });

// ---------- facts ----------
const facts = factsFrom(pack, names);
const bake = facts.filter((f) => /bakes overnight/.test(f.text));
assert.equal(bake.length, 1, "the same sentence on two pages is one fact"); assert.deepEqual(bake[0].refs, ["E1", "E2"]);
assert.ok(facts.some((f) => /Free delivery/.test(f.text)) && facts.some((f) => /founded by/.test(f.text)));
const fid = (re: RegExp) => facts.find((f) => re.test(f.text))!.id;

// ---------- the plan check ----------
const place: Place = { name: "Leeds Directory", url: "https://dir.example", channel_type: "listing_directory", type: "directory_listing", fit_reason: "Lists Leeds food businesses." };
const specs = partsFor("directory_listing");
assert.ok(specs.every((s) => s.minWords === undefined), "no minimum lengths: thin sources make shorter copy, never filler");
const raw = { places: [{ place: "Leeds Directory", angle: "Bread before work for Leeds", readers: "Leeds locals", lead_fact: fid(/bakes overnight/),
  parts: [{ key: "tagline", facts: [fid(/Fresh bread/)] }, { key: "short_description", facts: [fid(/Free delivery/), fid(/Free delivery/), "F99"] },
    { key: "long_description", facts: [fid(/founded by/), fid(/Free delivery/)] }],
  gaps: [{ part: "long_description", need: "one customer result", question: "How many homes did you deliver to last month?" }, { part: "nope", need: "x", question: "y" }] }] };
const cp = checkPlan(raw, [{ place, specs }], facts);
const pl = cp.plans[0];
assert.deepEqual(pl.parts.find((p) => p.key === "short_description")!.facts, [fid(/Free delivery/)], "a fact once per place; unknown ids out");
assert.deepEqual(pl.parts.find((p) => p.key === "long_description")!.facts, [fid(/founded by/)], "the second use of a fact is dropped");
assert.ok(pl.parts.some((p) => p.facts.includes(fid(/bakes overnight/))), "the lead fact is placed in a prose part when the planner left it out");
assert.equal(pl.gaps.length, 1, "gaps only for parts the place has");
const cp2 = checkPlan(raw, [{ place, specs }], facts, [{ place: "Other", angle: "Bread before work for Leeds", lead: facts.find((f) => f.id === fid(/bakes overnight/))!.text }]);
assert.ok(cp2.warnings.some((w) => /same lead fact/.test(w)) && cp2.warnings.some((w) => /angle close/.test(w)), "same angle or lead as an earlier draft is reported");
const pp = planPrompt([{ place, specs }], facts, { name: "Crumb" }, [{ place: "Other", angle: "A", lead: null }]);
assert.match(pp.system, /One angle per place/); assert.match(pp.user, /DRAFTS ALREADY WRITTEN/); assert.match(pp.system, /Each fact at most ONCE/);
const pb = planBlock(pl, facts); assert.match(pb, /ANGLE: Bread before work/); assert.match(pb, /GAP \(one customer result\): write this placeholder exactly "\[How many homes did you deliver to last month\?\]"/); assert.match(pb, /ceilings, not targets/);

// ---------- prompts: plan + sense check, made-up examples only ----------
assert.match(SENSE_RULES, /No circular sentence/); assert.match(SENSE_RULES, /No restating/); assert.match(SENSE_RULES, /at most 10 words/);
for (const t of [SENSE_RULES, pp.system]) assert.doesNotMatch(t, /aloya|tally|cyprus|nicosia|ghent|scooter|form builder/i, "no customer's facts in the rules");
assert.doesNotMatch(SENSE_RULES + pp.system, /[\u2013\u2014]/, "no dashes in the rules");
const wp = writerPrompt(place, { name: "Crumb", voice: "we" }, pack, specs, "Today.", [], pb);
assert.match(wp, /THE PLAN/); assert.match(wp, /SENSE CHECK/); assert.match(wp, /a ceiling, not a target/); assert.doesNotMatch(wp, /\d+ to \d+ words/);
const d0: DraftIn = { parts: [{ key: "tagline", segments: [seg("Fresh bread at your door before 7am", "claim", ["V1"])] }] };
const cdp = copyDeskPrompt(place, { name: "Crumb" }, d0, specs, pack, [], pb);
assert.match(cdp.system, /5\. Sense/); assert.match(cdp.system, /Keep the plan's angle/);
assert.doesNotMatch(writerPrompt(place, { name: "Crumb", voice: "we" }, pack, specs, "Today."), /SENSE CHECK/, "no plan, no plan block");

// ---------- subject line limit is hard; long body is a note ----------
const ep: Place = { ...place, type: "journalist_email", channel_type: "press_outlet" };
const es = partsFor("journalist_email");
const long = guardDraft({ parts: [{ key: "subject_line", segments: [seg("Leeds bakery bakes overnight and delivers fresh bread before 7am across the city", "claim", ["E1"])] },
  { key: "body", segments: [seg("Hi,", "connective"), seg("Crumb bakes overnight and delivers before 7am across Leeds.", "claim", ["E1"])] }] }, { pack, place: ep, subjectNames: names, specs: es });
assert.ok(long.some((p) => p.hard && p.part === "subject_line" && /at most 10/.test(p.reason)));
assert.ok(!long.some((p) => /at least/.test(p.reason)), "no minimum-length note");

// A directory's Name field written as a connective is just the name: not "a line about the customer".
assert.equal(guardDraft({ parts: [{ key: "name", segments: [seg("Crumb", "connective")] }] }, { pack, place, subjectNames: names, specs: [specs[0]] }).filter((p) => p.hard).length, 0);
assert.ok(guardDraft({ parts: [{ key: "name", segments: [seg("Crumb bakes at night", "connective")] }] }, { pack, place, subjectNames: names, specs: [specs[0]] }).some((p) => p.hard && /states something/.test(p.reason)));

// ---------- repeats, the drop pass, gap questions ----------
const rep: DraftIn = { parts: [
  { key: "name", segments: [seg("Crumb", "claim", ["E1"])] },
  { key: "tagline", segments: [seg("Bread at your door before 7am", "claim", ["V1"])] },
  { key: "short_description", segments: [seg("Crumb bakes overnight and delivers before 7am across Leeds.", "claim", ["E1"]), seg("Get fresh bread at your door before 7am.", "claim", ["V1"])] },
  { key: "long_description", segments: [seg("Every night Crumb bakes and then delivers across Leeds before 7am.", "claim", ["E1"]), seg("[How many homes did you deliver to last month?]", "placeholder")] },
  { key: "category", segments: [seg("Food", "claim", ["E1"])] },
] };
const rs = repeats(rep, facts, names);
assert.ok(rs.some((r) => r.part === "short_description" && r.seg === 1 && r.earlier.part === "tagline"), "the description restating the tagline is flagged");
assert.ok(rs.some((r) => r.part === "long_description" && r.seg === 0), "the same fact in other words is flagged");
const dr = dropRepeats(rep, facts, names);
assert.equal(dr.draft.parts.find((p) => p.key === "short_description")!.segments.length, 1, "the later repeat is dropped");
assert.ok(dr.left.some((r) => r.part === "long_description"), "a part's only content line stays and is reported");
assert.equal(repeats({ parts: [{ key: "body", segments: [seg("Hi,", "connective"), seg("Thanks, Ana", "connective"), seg("Thanks, Ana", "connective")] }] }, facts, names).length, 0, "short connectives are never compared");
const gq = gapQuestions(pl, dr.draft.parts, { long_description: "Long description" });
assert.equal(gq[0].question, "How many homes did you deliver to last month?");
const gq2 = gapQuestions(null, [{ key: "q3", segments: [seg("[names and roles of other team members]", "placeholder")] }], { q3: "Who is on the team?" });
assert.match(gq2[0].question, /^For "Who is on the team\?": can you tell us names and roles of other team members\?$/);

// ---------- askGapQuestions: customer queue, max 4 open, no duplicates ----------
{
  const rows: any[] = [{ id: "a", scan_id: "s1", state: "open", question: "Old?" }, { id: "b", scan_id: "s1", state: "open", question: "How many homes did you deliver to last month?" }];
  const db: any = { select: async (t: string, q: string) => t === "briefs" ? [{ version: 3 }] : rows.filter((r) => q.includes(`scan_id=eq.${r.scan_id}`) && r.state === "open"),
    insert: async (_t: string, r: any) => { rows.push({ ...r, state: "open" }); return [r]; } };
  const n = await askGapQuestions(db, { scan_id: "s1", brief_id: "b1", place: { name: "Leeds Directory" } }, [
    { part: "long_description", need: "one customer result", question: "How many homes did you deliver to last month?" },
    { part: "q3", need: "team", question: "Who else is on the team?" }, { part: "q4", need: "x", question: "Q4?" }, { part: "q5", need: "y", question: "Q5?" }]);
  assert.equal(n, 2, "duplicate skipped, then room for two (4 open max)");
  assert.equal(rows.length, 4); assert.equal(rows[2].brief_version, 3); assert.equal(rows[2].asked_by, "interviewer"); assert.match(rows[2].why, /Leeds Directory has a gap/);
  assert.equal(await askGapQuestions({ select: async () => { throw new Error("db down"); } } as any, { scan_id: "s1" }, [{ part: "x", need: "y", question: "Z?" }]), 0, "best effort");
}

// ---------- the writer loop against a mocked StaRouter ----------
const bodies: any[] = [];
let planReply: (b: any) => any = () => raw;
let copyReply: (b: any) => any = (b) => JSON.parse(b.messages[1].content.split("DRAFT TO EDIT (JSON):\n")[1]);
let writerReply: (n: number) => any = () => ({});
let w = 0;
const server = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
  const p = JSON.parse(b); bodies.push(p); const n = p.response_format?.json_schema?.name;
  let msg: any;
  if (n === "pitch_plan") { const r = planReply(p); if (r === "fail") { res.writeHead(500); res.end("x"); return; } msg = { content: JSON.stringify(r) }; }
  else if (n === "pitch_copy_desk") msg = { content: JSON.stringify(copyReply(p)) };
  else if (n === "pitch_claim_check") msg = { content: JSON.stringify({ items: [] }) };
  else { w++; msg = { content: null, tool_calls: [{ id: `c${w}`, type: "function", function: { name: "submit_draft", arguments: JSON.stringify(writerReply(w)) } }] }; }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ id: "x", model: p.model === "smart" ? "anthropic/test-smart" : "google/test-balanced", object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", ...msg }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 100, completion_tokens: 50 } })); }); });
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const env: any = { STAROUTER_API_KEY: "k", STAROUTER_BASE_URL: `http://127.0.0.1:${(server.address() as any).port}/v1` };
const db: any = { rpc: async (fn: string) => (fn === "llm_gate" ? [{ ok: true, wind_down: false, scan_calls: 1, scan_cap: 300 }] : []) };
const step = { run: async (_id: string, fn: () => any) => fn() };
const input = { place, subject: { name: "Crumb", lead: "Ana Peeters", voice: "we" as const }, pack, scanId: null, today: "Today." };
const clean: DraftIn = { parts: [
  { key: "name", segments: [seg("Crumb", "claim", ["E1"])] },
  { key: "tagline", segments: [seg("Bread at your door before 7am", "claim", ["V1"])] },
  { key: "short_description", segments: [seg("Your first month of delivery is free.", "claim", ["E2"])] },
  { key: "long_description", segments: [seg("Ana Peeters, a night-shift nurse, founded Crumb in 2025.", "claim", ["E3"]), seg("[How many homes did you deliver to last month?]", "placeholder")] },
  { key: "category", segments: [seg("Food", "claim", ["E1"])] },
] };
const reset = () => { bodies.length = 0; w = 0; };

// 1. Repeats go back once; a clean second draft is accepted. The plan is in the writer's prompt; the gap becomes a question.
reset(); writerReply = (n) => (n === 1 ? rep : clean);
let r = await runPitchWriter(input, db, env, step);
assert.ok(r.ok); assert.equal(bodies[0].response_format.json_schema.name, "pitch_plan");
const writerCalls = bodies.filter((b) => b.tool_choice);
assert.equal(writerCalls.length, 2, "one repeat retry");
assert.match(JSON.stringify(writerCalls[1].messages), /repeats itself/); assert.match(JSON.stringify(writerCalls[1].messages), /says again what tagline already says/);
assert.match(writerCalls[0].messages[0].content, /ANGLE: Bread before work for Leeds/);
assert.equal(r.guard.repeats!.writer_retry, true); assert.equal(r.guard.repeats!.dropped.length, 0); assert.equal(r.llm_calls, 5, "plan, 2 writer, Copy Desk, claim check");
assert.equal(r.guard.questions![0].question, "How many homes did you deliver to last month?");
assert.equal(repeats({ parts: r.rendered!.parts.map((p) => ({ key: p.key, segments: p.segments })) }, factsFrom(pack, names), names).length, 0);
assert.deepEqual(r.usage!.map((u) => `${u.stage}:${u.model}`), ["plan:anthropic/test-smart", "writer:google/test-balanced", "writer:google/test-balanced", "copy_desk:google/test-balanced", "claim_check:anthropic/test-smart"]);

// 2. Repeats twice: accepted on the second try, then the final pass drops the later repeat (never a part's only line).
reset(); writerReply = () => rep;
r = await runPitchWriter(input, db, env, step);
assert.ok(r.ok); assert.equal(bodies.filter((b) => b.tool_choice).length, 2, "the repeat check retries once only");
assert.ok(r.guard.repeats!.dropped.some((x) => x.part === "short_description")); assert.ok(r.guard.repeats!.left.some((x) => x.part === "long_description"));
assert.ok(!/Get fresh bread at your door/.test(r.rendered!.body)); assert.equal(r.guard.passed, false, "a repeat left is not a pass");
assert.ok(r.guard.warnings.some((x) => /repeat left/.test(x)));

// 3. A Copy Desk rewrite that brings in a repeat keeps the writer's version of that part.
reset(); writerReply = () => clean;
copyReply = (b) => { const d = JSON.parse(b.messages[1].content.split("DRAFT TO EDIT (JSON):\n")[1]); d.parts.find((p: any) => p.key === "short_description").segments.push(seg("Fresh bread arrives at your door before 7am.", "claim", ["V1"])); return d; };
r = await runPitchWriter(input, db, env, step);
assert.deepEqual(r.guard.repeats!.copy_desk_reverted, ["short_description"]); assert.ok(!/arrives at your door/.test(r.rendered!.body));
copyReply = (b) => JSON.parse(b.messages[1].content.split("DRAFT TO EDIT (JSON):\n")[1]);

// 4. The planner fails: the draft is still written (no plan), and the reason is kept.
reset(); planReply = () => "fail";
r = await runPitchWriter(input, db, env, step);
assert.ok(r.ok); assert.equal(r.plan, null); assert.match(r.guard.plan_error!, /starouter_500/); assert.doesNotMatch(bodies.find((b) => b.tool_choice).messages[0].content, /THE PLAN/);
planReply = () => raw;

// 5. A plan made by the caller (planPitches for several places): no second plan call; writerAlias picks the writer model.
reset();
const llmMeter: any = null; void llmMeter;
const { StaRouter } = await import("../src/lib/llm.ts");
const two = await planPitches([{ place, specs }, { place: { ...place, name: "Leeds News" , type: "journalist_email", channel_type: "press_outlet" }, specs: es }], pack, { name: "Crumb" }, [], new StaRouter("k", env.STAROUTER_BASE_URL), step);
assert.equal(two.plans.length, 2); assert.equal(two.plans[0]!.angle, "Bread before work for Leeds"); assert.equal(bodies.length, 1);
reset();
r = await runPitchWriter({ ...input, plan: { plan: two.plans[0], facts: two.facts }, writerAlias: "smart" }, db, env, step);
assert.ok(r.ok); assert.ok(!bodies.some((b) => b.response_format?.json_schema?.name === "pitch_plan"), "no plan call when the caller planned");
assert.equal(bodies.find((b) => b.tool_choice).model, "smart", "writer runs on the chosen alias"); assert.equal(r.llm_calls, 3);

// 6. The meter refuses the planner: nothing else is called.
reset();
r = await runPitchWriter(input, { rpc: async () => [{ ok: false, reason: "daily_cap" }] } as any, env, step);
assert.equal(r.ok, false); assert.equal(r.reason, "llm_capped:daily_cap"); assert.equal(bodies.length, 0);

server.close();
console.log("pitch-plan.test ok");
