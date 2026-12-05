/**
 * AI-citation tracking (lib/ai-citations.ts + Results block): Pro only and once a week, the question set (brand question
 * plus category questions, reused from the last run so the trend compares like with like), engines (Exa answer, the model,
 * operator-listed pages only), the analysis (named, own site cited, other sites), third-party pages read live and capped,
 * rows stored per question x engine, fixes from real rows only and fed into the plan as proposed matches for verified
 * places, the weekly event, dry run writing nothing, the trend view and its copy (no dashes), the migration file. No network.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AI_CITATION_KEY, PLAN_CAPS } from "../src/lib/plan-caps.ts";
import { analyze, keywordsOf, brandQuery, buildCitations, fallbackQueries, pageEngines, queriesFor, runCitations, suggestFixes } from "../src/lib/ai-citations.ts";
import { resultsMain } from "../src/lib/results-html.ts";
import { buildProof } from "../src/lib/proof.ts";

type Obj = Record<string, any>;
const SUBJ = "6769db3d-0000-4000-8000-000000000001", SCAN = "b3e674b2-0000-4000-8000-000000000001";
const mark = { id: SUBJ, name: "Aloya CY", domains: ["aloya.cy"] };
const now = new Date("2026-12-07T03:00:00Z");

assert.equal(brandQuery("Aloya CY", "company"), "What is Aloya CY?"); assert.equal(brandQuery("Samuel Adu", "person"), "Who is Samuel Adu?");
assert.deepEqual(fallbackQueries({ topics: ["transit apps"], regions: ["Cyprus"] }, 3), ["Who are the best transit apps options in Cyprus right now?"]);
// analysis
let a = analyze({ answer: "Popular options include Moovit and Aloya CY.", citations: [{ url: "https://www.aloya.cy/about" }, { url: "https://moovitapp.com/x" }, { url: "https://moovitapp.com/y" }] }, mark);
assert.deepEqual(a, { mentioned: true, cited: true, misread: false, cited_urls: ["https://www.aloya.cy/about"], other: ["moovitapp.com"] });
a = analyze({ answer: "Try Moovit or Google Maps.", citations: [{ url: "https://moovitapp.com", title: "Moovit" }] }, mark);
assert.equal(a.mentioned, false); assert.equal(a.cited, false);
assert.equal(analyze({ answer: "See aloya.cy for routes.", citations: [] }, mark).mentioned, true, "a bare domain counts as a mention");
const kw = ["transit", "mobility"];
let b = analyze({ answer: "Aloya CY is most likely a misspelling of Alloya, a credit union.", citations: [{ url: "https://alloyacorp.org" }] }, mark, { kind: "brand", keywords: kw });
assert.deepEqual([b.mentioned, b.misread], [false, true], "a brand answer about someone else is a misread, not a mention");
b = analyze({ answer: "Aloya CY is a transit app.", citations: [] }, mark, { kind: "brand", keywords: kw });
assert.deepEqual([b.mentioned, b.misread], [true, false]);
assert.ok(!keywordsOf({ topics: ["transit"], regions: ["Cyprus"], one_line: "Transit app for Cyprus" }, "Aloya CY").includes("cyprus"), "regions are not keywords");
// questions: reuse beats a new call
let llmCalls = 0;
const llm = { configured: true, json: async (req: Obj) => { llmCalls++;
  if (req.schemaName === "ai_citation_queries") return { data: { queries: ["Which app plans bus trips in Cyprus?", "Is Aloya CY good?", "Best journey planner for Nicosia buses?"] }, model: "m1", downgraded: false };
  return { data: { answer: req.messages[1].content.startsWith("What is") ? "Aloya CY is a transit app in Cyprus." : "Moovit is popular.", sources: ["moovitapp.com", "https://cyprusbybus.com/routes"] }, model: "m2", downgraded: false }; } };
let qs = await queriesFor(llm as any, { name: "Aloya CY", kind: "company", profile: {} }, 4, []);
assert.deepEqual(qs.map((x) => x.q), ["What is Aloya CY?", "Which app plans bus trips in Cyprus?", "Best journey planner for Nicosia buses?"], "brand first; the customer's name is dropped from category questions");
assert.ok(String((await (async () => { let m: Obj = {}; await queriesFor({ configured: true, json: async (r: Obj) => { m = r; return { data: { queries: [] } }; } } as any, { name: "X Co", profile: {} }, 3, []); return m; })()).messages[0].content).startsWith("WHO WE ARE"));
const before = llmCalls; qs = await queriesFor(llm as any, { name: "Aloya CY", kind: "company" }, 4, ["What is Aloya CY?", "Old question here?"]);
assert.equal(llmCalls, before, "last run's questions are reused"); assert.equal(qs[0].kind, "brand"); assert.equal(qs[1].kind, "category");
// page engines: only https templates with {q}
assert.equal(pageEngines("bad|http://x/?q={q},ok|https://answers.example/?q={q},nope|https://x.example/", async () => ({} as any)).length, 1);
assert.equal(pageEngines(undefined, async () => ({} as any)).length, 0, "none by default");

// ---- the run
const T: Record<string, Obj[]> = { subjects: [{ id: SUBJ, display_name: "Aloya CY", primary_url: "https://aloya.cy", kind: "company", active_scan_id: SCAN }],
  briefs: [{ content: { firm: { profile: { one_line: "Transit app", topics: ["bus routes"], regions: ["Cyprus"] } } } }], ai_citation_checks: [],
  destinations: [{ id: "d1", domain: "cyprusbybus.com" }] };
const writes: Obj[] = []; let consumed = 0;
const db = { select: async (t: string, q: string) => { if (t === "destinations") { assert.match(q, /verify_status=eq\.verified/); } return T[t] ?? []; },
  insert: async (t: string, r: Obj) => { writes.push({ t, r }); return Array.isArray(r) ? r : [r]; },
  rpc: async (fn: string, x: Obj) => { if (fn === "usage_consume") { consumed++; assert.equal(x.p_key, AI_CITATION_KEY); assert.equal(x.p_period_start, "2026-12-07"); return [{ ok: true, used: consumed }]; } writes.push({ t: `rpc:${fn}`, r: x }); return 1; } };
const exaAnswer = async (k: string, q: string) => { assert.match(k, /^aicite:/); return { answer: q.startsWith("What is") ? "Aloya CY plans trips." : "Cyprus by Bus lists routes.", citations: [{ url: "https://www.cyprusbybus.com/routes", title: "Routes" }, { url: "https://aloya.cy", title: "Aloya" }].slice(0, q.startsWith("What") ? 2 : 1) }; };
const reads: string[] = [];
const read = async (u: string) => { reads.push(u); return { url: u, final_url: u, status: 200, error: null, title: "", text: u.includes("cyprusbybus") ? "Apps like Aloya CY help." : "", links: [], via: "fetch" as const, shell: false, blocked: null, parked: null }; };
const pro = new Map([[SUBJ, "pro"]]);
const dry = await runCitations(db as any, { llm: llm as any, exaAnswer, read }, [SUBJ], { now, plans: pro, dryRun: true });
assert.equal(writes.length + consumed, 0, "a dry run writes nothing");
assert.equal(dry[0].rows.length, dry[0].queries.length * 2, "one row per question x engine");
reads.length = 0;
const out = await runCitations(db as any, { llm: llm as any, exaAnswer, read }, [SUBJ], { now, plans: pro, maxThirdParty: 2 });
const rows = writes.find((w) => w.t === "ai_citation_checks")!.r as Obj[];
assert.ok(rows.length >= 2 && rows.every((r) => r.subject_id === SUBJ && r.run_id === rows[0].run_id));
const brandExa = rows.find((r) => r.query_kind === "brand" && r.engine === "exa_answer")!;
assert.equal(brandExa.mentioned, true); assert.equal(brandExa.cited, true); assert.deepEqual(brandExa.cited_urls, ["https://aloya.cy"]);
assert.ok(rows.some((r) => r.engine === "model:balanced" && r.model === "m2"));
assert.ok(reads.length <= 2, "third-party reads are capped"); assert.ok(rows.some((r) => r.third_party_mentions === 1), "a cited page naming the customer is counted");
assert.ok(out[0].fixes.some((f: Obj) => f.kind === "listing" && f.host === "cyprusbybus.com"), "a site cited instead of the customer becomes a fix");
const m = writes.find((w) => w.t === "matches")!.r; assert.deepEqual([m.destination_id, m.state, m.created_by], ["d1", "proposed", "desk:ai_citations"], "fixes feed the plan");
const ev = writes.find((w) => w.t === "rpc:append_subject_event")!.r; assert.equal(ev.p_kind, "finding"); assert.match(ev.p_message, /^Your team asked AI answer engines \w+ questions in your field\. You were named in \d+ of \d+ answers\.$/);
assert.equal((await runCitations(db as any, { llm: llm as any, exaAnswer }, [SUBJ], { now, plans: new Map([[SUBJ, "starter"]]) }))[0].skipped, "not_on_plan", "Starter: no AI-citation checks");
assert.equal(PLAN_CAPS.starter.ai_citation_queries, 0);
const capped = { ...db, rpc: async (fn: string) => (fn === "usage_consume" ? [{ ok: true, used: PLAN_CAPS.pro.ai_citation_runs_per_week + 1 }] : 1) };
assert.equal((await runCitations(capped as any, { llm: llm as any, exaAnswer }, [SUBJ], { now, plans: pro }))[0].skipped, "week_cap");

// ---- fixes and the view
const fx = suggestFixes([{ query: "What is Aloya CY?", query_kind: "brand", engine: "exa_answer", mentioned: false, cited: false, other_hosts: [], error: null },
  { query: "q", query_kind: "category", engine: "exa_answer", mentioned: false, cited: false, other_hosts: ["en.wikipedia.org", "busplanner.example"], error: null }], mark);
assert.deepEqual(fx.map((f) => f.kind), ["profile_fix", "listing"]);
const fm = suggestFixes([{ query: "What is Aloya CY?", query_kind: "brand", engine: "model:balanced", mentioned: false, cited: false, misread: true, other_hosts: [], error: null }], mark);
assert.equal(fm[0].title, "Correct how AI answers describe you"); assert.ok(fm[0].why.includes("AI model used your name for someone else")); assert.ok(!fx.some((f) => f.host === "en.wikipedia.org"), "Wikipedia and social sites are not listing fixes");
const r1 = rows.map((r) => ({ ...r, run_id: "r1", run_at: "2026-11-30T03:00:00Z", mentioned: false }));
const v = buildCitations([...rows, ...r1], mark);
assert.equal(v.runs.length, 2); assert.equal(v.runs[0].named, 0); assert.match(v.line, /^In the last check, AI answers named you in \d+ of \d+ and cited your site in \d+\. Up from 0 the week before\.$/);
assert.equal(buildCitations([], mark).line, "Your team has not checked AI answers yet. The first check runs this week.");
const html = resultsMain("Aloya CY", buildProof([], [], [], "pro"), v, new Map());
assert.ok(html.includes("AI answers") && html.includes("What to fix") && html.includes("never promised") && !/[\u2013\u2014]/.test(html));
// migration
const sql = readFileSync(new URL("../supabase/migrations/20261205000035_ladder_features.sql", import.meta.url), "utf8");
assert.ok(/create table if not exists public\.ai_citation_checks/.test(sql) && /'exa:ladder'/.test(sql) && /enable row level security/.test(sql) && /owns_subject\(subject_id\)/.test(sql));
console.log("ai-citations.test: ok");
