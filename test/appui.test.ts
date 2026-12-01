/** App screens (/app/brief, /app/review): owner-only access, the Review view model, and approve marking only (nothing sends). */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { makeAppUi } from "../src/routes/appui.ts";
import { pitchApi } from "../src/routes/pitches.ts";
import { reviewData } from "../src/lib/review-view.ts";

const env: any = { APP_APPROVALS_ENABLED: "true", PITCH_DESK_ENABLED: "true" };
const seg = (text: string, kind: string, sources: string[] = []) => ({ text, kind, sources });
const draft = (id: string, scan: string, type: string, state = "awaiting_approval") => ({
  id, scan_id: scan, subject_id: "subj-1", origin: "pitch_desk", state, place_type: type, destination: "https://x.example", recipient_hash: "r", subject_line: null,
  place: { name: type === "program_application" ? "IDEA Innovation Center - 12th Cycle" : "Cyprus Tech Ecosystem Map (TechIsland & Dealroom)", url: "https://www.thetechisland.org/map", fit_reason: "Fits \u2014 well." },
  draft: { parts: [{ key: "body", label: "Body", text: "Aloya CY is live. [the founder's reason]", segments: [seg("Aloya CY is live.", "claim", ["E1"]), seg("[the founder's reason]", "placeholder")] }], placeholders: ["[the founder's reason]"] },
  claims: [{ text: "Aloya CY is live.", part: "body", sources: [{ ref: "E1", url: "https://aloya.cy/about", label: "About.", quote: "### Aloya **is live** now." }] }],
  guard: { questions: [{ need: "the founder's reason", question: "Why did you build it?" }] }, body: "Aloya CY is live. [the founder's reason]", body_hash: "", approved_hash: null, approved_at: null, created_at: new Date().toISOString(),
});
const T: Record<string, any[]> = {
  scans: [{ id: "s-own", owner_user_id: "owner", subject_id: "subj-1", timezone: "Asia/Nicosia", created_at: "2026-11-25T10:00:00Z" }, { id: "s-other", owner_user_id: "other", subject_id: "subj-2", timezone: null, created_at: "2026-11-25T10:00:00Z" }],
  briefs: [{ scan_id: "s-own", version: 1, created_at: "2026-11-25T13:00:00Z" }, { scan_id: "s-own", version: 2, created_at: "2026-11-26T21:21:00Z" }],
  subjects: [{ id: "subj-1", display_name: "Aloya CY", primary_url: "https://aloya.cy" }],
  outreach: [draft("33333333-3333-4333-8333-333333333333", "s-own", "program_application"), draft("44444444-4444-4444-8444-444444444444", "s-own", "directory_listing"), draft("55555555-5555-4555-8555-555555555555", "s-other", "directory_listing")],
  audit_log: [],
};
const val = (v: string) => v.replace(/^"|"$/g, "");
function match(r: any, q: string) {
  for (const part of q.split("&")) { const [k, rest] = part.split("="); if (["select", "order", "limit"].includes(k) || rest == null) continue;
    const [op, ...vv] = rest.split("."); const v = vv.join(".");
    if (op === "eq" && String(r[k]) !== val(v)) return false;
    if (op === "in" && !v.replace(/^\(|\)$/g, "").split(",").includes(String(r[k]))) return false;
    if (op === "is" && v === "null" && r[k] != null) return false; }
  return true;
}
const hash = (o: any) => crypto.createHash("sha256").update(`${o.subject_line ?? ""}\n${o.body}\n${o.destination}\n${o.recipient_hash}`).digest("hex");
const trigger = (o: any, old?: any) => { o.body_hash = hash(o); if (old && old.body_hash !== o.body_hash) { o.approved_at = null; o.approved_hash = null; if (o.state === "approved") o.state = "awaiting_approval"; }
  if (o.state === "queued" || o.state === "sent") throw new Error("test: nothing may queue or send"); };
T.outreach.forEach((o) => trigger(o));
const db: any = {
  select: async (t: string, q: string) => (T[t] ?? []).filter((r) => match(r, q)).map((r) => ({ ...r })),
  insert: async (t: string, row: any) => { if (t === "approvals") row.state ??= "pending"; (T[t] ??= []).push(row); return [row]; }, // approvals.state defaults to pending in the DB
  update: async (t: string, q: string, p: any) => { const out: any[] = []; for (const r of T[t] ?? []) if (match(r, q)) { const old = { ...r }; Object.assign(r, p); if (t === "outreach") trigger(r, old); out.push({ ...r }); } return out; },
};
let user: any = null; const sent: any[] = [];
const ui = makeAppUi({ db: () => db, user: async () => user });
const api = pitchApi({ db: () => db, user: async () => user, send: async (e) => { sent.push(e); } });
const get = (p: string, e = env) => ui.request(p, {}, e);
const post = (p: string, b: any) => api.request(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }, env);
const dataOf = (h: string) => JSON.parse(h.match(/<script>var D=(.*?);<\/script>/s)![1]);

