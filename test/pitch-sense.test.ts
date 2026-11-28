/**
 * Pitch Desk v6 sense rules (2026-11-28): first person in the sender's own parts, asks that imply data, lines off their
 * field's job, placeholder questions (never beside a real line for the same slot), the outlet's language, no trivia
 * opener, the exact listing name. StaRouter is a mocked OpenAI-compatible server on 127.0.0.1 (run with proxies unset,
 * NO_PROXY=127.0.0.1). Fixtures are a made-up bakery: no customer's facts.
 */
import assert from "node:assert/strict";
import http from "node:http";
import { angleIsHistory, detectLanguage, isTrivia, languageLine, normalizeDraft, outletLanguage, senseProblems, type SenseCtx } from "../src/agents/firm/pitch-sense.ts";
import { checkPlan, factsFrom, gapPlaceholder, gapQuestions } from "../src/agents/firm/pitch-plan.ts";
import { applyClaimCheck, claimCheckPrompt, CLAIM_SCHEMA, copyDeskPrompt, guardDraft, partsFor, SENSE_RULES, writerPrompt, type DraftIn, type Place, type Source } from "../src/agents/firm/pitch-desk.ts";
import { runPitchWriter } from "../src/agents/firm/pitch-writer.ts";

const src = (ref: string, text: string, url: string | null = "https://crumb.example/about"): Source => ({ ref, id: ref, kind: ref.startsWith("V") ? "voice_line" : "evidence", text, quote: text, url, label: "x" });
const pack: Source[] = [
  src("V1", "Fresh bread at your door before 7am.", null),
  src("E1", "Crumb Bakery bakes overnight and delivers before 7am across Leeds."),
  src("E2", "Free delivery for the first month."),
  src("E3", "Crumb Bakery was founded by Ana Peeters, a night-shift nurse, in 2025."),
  src("E4", "2024, Loaf Club The project begins under its first name, Loaf Club. 2025, Crumb Bakery Renamed Crumb Bakery."),
  src("E5", "Ana and her partner took four weeks off with almost no work this summer."),
];
const seg = (text: string, kind: any = "claim", sources: string[] = []) => ({ text, kind, sources });
const NAME = "Crumb Bakery"; const LEAD = "Ana Peeters";
const email: Place = { name: "Leeds Post", url: "https://leedspost.example", channel_type: "press_outlet", type: "journalist_email", fit_reason: "Leeds daily that covers local food businesses." };
const espec = partsFor("journalist_email");
const ctx = (over: Partial<SenseCtx> = {}): SenseCtx => ({ type: "journalist_email", name: NAME, lead: LEAD, angle: "Shift workers in Leeds get bread before work", language: null, ...over });
const mail = (...segs: any[]): DraftIn => ({ parts: [{ key: "subject_line", segments: [seg("Leeds bread before 7am", "claim", ["E1"])] }, { key: "body", segments: segs }] });
const reasons = (d: DraftIn, c = ctx()) => senseProblems(d, c).map((p) => `${p.part}:${p.seg}:${p.hard ? "hard" : "soft"}:${p.reason}`).join("\n");

