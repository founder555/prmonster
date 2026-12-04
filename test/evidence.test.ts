/** Exa as evidence, the live read as ground truth, the judge decides (rework 2026-12-04). Covers: eligibility gates,
 * stale-evidence handling, dead and for-sale domain detection, and "Exa never decides alone" at every call site. */
import assert from "node:assert/strict";
import { decisionsConfig } from "../src/lib/exa.ts";
import { BudgetDenied } from "../src/lib/budget.ts";
import { checkGates, countriesIn, subjectFacts, type Requirement } from "../src/agents/firm/gates.ts";
import { citeSource, deadSignal, evidenceText, gatherEvidence, indexedDocs, JUDGE_SCHEMA, JUDGE_SYSTEM, openFrom, ruleFit, validJudged, type Judged, type PlaceEvidence } from "../src/agents/firm/evidence.ts";
import { fetchPage, landerReason, parkedReason, verifyBatch, type PageRead, type PlaceIn } from "../src/agents/firm/verify.ts";
import { fitSweep, type FitPlace } from "../src/agents/firm/fit.ts";
import { checkOpen, runMatchPlan, type MatchSeed } from "../src/lib/autodraft.ts";

const now = new Date("2026-12-04T12:00:00+02:00");
const noDash = (x: unknown) => assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(x)), "no em or en dashes");
const page = (url: string, text: string, o: Partial<PageRead> = {}): PageRead => ({ url, final_url: url, status: 200, error: null, title: "T", text, links: [], via: "fetch", shell: false, blocked: null, parked: null, ...o });
const EIT_TEXT = "Strategic Innovation Open Call. Who can apply: consortia with a minimum of two independent legal entities established in two different European Member States. Funding covers up to 65% of eligible costs; applicants co-fund at least 35%. Applications are open until 15 January 2027.";
const aloya = { entity_kind: "company", segments: ["mobile_app"], topics: ["mobility"], regions: ["Cyprus"], one_line: "AI mobility app for Cyprus." };
noDash(JUDGE_SYSTEM("2026-12-04")); noDash(JUDGE_SCHEMA);

// ---------------- gates ----------------
assert.ok(countriesIn("two different European Member States").includes("CY")); assert.ok(countriesIn("Cyprus or Greece").includes("GR"));
assert.deepEqual(countriesIn("anywhere in the world"), []);
const F = subjectFacts(aloya); assert.deepEqual(F.countries, ["CY"]); assert.equal(F.legal_entities, 1); assert.equal(F.founders, null);
assert.equal(subjectFacts({ entity_kind: "unknown", regions: ["global"] }).legal_entities, null);
const reqs: Requirement[] = [{ kind: "min_legal_entities", value: "2", quote: "a minimum of two independent legal entities" }, { kind: "countries", value: "EU member states", quote: "established in two different European Member States" },
  { kind: "co_funding", value: "35", quote: "applicants co-fund at least 35%" }, { kind: "fee", value: "$149", quote: "Entry fee $149" }, { kind: "min_founders", value: "at least two founders", quote: "at least two founders" }];
{ const live = checkGates(reqs, F, () => "live"); const by = Object.fromEntries(live.map((g) => [g.kind, g.status]));
  assert.deepEqual(by, { min_legal_entities: "fail", countries: "pass", co_funding: "unknown", fee: "pass", min_founders: "unknown" });
  assert.match(live[0].why, /needs 2 independent legal entities; the subject is 1/); }
assert.equal(checkGates(reqs, F, () => "indexed")[0].status, "unknown", "a gate never fails on an indexed copy");
assert.equal(checkGates(reqs, F, () => null)[0].status, "unknown", "or on a quote we never read");
assert.equal(checkGates([{ kind: "countries", value: "United States", quote: "US companies only" }], F, () => "live")[0].status, "fail");
assert.equal(checkGates([{ kind: "min_founders", value: "2", quote: "x" }], { ...F, founders: 1 }, () => "live")[0].status, "fail");
assert.equal(checkGates([{ kind: "min_founders", value: "2", quote: "x" }], { ...F, founders: 2 }, () => "live")[0].status, "pass");
assert.equal(checkGates([{ kind: "fee", value: "$149", quote: "x" }], { ...F, can_pay: false }, () => "live")[0].status, "fail");
assert.equal(checkGates([{ kind: "stage", value: "seed", quote: "x" }, { kind: "other", value: "be nice", quote: "x" }], F, () => "live").every((g) => g.status === "pass"), true, "stage and other never gate");
assert.equal(checkGates([{ kind: "min_legal_entities", value: "2", quote: "x" }], subjectFacts({ entity_kind: "unknown", regions: [] }), () => "live")[0].status, "unknown");

