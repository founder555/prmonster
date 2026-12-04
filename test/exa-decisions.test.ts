/** Exa Decisions: config flag, request limits, answer readers (threshold 0.85), request body, BudgetGuard, fit sweep fallback. */
import assert from "node:assert/strict";
import { DECISIONS_OFF, Exa, decisionsConfig, onSite, quoteFrom, readChoice, readNoul, readScore, validateDecisions } from "../src/lib/exa.ts";
import { BudgetDenied } from "../src/lib/budget.ts";
import { fitDecisions, fitFromDecisions, fitSweep, FIT_LEVELS, type FitPlace } from "../src/agents/firm/fit.ts";

// ---- flag: on unless "off"; threshold bounded; caps
assert.equal(decisionsConfig({}).on, true); assert.equal(decisionsConfig(undefined).on, true);
assert.equal(decisionsConfig({ EXA_DECISIONS: " OFF " }).on, false); assert.equal(decisionsConfig({ EXA_DECISIONS: "true" }).on, true);
assert.equal(decisionsConfig({}).threshold, 0.85); assert.equal(decisionsConfig({ EXA_DECISIONS_THRESHOLD: "0.9" }).threshold, 0.9);
assert.equal(decisionsConfig({ EXA_DECISIONS_THRESHOLD: "1.5" }).threshold, 0.85); assert.equal(decisionsConfig({ EXA_DECISIONS_THRESHOLD: "0.2" }).threshold, 0.85);
assert.equal(decisionsConfig({}).fitMax, 40); assert.equal(decisionsConfig({ EXA_DECISIONS_FIT_MAX: "0" }).fitMax, 0); assert.equal(decisionsConfig({ EXA_DECISIONS_FIT_MAX: "999" }).fitMax, 200);
assert.equal(decisionsConfig({}).matchMax, 20); assert.equal(decisionsConfig({ EXA_DECISIONS_MATCH_MAX: "x" }).matchMax, 20);
assert.equal(DECISIONS_OFF.on, false);

// ---- limits (checked before any spend)
const q = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`q${i}`, { type: "noul" as const, instructions: "x?" }]));
assert.doesNotThrow(() => validateDecisions({ questions: q(100) }));
assert.throws(() => validateDecisions({ questions: q(101) }), /too_many_questions/);
assert.throws(() => validateDecisions({ questions: {} }), /no_questions/);
assert.throws(() => validateDecisions({ questions: { "bad name": { type: "noul", instructions: "x" } } }), /name:/);
assert.throws(() => validateDecisions({ questions: { c: { type: "choice", instructions: "x", criteria: { only: "one" } } } }), /choice_options/);
assert.throws(() => validateDecisions({ questions: { s: { type: "score", instructions: "x", criteria: Array(11).fill("l") } } }), /score_levels/);
assert.throws(() => validateDecisions({ questions: { s: { type: "score", instructions: "x", criteria: ["a"] } } }), /score_levels/);
assert.throws(() => validateDecisions({ decisionPrompt: "x".repeat(5001), questions: q(1) }), /prompt_too_long/);
assert.throws(() => validateDecisions({ questions: { a: { type: "noul", instructions: "x".repeat(5001) } } }), /question_too_long/);

// ---- readers: settle only at or above the threshold; refusal and spread answers never settle
assert.deepEqual(readNoul({ type: "noul", noul: 0.97 }), { settled: true, value: true, p: 0.97 });
assert.equal(readNoul({ type: "noul", noul: 0.05 }).settled, true); assert.equal((readNoul({ type: "noul", noul: 0.05 }) as any).value, false);
assert.equal(readNoul({ type: "noul", noul: 0.7 }).settled, false); assert.equal((readNoul({ type: "noul", noul: 0.7 }) as any).why, "low_confidence");
assert.equal((readNoul({ type: "refusal" }) as any).why, "refusal"); assert.equal((readNoul(undefined) as any).why, "missing");
assert.equal((readNoul({ type: "choice", choice: "a" } as any) as any).why, "malformed");
assert.equal(readNoul({ type: "noul", noul: 0.88 }, 0.9).settled, false, "threshold is the caller's");
const status = { type: "choice" as const, choice: "acquired", probabilities: { operating: 0.02, acquired: 0.98, shut_down: 0 }, confidence: 0.97 };
assert.deepEqual(readChoice(status, ["operating", "acquired", "shut_down"]), { settled: true, value: "acquired", p: 0.98 });
assert.equal(readChoice({ ...status, probabilities: { operating: 0.4, acquired: 0.6, shut_down: 0 } }, ["operating", "acquired", "shut_down"]).settled, false);
assert.equal((readChoice({ ...status, choice: "weird" }, ["operating", "acquired"]) as any).why, "malformed");
// score as documented: legend/probabilities keyed by level index as a string, lowest first
const fit = { type: "score" as const, score: 2.98, legend: { 0: "a", 1: "b", 2: "c", 3: "d" }, probabilities: { 3: 0.98, 0: 0, 1: 0, 2: 0.02 }, confidence: 0.98 };
assert.deepEqual(readScore(fit, 4), { settled: true, value: { level: 3, weighted: 2.98 }, p: 0.98 }, "keys sorted by level, not insertion order");
assert.equal(readScore({ ...fit, probabilities: { 0: 0.3, 1: 0.3, 2: 0.2, 3: 0.2 } }, 4).settled, false);
assert.equal(readScore({ type: "score", score: 1, confidence: 0.9 } as any, 4).settled, true, "confidence stands in when no probabilities came back");

