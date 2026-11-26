import assert from "node:assert/strict";
import { checkQuestion, questionView, questionProblems, cleanAnswer } from "../src/agents/firm/questions";
import { etaFrom } from "../src/lib/eta";
import { rescoreView } from "../src/routes/rescore";
import { maskEmail, readyEmail } from "../src/lib/notify";

// ---- questions: the real questions Sam got on 044f001e (2026-11-26) that he could not answer ("of what?")
const vague = checkQuestion({ question: "Can you share a public usage number?", why: "We currently have only one checkable figure.", example: "1,200", answer_type: "number", unit: "users", check: "numbers" });
assert.equal(vague.ok, false); assert.match((vague as any).reason, /name the number|vague/);
assert.equal(checkQuestion({ question: "Any numbers you can share?", why: "Numbers raise your proof score a lot.", example: "500 users", answer_type: "text", check: "numbers" }).ok, false);
assert.equal(checkQuestion({ question: "Anything else we should know?", why: "Helps us understand your story better.", example: "We launched", answer_type: "text", check: "one_line" }).ok, false);
// Several questions stacked into one are refused (Sam's 044f001e question 2 asked three things).
const stacked = checkQuestion({ question: "Has an outside site mentioned you? Can you share up to 3 links? Can you name a customer?", why: "We found no independent mentions so far.", example: "techcrunch.com/x", answer_type: "url", check: "third_party" });
assert.equal(stacked.ok, false); assert.match((stacked as any).reason, /one thing/);
// A number question must name the number and carry a unit.
const good = checkQuestion({ question: "About how many total downloads does Aloya CY have across the App Store and Google Play?", why: "One usage figure gives reporters a clear proof point and moves Numbers anyone can check.", example: "About 1,200 downloads", answer_type: "number", unit: "downloads", check: "numbers" });
assert.ok(good.ok); if (good.ok) { assert.equal(good.q.answer_type, "number"); assert.equal(good.q.unit, "downloads"); assert.deepEqual(good.q.affects, ["proof"]); assert.equal(good.q.kind, "number"); }
assert.equal(checkQuestion({ question: "About how many total downloads does Aloya CY have?", why: "One usage figure gives reporters a clear proof point.", example: "1,200", answer_type: "number", check: "numbers" }).ok, false, "no unit");
// Missing why / example / check.
assert.equal(checkQuestion({ question: "Which year did you win the MTN App Challenge?", why: "", example: "2018", answer_type: "number", unit: "year", check: "validation" }).ok, false);
assert.equal(checkQuestion({ question: "Which year did you win the MTN App Challenge?", why: "A year lets us find the public results page.", example: "", answer_type: "text", check: "validation" }).ok, false);
assert.equal(checkQuestion({ question: "Which year did you win the MTN App Challenge?", why: "A year lets us find the public results page.", example: "2018", answer_type: "text", check: "nope" }).ok, false);
// Asking for a photo or a certificate means a file upload, never a text box.
const cert = checkQuestion({ question: "Can you upload a photo of your MTN App Challenge certificate that shows your name?", why: "A certificate naming you backs the claim on Someone independent vouches for you.", example: "A phone photo of the certificate", answer_type: "text", check: "validation" });
assert.ok(cert.ok); if (cert.ok) assert.equal(cert.q.answer_type, "file");
const link = checkQuestion({ question: "What is the address of the page where the 2018 results are listed?", why: "A results page naming you counts as independent proof.", example: "mtn.com.gh/apps-challenge-2018", answer_type: "text", check: "validation" });
assert.ok(link.ok); if (link.ok) { assert.equal(link.q.answer_type, "url"); assert.equal(link.q.kind, "link"); }
const yn = checkQuestion({ question: "Do you have a firm launch date for Dreyv before 25 February 2027?", why: "A dated launch gives a reason to write about you now.", example: "Yes", answer_type: "yes_no", check: "timing" });
assert.ok(yn.ok); if (yn.ok) { assert.deepEqual(yn.q.options, ["Yes", "No"]); assert.equal(yn.q.kind, "choice"); }
assert.equal(checkQuestion({ question: "Which of these describes you best right now?", why: "It decides which places we match you to.", example: "Founder", answer_type: "choice", choices: ["Founder"], check: "one_line" }).ok, false, "one choice");
const ch = checkQuestion({ question: "Which of these describes you best right now?", why: "It decides which places we match you to.", example: "Founder", answer_type: "choice", choices: ["Founder", "Student", "Founder"], check: "one_line" });
assert.ok(ch.ok); if (ch.ok) assert.deepEqual(ch.q.options, ["Founder", "Student"]);
// Dashes in visible copy become commas.
const d = checkQuestion({ question: "How many paying customers do you have today \u2014 roughly?", why: "Numbers anyone can check \u2013 a big part of Proof.", example: "40 customers", answer_type: "number", unit: "customers", check: "numbers" });
assert.ok(d.ok); if (d.ok) { assert.ok(!/[\u2013\u2014]/.test(d.q.question + d.q.why)); }
// Copy desk rewrites must stay specific questions.
assert.deepEqual(questionProblems("How many paying customers do you have today?"), []);
assert.equal(questionProblems("Tell us your numbers.").length, 2);
// Old rows (before 2026-11-27) still render: kind decides the input; a photo ask becomes an upload.
assert.equal(questionView({ id: "x", question: "What is your site?", why: "w", kind: "link" }).answer_type, "url");
assert.equal(questionView({ id: "x", question: "Your CV says you won. Do you have a link or photo naming you?", why: "w", kind: "text" }).answer_type, "file");
assert.equal(questionView({ id: "x", question: "Pick one?", why: "w", kind: "choice", options: ["a"] }).answer_type, "text");
const qv = questionView({ id: "x", question: "How many?", why: "w", kind: "number", answer_type: "number", unit: "customers", check_id: "numbers", example: "40" });
assert.deepEqual(qv.check, { id: "numbers", label: "Numbers anyone can check", dimension: "proof" }); assert.equal(qv.unit, "customers");
assert.equal(cleanAnswer("number", "1,200", "downloads"), "1,200 downloads"); assert.equal(cleanAnswer("number", "about 1200", "downloads"), "about 1200");