// ---------------- dead, parked and for-sale detection (live read only) ----------------
const LANDER = `<!DOCTYPE html><html><head><script>window.onload=function(){window.location.href="/lander"}</script></head></html>`;
assert.match(landerReason(LANDER, "")!, /lander/); assert.equal(landerReason(LANDER, "x".repeat(500)), null, "a real page with a lander word is not parked");
assert.match(parkedReason("https://forsale.godaddy.com/forsale/oxad.ai", "Access Denied", "You don't have permission")!, /forsale\.godaddy\.com/);
assert.match(parkedReason(null, "", `Access Denied You don't have permission to access "http://forsale.godaddy.com/forsale/oxad.ai?" on this server.`)!, /forsale/);
assert.equal(parkedReason("https://getfree.app/", "GetFree", "Share promo codes for your app."), null);
{ const real = globalThis.fetch; (globalThis as any).fetch = async () => new Response(LANDER, { status: 200, headers: { "content-type": "text/html" } });
  const p = await fetchPage("https://oxad.ai/login"); globalThis.fetch = real; assert.equal(p.status, 200); assert.match(p.parked!, /domain parking/); }
assert.deepEqual(deadSignal(page("https://x", "", { status: 404 })), { kind: "dead", why: "HTTP 404", hard: true });
assert.equal(deadSignal(page("https://x", "", { status: null, error: "timeout" }))!.hard, false, "a timeout is not a verdict");
assert.equal(deadSignal(page("https://x", "fine page")), null);

// ---------------- stale evidence ----------------
const docs = indexedDocs([{ url: "https://jimso.com/awards", publishedDate: "2025-10-01T00:00:00Z", highlights: ["Autumn Awards: entries closed on 29 October 2025 for this cycle."] },
  { url: "https://jimso.com/winter", publishedDate: "2026-11-20T00:00:00Z", highlights: ["Winter Awards 2027 entries are open now."] }, { url: "https://other.com/x", highlights: ["Not this site at all, ignore me."] }, { url: "https://jimso.com/undated", highlights: ["An undated highlight about JIMSO."] }], "jimso.com", now);
