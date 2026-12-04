/** Exa as evidence (EXA_DECISIONS flag): config, the search body, BudgetGuard. Exa Decisions answers are gone: nothing here
 * asks Exa a question or reads an answer (retired 2026-12-04; see test/evidence.test.ts for "Exa never decides alone"). */
import assert from "node:assert/strict";
import * as exaLib from "../src/lib/exa.ts";
import { DECISIONS_OFF, Exa, decisionsConfig, onSite, undash } from "../src/lib/exa.ts";

// ---- flag: on unless "off"; caps
assert.equal(decisionsConfig({}).on, true); assert.equal(decisionsConfig(undefined).on, true);
assert.equal(decisionsConfig({ EXA_DECISIONS: " OFF " }).on, false); assert.equal(decisionsConfig({ EXA_DECISIONS: "true" }).on, true);
assert.equal(decisionsConfig({}).fitMax, 0, "fit evidence path is opt-in"); assert.equal(decisionsConfig({ EXA_DECISIONS_FIT_MAX: "40" }).fitMax, 40); assert.equal(decisionsConfig({ EXA_DECISIONS_FIT_MAX: "0" }).fitMax, 0); assert.equal(decisionsConfig({ EXA_DECISIONS_FIT_MAX: "999" }).fitMax, 200);
assert.equal(decisionsConfig({}).matchMax, 20); assert.equal(decisionsConfig({ EXA_DECISIONS_MATCH_MAX: "x" }).matchMax, 20);
assert.equal(DECISIONS_OFF.on, false);
for (const gone of ["readNoul", "readChoice", "readScore", "validateDecisions", "quoteFrom"]) assert.equal((exaLib as any)[gone], undefined, `${gone} retired`);
assert.equal((Exa.prototype as any).searchDecide, undefined, "no Decisions request path left");

// ---- helpers
const R = (url: string, ...highlights: string[]) => ({ url, highlights });
assert.deepEqual(onSite([R("https://www.pod.fm/guests"), R("https://blog.pod.fm/x"), R("https://other.com/pod.fm")], "pod.fm").map((r) => r.url), ["https://www.pod.fm/guests", "https://blog.pod.fm/x"]);
assert.deepEqual(onSite([R("https://pod.fm")], ""), []);
assert.equal(undash("We take guests \u2014 founders, 2024\u20132026."), "We take guests. founders, 2024 to 2026.");

// ---- request: highlights body, no decisions block, BudgetGuard reserves under the caller's op key
const calls: any[] = []; const spent: any[] = [];
const guard: any = { spend: async (key: string, op: string, est: number, fn: () => Promise<any>) => { spent.push({ key, op, est }); return (await fn()).result; } };
const realFetch = globalThis.fetch;
(globalThis as any).fetch = async (url: string, init: any) => { calls.push({ url, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ results: [{ url: "https://pod.fm/guests", publishedDate: "2026-11-01T00:00:00.000Z", highlights: ["Pod takes guests."] }], requestId: "rq1", costDollars: { total: 0.011 } }), { status: 200, headers: { "content-type": "application/json" } }); };
const exa = new Exa("k", guard, "https://exa.test", decisionsConfig({}));
const got = await exa.search("op1", { query: "Pod podcast", numResults: 4, cap: 4, includeDomains: ["pod.fm"], highlights: true, highlightsPerUrl: 3 });
assert.equal(calls[0].url, "https://exa.test/search"); assert.equal(calls[0].body.decisions, undefined, "never sends decisions");
assert.equal(calls[0].body.contents.highlights.highlightsPerUrl, 3); assert.deepEqual(calls[0].body.includeDomains, ["pod.fm"]);
assert.equal(spent[0].key, "op1"); assert.equal(spent[0].op, "search.auto"); assert.ok(spent[0].est > 0.007);
assert.equal(got[0].publishedDate, "2026-11-01T00:00:00.000Z", "dates come back for the stale mark");
globalThis.fetch = realFetch;
console.log("exa-decisions ok");