// ---- ETA: measured from recent scans; no range below 5 scans
assert.equal(etaFrom([12, 14, 16]), null);
const e = etaFrom([12.95, 13.2, 14.1, 15.4, 15.9, 18, 20.3, 24.6, 30.4, 200]);
assert.ok(e); if (e) { assert.equal(e.n, 9); assert.equal(e.p50, 16); assert.ok(e.p25 <= e.p50 && e.p50 <= e.p75 && e.p75 <= e.p90); }

// ---- rescore view: the real 58 -> 61 rescore of 044f001e (2026-11-26 22:36 to 22:43 UTC)
const score = (t: number, numbers: number, validation: number) => ({ total: t, dimensions: { proof: { score: numbers + validation, checks: [{ id: "numbers", label: "Numbers anyone can check", points: numbers, max: 7 }, { id: "validation", label: "Someone independent vouches for you", points: validation, max: 7 }] } } });
const base = {
  answered: [{ id: "q1", question: "Your CV says you won the MTN App Challenge V5.0. What year was this?", answered_at: "2026-11-26T22:36:13Z", check_id: null, affects: ["proof", "authority"] },
    { id: "q2", question: "How many downloads?", answered_at: "2026-11-26T22:36:12Z", check_id: "numbers", affects: ["proof"] }],
  events: [{ seq: 21, kind: "result", stage: "result", message: "Results ready", created_at: "2026-11-26T22:31:08Z" }],
  tasks: [{ agent: "chief_of_staff", state: "done", created_at: "2026-11-26T22:20:00Z", started_at: null, finished_at: null }],
  briefs: [{ version: 1, created_at: "2026-11-26T22:28:48Z", score: score(58, 4, 0) }],
};
assert.equal(rescoreView({ ...base, answered: [] }).state, "idle");
const q0 = rescoreView(base as any); assert.equal(q0.state, "queued"); assert.equal((q0 as any).before.total, 58);
assert.deepEqual((q0 as any).checks.map((c: any) => c.label), ["Proof checks", "Authority checks", "Numbers anyone can check"]);
const ev = [...base.events, { seq: 23, kind: "progress", stage: "rescore", message: "Your answers are in.", created_at: "2026-11-26T22:36:15Z" }, { seq: 24, kind: "progress", stage: "agents", message: "Round 1", created_at: "2026-11-26T22:36:41Z" }];
const tasks = [...base.tasks, { agent: "chief_of_staff", state: "done", created_at: "2026-11-26T22:36:16Z", started_at: "2026-11-26T22:36:17Z", finished_at: "2026-11-26T22:36:40Z" },
  { agent: "archivist", state: "running", created_at: "2026-11-26T22:36:32Z", started_at: "2026-11-26T22:36:42Z", finished_at: null }];