assert.deepEqual(docs.map((d) => [d.url, d.stale]), [["https://jimso.com/awards", true], ["https://jimso.com/winter", false], ["https://jimso.com/undated", true]]);
const EV = (pages: PageRead[], indexed = docs, o: Partial<PlaceEvidence> = {}): PlaceEvidence => ({ place: { name: "P", url: pages[0]?.url ?? "https://p.example" }, pages, indexed, dead: null, method: ["fetch"], exa_calls: 1, ...o });
const jimsoLive = page("https://jimso.com/apply", "Apply to JIMSO. Winter Awards 2027: Entries open. Annual Awards close 17 December 2026. Entry from $149. ".repeat(3));
const ev1 = EV([jimsoLive]);
assert.equal(citeSource("Entries open", ev1), "live"); assert.equal(citeSource("entries closed on 29 October 2025", ev1), "indexed"); assert.equal(citeSource("made up words here", ev1), null);
assert.equal(citeSource("Apply to JIMSO", EV([page("https://j", "Apply to JIMSO now and win.", { via: "exa" })], [])), "indexed", "an Exa Contents copy is indexed, not live");
const txt = evidenceText(ev1, "2026-12-04"); assert.match(txt, /LIVE page 1: https:\/\/jimso.com\/apply \(read today 2026-12-04/); assert.match(txt, /INDEXED copy \(Exa index, NOT live; dated 2025-10-01, may be STALE\)/);
assert.ok(txt.indexOf("LIVE page") < txt.indexOf("INDEXED"), "live text comes first");
// open state: an indexed "closed" is not a fact about today; a live one is; a live past deadline closes an "open"
assert.deepEqual(openFrom({ open_state: "closed", open_quote: "entries closed on 29 October 2025" }, ev1, now), { state: "unknown", source: "indexed", quote: "entries closed on 29 October 2025" });
assert.equal(openFrom({ open_state: "open", open_quote: "Winter Awards 2027: Entries open" }, ev1, now).state, "open");
assert.equal(openFrom({ open_state: "open", open_quote: "Applications close 1 November 2026" }, EV([page("https://a", "Applications close 1 November 2026. ".repeat(20))], []), now).state, "closed");
assert.equal(openFrom({ open_state: "closed", open_quote: "" }, EV([page("https://a", "x")], [], { dead: { kind: "parked", why: "for sale", hard: true } }), now).state, "closed");

// ---------------- the policy over the judge ----------------
const J = (o: Partial<Judged> = {}): Judged => ({ id: "a", keep: true, fit_score: 5, reason: "Takes mobility startups.", quote: "Applications are open until 15 January 2027", open_state: "open", open_quote: "Applications are open until 15 January 2027", requirements: [], ...o });
const eit = EV([page("https://eit.eu/call", EIT_TEXT)], []);
{ // EIT: the judge rates it a clear fit; the live page's two-entity rule drops it, with the page's words
  const r = ruleFit(J({ requirements: reqs.slice(0, 3) }), eit, F, now);
  assert.equal(r.keep, false); assert.match(r.reason, /^Not eligible: needs 2 independent legal entities; the subject is 1\. Its page says: "a minimum of two independent legal entities"/); noDash(r);
  assert.equal(r.evidence_url, "https://eit.eu/call");
  const idx = ruleFit(J({ requirements: [{ kind: "min_legal_entities", value: "2", quote: "a minimum of two legal entities from an old call" }], quote: "a minimum of two legal entities from an old call" }),
    EV([page("https://eit.eu/call", "New call page. ".repeat(30))], [{ url: "https://eit.eu/old", title: "", published: "2024-01-01", stale: true, highlights: ["a minimum of two legal entities from an old call"] }]), F, now);
  assert.equal(idx.keep, true, "stale indexed rule: careful, not decisive"); assert.equal(idx.fit_score, 3); assert.match(idx.reason, /Check first/);
}
assert.equal(ruleFit(J(), eit, F, now).fit_score, 5, "live quote, open now: 5 stands");
assert.equal(ruleFit(J({ open_quote: "", open_state: "unknown" }), eit, F, now).fit_score, 4, "a 5 needs a live page showing the way in open");
{ const r = ruleFit(J({ quote: "Winter Awards 2027 entries are open now.", open_quote: "Winter Awards 2027 entries are open now." }), EV([page("https://p", "Other text only. ".repeat(30))]), F, now);
  assert.equal(r.fit_score, 3); assert.equal(r.quote_source, "indexed"); assert.match(r.reason, /indexed copy/); }
assert.equal(ruleFit(J({ quote: "words nobody wrote" }), eit, F, now).fit_score, 3, "an unquoted verdict is capped");
{ const r = ruleFit(J({ keep: false, fit_score: 3, open_state: "closed", quote: "entries closed on 29 October 2025", open_quote: "entries closed on 29 October 2025" }), ev1, F, now);
  assert.equal(r.keep, true, "dropped only on a stale 'closed': kept"); assert.equal(r.fit_score, 3); }
assert.equal(ruleFit(J({ keep: false, fit_score: 1, open_state: "closed", quote: "entries closed on 29 October 2025", open_quote: "entries closed on 29 October 2025" }), ev1, F, now).keep, false, "a poor-fit drop is the judge's call, not a freshness one");
// quotes: markdown from an Exa highlight matches the plain live text; "..." joins match parts in order
assert.equal(citeSource("## Who can apply: consortia with a minimum of two independent legal entities", EV([page("https://eit.eu/call", "Who can apply: consortia with a minimum of two independent legal entities established in two states.")], [])), "live");
assert.equal(citeSource("Strategic Innovation Open Call ... applicants co-fund at least 35%", eit), "live");
assert.equal(citeSource("applicants co-fund at least 35% ... Strategic Innovation Open Call", eit), null, "parts out of order");
assert.equal(ruleFit(J({ keep: true, open_state: "closed", open_quote: "Annual Awards close 17 December 2026", quote: "Annual Awards close 17 December 2026" }), ev1, F, now).keep, false, "closed on a live page: dropped");
assert.equal(ruleFit(J({ keep: false, fit_score: 1, reason: "Community for individual tech pros, not companies.", quote: "Apply to JIMSO", open_state: "open", open_quote: "Entries open" }), ev1, F, now).keep, false, "a fit drop with a live quote stands");
assert.equal(ruleFit(J({ requirements: [{ kind: "min_founders", value: "2", quote: "Entries open" }] }), ev1, F, now).fit_score, 3, "unknown founders: capped at 3");
assert.equal(ruleFit(J(), EV([page("https://p", "", { parked: "for sale" })], [], { dead: { kind: "parked", why: "for sale", hard: true } }), F, now).keep, false);
assert.deepEqual(validJudged(["a"], { ratings: [{ id: "a", keep: true, fit_score: 9 }, { id: "a", keep: true, fit_score: 4, reason: "r", quote: "q", open_state: "weird", open_quote: "", requirements: [{ kind: "nope" }, { kind: "fee", value: "0", quote: "free" }] }, { id: "zz", keep: true, fit_score: 3 }] }).map((j) => [j.fit_score, j.open_state, j.requirements.length]), [[4, "unknown", 1]]);

// ---------------- gatherEvidence: live first, dead stops before any Exa spend, Exa URLs read live ----------------
const site: Record<string, PageRead> = {
  "https://p.example/": page("https://p.example/", "Home of P. ".repeat(60)),
  "https://p.example/rules": page("https://p.example/rules", "Rules: applicants must be EU based. ".repeat(20)),
  "https://dead.example/": page("https://dead.example/", "", { parked: "redirects to forsale.godaddy.com" }),
};
const fetcher = async (u: string) => site[u] ?? page(u, "", { status: 404 });
let exaCalls = 0; const exaFake = (on = true, impl?: () => Promise<any>): any => ({ decisions: decisionsConfig(on ? { EXA_DECISIONS_FIT_MAX: "40" } : { EXA_DECISIONS: "off" }), contents: async () => [],
  search: async (_k: string, s: any) => { exaCalls++; assert.ok(s.highlights && s.includeDomains?.length === 1, "own site, highlights"); assert.equal(s.decisions, undefined); return impl ? impl() : [{ url: "https://p.example/rules", publishedDate: "2026-11-30T00:00:00Z", highlights: ["Rules: applicants must be EU based."] }]; } });
{ exaCalls = 0; const ev = await gatherEvidence({ name: "Dead", url: "https://dead.example/" }, { exa: exaFake(), fetcher, opKey: "k", today: now });
  assert.equal(ev.dead!.kind, "parked"); assert.equal(exaCalls, 0, "a parked domain costs no Exa call"); }
{ exaCalls = 0; const ev = await gatherEvidence({ name: "P", url: "https://p.example/" }, { exa: exaFake(), fetcher, opKey: "k", today: now });
  assert.equal(exaCalls, 1); assert.deepEqual(ev.pages.map((p) => p.url), ["https://p.example/", "https://p.example/rules"], "the page Exa pointed at was read live");
  assert.equal(citeSource("applicants must be EU based", ev), "live"); }
{ const ev = await gatherEvidence({ name: "P", url: "https://p.example/" }, { exa: exaFake(true, async () => { throw new Error("exa_500"); }), fetcher, opKey: "k", today: now });
  assert.equal(ev.pages.length, 1); assert.match(ev.exa_error!, /exa_500/); }
await assert.rejects(gatherEvidence({ name: "P", url: "https://p.example/" }, { exa: exaFake(true, async () => { throw new BudgetDenied("pool_exhausted"); }), fetcher, opKey: "k", today: now }), /pool_exhausted/);
{ exaCalls = 0; await gatherEvidence({ name: "P", url: "https://p.example/" }, { exa: exaFake(false), fetcher, opKey: "k", today: now }); assert.equal(exaCalls, 0, "flag off: no Exa"); }
{ // a bot wall nothing passes: Exa's stored copy is used, marked INDEXED, and cannot support a live quote
  site["https://wall.example/a"] = page("https://wall.example/a", "Just a moment...", { status: 403, blocked: "bot_check" });
  const ex = { ...exaFake(true, async () => []), contents: async () => [{ url: "https://wall.example/a", title: "Bus safety checks", text: "School trip bus safety checks by the transport ministry. ".repeat(10) }] };
  const ev = await gatherEvidence({ name: "W", url: "https://wall.example/a" }, { exa: ex, fetcher, opKey: "k", today: now });
  assert.equal(ev.pages[1].via, "exa"); assert.equal(citeSource("School trip bus safety checks", ev), "indexed");
  const t = evidenceText(ev, "2026-12-04"); assert.match(t, /nothing could be read live today/); assert.match(t, /INDEXED copy of https:\/\/wall.example\/a/); assert.ok(!/LIVE page 1: https:\/\/wall/.test(t), "a bot wall is not shown as a live page");
  assert.equal(ruleFit(J({ quote: "School trip bus safety checks", open_quote: "", open_state: "unknown" }), ev, F, now).fit_score, 3); }

// ---------------- Exa never decides alone: fit sweep ----------------
const FP = (id: string, url: string): FitPlace => ({ id, name: id, url, category: "grant_program", fit_reason: "x", how_to: null, fees: null, deadline_at: null, found_by: "press_scout" });
function fakeDb(places: FitPlace[]) { const updates: any[] = []; return { updates, db: { select: async () => places, update: async (_t: string, q: string, p: any) => { updates.push({ q, p }); return []; } } as any }; }
site["https://eit.eu/call"] = page("https://eit.eu/call", EIT_TEXT);
{ // no judge reachable: Exa evidence was gathered, nothing is rated, nothing is written
  const { db, updates } = fakeDb([FP("e1", "https://eit.eu/call")]); exaCalls = 0;
  const llm: any = { configured: true, json: async () => { throw new Error("starouter_402"); } };
  const r = await fitSweep(db, llm, exaFake(), "s1", "Aloya", aloya as any, { fetcher, now });
  assert.equal(exaCalls, 1); assert.equal(r.rated, 0); assert.deepEqual(r.failed, ["e1"]); assert.equal(updates.length, 0, "Exa alone never rates a fit");
}
{ // the judge rates EIT a 5; the live two-entity rule makes it ineligible
  const { db, updates } = fakeDb([FP("e1", "https://eit.eu/call")]); const prompts: string[] = [];
  const llm: any = { configured: true, json: async (req: any) => { prompts.push(req.messages[1].content); return { data: { ratings: [{ id: "e1", keep: true, fit_score: 5, reason: "Mobility call.", quote: "Applications are open until 15 January 2027", open_state: "open", open_quote: "Applications are open until 15 January 2027",
    requirements: [{ kind: "min_legal_entities", value: "2", quote: "a minimum of two independent legal entities" }, { kind: "co_funding", value: "35", quote: "applicants co-fund at least 35%" }] }] } }; } };
  const r = await fitSweep(db, llm, exaFake(), "s1", "Aloya", aloya as any, { fetcher, now });
  assert.equal(r.rated, 1); assert.equal(r.evidence.gated, 1); const u = updates[0].p; assert.equal(u.fit_score, 0); assert.equal(u.readiness, "ineligible"); assert.match(u.critic_note, /^Not eligible/); noDash(u);
  assert.match(prompts[0], /LIVE page 1: https:\/\/eit.eu\/call/);
}
{ // a page nothing could read live: not judged on thin evidence, it goes to the old path (never weaker than the old judge)
  site["https://walled.example/"] = page("https://walled.example/", "Just a moment...", { status: 403, blocked: "bot_check" });
  const { db, updates } = fakeDb([FP("w1", "https://walled.example/")]); const seen: string[] = [];
  const llm: any = { configured: true, json: async (req: any) => { seen.push(req.schemaName); return { data: { ratings: [{ id: "w1", keep: true, fit_score: 3, reason: "From the team's note." }] } }; } };
  const r = await fitSweep(db, llm, exaFake(true, async () => []), "s1", "Aloya", aloya as any, { fetcher, now });
  assert.equal(r.evidence.unreadable, 1); assert.deepEqual(seen, ["place_fit"]); assert.equal(updates[0].p.fit_score, 3);
}
{ // default (EXA_DECISIONS_FIT_MAX unset = 0): the fit sweep stays on the old judge path
  const { db } = fakeDb([FP("e1", "https://eit.eu/call")]); exaCalls = 0; const seen: string[] = [];
  const llm: any = { configured: true, json: async (req: any) => { seen.push(req.schemaName); return { data: { ratings: [{ id: "e1", keep: false, fit_score: 1, reason: "Needs a consortium." }] } }; } };
  await fitSweep(db, llm, { ...exaFake(), decisions: decisionsConfig({}) }, "s1", "Aloya", aloya as any, { fetcher, now }); assert.equal(exaCalls, 0); assert.deepEqual(seen, ["place_fit"]);
}
{ // flag off: the old path (Exa Contents pages, old prompt), no evidence search
  const { db } = fakeDb([FP("e1", "https://eit.eu/call")]); exaCalls = 0; const seen: string[] = [];
  const llm: any = { configured: true, json: async (req: any) => { seen.push(req.schemaName); return { data: { ratings: [{ id: "e1", keep: true, fit_score: 3, reason: "From the team's note." }] } }; } };
  const r = await fitSweep(db, llm, exaFake(false), "s1", "Aloya", aloya as any, { fetcher, now }); assert.equal(exaCalls, 0); assert.deepEqual(seen, ["place_fit"]); assert.equal(r.rated, 1);
}

// ---------------- Exa never decides alone: match-plan open check ----------------
const id = (k: number) => `00000000-0000-4000-8000-${String(k).padStart(12, "0")}`;
const seed = (k: number, url: string): MatchSeed => ({ destination_id: null, opportunity_id: id(k), route_kind: "other", difficulty: null, rank: k, reason: "fits", created_by: "desk:match-plan", url, category: "podcast", name: `P${k}` });
site["https://closed.fm/"] = page("https://closed.fm/", "We are not accepting new guest pitches this season. ".repeat(10));
site["https://stale.fm/"] = page("https://stale.fm/", "Pitch us any time at hello@stale.fm. ".repeat(10));
const closedExa = (): any => exaFake(true, async () => [{ url: "https://stale.fm/old", publishedDate: "2024-03-01T00:00:00Z", highlights: ["Guest applications are closed for 2024."] }]);
const S = { name: "Aloya", url: "https://aloya.cy", one_line: "AI mobility app" };
const judgeSays = (map: Record<string, Partial<Judged>>): any => ({ configured: true, json: async (req: any) => {
  const ids = [...req.messages[1].content.matchAll(/### (\d+)\n(\S+) /g)].map((m: any) => [m[1], m[2]]);
  return { data: { ratings: ids.map(([i, name]: string[]) => ({ id: i, keep: true, fit_score: 3, reason: "r", quote: "", open_state: "unknown", open_quote: "", requirements: [], ...(map[name] ?? {}) })) } }; } });
{ const r = await checkOpen({ exa: closedExa(), llm: null, fetcher, now }, S, [seed(1, "https://closed.fm/"), seed(2, "https://stale.fm/")], "mp");
  assert.equal(r.closed.size, 0, "no judge: nothing skipped, whatever Exa says"); assert.equal(r.stat.unsettled, 2); }
{ const llm = judgeSays({ P1: { open_state: "closed", open_quote: "We are not accepting new guest pitches this season." }, P2: { open_state: "closed", open_quote: "Guest applications are closed for 2024." } });
  const r = await checkOpen({ exa: closedExa(), llm, fetcher, now }, S, [seed(1, "https://closed.fm/"), seed(2, "https://stale.fm/")], "mp");
  assert.deepEqual([...r.closed.keys()].map((s) => s.name), ["P1"], "skipped only on a LIVE quote; the stale indexed 'closed' queues");
  assert.equal(r.closed.get([...r.closed.keys()][0])!.why, "closed_on_own_page"); assert.equal(r.stat.unsettled, 1); }
{ const r = await checkOpen({ exa: closedExa(), llm: null, fetcher, now }, S, [seed(3, "https://dead.example/")], "mp"); assert.equal(r.closed.size, 1, "a parked domain (live read) is skipped");
  assert.equal([...r.closed.values()][0].why, "dead_on_live_read"); }
{ const r = await checkOpen({ exa: exaFake(false), llm: judgeSays({}), fetcher, now }, S, [seed(1, "https://closed.fm/")], "mp"); assert.equal(r.stat.asked, 0, "flag off: no check"); }
{ // end to end on a fake DB
  const SID = "11111111-1111-4111-8111-111111111111"; const inserted: any[] = [];
  const content = { subject: "Aloya", firm: { profile: aloya, places: { team: [{ id: id(1), name: "P1", url: "https://closed.fm/", category: "podcast" }, { id: id(2), name: "P2", url: "https://stale.fm/", category: "podcast" }], bank: [] } } };
  const db: any = { select: async (t: string) => t === "subjects" ? [{ id: SID, active_scan_id: id(90) }] : t === "briefs" ? [{ id: id(91), scan_id: id(90), version: 2, content }] : t === "scans" ? [{ input_raw: "https://aloya.cy" }] : [],
    insert: async (_t: string, row: any) => { inserted.push(row); return [row]; }, update: async () => [], rpc: async () => null };
  const llm = judgeSays({ P1: { open_state: "closed", open_quote: "We are not accepting new guest pitches this season." }, P2: { open_state: "closed", open_quote: "Guest applications are closed for 2024." } });
  const r = await runMatchPlan(db, SID, { exa: closedExa(), llm, fetcher, now });
  assert.equal(r.created, 2); const by = Object.fromEntries(inserted.map((x) => [x.opportunity_id, x]));
  assert.equal(by[id(1)].state, "skipped"); assert.equal(by[id(1)].reason, 'Closed now. Its own page says: "We are not accepting new guest pitches this season."'); noDash(by[id(1)]);
  assert.equal(by[id(2)].state, "queued");
}

// ---------------- Exa never decides alone: Place Verifier ----------------
const vpage = page("https://v.example/", "Submit your startup to our directory. Free listing for SaaS tools. ".repeat(8), { links: [{ href: "https://v.example/submit", text: "Submit" }] });
const VP = (prior: string | null): PlaceIn => ({ id: "x", name: "V", url: "https://v.example/", submit_url: null, category: "listing_directory", prior_status: prior });
async function runVerify(prior: string | null, quote: string, exaImpl?: () => Promise<any>, llmOn = true) {
  let llm = 0; let searches = 0;
  const llmFake: any = { configured: true, json: async (req: any) => { llm++; if (!llmOn) throw new Error("starouter_402"); assert.match(req.messages[1].content, /LIVE/);
    return { data: { places: [{ id: "0", live_content: true, takes_submissions: "no", route_kind: "none", submit_url: "", category_match: true, suggested_category: "", audience_match: "unclear", open_state: "closed", deadline_quote: "", cost_kind: "free", fee_quote: "", pay_to_play: false, red_flags: [], quote, evidence_url: "", notes: "n" }] } }; } };
  const exaV: any = { decisions: decisionsConfig({}), contents: async () => [], search: async () => { searches++; return exaImpl ? exaImpl() : [{ url: "https://v.example/news", publishedDate: "2023-01-01T00:00:00Z", highlights: ["We are closed to new listings for good."] }]; } };
  const r = await verifyBatch([VP(prior)], { exa: exaV, llm: llmFake, opKey: "t", now, fetcher: async (u) => (u === "https://v.example/" ? vpage : page(u, "", { status: 404 })) });
  return { v: r.verdicts[0], llm, searches, r };
}
{ const { v, llm, searches } = await runVerify("verified", "We are closed to new listings for good.");
  assert.equal(searches, 1); assert.equal(llm, 1, "the judge always runs"); assert.equal(v.status, "needs_review", "a stale indexed 'closed' never closes a verified place"); assert.ok(v.reasons.includes("quote_only_on_indexed_copy")); assert.match(v.method, /exa_evidence/); }
{ const { v } = await runVerify("verified", "Submit your startup to our directory."); assert.equal(v.status, "closed", "the judge's call on a LIVE quote stands"); }
{ const { v, llm } = await runVerify("verified", "Submit your startup to our directory.", async () => { throw new Error("exa_500"); }); assert.equal(llm, 1); assert.equal(v.status, "closed", "Exa down: the judge still decides from the live page"); }
{ const { v, llm } = await runVerify("verified", "x", undefined, false); assert.ok(llm >= 1, "the judge was asked (and its json retry)"); assert.equal(v.status, "needs_review", "no judge: needs review, never an Exa status"); }
{ const { searches } = await runVerify(null, "Submit your startup to our directory."); assert.equal(searches, 0, "first checks: no Exa evidence search"); }
{ // a for-sale domain: parked from the live read, no Exa call, no judge call
  let s = 0, l = 0;
  const r = await verifyBatch([{ ...VP("verified"), url: "https://oxad.ai/login" }], { exa: { decisions: decisionsConfig({}), contents: async () => [], search: async () => { s++; return []; } } as any, llm: { configured: true, json: async () => { l++; return { data: { places: [] } }; } } as any,
    opKey: "t", now, fetcher: async (u) => page(u, "", { parked: landerReason(LANDER, "") }) });
  assert.equal(r.verdicts[0].status, "parked"); assert.equal(s, 0); assert.equal(l, 0); }
console.log("evidence ok");
