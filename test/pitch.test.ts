/**
 * Pitch Desk: place types, the source pack, the fact guard, salvage, the AgentKit writer loop against a mocked StaRouter
 * (an OpenAI-compatible server on 127.0.0.1), and the owner-only API on a mocked Supabase (in-memory PostgREST subset that
 * also mimics the outreach trigger: body_hash recomputed, approval cleared on any content change). Nothing is ever sent.
 */
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import { applyClaimCheck, claimCheckPrompt, copyDeskPrompt, guardDraft, partsFor, placeFromBrief, placeType, render, salvage, sourcePack, writerPrompt, type DraftIn, type Place } from "../src/agents/firm/pitch-desk.ts";
import { runPitchWriter } from "../src/agents/firm/pitch-writer.ts";
import { leadFrom, saveDraft, writerInputFrom } from "../src/agents/firm/pitch-service.ts";
import { pitchApi } from "../src/routes/pitches.ts";

// ---------- fixtures (shape of a real firm brief, trimmed) ----------
const content: any = {
  subject: "Aloya CY", strategy: { customer_type: "company_founder", destinations: [
    { name: "Cyprus Tech Ecosystem Map", url: "https://thetechisland.org/cyprus-tech-ecosystem", channel_type: "listing_directory", fit_reason: "Live database of Cyprus startups." },
    { name: "Cyprus Mail", url: "https://cyprus-mail.com/contact-us", channel_type: "press_outlet", fit_reason: "Covers Cyprus transport." },
    { name: "IDEA 12th cycle", url: "https://www.ideacy.net/apply", channel_type: "grant_program", questions: ["What do you do?", "Who is on the team?"] },
  ] },
  sections: {
    work: [{ evidence_id: "e-1", url: "https://aloya.cy/about", claim: "Samuel Adu-Berekorang leads Aloya CY from Nicosia.", passage: "Samuel Adu-Berekorang leads Aloya CY from Nicosia, where the app and this site are designed and built.", verification: "supported", entity_match: "matched", origin: "owned" },
      { evidence_id: "e-2", url: "https://aloya.cy/about", claim: "Started in 2025 as AURA CY.", passage: "2025, AURA CY The project begins under its first name, AURA CY. 2026, Aloya CY Renamed.", verification: "supported", entity_match: "matched", origin: "owned" }],
    identity: [{ evidence_id: "e-3", url: "https://other.example", claim: "A namesake", passage: "Aloya the band", entity_match: "namesake" },
      { evidence_id: "e-4", url: null, claim: "Did you get press?", passage: "", origin: "unknown" }],
    presence: [{ evidence_id: "e-5", url: null, claim: "Pitch deck says 3 pilots", passage: "We run 3 pilots with bus operators.", origin: "self_supplied", source_title: "deck.pdf", entity_match: "matched" },
      { evidence_id: "e-6", url: "https://aloya.cy/legal", claim: "Aloya CY was founded by Samuel Adu-Berekorang.", passage: "aloya.cy is published by Aloya CY, Nicosia, Cyprus. Aloya CY is a StaUniverse product.", verification: "supported", entity_match: "matched", origin: "owned" }],
  },
};
const voice = [
  { id: "v-1", text: "Every bus, bike and scooter in Cyprus, in one app.", source_url: "https://stauniverse.tech/", approved_at: "2026-11-27T00:00:00Z", retired_at: null },
  { id: "v-2", text: "The rider app is live at app.aloya.cy, free for everyone.", source_url: "https://aloya.cy/about", approved_at: "2026-11-27T00:00:00Z", retired_at: null },
  { id: "v-3", text: "Not approved yet.", source_url: null, approved_at: null, retired_at: null },
  { id: "v-4", text: "Retired line.", source_url: null, approved_at: "2026-11-20T00:00:00Z", retired_at: "2026-11-21T00:00:00Z" },
];

// ---------- place types ----------
assert.equal(placeType("listing_directory"), "directory_listing");
assert.equal(placeType("launch_showcase"), "saas_showcase");
assert.equal(placeType("press_outlet"), "journalist_email");
assert.equal(placeType("journalist"), "journalist_email");
assert.equal(placeType("podcast"), "podcast_guest");
assert.equal(placeType("grant_program"), "program_application");
// 2026-12-05 vision fix 3: articles, newsletters, communities and unknown channels are not journalist emails (Starter keeps them).
for (const c of ["contributed_article", "newsletter", "community", "speaking_event", "creator_review_call", "paid_release", "something_new"]) assert.equal(placeType(c), "podcast_guest", c);
assert.equal(placeType("expert_request"), "journalist_email"); assert.equal(placeType("award"), "program_application");
assert.deepEqual(partsFor("podcast_guest", undefined, "article").map((p) => p.label), ["Working title", "Article proposal"]);
assert.deepEqual(partsFor("podcast_guest", undefined, "podcast_guest").map((p) => p.label), ["Subject line", "Guest request"]);
{ const art = placeFromBrief({ strategy: { destinations: [{ name: "Trade Weekly", url: "https://tw.example", channel_type: "contributed_article" }] } }, { index: 0 })!;
  assert.equal(art.type, "podcast_guest"); assert.equal(art.item_type, "article");
  const wp = writerPrompt(art, { name: "Crumb", voice: "we" }, [], partsFor(art.type, undefined, art.item_type), "Today is x.");
  assert.match(wp, /^WHO WE ARE: PRmonster is a PR firm that runs on its own/); assert.match(wp, /You draft an article proposal the customer/);
  assert.match(wp, /It proposes the article; it is not the article/); assert.doesNotMatch(wp, /Pitch Desk/);
  const comm = placeFromBrief({ strategy: { destinations: [{ name: "Forum", url: "https://f.example", channel_type: "community" }] } }, { index: 0 })!;
  assert.match(writerPrompt(comm, { name: "Crumb", voice: "we" }, [], partsFor(comm.type, undefined, comm.item_type), "x"), /no greeting and no sign-off here/); }