const r1 = rescoreView({ ...base, events: ev, tasks, now: Date.parse("2026-11-26T22:37:15Z") } as any);
assert.equal(r1.state, "running"); assert.equal((r1 as any).elapsed_s, 60);
assert.deepEqual((r1 as any).steps.map((s: any) => [s.agent, s.state]), [["chief_of_staff", "done"], ["archivist", "working"]]);
const ev2 = [...ev, { seq: 25, kind: "progress", stage: "quality", message: "Fact-checker", created_at: "2026-11-26T22:38:10Z" }, { seq: 27, kind: "result", stage: "result", message: "Rescored", created_at: "2026-11-26T22:43:29Z" }];
const tasks2 = [...tasks.slice(0, 2), { ...tasks[2], state: "done" }, { agent: "fact_checker", state: "done", created_at: "2026-11-26T22:38:10Z", started_at: null, finished_at: null },
  { agent: "copy_desk", state: "done", created_at: "2026-11-26T22:41:39Z", started_at: null, finished_at: null }];
// The result event without a newer brief version is not "done" yet.
assert.equal(rescoreView({ ...base, events: ev2, tasks: tasks2 } as any).state, "running");
const r2 = rescoreView({ ...base, events: ev2, tasks: tasks2, briefs: [...base.briefs, { version: 2, created_at: "2026-11-26T22:41:37Z", score: score(61, 4, 3) }] } as any) as any;
assert.equal(r2.state, "done"); assert.equal(r2.before.total, 58); assert.equal(r2.after.total, 61);
assert.deepEqual(r2.moved, [{ id: "validation", label: "Someone independent vouches for you", dimension: "Proof", from: 0, to: 3, max: 7 }]);
assert.deepEqual(r2.steps.map((s: any) => s.agent), ["chief_of_staff", "archivist", "fact_checker", "brief_editor", "copy_desk"]);
// Nothing changed: the view says so (moved empty, same totals).
const r3 = rescoreView({ ...base, events: ev2, tasks: tasks2, briefs: [...base.briefs, { version: 2, created_at: "2026-11-26T22:41:37Z", score: score(58, 4, 0) }] } as any) as any;
assert.equal(r3.state, "done"); assert.deepEqual(r3.moved, []); assert.equal(r3.after.total, 58);

// ---- notify email
assert.equal(maskEmail("founder@stauniverse.tech"), "f***@stauniverse.tech");
const m = readyEmail("https://x.supabase.co/auth/v1/verify?token=a&redirect_to=https://prmonster.stauniverse.tech/auth/callback?notify=1", "Tally <b>");
assert.match(m.html, /Open my brief/); assert.ok(!m.html.includes("<b>")); assert.ok(!/[\u2013\u2014]/.test(m.html + m.text));
console.log("questions ok");