// ---------- 1. first person ----------
{
  const r = reasons(mail(seg("Hi,", "connective"), seg("Crumb Bakery bakes overnight and delivers before 7am.", "claim", ["E1"]), seg("Ana Peeters founded Crumb Bakery in 2025.", "claim", ["E3"]), seg("Best, Ana", "connective")));
  assert.match(r, /body:2:hard:sense: the sender names themselves in full \("Ana Peeters"\)/);
  assert.match(reasons(mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]), seg("Ana leads the bakery from Leeds.", "claim", ["E3"]))), /third person/);
  assert.equal(reasons(mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]), seg("I started it after night shifts.", "claim", ["E3"]), seg("Best, Ana", "connective"))), "", "first person and a first-name sign-off pass");
  // Directory listings and applications stay third person.
  assert.equal(senseProblems({ parts: [{ key: "long_description", segments: [seg("Ana Peeters founded Crumb Bakery.", "claim", ["E3"])] }] }, ctx({ type: "directory_listing" })).filter((p) => /names themselves/.test(p.reason)).length, 0);
  // Maker comments are the sender's own voice too.
  assert.match(reasons({ parts: [{ key: "maker_comment", segments: [seg("Ana Peeters built it after night shifts.", "claim", ["E3"])] }] }, ctx({ type: "saas_showcase" })), /names themselves in full/);
  // normalizeDraft: a full-name sign-off keeps the first name; the Name field is the listing name exactly.
  const n = normalizeDraft({ parts: [{ key: "body", segments: [seg("Hi,", "connective"), seg("Thanks, Ana Peeters", "connective"), seg("Ana Peeters", "connective")] }] }, { name: NAME, lead: LEAD, type: "journalist_email" });
  assert.deepEqual(n.parts[0].segments.map((s) => s.text), ["Hi,", "Thanks, Ana", "Ana"]);
  const nc = normalizeDraft({ parts: [{ key: "body", segments: [seg("Thanks,", "connective"), seg("Ana Peeters", "claim", ["E3"])] }] }, { name: NAME, lead: LEAD, type: "podcast_guest" });
  assert.deepEqual(nc.parts[0].segments[1], { text: "Ana", kind: "connective", sources: [] }, "a bare full-name line labelled as a claim is a sign-off too");
  const nm = normalizeDraft({ parts: [{ key: "name", segments: [seg("Crumb", "claim", ["E1"])] }] }, { name: NAME, lead: LEAD, type: "directory_listing" });
  assert.equal(nm.parts[0].segments[0].text, NAME);
}
// ---------- 7. exact listing name ----------
assert.match(reasons({ parts: [{ key: "name", segments: [seg("Crumb", "connective")] }] }, ctx({ type: "directory_listing" })), /Name field must be "Crumb Bakery" exactly/);
assert.equal(reasons({ parts: [{ key: "name", segments: [seg(NAME, "connective")] }, { key: "tagline", segments: [seg("Bread at your door before 7am", "claim", ["V1"])] }] }, ctx({ type: "directory_listing" })), "");

// ---------- 6. trivia opener ----------
{
  for (const t of ["The project began in 2025 under the name Loaf Club.", "Renamed Crumb Bakery in 2025.", "In 2025 Ana started baking.", "Since 2020, I have been baking.", "Founded in 2025, Crumb Bakery bakes at night.", "Formerly Loaf Club, Crumb Bakery bakes at night."]) assert.ok(isTrivia(t), t);
  for (const t of ["Crumb Bakery delivers before 7am across Leeds.", "Shift workers get bread before work.", "Ana started Crumb Bakery after night shifts in 2025."]) assert.ok(!isTrivia(t), t);
  const triv = mail(seg("Hi,", "connective"), seg("The project began in 2024 under its first name, Loaf Club.", "claim", ["E4"]), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]));
  assert.match(reasons(triv), /body:1:hard:sense: opens on trivia/);
  assert.ok(angleIsHistory("From Loaf Club to Crumb Bakery: the rename story")); assert.equal(reasons(triv, ctx({ angle: "From Loaf Club to Crumb Bakery: the rename story" })), "", "allowed when the angle is the history");
  // A listing's tagline is its opener.
  assert.match(reasons({ parts: [{ key: "tagline", segments: [seg("Renamed Crumb Bakery in 2025", "claim", ["E4"])] }] }, ctx({ type: "directory_listing" })), /tagline:0:hard:sense: opens on trivia/);
  // The plan: a trivia lead is demoted and trivia moves to the end of its part.
  const facts = factsFrom(pack, [NAME, LEAD]);
  const fid = (re: RegExp) => facts.find((f) => re.test(f.text))!.id;
  const triviaId = fid(/first name, Loaf Club/);
  const cp = checkPlan({ places: [{ place: "Leeds Post", angle: "Shift workers get bread before work", readers: "Leeds", lead_fact: triviaId, parts: [{ key: "body", facts: [triviaId, fid(/bakes overnight/)] }], gaps: [] }] }, [{ place: email, specs: espec }], facts);
  assert.equal(cp.plans[0].lead_fact, fid(/bakes overnight/)); assert.deepEqual(cp.plans[0].parts.find((p) => p.key === "body")!.facts, [fid(/bakes overnight/), triviaId]);
  assert.match(cp.warnings.join(), /is trivia/);
}
// ---------- emails name the product; the opening sentence is readable ----------
assert.match(reasons(mail(seg("Hi,", "connective"), seg("Our bakery delivers before 7am.", "claim", ["E1"]))), /never names Crumb Bakery/);
assert.match(reasons(mail(seg("Hi,", "connective"), seg("Crumb Bakery bakes every night in a small kitchen near the station and then delivers fresh loaves and rolls to homes, offices and cafes all across Leeds before 7am.", "claim", ["E1"]))), /opening sentence has 2[6-9] words/);