assert.deepEqual(partsFor("journalist_email").map((p) => p.key), ["subject_line", "body"]);
assert.deepEqual(partsFor("program_application", ["A?", "B?"]).map((p) => p.label), ["A?", "B?"]);
assert.equal(partsFor("program_application").length, 5, "default program questions");
assert.equal(placeFromBrief(content, { index: 1 })?.type, "journalist_email");
assert.equal(placeFromBrief(content, { url: "https://www.thetechisland.org/cyprus-tech-ecosystem/" })?.type, "directory_listing");
assert.equal(placeFromBrief(content, { url: "https://not-in-brief.example" }), null, "only places the brief names");
assert.equal(placeFromBrief(content, { index: 9 }), null);

// ---------- source pack ----------
const pack = sourcePack(content, voice);
assert.deepEqual(pack.map((s) => s.ref), ["V1", "V2", "E1", "E2", "E3", "E4"]);
assert.ok(!pack.find((s) => s.id === "e-6")!.text.includes("founded"), "our own summary (claim) is never citable; only the exact passage");
assert.deepEqual(pack.filter((s) => s.kind === "voice_line").map((s) => s.id), ["v-1", "v-2"], "only approved, unretired voice lines");
assert.ok(!pack.some((s) => s.id === "e-3" || s.id === "e-4"), "namesakes and unsourced lines never enter the pack");
assert.equal(pack.find((s) => s.id === "e-5")?.kind, "self_supplied");
assert.equal(leadFrom(content), "Samuel Adu-Berekorang");

// ---------- fact guard ----------
const place: Place = placeFromBrief(content, { index: 1 })!;
const specs = partsFor(place.type);
const g = { pack, place, subjectNames: ["Aloya CY", "Samuel Adu-Berekorang"], specs };
const seg = (text: string, kind: any = "claim", sources: string[] = []) => ({ text, kind, sources });
const body = (segs: any[]): DraftIn => ({ parts: [{ key: "subject_line", segments: [seg("Cyprus gets one free rider app", "claim", ["V1", "V2"])] }, { key: "body", segments: segs }] });
const good = body([seg("Hello Cyprus Mail,", "connective"), seg("\\n", "connective"),
  seg("The rider app is live at app.aloya.cy, free for everyone.", "claim", ["V2"]), seg("Every bus, bike and scooter in Cyprus, in one app.", "claim", ["V1"]),
  seg("I lead Aloya CY from Nicosia, where the app is designed and built.", "claim", ["E1"]), seg("The project began in 2025 as AURA CY.", "claim", ["E2"]),
  seg("[How many riders use it each month?]", "placeholder"), seg("\\n", "connective"), seg("Would a short call help?", "connective"), seg("Best, Samuel Adu-Berekorang", "connective")]);
