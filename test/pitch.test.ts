/**
 * Pitch Desk: place types, the source pack, the fact guard, salvage, the AgentKit writer loop against a mocked StaRouter
 * (an OpenAI-compatible server on 127.0.0.1), and the owner-only API on a mocked Supabase (in-memory PostgREST subset that
 * also mimics the outreach trigger: body_hash recomputed, approval cleared on any content change). Nothing is ever sent.
 */
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import { guardDraft, partsFor, placeFromBrief, placeType, render, salvage, sourcePack, type DraftIn, type Place } from "../src/agents/firm/pitch-desk.ts";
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
const body = (segs: any[]): DraftIn => ({ parts: [{ key: "subject_line", segments: [seg("Every bus and bike in Cyprus in one app", "claim", ["V1"])] }, { key: "body", segments: segs }] });
const good = body([seg("Hello Cyprus Mail,", "connective"), seg("\\n", "connective"),
  seg("The rider app is live at app.aloya.cy, free for everyone.", "claim", ["V2"]), seg("Every bus, bike and scooter in Cyprus, in one app.", "claim", ["V1"]),
  seg("Samuel Adu-Berekorang leads Aloya CY from Nicosia, where the app is designed and built.", "claim", ["E1"]), seg("The project began in 2025 as AURA CY.", "claim", ["E2"]),
  seg("[one measured result: riders per month]", "placeholder"), seg("\\n", "connective"), seg("Would a short call help?", "connective"), seg("Best, Samuel Adu-Berekorang", "connective")]);
const hard = (d: DraftIn) => guardDraft(d, g).filter((p) => p.hard);
assert.deepEqual(hard(good), [], JSON.stringify(hard(good)));
const one = (s: any) => hard(body([s])).map((p) => p.reason).join(" | ");
assert.match(one(seg("The rider app is live and free for everyone.")), /claim without a source/);
assert.match(one(seg("The rider app has 10,000 riders and is free for everyone.", "claim", ["V2"])), /numbers not in the cited sources.*10000/);
assert.match(one(seg("The rider app is live at app.aloya.cy, free for everyone.", "claim", ["E9"])), /do not exist: E9/);
assert.match(one(seg("Samuel Adu-Berekorang leads Aloya CY with Uber from Nicosia.", "claim", ["E1"])), /names not in the cited sources: Uber/);
assert.match(one(seg("Aloya CY partners with every taxi union and the transport ministry for nationwide ticketing.", "claim", ["V1"])), /says things its sources do not/);
assert.match(one(seg("Coverage is guaranteed for your readers.", "connective")), /guarantee/);
assert.match(one(seg("The rider app is live at app.aloya.cy, free for everyone, and will be featured.", "claim", ["V2"])), /guarantee/);
assert.match(one(seg("We help 500 riders.", "connective")), /connective line may not carry numbers/);
assert.match(one(seg("We solve this for riders across Cyprus.", "connective")), /states something about the customer/);
assert.match(one(seg("He leads Aloya CY from Nicosia.", "claim", ["E1"])), /gendered pronoun/);
assert.match(one(seg("the riders' numbers", "placeholder")), /placeholder must be one \[bracketed note\]/);
assert.ok(guardDraft({ parts: [] }, g).some((p) => p.hard && /missing part/.test(p.reason)));
assert.ok(guardDraft(body([...good.parts[1].segments, seg("Riders love it \u2014 truly.", "claim", ["V1"])]), g).some((p) => /dash/.test(p.reason)), "dash flagged");
assert.match(one(seg("Samuel Adu-Berekorang founded Aloya CY, a StaUniverse product in Nicosia.", "claim", ["E4"])), /names not in the cited sources: Samuel|says things its sources do not/, "a fact only in our summary is rejected");
// A self_supplied file fact may be cited (it is the customer's own claim).
assert.deepEqual(one(seg("We run 3 pilots with bus operators.", "claim", ["E3"])), "");

// ---------- salvage + render ----------
const mixed = body([...good.parts[1].segments, seg("Aloya CY has 40,000 monthly riders.", "claim", ["V2"])]);
const sv = salvage(mixed, guardDraft(mixed, g), specs)!;
assert.equal(sv.dropped.length, 1); assert.match(sv.dropped[0].reason, /40000/);
const out = render(sv.draft, specs, pack);
assert.ok(!/40,000/.test(out.body)); assert.match(out.body, /^Hello Cyprus Mail,\n\nThe rider app/);
assert.equal(out.subject_line, "Every bus and bike in Cyprus in one app");
assert.equal(out.placeholders.length, 1);
assert.ok(out.claims.every((c) => c.sources.length && c.sources.every((s) => s.quote)), "every claim shows its sources with a quote");
assert.equal(salvage(body([seg("Hi,", "connective"), seg("No source here at all.", "claim", [])]), guardDraft(body([seg("Hi,", "connective"), seg("No source here at all.", "claim", [])]), g), specs), null, "nothing sourced left -> rejected");

// ---------- writer loop on AgentKit against a mocked StaRouter ----------
const bodies: any[] = []; let script: (b: any, n: number) => any = () => ({});
const server = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { const parsed = JSON.parse(b); bodies.push(parsed);
  const msg = script(parsed, bodies.length);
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

// 1. invented metric first, fixed on the second call.
script = (_b, n) => n === 1 ? call(mixed) : call(good);
let r = await runPitchWriter(input, meterDb, env, step);
assert.equal(bodies.length, 3, "three model calls: hard problems, then style notes once, then accepted with style warnings");
assert.deepEqual(bodies[0].tool_choice, { type: "function", function: { name: "submit_draft" } }, "submit_draft forced");
assert.match(JSON.stringify(bodies[1].messages), /numbers not in the cited sources/, "guard problems go back to the model");
assert.match(bodies[0].messages[0].content, /V1 \[approved voice line/); assert.match(bodies[0].messages[0].content, /Never call a person/);
assert.ok(r.ok); assert.equal(r.guard.passed, true); assert.equal(r.llm_calls, 3); assert.equal(gates, 3, "every inference passes llm_gate"); assert.ok(r.guard.warnings.length, "style warnings kept");
assert.ok(!/40,000/.test(r.rendered!.body));

// 2. never fixes it: after PITCH_MAX_TURNS calls the bad segment is dropped, the rest kept.
bodies.length = 0; script = () => call(mixed);
r = await runPitchWriter(input, meterDb, env, step);
assert.equal(bodies.length, 3); assert.ok(r.ok); assert.equal(r.guard.passed, false); assert.equal(r.guard.dropped.length, 1);

// 3. nothing sourced: rejected.
bodies.length = 0; script = () => call(body([seg("Hi,", "connective"), seg("We are the best transit app in Europe.", "claim", [])]));
r = await runPitchWriter(input, meterDb, env, step);
assert.equal(r.ok, false); assert.equal(r.reason, "guard_rejected");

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