// ---------- 4. placeholders ----------
{
  assert.match(reasons(mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]), seg("[one measured result]", "placeholder"))), /placeholder is one plain question/);
  assert.equal(reasons(mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]), seg("[How many homes did you deliver to last month?]", "placeholder"))), "");
  assert.equal(gapPlaceholder({ part: "body", need: "a result", question: "How many homes did you deliver to?" }), "[How many homes did you deliver to?]");
  assert.equal(gapPlaceholder({ part: "body", need: "a result", question: "Your monthly homes" }), "[Your monthly homes?]");
  const gq = gapQuestions(null, [{ key: "q2", segments: [seg("[What problem do your customers have?]", "placeholder")] }]);
  assert.equal(gq[0].question, "What problem do your customers have?", "the placeholder is the question");
}

// ---------- 5. language ----------
{
  const nl = "Crumb Bakery bakt elke nacht brood en levert het voor zeven uur 's ochtends aan huis in heel Leeds. De oprichters werken samen in de keuken en verkopen ook aan cafés in de buurt.";
  assert.equal(detectLanguage(nl), "nld"); assert.equal(detectLanguage("Crumb Bakery bakes every night and delivers bread before seven in the morning to homes across Leeds."), "eng");
  const paper: Place = { ...email, name: "De Krant", url: "https://www.dekrant.example/economie" };
  const own = [...pack, src("E9", nl, "https://www.dekrant.example/ondernemen/crumb"), src("E10", "Nadat de oprichters elkaar hadden gevonden, begonnen ze samen een bakkerij in Leeds met een eigen keuken en vaste klanten.", "https://dekrant.example/x")];
  assert.deepEqual(outletLanguage(paper, own), { code: "nld", name: "Dutch", why: "outlet_pages" }, "the outlet's own pages in the pack");
  assert.equal(outletLanguage(paper, pack), null, "nothing from the outlet: unknown, write English");
  assert.equal(outletLanguage({ ...email, fit_reason: "This active podcast is in English." }, own)!.code, "eng", "notes win");
  assert.equal(outletLanguage({ ...email, fit_reason: "A French-language business weekly." }, pack)!.name, "French");
  assert.match(languageLine({ code: "nld", name: "Dutch", why: "outlet_pages" }), /Write every part in Dutch/); assert.equal(languageLine(null), "LANGUAGE FOR THIS DRAFT: English.");
  const lang = { code: "nld", name: "Dutch", why: "outlet_pages" as const };
  const en = mail(seg("Hi,", "connective"), seg("Crumb Bakery bakes every night and delivers bread before seven in the morning to homes across Leeds, and the founders also sell to cafes nearby.", "claim", ["E1"]));
  assert.match(reasons(en, ctx({ language: lang })), /body:-1:hard:sense: written in English; this draft must be in Dutch/);
  assert.doesNotMatch(reasons(mail(seg("Hallo,", "connective"), seg(nl, "claim", ["E1"])), ctx({ language: lang })), /written in/);
  // The writer, the Copy Desk and the claim check are told; the English linters skip a Dutch draft.
  const wp = writerPrompt(paper, { name: NAME, lead: LEAD, voice: "we" }, own, espec, "Today.", [], "", lang);
  assert.match(wp, /LANGUAGE FOR THIS DRAFT: Dutch/); assert.match(wp, /sign-off with the first name only \("Ana"\)/); assert.match(wp, /listing name is "Crumb Bakery" exactly/);
  assert.match(copyDeskPrompt(paper, { name: NAME, lead: LEAD }, en, espec, own, [], "", lang).system, /LANGUAGE FOR THIS DRAFT: Dutch/);
  assert.match(claimCheckPrompt(en, own, paper, { specs: espec, angle: "x", language: lang }).system, /written in Dutch; any fix must be in Dutch too/);
  const g = { pack: own, place: paper, subjectNames: [NAME, LEAD], specs: espec, sense: ctx({ language: lang }) };
  assert.ok(!guardDraft(mail(seg("Hallo,", "connective"), seg(nl, "claim", ["E9"])), g).some((p) => /copy desk:/.test(p.reason)), "no English lint on Dutch copy");
}