// ---- helpers
const R = (url: string, ...highlights: string[]) => ({ url, highlights });
assert.deepEqual(onSite([R("https://www.pod.fm/guests"), R("https://blog.pod.fm/x"), R("https://other.com/pod.fm")], "pod.fm").map((r) => r.url), ["https://www.pod.fm/guests", "https://blog.pod.fm/x"]);
assert.deepEqual(onSite([R("https://pod.fm")], ""), []);
assert.equal(quoteFrom([R("https://a", "short", "We take guests \u2014 founders from Cyprus and Greece, 2024\u20132026.")])!.text, "We take guests. founders from Cyprus and Greece, 2024 to 2026.");
assert.equal(quoteFrom([R("https://a", "tiny")]), null);

// ---- request: body carries decisions + highlights; BudgetGuard reserves under its own op key; refusal comes back as data
const calls: any[] = []; const spent: any[] = [];
const guard: any = { spend: async (key: string, op: string, est: number, fn: () => Promise<any>) => { spent.push({ key, op, est }); return (await fn()).result; } };
const realFetch = globalThis.fetch;
let reply: any = { results: [R("https://pod.fm/guests", "Pod takes guests who build mobility startups in Cyprus.")], decisions: { answers: { keep: { type: "noul", noul: 0.95 }, fit: { type: "score", score: 3.9, probabilities: { 0: 0, 1: 0, 2: 0.02, 3: 0.08, 4: 0.9 }, confidence: 0.9 } } }, requestId: "rq1" };
(globalThis as any).fetch = async (url: string, init: any) => { calls.push({ url, body: JSON.parse(init.body) }); return new Response(JSON.stringify(reply), { status: 200, headers: { "content-type": "application/json" } }); };
const exa = new Exa("k", guard, "https://exa.test", decisionsConfig({}));
const d = await exa.searchDecide("op1", { query: "Pod podcast", numResults: 3, cap: 3, includeDomains: ["pod.fm"] }, { decisionPrompt: "p", questions: { keep: { type: "noul", instructions: "keep?" } } });
assert.equal(calls[0].url, "https://exa.test/search"); assert.equal(calls[0].body.decisions.questions.keep.type, "noul");
assert.ok(calls[0].body.contents.highlights, "highlights always requested (answers come from them)"); assert.equal(calls[0].body.contents.highlights.highlightsPerUrl, 3);
assert.equal(spent[0].key, "op1"); assert.equal(spent[0].op, "search.auto+decisions"); assert.ok(spent[0].est > 0);
assert.equal((d.answers.keep as any).noul, 0.95); assert.equal(d.results.length, 1);
await assert.rejects(exa.searchDecide("op2", { query: "x" }, { questions: {} }), /decisions_invalid:no_questions/); assert.equal(calls.length, 1, "invalid request never reaches Exa");
const plain = await exa.search("op3", { query: "plain" }); assert.equal(calls[1].body.decisions, undefined); assert.equal(plain.length, 1);
reply = { results: [], decisions: { answers: { keep: { type: "refusal" } } } };
const ref = await exa.searchDecide("op4", { query: "x" }, { questions: { keep: { type: "noul", instructions: "keep?" } } });
assert.equal((readNoul(ref.answers.keep) as any).why, "refusal");
reply = { results: [] }; const none = await exa.searchDecide("op5", { query: "x" }, { questions: { keep: { type: "noul", instructions: "keep?" } } });
assert.deepEqual(none.answers, {}, "no decisions block = no answers (unsettled)");

