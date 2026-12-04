/** Exa Decisions call sites: match-plan open check, Today presence, Phase 3 placement hook, identity entity consistency,
 * Place Verifier freshness. Every unsettled, refused or failed answer must fall back to the old path. */
import assert from "node:assert/strict";
import { decisionsConfig, validateDecisions } from "../src/lib/exa.ts";
import { BudgetDenied } from "../src/lib/budget.ts";
import { identityDecisions, identityFromDecisions, openCheck, openDecisions, openFromDecisions, placementCheck, placementDecisions, placementFromDecisions, presenceCheck, presenceDecisions, presenceFromDecisions } from "../src/agents/firm/decide.ts";
import { checkOpen, runMatchPlan, type MatchSeed } from "../src/lib/autodraft.ts";
import { freshnessDecisions, judgeFromDecisions, verdictPatch, verifyBatch, decide, type Gathered, type PageRead, type PlaceIn } from "../src/agents/firm/verify.ts";
import { identityDesk } from "../src/agents/desks/identity.ts";

const R = (url: string, ...highlights: string[]) => ({ url, highlights });
const noDash = (x: unknown) => assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(x)), "no em or en dashes");
const place = { name: "Pod", url: "https://www.pod.fm/", category: "podcast" };
const subj = { name: "Aloya", url: "https://aloya.cy", one_line: "Ride sharing in Cyprus" };
for (const b of [openDecisions(place, subj), presenceDecisions(place, subj), placementDecisions(place, subj), identityDecisions("Aloya", "Ride sharing app")]) { validateDecisions(b); noDash(b); }

// ---- open check
const own = [R("https://pod.fm/guests", "We are not accepting new guest pitches this season.")];
assert.deepEqual(openFromDecisions(place, { results: own, answers: { open: { type: "noul", noul: 0.04 } } }, 0.85),
  { value: false, p: 0.96, quote: "We are not accepting new guest pitches this season.", evidence_url: "https://pod.fm/guests" });
assert.equal(openFromDecisions(place, { results: own, answers: { open: { type: "noul", noul: 0.8 } } }, 0.85), null);
assert.equal(openFromDecisions(place, { results: own, answers: { open: { type: "refusal" } } }, 0.85), null);
assert.equal(openFromDecisions(place, { results: [R("https://other.com/x", "Pod is closed")], answers: { open: { type: "noul", noul: 0.01 } } }, 0.85), null, "other sites are not evidence");

// ---- presence (Today) and placement (Phase 3 hook)
assert.equal(presenceFromDecisions(place, { results: own, answers: { present: { type: "noul", noul: 0.95 } } }, 0.85)!.value, true);
assert.equal(presenceFromDecisions(place, { results: [], answers: { present: { type: "noul", noul: 0.95 } } }, 0.85), null, "yes needs a page from the site");
assert.equal(presenceFromDecisions(place, { results: [], answers: { present: { type: "noul", noul: 0.02 } } }, 0.85)!.value, false);
const ep = [R("https://pod.fm/ep/42", "Episode 42: how Aloya brings ride sharing to Limassol.")];
assert.deepEqual(placementFromDecisions(place, { results: ep, answers: { about: { type: "noul", noul: 0.97 }, kind: { type: "choice", choice: "earned", probabilities: { earned: 0.93, paid: 0.03, owned: 0.02, syndicated: 0.01, listing: 0.01 } } } }, 0.85)!.value, { live: true, kind: "earned" });
assert.deepEqual(placementFromDecisions(place, { results: ep, answers: { about: { type: "noul", noul: 0.97 }, kind: { type: "choice", choice: "earned", probabilities: { earned: 0.5, paid: 0.5 } } } }, 0.85)!.value, { live: true, kind: null }, "found, kind left to the verifier");
assert.deepEqual(placementFromDecisions(place, { results: [], answers: { about: { type: "noul", noul: 0.03 } } }, 0.85)!.value, { live: false, kind: null });
assert.equal(placementFromDecisions(place, { results: ep, answers: { about: { type: "noul", noul: 0.6 } } }, 0.85), null);