// ---------- 2 + 3 + 4: the claim check judges asks, field jobs and placeholder slots ----------
{
  const d = mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am across Leeds.", "claim", ["E1"]), seg("Ana and her partner took four weeks off this summer.", "claim", ["E5"]),
    seg("[How early do you deliver?]", "placeholder"), seg("Could I walk you through our delivery data?", "connective"), seg("Best, Ana", "connective"));
  const pr = claimCheckPrompt(d, pack, email, { specs: espec, angle: "Shift workers get bread before work" });
  const items = JSON.parse(pr.user);
  assert.equal(pr.count, 7, "placeholders are listed too (plus the subject line)"); assert.ok(items.some((x: any) => x.kind === "placeholder"));
  assert.equal(items[1].field, "Email"); assert.match(items[1].job, /one story/);
  assert.match(pr.system, /implies data, a feature, a demo/); assert.match(pr.system, /FIELD's JOB/); assert.match(pr.system, /never both a placeholder and a real line for one slot/);
  assert.match(pr.system, /ANGLE OF THIS DRAFT: Shift workers/); assert.deepEqual((CLAIM_SCHEMA as any).properties.items.items.properties.verdict.enum, ["supported", "unsupported", "off_job"]);
  assert.doesNotMatch(pr.system, /Ana Peeters|Crumb Bakery/, "the checker's rules carry no customer facts");
  const g = { pack, place: email, subjectNames: [NAME, LEAD], specs: espec, sense: ctx() };
  const a = applyClaimCheck(d, [
    { part: "body", seg: 2, verdict: "off_job", problem: "personal time off in a business pitch", fix: "" },
    { part: "body", seg: 3, verdict: "off_job", problem: "line 1 already gives the delivery time", fix: "" },
    { part: "body", seg: 4, verdict: "unsupported", problem: "implies delivery data the sources do not give", fix: "Would a short interview suit you?" },
  ], g);
  const body = a.draft.parts.find((p) => p.key === "body")!.segments.map((s) => s.text);
  assert.deepEqual(body, ["Hi,", "Crumb Bakery delivers before 7am across Leeds.", "Would a short interview suit you?", "Best, Ana"]);
  assert.deepEqual(a.flagged.map((f) => f.action), ["dropped", "dropped", "rewritten"]);
  // A part's only content line is never cut for being off the job (kept and reported); a placeholder is never "unsupported".
  const only = applyClaimCheck({ parts: [{ key: "q1", segments: [seg("Ana and her partner took four weeks off.", "claim", ["E5"])] }] }, [{ part: "q1", seg: 0, verdict: "off_job", problem: "holiday", fix: "" }], { ...g, specs: partsFor("program_application") });
  assert.equal(only.draft.parts[0].segments.length, 1); assert.equal(only.flagged[0].action, "kept");
  const ph = applyClaimCheck(mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]), seg("[How many homes?]", "placeholder")), [{ part: "body", seg: 2, verdict: "unsupported", problem: "x", fix: "" }], g);
  assert.equal(ph.draft.parts[1].segments.length, 3);
  // A claim fix is judged in its place: the email names the product in another line, so a fix without the name is fine.
  const fx = applyClaimCheck(mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]), seg("We have 9,000 customers.", "claim", ["E2"])), [{ part: "body", seg: 2, verdict: "unsupported", problem: "invented number", fix: "The first month of delivery is free." }], g);
  assert.equal(fx.flagged[0].action, "rewritten");
  // ...but a fix that brings in the sender's full name is refused.
  const fn = applyClaimCheck(mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am.", "claim", ["E1"]), seg("We have 9,000 customers.", "claim", ["E3"])), [{ part: "body", seg: 2, verdict: "unsupported", problem: "invented", fix: "Ana Peeters founded it in 2025." }], g);
  assert.equal(fn.flagged[0].action, "dropped");
}
// The shared sense rules carry the new lines, with made-up examples only.
assert.match(SENSE_RULES, /walk you through our delivery data/); assert.match(SENSE_RULES, /personal holiday/); assert.match(SENSE_RULES, /No trivia opener/); assert.match(SENSE_RULES, /Never a placeholder and a real line/);
assert.doesNotMatch(SENSE_RULES, /[\u2012-\u2015]/);