// off unless both flags are on
user = { id: "owner" }; assert.equal((await get("/review", { ...env, APP_APPROVALS_ENABLED: "false" })).status, 404);
// signed out: sign in first
user = null;
for (const p of ["/brief", "/brief/00000000-0000-4000-8000-000000000000", "/review"]) { const r = await get(p); assert.equal(r.status, 302, p); assert.equal(r.headers.get("location"), "/account"); }
// the owner's brief; someone else's brief is 404
const OWN = "s-own"; T.scans[0].id = "11111111-1111-4111-8111-111111111111"; T.briefs.forEach((b) => (b.scan_id = T.scans[0].id)); T.outreach.filter((o) => o.scan_id === OWN).forEach((o) => (o.scan_id = T.scans[0].id));
T.scans[1].id = "22222222-2222-4222-8222-222222222222"; T.outreach.filter((o) => o.scan_id === "s-other").forEach((o) => (o.scan_id = T.scans[1].id));
user = { id: "owner" };
let r = await get("/brief"); assert.equal(r.status, 302); assert.equal(r.headers.get("location"), `/app/brief/${T.scans[0].id}`);
r = await get(`/brief/${T.scans[0].id}`); assert.equal(r.status, 200); let h = await r.text();
assert.ok(h.includes('{"v":1,"when":"25 Nov, 15:00","at":') && h.includes('{"v":2,"when":"26 Nov, 23:21","at":'), "versions in the owner's time zone (server fallback)");
assert.ok(h.includes("Intl.DateTimeFormat") && h.includes("(window.__HIST||[])"), "versions re-rendered in the viewer's local time");
assert.ok(!h.includes('class="steps"') && !h.includes("COVER + DOSSIER + PLACES_S + BUY"), "no step bar, no subscribe block");
assert.equal((await get(`/brief/${T.scans[1].id}`)).status, 404, "not the owner");
user = { id: "other" }; assert.equal((await get(`/brief/${T.scans[0].id}`)).status, 404, "not the owner");
// Review: only the owner's drafts, route order, sources and gaps
user = { id: "owner" };
let D = dataOf(await (await get("/review")).text());
assert.equal(D.subject.name, "Aloya CY"); assert.equal(D.subject.site, "aloya.cy");
assert.deepEqual(D.items.map((i: any) => i.id), ["44444444-4444-4444-8444-444444444444", "33333333-3333-4333-8333-333333333333"], "own drafts only, listings first");
const it = D.items[1]; assert.equal(it.place, "IDEA Innovation Center"); assert.equal(it.cta, "Approve application"); assert.equal(it.gaps, 1);
assert.equal(it.sources[0].quote, "Aloya is live now."); assert.equal(it.why, "Fits, well."); assert.equal(it.hash, T.outreach[0].body_hash);
user = { id: "nobody" }; D = dataOf(await (await get("/review")).text()); assert.equal(D.items.length, 0, "empty state for a user with nothing waiting");
// approve marks approved only: a non-owner cannot; the owner fills the gap (edit) then approves the exact hash; nothing is sent
user = { id: "other" }; assert.equal((await post("/44444444-4444-4444-8444-444444444444/approve", { body_hash: T.outreach[1].body_hash })).status, 404, "non-owner cannot approve");
user = null; assert.equal((await post("/44444444-4444-4444-8444-444444444444/approve", { body_hash: T.outreach[1].body_hash })).status, 401, "signed out cannot approve");
user = { id: "owner" };
const edr = await post("/33333333-3333-4333-8333-333333333333/edit", { parts: [{ key: "body", text: "Aloya CY is live. I built it because buses were hard to follow." }] }); const ed: any = await edr.json(); if (edr.status !== 200) console.log(edr.status, ed);
assert.equal(ed.status, "awaiting_approval"); assert.equal(ed.placeholders.length, 0);
const ap: any = await (await post("/33333333-3333-4333-8333-333333333333/approve", { body_hash: ed.body_hash })).json();
assert.equal(ap.status, "approved"); assert.equal(T.outreach[0].state, "approved"); assert.equal(T.outreach[0].approved_hash, T.outreach[0].body_hash); assert.equal(ap.sends, false);
// Phase 2: the edit asks for a new approval card (an internal Inngest event); nothing outbound is queued or sent.
assert.deepEqual(sent.map((e: any) => e.name).filter((n: string) => n !== "prmonster/approval.requested"), [], "approve sends nothing");
assert.ok(T.approvals?.some((a: any) => a.ref_id === "33333333-3333-4333-8333-333333333333" && a.state === "approved"), "approving on the Review screen closes the card");
D = dataOf(await (await get("/review")).text());
assert.equal(D.items.find((i: any) => i.id === "33333333-3333-4333-8333-333333333333").st, "approved", "approved drafts land in the Approved folder");
assert.equal(T.outreach[2].state, "awaiting_approval", "other owners' drafts untouched");
// pure view: drafts in other states are not shown
assert.equal(reviewData([{ ...T.outreach[2], state: "cancelled" }], { name: "", site: "" }).items.length, 0);
console.log("appui.test ok");