// ---- wrappers: flag off or no host = null without a call; Exa error = null; spent pool rethrown
let n = 0; const ex = (on: boolean, impl: () => Promise<any>): any => ({ decisions: decisionsConfig(on ? {} : { EXA_DECISIONS: "off" }), searchDecide: async (_k: string, s: any) => { n++; assert.deepEqual(s.includeDomains, ["pod.fm"]); return impl(); } });
assert.equal(await openCheck(ex(false, async () => ({})), "k", place, subj), null); assert.equal(n, 0, "flag off: no call");
assert.equal(await openCheck(ex(true, async () => ({})), "k", { ...place, url: "nope" }, subj), null); assert.equal(n, 0);
assert.equal((await openCheck(ex(true, async () => ({ results: own, answers: { open: { type: "noul", noul: 0.02 } } })), "k", place, subj))!.value, false);
assert.equal(await presenceCheck(ex(true, async () => { throw new Error("exa_500"); }), "k", place, subj), null);
await assert.rejects(placementCheck(ex(true, async () => { throw new BudgetDenied("pool_exhausted"); }), "k", place, subj), /pool_exhausted/);
assert.equal(await placementCheck(ex(true, async () => { throw new BudgetDenied("duplicate_operation_key"); }), "k", place, subj), null, "replay = unsettled");

// ---- match-plan: closed team places are skipped with the page's words; bank rows never asked; unsettled queue as before
const id = (k: number) => `00000000-0000-4000-8000-${String(k).padStart(12, "0")}`;
const seed = (k: number, url: string, opp = true): MatchSeed => ({ destination_id: opp ? null : id(k), opportunity_id: opp ? id(k) : null, route_kind: "other", difficulty: null, rank: k, reason: "fits", created_by: "desk:match-plan", url, category: "podcast", name: `P${k}` });
const answersBy: Record<string, any> = { "closed.fm": { results: [R("https://closed.fm/a", "Applications are closed until next year, thank you.")], answers: { open: { type: "noul", noul: 0.03 } } },
  "open.fm": { results: [R("https://open.fm/a", "Pitch us at hello@open.fm any time.")], answers: { open: { type: "noul", noul: 0.97 } } },
  "maybe.fm": { results: [R("https://maybe.fm/a", "Sometimes we take guests.")], answers: { open: { type: "noul", noul: 0.55 } } } };
const asked: string[] = [];
const mpExa: any = { decisions: decisionsConfig({}), searchDecide: async (_k: string, s: any) => { asked.push(s.includeDomains[0]); return answersBy[s.includeDomains[0]] ?? { results: [], answers: {} }; } };
const oc = await checkOpen(mpExa, subj, [seed(1, "https://closed.fm"), seed(2, "https://open.fm"), seed(3, "https://maybe.fm"), seed(4, "https://bank.fm", false)], "mp");
assert.deepEqual(oc.stat, { asked: 3, open: 1, closed: 1, unsettled: 1 }); assert.ok(!asked.includes("bank.fm"), "bank rows: the Place Verifier owns open_state");
assert.equal(oc.closed.size, 1);
assert.equal((await checkOpen({ ...mpExa, decisions: decisionsConfig({ EXA_DECISIONS: "off" }) }, subj, [seed(1, "https://closed.fm")], "mp")).stat.asked, 0);
assert.equal((await checkOpen({ ...mpExa, decisions: decisionsConfig({ EXA_DECISIONS_MATCH_MAX: "1" }) }, subj, [seed(1, "https://closed.fm"), seed(2, "https://open.fm")], "mp")).stat.asked, 1);
{ // spent pool: stop asking, everything else queues as before
  let k = 0; const dead: any = { decisions: decisionsConfig({}), searchDecide: async () => { k++; throw new BudgetDenied("pool_exhausted"); } };
  const r = await checkOpen(dead, subj, [seed(1, "https://closed.fm"), seed(2, "https://open.fm")], "mp"); assert.equal(k, 1); assert.equal(r.stat.stopped, "pool_exhausted"); assert.equal(r.closed.size, 0);
}
{ // end to end on a fake DB
  const SID = "11111111-1111-4111-8111-111111111111"; const inserted: any[] = [];
  const content = { subject: "Aloya", firm: { places: { team: [{ id: id(1), name: "Closed", url: "https://closed.fm", category: "podcast" }, { id: id(2), name: "Open", url: "https://open.fm", category: "podcast" }, { id: id(3), name: "Maybe", url: "https://maybe.fm", category: "podcast" }], bank: [] } } };
  const db: any = { select: async (t: string) => t === "subjects" ? [{ id: SID, active_scan_id: id(90) }] : t === "briefs" ? [{ id: id(91), scan_id: id(90), version: 2, content }] : t === "scans" ? [{ input_raw: "https://aloya.cy" }] : [],
    insert: async (_t: string, row: any) => { inserted.push(row); return [row]; }, update: async () => [], rpc: async () => null };
  const r = await runMatchPlan(db, SID, { exa: mpExa });
  assert.equal(r.created, 3); assert.deepEqual(r.open_checks, { asked: 3, open: 1, closed: 1, unsettled: 1 });
  const byOpp = Object.fromEntries(inserted.map((x) => [x.opportunity_id, x]));
  assert.equal(byOpp[id(1)].state, "skipped"); assert.equal(byOpp[id(1)].blocked_reason, "closed_on_own_page");
  assert.equal(byOpp[id(1)].reason, 'Closed now. Its own page says: "Applications are closed until next year, thank you."'); noDash(byOpp[id(1)].reason);
  assert.equal(byOpp[id(2)].state, "queued"); assert.equal(byOpp[id(3)].state, "queued", "unsettled: queued as before");
  inserted.length = 0; const r2 = await runMatchPlan(db, SID); assert.equal(r2.open_checks, undefined); assert.ok(inserted.every((x) => x.state === "queued"), "no Exa: old behaviour");
}