const hard = (d: DraftIn) => guardDraft(d, g).filter((p) => p.hard);
assert.deepEqual(hard(good), [], JSON.stringify(hard(good)));
const one = (s: any) => hard(body([s])).map((p) => p.reason).join(" | ");
assert.match(one(seg("The rider app is live and free for everyone.")), /claim without a source/);
assert.match(one(seg("The rider app has 10,000 riders and is free for everyone.", "claim", ["V2"])), /numbers not in the cited sources.*10000/);
assert.match(one(seg("The rider app is live at app.aloya.cy, free for everyone.", "claim", ["E9"])), /do not exist: E9/);
assert.match(one(seg("Samuel Adu-Berekorang leads Aloya CY with Uber from Nicosia.", "claim", ["E1"])), /names not in the cited sources: Uber/);
// Paraphrase is no longer refused by word overlap: meaning is the claim check's job (model call, tested below).
assert.equal(one(seg("You can try the rider app today in your browser, and it costs nothing.", "claim", ["V2"])), "", "a supported paraphrase passes the hard checks");
assert.match(one(seg("The rider app went live in March.", "claim", ["V2"])), /dates not in the cited sources: march/);
assert.match(one(seg("Write to hello@aloya.cy for a demo.", "claim", ["V2"])), /links or emails not in the cited sources/);
assert.match(one(seg("Coverage is guaranteed for your readers.", "connective")), /guarantee/);
assert.match(one(seg("The rider app is live at app.aloya.cy, free for everyone, and will be featured.", "claim", ["V2"])), /guarantee/);
assert.match(one(seg("We help 500 riders.", "connective")), /connective line may not carry numbers/);
assert.match(one(seg("We solve this for riders across Cyprus.", "connective")), /states something about the customer/);
assert.match(one(seg("He leads Aloya CY from Nicosia.", "claim", ["E1"])), /gendered pronoun/);
assert.match(one(seg("the riders' numbers", "placeholder")), /placeholder must be one \[bracketed question\]/);
assert.ok(guardDraft({ parts: [] }, g).some((p) => p.hard && /missing part/.test(p.reason)));
assert.ok(guardDraft(body([...good.parts[1].segments, seg("Riders love it \u2014 truly.", "claim", ["V1"])]), g).some((p) => /dash/.test(p.reason)), "dash flagged");
// A fact only in our summary ("founded") has no number, name or link to catch: the claim check judges its meaning; the pack never carries the summary.
assert.equal(one(seg("Samuel Adu-Berekorang founded Aloya CY, a StaUniverse product in Nicosia.", "claim", ["E4"])), "");
assert.match(one(seg("Aloya CY works with Uber in Nicosia.", "claim", ["E4"])), /names not in the cited sources: Uber/);
// A self_supplied file fact may be cited (it is the customer's own claim).
assert.deepEqual(one(seg("We run 3 pilots with bus operators.", "claim", ["E3"])), "");