// ---- fit: request shape, rating from a settled answer, null (old path) otherwise
const P = (id: string, url: string, name = id): FitPlace => ({ id, name, url, category: "podcast", fit_reason: "x", how_to: null, fees: null, deadline_at: null, found_by: "press_scout" });
const profile: any = { one_line: "Ride sharing app in Cyprus", segments: ["startup"], topics: ["mobility"], regions: ["Cyprus"] };
const subj = { name: "Aloya", url: "https://aloya.cy", profile };
const body = fitDecisions(P("a", "https://pod.fm", "Pod"), subj);
assert.doesNotThrow(() => validateDecisions(body)); assert.equal((body.questions.fit as any).criteria.length, FIT_LEVELS.length);
assert.match(body.decisionPrompt!, /https:\/\/aloya\.cy/); assert.match(body.decisionPrompt!, /pod\.fm/);
assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(body)), "no dashes in prompts");
const good = { results: [R("https://pod.fm/guests", "Pod takes guests who build mobility startups in Cyprus.")], answers: { keep: { type: "noul", noul: 0.95 }, fit: { type: "score", score: 3.9, probabilities: { 0: 0, 1: 0, 2: 0.02, 3: 0.08, 4: 0.9 } } } } as any;
const rating = fitFromDecisions(P("a", "https://pod.fm"), good, 0.85)!;
assert.deepEqual([rating.keep, rating.fit_score, rating.basis], [true, 5, "page"]); assert.match(rating.reason, /^Its own page says: "Pod takes guests/);
const no = fitFromDecisions(P("a", "https://pod.fm"), { ...good, answers: { keep: { type: "noul", noul: 0.03 } } }, 0.85)!;
assert.deepEqual([no.keep, no.fit_score], [false, 1]); assert.match(no.reason, /^Left out after reading its own pages/);
assert.equal(fitFromDecisions(P("a", "https://pod.fm"), { ...good, answers: { keep: { type: "noul", noul: 0.6 } } }, 0.85), null, "spread: old path");
assert.equal(fitFromDecisions(P("a", "https://pod.fm"), { ...good, answers: { keep: { type: "refusal" } } }, 0.85), null, "refusal: old path");
assert.equal(fitFromDecisions(P("a", "https://pod.fm"), { ...good, results: [R("https://elsewhere.com", "Pod takes guests who build mobility startups.")] }, 0.85), null, "no page from its own site");
assert.equal(fitFromDecisions(P("a", "https://pod.fm"), { ...good, answers: { keep: good.answers.keep, fit: { type: "score", score: 2, probabilities: { 0: 0.2, 1: 0.2, 2: 0.2, 3: 0.2, 4: 0.2 } } } }, 0.85), null, "unsettled score: old path");

// ---- fit sweep end to end: settled places skip StaRouter, the rest (and Exa errors) fall back; flag off = old path only
function fakeDb(places: FitPlace[]) { const updates: any[] = []; return { updates, db: { select: async () => places, update: async (_t: string, q: string, p: any) => { updates.push({ q, p }); return []; } } as any }; }
function fakeLlm() { const seen: string[][] = []; return { seen, llm: { configured: true, json: async (req: any) => { const ids = [...req.messages[1].content.matchAll(/### (\w+)/g)].map((m: any) => m[1]); seen.push(ids);
  return { data: { ratings: ids.map((id: string) => ({ id, keep: true, fit_score: 3, reason: "From the team's note." })) } }; } } as any }; }
const places = [P("p1", "https://pod.fm"), P("p2", "https://spread.example"), P("p3", "https://boom.example"), P("p4", "not a url")];
const fakeExa = (on: boolean): any => ({ decisions: { ...decisionsConfig(on ? {} : { EXA_DECISIONS: "off" }) }, contents: async () => [],
  searchDecide: async (op: string, s: any) => {
    if (s.includeDomains[0] === "boom.example") throw new Error("exa_500");
    if (s.includeDomains[0] === "spread.example") return { results: [R("https://spread.example/a", "Spread takes some guests sometimes maybe.")], answers: { keep: { type: "noul", noul: 0.5 } } };
    return good; } });
{
  const { db, updates } = fakeDb(places); const { llm, seen } = fakeLlm();
  const r = await fitSweep(db, llm, fakeExa(true), "scan1", "Aloya", profile, { subjectUrl: "https://aloya.cy" });
  assert.deepEqual(r.decisions, { asked: 3, settled: 1, unsettled: 1, errors: 1 });
  assert.deepEqual(seen.flat().sort(), ["p2", "p3", "p4"], "only unsettled, failed and non-URL places reach StaRouter");
  assert.equal(r.rated, 4); assert.equal(updates.find((u) => u.q.includes("p1")).p.fit_score, 5);
}
{
  const { db } = fakeDb(places); const { llm, seen } = fakeLlm();
  const r = await fitSweep(db, llm, fakeExa(false), "scan1", "Aloya", profile);
  assert.equal(r.decisions.asked, 0); assert.deepEqual(seen.flat().sort(), ["p1", "p2", "p3", "p4"], "EXA_DECISIONS=off: old StaRouter path");
}
{ // pool exhausted: stop asking, the rest go to StaRouter
  const { db } = fakeDb(places.slice(0, 2)); const { llm, seen } = fakeLlm(); let n = 0;
  const ex: any = { decisions: decisionsConfig({}), contents: async () => [], searchDecide: async () => { n++; throw new BudgetDenied("pool_exhausted"); } };
  const r = await fitSweep(db, llm, ex, "scan1", "Aloya", profile);
  assert.equal(r.decisions.errors, n); assert.deepEqual(seen.flat().sort(), ["p1", "p2"]);
}
globalThis.fetch = realFetch;
console.log("exa-decisions ok");