// ---- identity desk: entity consistency settles the identity stop; unsettled leaves the model's `ambiguous`
function tools(answer: any, ambiguous: boolean, on = true): any {
  const hits = [{ url: "https://a.com/aloya", title: "Aloya rides", highlights: ["Aloya ride sharing in Limassol"] }, { url: "https://b.com/aloya", title: "Aloya Smith", highlights: ["Aloya Smith, baker in Ohio"] }];
  return { research: true, reasoning: true, decisions: on ? { threshold: 0.85 } : null,
    search: async () => hits, searchDecide: async () => ({ results: hits, answers: answer ? { one_entity: answer } : {} }), contents: async () => [],
    json: async () => ({ data: { display_name: "Aloya", also_known_as: [], kind: "company", themes: [], ambiguous, reason: "model says two", results: [] } }) };
}
const S: any = { scanId: "s", subjectId: null, inputKind: "name", input: "Aloya", aliases: [], themes: [] };
const amb = (o: any) => o.gaps.some((g: string) => g.startsWith("Identity ambiguous") || g.startsWith("Several different"));
assert.equal(amb(await identityDesk.run(S, tools({ type: "noul", noul: 0.03 }, false))), true, "settled several: ambiguous even if the model said no");
assert.equal(amb(await identityDesk.run(S, tools({ type: "noul", noul: 0.97 }, true))), false, "settled one entity: no identity stop");
assert.equal(amb(await identityDesk.run(S, tools({ type: "noul", noul: 0.6 }, false))), true, "unsettled: old rule (two same-name domains)");
assert.equal(amb(await identityDesk.run(S, tools({ type: "refusal" }, true))), true, "refusal: model decides");
assert.equal(amb(await identityDesk.run(S, tools(null, false, false))), true, "flag off: old path");
assert.equal(identityFromDecisions({ results: [R("https://a")], answers: { one_entity: { type: "noul", noul: 0.99 } } }, 0.85), null, "one result says nothing about consistency");

// ---- Place Verifier freshness: confirms a settled status without StaRouter, never flips one
const page = (o: Partial<PageRead> = {}): PageRead => ({ url: "https://p.example/", final_url: "https://p.example/", status: 200, error: null, title: "P", text: "Submit your startup to our directory. Free listing for SaaS tools. ".repeat(8),
  links: [{ href: "https://p.example/submit", text: "Submit" }], via: "fetch", shell: false, blocked: null, parked: null, ...o });
const P = (prior: string | null): PlaceIn => ({ id: "x", name: "P", url: "https://p.example/", submit_url: "https://p.example/submit", category: "listing_directory", prior_status: prior });
const fresh = (o: Record<string, any> = {}) => ({ results: [{ url: "https://p.example/submit", title: "Submit", highlights: ["Submit your startup to our directory for a free listing."] }],
  answers: { live: { type: "noul", noul: 0.98 }, takes: { type: "noul", noul: 0.96 }, open_state: { type: "choice", choice: "open", probabilities: { open: 0.95, closed: 0.03, rolling: 0.02 } },
    pay_to_play: { type: "noul", noul: 0.02 }, spam: { type: "noul", noul: 0.01 }, category: { type: "noul", noul: 0.97 }, route_kind: { type: "choice", choice: "form", probabilities: { form: 0.9 } }, ...o } });