// ---------- claim check (model verdicts applied) + prompts ----------
const ccDraft = body([seg("Hello Cyprus Mail,", "connective"), seg("Aloya CY is the most popular transit app in Cyprus.", "claim", ["V1"]), seg("Every bus, bike and scooter in Cyprus, in one app.", "claim", ["V1"]), seg("Riders across Cyprus love it.", "claim", ["V2"])]);
const cc = applyClaimCheck(ccDraft, [
  { part: "body", seg: 1, verdict: "unsupported", problem: "adds 'most popular'", fix: "Aloya CY puts every bus, bike and scooter in Cyprus in one app." },
  { part: "body", seg: 2, verdict: "supported", problem: "", fix: "" },
  { part: "body", seg: 3, verdict: "unsupported", problem: "adds a scale and sentiment", fix: "" },
], g);
assert.deepEqual(cc.flagged.map((f) => f.action), ["rewritten", "dropped"]);
assert.equal(cc.draft.parts[1].segments.length, 3); assert.match(cc.draft.parts[1].segments[1].text, /puts every bus/);
const cc2 = applyClaimCheck(ccDraft, [{ part: "body", seg: 1, verdict: "unsupported", problem: "invented metric", fix: "Aloya CY has 9,000 riders." }], g);
assert.equal(cc2.flagged[0].action, "dropped", "a fix that fails the hard checks is not used");
const cp = claimCheckPrompt(ccDraft, pack, place); assert.equal(cp.count, 5, "every non-break, non-placeholder segment incl. the subject line"); assert.match(cp.user, /Every bus, bike and scooter/);
// Tense, hedges and event verbs (2026-11-27): roadmap wording stays hedged, no "launched" without a source stating a launch.
assert.match(cp.system, /Keep the tense and the hedges/); assert.match(cp.system, /building toward/); assert.match(cp.system, /does not support "Order from every cafe/);
assert.doesNotMatch(cp.system, /aloya|taxi|scooter/i, "the fact-checker's rules carry no customer's facts (made-up examples only)");
assert.match(cp.system, /Old news stays old/);
assert.match(cp.system, /No event verbs without a quote stating that event/); for (const v of ["launched", "announced", "raised", "won"]) assert.match(cp.system, new RegExp(`"${v}"`));
assert.match(cp.system, /supports "is live at example\.com", not "has launched"/);
// Mocked verdicts on the two Aloya overstatements: the hedged / neutral fixes are applied.
const ovDraft = body([seg("Find every bus, bike, scooter and taxi across Cyprus in one place.", "claim", ["V1"]), seg("Aloya CY has launched a free mobility app for Cyprus at app.aloya.cy.", "claim", ["V2"])]);
const ov = applyClaimCheck(ovDraft, [
  { part: "body", seg: 0, verdict: "unsupported", problem: "roadmap stated as live (taxi)", fix: "Aloya CY is building toward one app for every bus, bike, scooter and taxi in Cyprus." },
  { part: "body", seg: 1, verdict: "unsupported", problem: "event verb 'launched' not in sources", fix: "Aloya CY is live at app.aloya.cy." },
], g);
assert.deepEqual(ov.flagged.map((f) => f.action), ["rewritten", "rewritten"]);
assert.match(ov.draft.parts[1].segments[0].text, /is building toward/); assert.doesNotMatch(ov.draft.parts[1].segments[1].text, /launched/);
const cd = copyDeskPrompt(place, { name: "Aloya CY" }, ccDraft, specs, pack); assert.match(cd.system, /Copy Desk/); assert.match(cd.system, /NEWSROOM COPY STYLE/); assert.match(cd.system, /Robotic:/);
const wp = writerPrompt(place, { name: "Aloya CY", voice: "we" }, pack, specs, "Today."); assert.match(wp, /news peg/); assert.match(wp, /paraphrase freely/); assert.match(wp, /Good: /);
assert.match(wp, /Never use these template phrases/); assert.match(wp, /LANGUAGE: write the whole draft in one language/); assert.match(wp, /"i'm reaching out"/); assert.doesNotMatch(wp, /OTHER DRAFTS FOR THIS CUSTOMER/, "no others block when nothing else was written");
assert.match(cd.system, /READ IT AS THEIR EDITOR/); assert.match(cd.system, /Covers Cyprus transport\./, "the Copy Desk sees why the place fits, to write its angle");

// ---------- editor's read (2026-11-27): template phrases, same-shape openings ----------
{
  const { templatePhrases, openingShape, sameShape, firstSentence } = await import("../src/agents/firm/copy-style.ts");
  const { editorRead, openingOf } = await import("../src/agents/firm/pitch-desk.ts");
  const { worseRead } = await import("../src/agents/firm/pitch-writer.ts");
  assert.deepEqual(templatePhrases("Hi Eleni, I’m reaching out because we are excited to share our platform. It is innovative."), ["i'm reaching out", "excited to", "innovative", "our platform"]);
  assert.deepEqual(templatePhrases("I Am Writing To introduce Crumb. Looking forward to hearing from you."), ["i am writing to", "looking forward to hearing from you"]);
  assert.deepEqual(templatePhrases("Crumb delivers bread before 7am. Could I send photos?"), [], "plain copy passes");
  assert.deepEqual(templatePhrases("Reinnovative ideas"), [], "word boundaries: no match inside a word");
  assert.equal(openingShape("Hi Eleni,\n\nCrumb is live at crumb.example today.", ["Crumb"]), "x is live");
  assert.equal(firstSentence("Hello,\nCrumb bakes at night. More here."), "Crumb bakes at night.");
  assert.ok(sameShape("Crumb is live at crumb.example.", "Hi Ana,\nCrumb is live in Nicosia now.", ["Crumb"]), "same opening shape after the greeting");
  assert.ok(sameShape("Nicosia bakery now delivers before 7am", "Before 7am, a Nicosia bakery delivers", []), "subject lines sharing most words");
  assert.ok(!sameShape("Why our bakery works the night shift", "Nicosia bakery now delivers before 7am", []), "different angles pass");
  // Guard: a template phrase is a style note (soft), never a hard fact problem.
  const tp = guardDraft(body([seg("Hi,", "connective"), seg("I'm reaching out with news.", "connective"), seg("The rider app is live at app.aloya.cy, free for everyone.", "claim", ["V2"])]), g);
  assert.ok(tp.some((p) => /template phrases/.test(p.reason) && !p.hard));
  // editorRead: template phrases left, opening and subject like another draft for this customer.
  const mine = { subject_line: "Free rider app for every bus in Cyprus", parts: [{ key: "subject_line", text: "Free rider app for every bus in Cyprus" }, { key: "body", text: "Hi,\n\nAloya CY is live at app.aloya.cy. I'm reaching out to share it." }] };
  const others = [{ place: "Cyprus Mail", type: "journalist_email" as const, subject_line: "Free rider app for every Cyprus bus", opening: "Aloya CY is live at app.aloya.cy, free for everyone." },
    { place: "IDEA", type: "program_application" as const, subject_line: null, opening: "We build mobility software." }];
  const er = editorRead(mine, others, ["Aloya CY"]);
  assert.deepEqual(er.template, ['body: "i\'m reaching out"']); assert.deepEqual(er.same_opening, ["Cyprus Mail"]); assert.deepEqual(er.same_subject, ["Cyprus Mail"]);
  assert.equal(openingOf(mine), "Aloya CY is live at app.aloya.cy.");
  assert.deepEqual(editorRead({ subject_line: "Why Cyprus riders need one app", parts: [{ key: "body", text: "Hi,\nRiders in Nicosia juggle four apps." }] }, others, ["Aloya CY"]), { template: [], same_opening: [], same_subject: [], opening: "Riders in Nicosia juggle four apps." });
  // worseRead: a Copy Desk rewrite that adds a template phrase, or copies another draft's opening, keeps the writer's part.
  const w = { segments: [seg("Riders in Nicosia can plan a bus trip in one app.", "claim", ["V1"])] };
  assert.match(worseRead("body", { segments: [seg("I'm excited to share our innovative app.", "claim", ["V1"])] }, w, { others }, ["Aloya CY"]).join(), /template phrases \(excited to, innovative\)/);
  assert.match(worseRead("body", { segments: [seg("Aloya CY is live at app.aloya.cy for riders.", "claim", ["V2"])] }, w, { others }, ["Aloya CY"]).join(), /opens like the draft for Cyprus Mail/);
  assert.deepEqual(worseRead("body", { segments: [seg("Plan a bus trip in Nicosia from one app.", "claim", ["V1"])] }, w, { others }, ["Aloya CY"]), []);
  // Claim fixes with a template phrase are not applied.
  const tf = applyClaimCheck(body([seg("Hi,", "connective"), seg("Aloya CY has launched a rider app.", "claim", ["V2"])]), [{ part: "body", seg: 1, verdict: "unsupported", problem: "event verb", fix: "We are excited to say the rider app is live at app.aloya.cy." }], g);
  assert.equal(tf.flagged[0].action, "dropped");
  // The writer and the Copy Desk are told what the customer's other drafts open with.
  const wpo = writerPrompt(place, { name: "Aloya CY", voice: "we" }, pack, specs, "Today.", others);
  assert.match(wpo, /OTHER DRAFTS FOR THIS CUSTOMER/); assert.match(wpo, /Cyprus Mail \(journalist email\): subject "Free rider app for every Cyprus bus"; opens "Aloya CY is live/);
  assert.match(copyDeskPrompt(place, { name: "Aloya CY" }, ccDraft, specs, pack, others).system, /OTHER DRAFTS FOR THIS CUSTOMER/);
}
// Award places get award questions when the brief gives none; bank places the brief matched can be picked by url.
{
  const c2: any = { ...content, strategy: { ...content.strategy, destinations: [...content.strategy.destinations, { name: "Fast 50", url: "https://fast50.example", channel_type: "award" }] },
    firm: { places: { bank: [{ id: "x", name: "Launch Board", url: "https://launch.example/submit", category: "launch_showcase", how_to: "Paste your link.", cost: "Free" },
      { id: "y", name: "Launch Board", url: "https://launch.example/submit", category: "listing_directory", how_to: "Same form.", cost: "Free" }] } } };
  const aw = placeFromBrief(c2, { index: 3 })!; assert.equal(aw.type, "program_application"); assert.match(aw.questions![2], /results can you show/);
  const bk = placeFromBrief(c2, { url: "https://launch.example/submit", category: "launch_showcase" })!; assert.equal(bk.type, "saas_showcase"); assert.match(bk.access!, /Paste your link\. Cost: Free/);
  assert.equal(placeFromBrief(c2, { url: "https://launch.example/submit", category: "listing_directory" })!.type, "directory_listing");
  // Same passage read twice enters the pack once.
  const c3: any = { sections: { work: [{ evidence_id: "a", url: "https://x.example", passage: "Crumb bakes at night." }, { evidence_id: "b", url: "https://x.example/2", passage: "Crumb  bakes at night." }] } };
  assert.equal(sourcePack(c3, []).length, 1);
  assert.equal(leadFrom({ sections: { identity: [{ passage: "Crumb was founded in 2020 in Ghent, Belgium by Ana Peeters and Jo Smet." }] } }), "Ana Peeters");
  assert.equal(leadFrom({ sections: { coverage: [{ passage: "Hello! I'm Ana, co-founder of Crumb. Ana Peeters, co-founder of Crumb, says hi." }] } }), "Ana Peeters");
}

// ---------- salvage + render ----------
const mixed = body([...good.parts[1].segments, seg("Aloya CY has 40,000 monthly riders.", "claim", ["V2"])]);
const sv = salvage(mixed, guardDraft(mixed, g), specs)!;
assert.equal(sv.dropped.length, 1); assert.match(sv.dropped[0].reason, /40000/);
const out = render(sv.draft, specs, pack);
assert.ok(!/40,000/.test(out.body)); assert.match(out.body, /^Hello Cyprus Mail,\n\nThe rider app/);
assert.equal(out.subject_line, "Cyprus gets one free rider app");
assert.equal(out.placeholders.length, 1);
assert.ok(out.claims.every((c) => c.sources.length && c.sources.every((s) => s.quote)), "every claim shows its sources with a quote");
assert.equal(salvage(body([seg("Hi,", "connective"), seg("No source here at all.", "claim", [])]), guardDraft(body([seg("Hi,", "connective"), seg("No source here at all.", "claim", [])]), g), specs), null, "nothing sourced left -> rejected");

// ---------- writer loop on AgentKit against a mocked StaRouter ----------
const bodies: any[] = []; let script: (b: any, n: number) => any = () => ({});
// The Copy Desk and claim-check calls are JSON-schema calls (not tool calls); answered here unless a test overrides them.
let copyReply: (b: any) => any = (b) => JSON.parse(b.messages[1].content.split("DRAFT TO EDIT (JSON):\n")[1]);
let claimReply: (b: any) => any = () => ({ items: [] });
// The angle planner (2026-11-28): one json call before the writer; a plan with no facts allocated unless a test sets one.
let planReply: (b: any) => any = () => ({ places: [{ place: "Cyprus Mail", angle: "Riders get one app", readers: "Cyprus readers", lead_fact: "", parts: [], gaps: [] }] });
const jsonMsg = (b: any) => { const n = b.response_format?.json_schema?.name; return n === "pitch_copy_desk" ? { content: JSON.stringify(copyReply(b)) } : n === "pitch_claim_check" ? { content: JSON.stringify(claimReply(b)) }
  : n === "pitch_plan" ? { content: JSON.stringify(planReply(b)) } : null; };
const server = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { const parsed = JSON.parse(b); bodies.push(parsed);
  const msg = jsonMsg(parsed) ?? script(parsed, bodies.length);
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ id: "x", object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", ...msg }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 100, completion_tokens: 50 } })); }); });
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const port = (server.address() as any).port;
const env: any = { STAROUTER_API_KEY: "k", STAROUTER_BASE_URL: `http://127.0.0.1:${port}/v1`, PITCH_DESK_ENABLED: "true" };
const call = (args: any) => ({ content: null, tool_calls: [{ id: `c${Math.random()}`, type: "function", function: { name: "submit_draft", arguments: JSON.stringify(args) } }] });
let gates = 0;
const meterDb: any = { rpc: async (fn: string) => (fn === "llm_gate" ? (gates++, [{ ok: true, wind_down: false, scan_calls: 1, scan_cap: 300 }]) : []) };
const step = { run: async (_id: string, fn: () => any) => fn() };
const input = writerInputFrom(content, voice, place, null, "Today is 27 November 2026.");
assert.equal(input.subject.voice, "we"); assert.equal(input.subject.lead, "Samuel Adu-Berekorang");

// 1. invented metric first, fixed on the second call; then the Copy Desk rewrite and the claim check.
script = (_b, n) => n === 2 ? call(mixed) : call(good); // n counts every request; 1 is the plan
copyReply = (b) => { const d = JSON.parse(b.messages[1].content.split("DRAFT TO EDIT (JSON):\n")[1]);
  d.parts[1].segments[2] = seg("You can ride with it today at app.aloya.cy, free for everyone.", "claim", ["V2"]);
  d.parts[0].segments = [seg("Aloya CY app hits 50,000 riders", "claim", ["V1"])]; // invented number: the subject keeps the writer's version
  return d; };
claimReply = (b) => ({ items: JSON.parse(b.messages[1].content).filter((x: any) => /AURA CY/.test(x.text)).map((x: any) => ({ part: x.part, seg: x.seg, verdict: "unsupported", problem: "test flag", fix: "" })) });
let r = await runPitchWriter(input, meterDb, env, step);
assert.equal(bodies.length, 5, "the angle plan, two writer calls (hard problem, then accepted; style never costs a writer turn), Copy Desk, claim check");
assert.equal(bodies[0].response_format.json_schema.name, "pitch_plan"); assert.equal(bodies[0].model, "smart"); assert.match(bodies[0].messages[0].content, /planning editor/);
bodies.shift();
assert.deepEqual(bodies[0].tool_choice, { type: "function", function: { name: "submit_draft" } }, "submit_draft forced");
assert.match(JSON.stringify(bodies[1].messages), /numbers not in the cited sources/, "guard problems go back to the model");
assert.match(bodies[0].messages[0].content, /V1 \[approved voice line/); assert.match(bodies[0].messages[0].content, /Never call a person/);
assert.equal(bodies[2].response_format.json_schema.name, "pitch_copy_desk"); assert.match(bodies[2].messages[0].content, /Copy Desk/);
assert.equal(bodies[3].response_format.json_schema.name, "pitch_claim_check"); assert.equal(bodies[3].model, "smart");
assert.ok(r.ok); assert.equal(r.llm_calls, 5); assert.equal(gates, 5, "every inference passes llm_gate (the planner too)");
assert.equal(r.plan?.angle, "Riders get one app"); assert.ok(r.facts!.length > 3, "the pack split into facts"); assert.match(bodies[0].messages[0].content, /THE PLAN \(the planning editor chose this/); assert.match(bodies[0].messages[0].content, /SENSE CHECK/);
assert.deepEqual(r.usage!.map((u) => u.stage), ["plan", "writer", "writer", "copy_desk", "claim_check"]);
assert.ok(!/40,000|50,000/.test(r.rendered!.body + r.rendered!.subject_line));
assert.match(r.rendered!.body, /You can ride with it today/, "Copy Desk rewrite kept"); assert.deepEqual(r.guard.copy_desk?.kept_writer, ["subject_line"], "part failing the hard checks keeps the writer's version");
assert.ok(!/AURA CY/.test(r.rendered!.body), "unsupported line dropped by the claim check"); assert.equal(r.guard.claim_check?.flagged[0].action, "dropped"); assert.equal(r.guard.passed, false);
assert.match(r.writer!.body, /The rider app is live/, "writer draft kept as before");
copyReply = (b) => JSON.parse(b.messages[1].content.split("DRAFT TO EDIT (JSON):\n")[1]); claimReply = () => ({ items: [] });

// 2. never fixes it: after PITCH_MAX_TURNS calls the bad segment is dropped, the rest kept.
bodies.length = 0; script = () => call(mixed);
r = await runPitchWriter(input, meterDb, env, step);
assert.equal(bodies.length, 6, "plan, 3 writer calls, then Copy Desk and claim check on the salvaged draft"); assert.ok(r.ok); assert.equal(r.guard.passed, false); assert.equal(r.guard.dropped.length, 1);

// 3. nothing sourced: rejected.
bodies.length = 0; script = () => call(body([seg("Hi,", "connective"), seg("We are the best transit app in Europe.", "claim", [])]));
r = await runPitchWriter(input, meterDb, env, step);
assert.equal(r.ok, false); assert.equal(r.reason, "guard_rejected"); assert.equal(bodies.length, 4, "plan + 3 writer calls, no polish calls for a rejected draft");

// 4. the meter refuses: no model call, no draft.
bodies.length = 0; const closedDb: any = { rpc: async () => [{ ok: false, reason: "daily_cap" }] };
r = await runPitchWriter(input, closedDb, env, step);
assert.equal(bodies.length, 0); assert.equal(r.ok, false); assert.equal(r.reason, "llm_capped:daily_cap");

// ---------- API on a mocked Supabase ----------
const T: Record<string, any[]> = {
  briefs: [{ id: "b0000000-0000-4000-8000-000000000001", scan_id: "50000000-0000-4000-8000-000000000001", version: 6, content }],
  scans: [{ id: "50000000-0000-4000-8000-000000000001", subject_id: "5b000000-0000-4000-8000-000000000001", owner_user_id: "owner", country: "CY", timezone: "Asia/Nicosia" }],
  voice_lines: voice.map((v) => ({ ...v, subject_id: "5b000000-0000-4000-8000-000000000001" })), outreach: [], audit_log: [],
};
const match = (row: any, q: string) => q.split("&").every((kv) => {
  const [k, ...rest] = kv.split("="); const v = rest.join("=");
  if (["select", "order", "limit", "on_conflict"].includes(k)) return true;
  if (v === "is.null") return row[k] == null; if (v === "not.is.null") return row[k] != null;
  if (v.startsWith("eq.")) return String(row[k]) === v.slice(3);
  return true;
});
const hash = (o: any) => crypto.createHash("sha256").update(`${o.subject_line ?? ""}\n${o.body}\n${o.destination}\n${o.recipient_hash}`).digest("hex");
const trigger = (o: any, old?: any) => { o.body_hash = hash(o); if (old && old.body_hash !== o.body_hash) { o.approved_at = null; o.approved_by = null; o.approved_hash = null; if (o.state === "approved") o.state = "awaiting_approval"; }
  if (o.state === "queued" || o.state === "sent") throw new Error("test: nothing may queue or send"); };
const fakeDb: any = {
  select: async (t: string, q: string) => (T[t] ?? []).filter((r) => match(r, q)).map((r) => ({ ...r })),
  insert: async (t: string, row: any) => { const r = { id: crypto.randomUUID(), created_at: new Date().toISOString(), approved_at: null, approved_hash: null, approved_by: null, draft: {}, claims: [], guard: {}, ...row }; if (t === "outreach") trigger(r); (T[t] ??= []).push(r); return [{ ...r }]; },
  update: async (t: string, q: string, patch: any) => { const out: any[] = []; for (const r of T[t] ?? []) if (match(r, q)) { const old = { ...r }; Object.assign(r, patch); if (t === "outreach") trigger(r, old); out.push({ ...r }); } return out; },
  rpc: async () => [{ ok: true }],
};
let user: any = { id: "owner", email: "o@aloya.cy" }; const sent: any[] = [];
const app = pitchApi({ db: () => fakeDb, user: async () => user, send: async (e) => { sent.push(e); } });
const req = (path: string, method = "GET", b?: any, e = env) => app.request(path, { method, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }, e);

assert.equal((await req("/", "POST", { brief_id: T.briefs[0].id, place: { index: 1 } }, { ...env, PITCH_DESK_ENABLED: "false" })).status, 404, "off unless the flag is on");
user = null; assert.equal((await req("/", "POST", { brief_id: T.briefs[0].id, place: { index: 1 } })).status, 401);
user = { id: "stranger" }; assert.equal((await req("/", "POST", { brief_id: T.briefs[0].id, place: { index: 1 } })).status, 404, "not the owner");
user = { id: "owner" };
assert.equal((await req("/", "POST", { brief_id: T.briefs[0].id, place: { url: "https://elsewhere.example" } })).status, 422);
let res = await req("/", "POST", { brief_id: T.briefs[0].id, place: { index: 1 } });
assert.equal(res.status, 202); const created: any = await res.json();
assert.equal(created.status, "draft"); assert.equal(sent.length, 1); assert.equal(sent[0].data.outreach_id, created.id);
const row = T.outreach[0];
assert.equal(row.origin, "pitch_desk"); assert.equal(row.channel, "email"); assert.equal(row.place_type, "journalist_email"); assert.equal(row.state, "draft");
user = { id: "stranger" }; assert.equal((await req(`/${created.id}`)).status, 404, "owner only"); user = { id: "owner" };

// The Inngest step's work (writer already tested): save a draft -> awaiting_approval.
script = () => call(good);
const w = await runPitchWriter(input, meterDb, env, step);
assert.equal((await saveDraft(fakeDb, created.id, w)).state, "awaiting_approval");
let v: any = await (await req(`/${created.id}`)).json();
assert.equal(v.status, "awaiting_approval"); assert.equal(v.sends, false); assert.ok(v.claims.length >= 4); assert.equal(v.placeholders.length, 1);
assert.equal((await req(`/${created.id}/approve`, "POST", { body_hash: "stale" })).status, 409, "approval must match the exact version");
assert.equal((await req(`/${created.id}/approve`, "POST", { body_hash: v.body_hash })).status, 422, "open placeholders need an explicit OK");
res = await req(`/${created.id}/approve`, "POST", { body_hash: v.body_hash, accept_placeholders: true });
assert.equal(res.status, 200); v = await res.json();
assert.equal(v.status, "approved"); assert.ok(v.approved_at); assert.equal(row.approved_hash, row.body_hash); assert.equal(row.approved_by, "owner");
assert.equal(sent.length, 1, "approval sends nothing (no event, no mail)");
// Edits: guarantee language refused; a real edit clears the approval and returns to awaiting_approval.
assert.equal((await req(`/${created.id}/edit`, "POST", { parts: [{ key: "body", text: "We guarantee a story." }] })).status, 422);
res = await req(`/${created.id}/edit`, "POST", { parts: [{ key: "body", text: "Hello,\n\nOur rider app is live at app.aloya.cy \u2014 with 12 bus routes.\n\nBest, Samuel" }] });
assert.equal(res.status, 200); v = await res.json();
assert.equal(v.status, "awaiting_approval"); assert.equal(v.approved_at, null); assert.ok(!/\u2014/.test(v.body), "Copy Desk removes dashes from edits");
assert.deepEqual(v.guard.customer_claims[0].numbers, ["12"], "facts the customer adds are recorded as their own claims");
res = await req(`/${created.id}/reject`, "POST", { reason: "not now" });
assert.equal((await res.json()).status, "cancelled"); assert.equal(row.reject_reason, "not now");
assert.equal((await req(`/${created.id}/approve`, "POST", { body_hash: row.body_hash })).status, 409, "a rejected draft cannot be approved");
assert.ok(T.audit_log.some((a) => a.action === "pitch.approve"));

server.close();
console.log("pitch.test ok");

// ---------- names our notes on the place give (2026-11-27) ----------
{
  const pl: Place = { ...place, access: "Send Martin Zarian a short note.", fit_reason: "Tag it Mobility/Transport." };
  const sp = partsFor("journalist_email"); const gg = { pack, place: pl, subjectNames: ["Aloya CY", "Samuel Adu-Berekorang"], specs: sp };
  const hi = guardDraft(body([seg("Hi Martin,", "connective"), seg("The rider app is live at app.aloya.cy, free for everyone.", "claim", ["V2"]), seg("I’d be glad to show you.", "connective")]), gg);
  assert.ok(!hi.some((p) => /names/.test(p.reason)), "a greeting may name the contact our place notes give; I’d is not a name");
  const no = guardDraft(body([seg("Hi Martin,", "connective"), seg("The rider app is live at app.aloya.cy, and Martin uses it.", "claim", ["V2"])]), gg);
  assert.ok(no.some((p) => p.hard && /names not in the cited sources: Martin/.test(p.reason)), "a claim may not borrow names from our notes");
  const ds = partsFor("directory_listing"); const cat = guardDraft({ parts: [{ key: "category", segments: [seg("Mobility, Transport", "claim", ["V1"])] }] }, { ...gg, specs: ds });
  assert.ok(!cat.some((p) => p.part === "category" && /names/.test(p.reason)), "category may use the place's own wording from our notes");
}
console.log("pitch.test names ok");
{
  const { editorRead } = await import("../src/agents/firm/pitch-desk.ts");
  const o = [{ place: "Dir", type: "directory_listing" as const, subject_line: null, opening: "Free online forms for everyone" }];
  const r = { subject_line: null, parts: [{ key: "q1", text: "We build free online forms for everyone." }] };
  assert.deepEqual(editorRead(r, o, [], "program_application").same_opening, [], "application answers are not held to opening variety");
  assert.deepEqual(editorRead(r, o, [], "saas_showcase").same_opening, ["Dir"]);
}
console.log("pitch.test editor ok");