// ---------- the writer loop against a mocked StaRouter ----------
const bodies: any[] = [];
let writerReply: (n: number) => any = () => ({});
let claimReply: (b: any) => any = () => ({ items: [] });
let w = 0;
const server = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
  const p = JSON.parse(b); bodies.push(p); const n = p.response_format?.json_schema?.name;
  let msg: any;
  if (n === "pitch_copy_desk") msg = { content: p.messages[1].content.split("DRAFT TO EDIT (JSON):\n")[1] };
  else if (n === "pitch_claim_check") msg = { content: JSON.stringify(claimReply(p)) };
  else { w++; msg = { content: null, tool_calls: [{ id: `c${w}`, type: "function", function: { name: "submit_draft", arguments: JSON.stringify(writerReply(w)) } }] }; }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ id: "x", model: "google/test-balanced", object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", ...msg }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 100, completion_tokens: 50 } })); }); });
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const env: any = { STAROUTER_API_KEY: "k", STAROUTER_BASE_URL: `http://127.0.0.1:${(server.address() as any).port}/v1` };
const db: any = { rpc: async (fn: string) => (fn === "llm_gate" ? [{ ok: true, wind_down: false, scan_calls: 1, scan_cap: 300 }] : []) };
const step = { run: async (_id: string, fn: () => any) => fn() };
const facts = factsFrom(pack, [NAME, LEAD]);
const plan = { place: "Leeds Post", angle: "Shift workers in Leeds get bread before work", readers: "Leeds", lead_fact: null, parts: espec.map((s) => ({ key: s.key, job: "", facts: [] as string[] })), gaps: [] };
const input = { place: email, subject: { name: NAME, lead: LEAD, voice: "we" as const }, pack, scanId: null, today: "Today.", plan: { plan, facts } };
const bad = mail(seg("Hi,", "connective"), seg("The project began in 2024 under its first name, Loaf Club.", "claim", ["E4"]), seg("Ana Peeters leads Crumb Bakery.", "claim", ["E3"]), seg("Thanks, Ana Peeters", "connective"));
const fixed = mail(seg("Hi,", "connective"), seg("Crumb Bakery delivers before 7am across Leeds.", "claim", ["E1"]), seg("My partner and I took four weeks off this summer.", "claim", ["E5"]),
  seg("Would a short interview suit you?", "connective"), seg("Thanks, Ana Peeters", "connective"));

// Trivia opener and the full name go back to the writer; the full-name sign-off is fixed without a turn; the claim check cuts an off-job line.
w = 0; bodies.length = 0; writerReply = (n) => (n === 1 ? bad : fixed);
claimReply = (b) => ({ items: JSON.parse(b.messages[1].content).filter((x: any) => /four weeks/.test(x.text)).map((x: any) => ({ part: x.part, seg: x.seg, verdict: "off_job", problem: "personal time off", fix: "" })) });
let r = await runPitchWriter(input, db, env, step);
assert.ok(r.ok, r.reason);
const writerCalls = bodies.filter((b) => b.tool_choice);
assert.equal(writerCalls.length, 2, "sent back once for sense");
const back = JSON.stringify(writerCalls[1].messages);
assert.match(back, /opens on trivia/); assert.match(back, /names themselves in full/); assert.doesNotMatch(back, /Thanks, Ana Peeters.{0,40}names themselves/, "the sign-off was fixed, not sent back");
assert.equal(r.rendered!.body, "Hi, Crumb Bakery delivers before 7am across Leeds. Would a short interview suit you? Thanks, Ana");
assert.equal(r.guard.passed, true, "an off-job cut is the fix working, not a failed check");
assert.ok(r.guard.claim_check!.flagged.some((f) => f.action === "dropped" && /off the field's job/.test(f.problem)));
assert.equal(r.language, null);
assert.match(writerCalls[0].messages[0].content, /LANGUAGE FOR THIS DRAFT: English/);

// Turns run out on a whole-part sense note (the email never names the product): reported, not fatal.
w = 0; bodies.length = 0; claimReply = () => ({ items: [] });
writerReply = () => mail(seg("Hi,", "connective"), seg("Our bakery delivers before 7am across Leeds.", "claim", ["E1"]), seg("Best, Ana", "connective"));
r = await runPitchWriter(input, db, env, step);
assert.ok(r.ok, r.reason); assert.equal(bodies.filter((b) => b.tool_choice).length, 3); assert.ok(r.guard.warnings.some((x) => /never names Crumb Bakery/.test(x)));

server.close();
console.log("pitch-sense.test ok");