validateDecisions(freshnessDecisions(P("verified"), "2026-12-04")); noDash(freshnessDecisions(P("verified"), "2026-12-04"));
const G = (pl: PlaceIn): Gathered => ({ place: pl, pages: [page()], main: page(), method: ["fetch"], exa_pages: 0, browser_ms: 0, dates: [] as any, prices: [] });
const now = new Date("2026-12-04T10:00:00Z");
const jd = judgeFromDecisions(G(P("verified")), fresh() as any, 0.85)!;
const v = decide({ ...G(P("verified")), pages: [page(), ...jd.pages] }, jd.j, now); assert.equal(v.status, "verified"); assert.equal(v.submit_url, "https://p.example/submit"); assert.ok(v.quote_ok);
assert.equal(judgeFromDecisions(G(P("verified")), fresh({ takes: { type: "noul", noul: 0.7 } }) as any, 0.85), null);
assert.equal(judgeFromDecisions(G(P("verified")), fresh({ category: { type: "noul", noul: 0.05 } }) as any, 0.85), null, "wrong category: the judge suggests one");
assert.equal(judgeFromDecisions(G(P("verified")), fresh({ spam: { type: "refusal" } }) as any, 0.85), null);
async function runVerify(prior: string | null, ans: any, on = true) {
  let llm = 0; const llmFake: any = { configured: true, json: async (req: any) => { llm++; const n = (req.messages[1].content.match(/### PLACE/g) ?? []).length;
    return { data: { places: Array.from({ length: n }, (_, i) => ({ id: String(i), live_content: true, takes_submissions: "yes", route_kind: "form", submit_url: "https://p.example/submit", category_match: true, suggested_category: "", audience_match: "unclear", open_state: "open", deadline_quote: "", cost_kind: "free", fee_quote: "", pay_to_play: false, red_flags: [], quote: "Submit your startup to our directory", evidence_url: "https://p.example/", notes: "ok" })) } }; } };
  const exaFake: any = { decisions: decisionsConfig(on ? {} : { EXA_DECISIONS: "off" }), contents: async () => [], searchDecide: async () => ans };
  const r = await verifyBatch([P(prior)], { exa: exaFake, llm: llmFake, opKey: "t", now, fetcher: async () => page() });
  return { r, llm };
}
{ const { r, llm } = await runVerify("verified", fresh()); assert.equal(llm, 0, "settled and unchanged: no StaRouter call"); assert.equal(r.verdicts[0].status, "verified"); assert.match(r.verdicts[0].method, /exa_decisions/); assert.equal(r.decisions.kept, 1);
  const patch: any = verdictPatch(r.verdicts[0]); assert.equal(patch.cost_kind, undefined, "fees left as the last full check recorded"); assert.equal(patch.fee_text, undefined); }
{ const { r, llm } = await runVerify("verified", fresh({ open_state: { type: "choice", choice: "closed", probabilities: { open: 0.02, closed: 0.96, rolling: 0.02 } } })); assert.equal(llm, 1, "a change of status goes to the judge"); assert.equal(r.decisions.changed, 1); assert.equal(r.verdicts[0].status, "verified"); }
{ const { r, llm } = await runVerify("verified", fresh({ takes: { type: "noul", noul: 0.5 } })); assert.equal(llm, 1); assert.equal(r.decisions.unsettled, 1); }
{ const { r, llm } = await runVerify(null, fresh()); assert.equal(llm, 1, "first check: the judge reads it in full"); assert.equal(r.decisions.asked, 0); }
{ const { llm } = await runVerify("verified", fresh(), false); assert.equal(llm, 1, "EXA_DECISIONS=off: old path"); }
{ const { r, llm } = await runVerify("needs_review", fresh()); assert.equal(llm, 1); assert.equal(r.decisions.asked, 0, "only settled statuses are re-checked this way"); }
console.log("decide ok");

// open_state: open and rolling both mean open; the gate is closed vs not closed (live test 2026-12-04).
{ const { readOpenState } = await import("../src/agents/firm/verify.ts");
  const ch = (open: number, closed: number, rolling: number) => ({ type: "choice", choice: rolling > open ? "rolling" : "open", probabilities: { open, closed, rolling } }) as any;
  assert.deepEqual(readOpenState(ch(0.21, 0.01, 0.78), 0.85), { settled: true, value: "rolling", p: 0.99 });
  assert.equal(readOpenState(ch(0.6, 0.05, 0.35), 0.85).settled, true);
  assert.equal((readOpenState(ch(0.6, 0.05, 0.35), 0.85) as any).value, "open");
  assert.equal(readOpenState(ch(0.2, 0.3, 0.5), 0.85).settled, false, "30% closed is not settled open");
  assert.deepEqual(readOpenState({ type: "choice", choice: "closed", probabilities: { open: 0.05, closed: 0.91, rolling: 0.04 } } as any, 0.85), { settled: true, value: "closed", p: 0.91 });
  assert.equal(readOpenState({ type: "refusal" } as any, 0.85).settled, false);
  assert.equal(readOpenState(undefined, 0.85).settled, false);
  const jr = judgeFromDecisions(G(P("verified")), fresh({ open_state: ch(0.21, 0.01, 0.78) }) as any, 0.85);
  assert.ok(jr && jr.j.open_state === "rolling", "a split open/rolling answer settles as not closed");
  console.log("open_state gate ok");
}
