/**
 * /api/v3: the "first 3 minutes" flow (docs/28, docs/29). One read endpoint that the /v3 page polls.
 * Everything here is derived from rows the pipeline already wrote; nothing is generated or invented.
 *  - feed: one line per real completed step (pipeline events + evidence rows as each desk persists them).
 *  - teaser: the first named opening found; its name is only sent once the brief is ready.
 *  - brief: shaped for the reader's tier on the server (anon: header only; free: angles, 2 destinations in full,
 *    the rest named but locked, gaps, first move, pitch preview).
 */
import { Hono } from "hono";
import type { Env } from "../env";
import { authorizeScan, accessFor, type Authorized } from "./api";
import { briefView } from "./brief10";
import { setRuntimeEnv } from "../inngest/client";
import { scanEta } from "../lib/eta";
import { hashMatches, maskEmail, resendReadyEmail, sendAgain, sendReadyEmail } from "../lib/notify";
import { currentUser, validEmail } from "../lib/auth";
import { Db, audit } from "../lib/db";
import { sha256Hex } from "../lib/crypto";

export const v3 = new Hono<{ Bindings: Env }>();
// Bindings for code shared with the Inngest functions (the Place Bank match reads its flags from them).
v3.use("*", async (c, next) => { setRuntimeEnv(c.env); await next(); });
const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const DONE = new Set(["succeeded", "partial", "failed", "cancelled", "expired"]);
type Any = Record<string, any>;

const host = (u?: string | null) => { try { return u ? new URL(u).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
const clip = (s: unknown, n: number) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; };
/** Strategy text is model-written from evidence ids; ids are for our checks, never for the reader. */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const tidy = (t: unknown) => String(t ?? "")
  .replace(new RegExp(`\\s*[\\(\\[](?:\\s*(?:evidence\\s*)?(?:ids?:?\\s*)?${UUID}\\s*[,;]?(?:\\s*and)?)+\\s*[\\)\\]]`, "gi"), "")
  .replace(new RegExp(`,?\\s*(?:as\\s+)?(?:evidenced|shown|supported|cited|seen)\\s+(?:by|in)\\s+(?:evidence\\s+)?${UUID}(?:\\s*(?:,|and)\\s*${UUID})*`, "gi"), "")
  .replace(new RegExp(`\\s*${UUID}`, "gi"), "")
  .replace(/\s+([.,;:])/g, "$1").replace(/\s{2,}/g, " ").trim();
const SITE: Record<string, string> = { "linkedin.com": "LinkedIn", "x.com": "X", "twitter.com": "X", "github.com": "GitHub", "instagram.com": "Instagram", "youtube.com": "YouTube", "medium.com": "Medium", "facebook.com": "Facebook", "substack.com": "Substack", "tiktok.com": "TikTok" };
const site = (d: string) => SITE[d] ?? d;
const EARNED = new Set(["earned_reported", "earned_contributed", "syndicated", "partner", "paid"]);
const OWNED = new Set(["owned", "profile", "directory"]);

interface EvRow { id: string; kind: string; claim: string; supporting_passage: string | null; entity_match: string; created_at: string; published_at: string | null;
  desk_jobs: { desk_id: string } | null; sources: { url: string; domain: string | null; title: string | null; origin_class: string | null } | null }
interface FeedItem { id: string; at: string; text: string; url: string | null; domain: string | null }

/** Turns persisted rows into colleague-style lines. Caps keep the feed readable; order follows the real completion time. */
function buildFeed(scan: Any, events: Any[], ev: EvRow[], opps: Any[], teaserUrl: string | null): FeedItem[] {
  const out: FeedItem[] = [];
  const first = events.find((e) => e.stage === "pipeline" || e.stage === "identity");
  if (first) out.push({ id: "e-start", at: first.created_at, text: `Started reading everything public about ${clip(scan.input_raw, 60)}.`, url: null, domain: null });
  const caps: Record<string, number> = { identity: 2, coverage_earned: 4, coverage_owned: 2, work_evidence: 3, comparable: 2, opportunity: 2 };
  const used: Record<string, number> = {}; const seenUrl = new Set<string>(); const seenText = new Set<string>();
  const take = (k: string) => { used[k] = (used[k] ?? 0) + 1; return used[k] <= (caps[k] ?? 0); };
  for (const e of ev) {
    const desk = e.desk_jobs?.desk_id ?? ""; const url = e.sources?.url ?? null; const d = host(url); const oc = e.sources?.origin_class ?? "unknown";
    if (!url || seenUrl.has(url)) continue;
    const isFact = (e.kind === "fact" || e.kind === "quote") && e.entity_match === "matched" && !!e.supporting_passage;
    let text = "";
    if (desk === "identity" && isFact && take("identity")) text = `Confirmed it's you. On ${site(d)}, in your words: “${clip(e.supporting_passage, 150)}”`;
    else if (desk === "coverage" && isFact && EARNED.has(oc) && take("coverage_earned")) text = `${site(d)} mentions you: ${clip(e.claim, 160)}`;
    else if (desk === "coverage" && isFact && OWNED.has(oc) && take("coverage_owned")) text = `Read your ${site(d)}: ${clip(e.claim, 150)} Good proof you're active.`;
    else if (desk === "work_evidence" && isFact && take("work_evidence")) text = `Proof of your work: ${clip(e.claim, 160)}`;
    else if (desk === "comparable" && e.sources?.title && take("comparable")) text = `Noting how ${site(d)} covers people like you: “${clip(e.sources.title, 110)}”`;
    if (!text || seenText.has(text)) continue;
    seenUrl.add(url); seenText.add(text);
    out.push({ id: `v-${e.id}`, at: e.created_at, text, url, domain: d });
  }
  for (const o of opps) {
    if (!o.url || o.url === teaserUrl || !take("opportunity")) continue;
    out.push({ id: `o-${o.id}`, at: o.created_at, text: `Found an opening: ${clip(o.name, 120)}. Checking whether it fits you.`, url: o.url, domain: host(o.url) });
  }
  const say: Record<string, string> = {
    quality: "Checking every source and dropping duplicates and same-name strangers.",
    strategy: "Matching your work to places that feature people like you. This is the slow, careful part.",
  };
  for (const e of events) {
    if (e.kind === "progress" && say[e.stage]) out.push({ id: `e-${e.seq}`, at: e.created_at, text: say[e.stage], url: null, domain: null });
    if (e.kind === "result") out.push({ id: `e-${e.seq}`, at: e.created_at, text: "Your press brief is ready.", url: null, domain: null });
    if (e.kind === "state" && e.stage === "pipeline" && /^Thanks\. Continuing/.test(e.message)) out.push({ id: `e-${e.seq}`, at: e.created_at, text: "Thanks. Researching only the person you picked.", url: null, domain: null });
  }
  const seen = new Set<string>();
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .map((x) => ({ ...x, id: x.id.startsWith("e-") ? x.id : "f-" + hash(x.text + "|" + (x.url ?? "")) }))
    .filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true)));
}
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

function stageOf(state: string, events: Any[]): string {
  if (state === "awaiting_information") return "waiting";
  if (state === "succeeded" || state === "partial") return "done";
  if (DONE.has(state) || state === "paused") return "stopped";
  const st = new Set(events.map((e) => e.stage));
  if (st.has("strategy")) return "matching";
  if (st.has("quality")) return "shaping";
  return "researching";
}

const TYPE: Record<string, string> = { podcast_editorial: "Publication or podcast", expert_request: "Expert quote request", contribution_publishing: "Guest article",
  paid_release: "Paid press release", local_directory: "Directory listing", research_deposit: "Research archive", showcase_speaking_award: "Award, showcase or talk", creator_review_call: "Creator or review call" };

/** The brief as /v3 shows it. Only rows already in the brief; tier decided here, never on the client. */
function shapeBrief(c: Any, access: "anon" | "free" | "paid", input: string) {
  const s: Any = c.sections ?? {}; const g: Any = c.strategy ?? {};
  const all: Any[] = [...(s.identity ?? []), ...(s.coverage ?? []), ...(s.presence ?? []), ...(s.work ?? [])];
  const byId = new Map<string, Any>(all.map((e) => [e.evidence_id, e]));
  // Headline: the subject's own sentence about what they do, from their own page.
  const subject = String(c.subject ?? input);
  const tok = subject.toLowerCase().split(/[\s.]+/)[0] ?? "";
  const score = (e: Any) => { const p = String(e.passage ?? "").trim(), l = p.toLowerCase();
    if (e.origin !== "owned" || p.length < 25 || p.length > 160) return -1;
    return (tok && l.includes(tok) ? 3 : 0) + (tok && l.startsWith(tok) ? 2 : 0) - (/^(it|this|that|these|they|we|our|pick|click|see|read)\b/i.test(p) ? 4 : 0) - (/\b(that|this) (ritual|one|app)\b/i.test(p) ? 2 : 0) + (p.length < 110 ? 1 : 0); };
  const own = [...(s.identity ?? []), ...(s.work ?? [])].map((e) => ({ e, k: score(e) })).filter((x) => x.k >= 0).sort((a, b) => b.k - a.k)[0]?.e ?? (s.identity ?? [])[0];
  const sentence = own?.passage ? clip(own.passage, 170).replace(/\s*[.!]?$/, ".") : null;
  const headline = { subject, sentence, url: own?.url ?? null, domain: host(own?.url) };
  // Readiness: five things an editor checks, each counted from sourced rows.
  const yearAgo = Date.now() - 365 * 864e5;
  const checks = [
    { ok: (s.identities?.confirmed ?? []).some((i: Any) => i.kind === "domain") || all.some((e) => e.origin === "owned"), fix: "No website of your own found. One simple page gives editors something to link to." },
    { ok: (s.presence ?? []).length > 0, fix: "No public profile found. Add your LinkedIn or a bio page and we'll use it." },
    { ok: (s.work ?? []).length > 0, fix: "No public proof of your work yet. One case study or project page fixes that." },
    { ok: (s.coverage ?? []).some((e: Any) => EARNED.has(e.origin)), fix: "Nobody has written about you yet. That's exactly what your first pitch is for." },
    { ok: all.some((e) => e.published_at && Date.parse(e.published_at) > yearAgo), fix: "Nothing dated in the last year. One short update gives a journalist a reason to write now." },
  ];
  const have = checks.filter((x) => x.ok).length;
  const readiness = have === 5 ? "All 5 things journalists look for are already public. You're ready to be pitched."
    : have >= 3 ? `You're closer than you think: ${have} of 5 things journalists look for are already public.`
    : `${have} of 5 things journalists look for are public so far. Your team can fix the rest.`;
  // firm: a schema v3 agent-firm brief, which /brief/:id renders (v10 design); older briefs stay on this screen.
  const base = { subject, headline, readiness, strategy_state: g.state ?? null, firm: c.schema_version === 3 && !!c.firm };
  if (access === "anon") return { ...base, locked: true };
  // One link per site, so a row never repeats the same domain; each still points at the exact page.
  const sourcesOf = (ids: string[] = []) => [...new Map(ids.map((i) => byId.get(i)).filter((e): e is Any => !!e?.url).reverse().map((e) => [host(e.url), { url: e.url, domain: host(e.url) }])).values()].reverse().slice(0, 3);
  const angles = (g.directions ?? []).slice(0, 3).map((d: Any) => ({ headline: tidy(d.headline), why: tidy(d.why), sources: sourcesOf(d.evidence_ids) }));
  const dests = (g.destinations ?? []).slice(0, 5).map((d: Any, i: number) => {
    const type = TYPE[d.channel_type] ?? "Destination";
    if (i >= 2 && access !== "paid") return { locked: true, name: d.name, type };
    return { name: d.name, type, url: d.url ?? null, why: tidy(d.fit_reason), needs: tidy(d.missing_proof), fit: (d.evidence_ids ?? []).length >= 2 ? "Good fit" : "Stretch", sources: sourcesOf(d.evidence_ids) };
  });
  const gaps = checks.filter((x) => !x.ok).slice(0, 3).map((x) => x.fix);
  const p: Any | undefined = c.pitch && c.pitch.destination_index === 0 ? c.pitch : undefined;
  const pitch = p ? { destination: p.destination, subject: tidy(p.subject), preview: clip(String(p.body).split(/\n\s*\n/).slice(0, 2).map(tidy).join(" "), 260), cites: [...new Map((p.cites ?? []).filter((x: Any) => x.url).map((x: Any) => [host(x.url), { url: x.url, domain: host(x.url) }])).values()].slice(0, 3) } : null;
  return { ...base, locked: false, angles, destinations: dests, gaps, next_move: g.next_move ? { action: tidy(g.next_move.action), why: tidy(g.next_move.why) } : null, pitch, can_pitch: !!(g.destinations ?? []).length };
}

v3.get("/scans/:id", async (c) => {
  const a = (await authorizeScan(c, c.req.param("id"))) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = a.scan.id;
  const [events, ev, opps, briefs, v, files] = await Promise.all([
    a.db.select<Any>("scan_events", `scan_id=eq.${id}&select=seq,kind,stage,message,data,created_at&order=seq.asc&limit=300`),
    a.db.select<EvRow>("evidence_items", `scan_id=eq.${id}&select=id,kind,claim,supporting_passage,entity_match,created_at,published_at,desk_jobs(desk_id),sources(url,domain,title,origin_class)&order=created_at.asc&limit=400`),
    a.db.select<Any>("opportunities", `scan_id=eq.${id}&select=id,name,url,created_at&order=created_at.asc&limit=20`),
    a.db.select<Any>("briefs", `scan_id=eq.${id}&select=content,created_at&order=version.desc&limit=1`), // also while a rescore runs, so a firm brief stays reachable
    accessFor(c, a),
    a.db.select<Any>("scan_files", `scan_id=eq.${id}&question_id=is.null&select=name,state,family&order=created_at.asc&limit=5`).catch(() => [] as Any[]),
  ]);
  // Pinned status (2026-11-27): a measured estimate from recent scans and whether an email is waiting for this brief.
  const [eta, nrow] = await Promise.all([scanEta(a.db), a.db.select<Any>("scans", `id=eq.${id}&select=notify_email,notify_sent_at`).catch(() => [] as Any[])]);
  const st = a.scan.state;
  const stage = stageOf(st, events);
  const candEv = st === "awaiting_information" ? [...events].reverse().find((e) => e.stage === "identity_candidates") : null;
  const isPhoto = candEv?.data?.stop === "photo" || candEv?.data?.origin === "picture_desk";
  const candidates = ((candEv?.data?.candidates ?? []) as Any[]).slice(0, 5).map((x) => ({ name: clip(x.name, 90),
    // A photo card's own credit line ("Photo: <their name> on linkedin") only repeats the card: keep it for licensed credits only.
    what: isPhoto && String(x.what ?? "").toLowerCase().includes(String(x.name ?? "").toLowerCase()) ? "" : clip(x.what, 140), url: x.url, domain: host(x.url), source: clip(x.source, 40),
    sources: (Array.isArray(x.sources) && x.sources.length ? x.sources : [x.source ?? host(x.url)]).filter(Boolean).slice(0, 6).map((h: unknown) => clip(h, 40)), members: Number(x.members) || 1,
    image: typeof x.image === "string" && /^https:\/\//.test(x.image) ? x.image : null,
    ...(candEv?.data?.stop === "promote" ? { evidence: clip(x.evidence, 200), kind: clip(x.kind, 30) } : {}) }));
  const heroUpload = candEv?.data?.hero_upload ? true : false;
  // Which stop this is: identity (pick every match that is you) or photo (pick every photo of you). seq lets the client never re-show an answered stop.
  // promote: "What should we promote?" after a file scan (options from the Document Desk, multi-select plus "Something else").
  const stop = candEv ? { id: candEv.seq, kind: candEv.data?.stop === "promote" ? "promote" : isPhoto ? "photo" : "identity", multi: true, ...(candEv.data?.stop === "promote" ? { other: true, file_type: candEv.data?.file_type ?? null } : {}) } : null;
  const t = opps.find((o) => o.url && o.name);
  const done = stage === "done";
  const teaser = t ? (done ? { name: t.name, url: t.url, domain: host(t.url) } : { len: Math.min(60, String(t.name).length) }) : null;
  const brief = briefs[0]?.content ? shapeBrief(briefs[0].content, v.access, a.scan.input_raw) : null;
  const started = events[0]?.created_at ?? a.scan.created_at;
  return c.json({
    scan: { id, state: st, input: a.scan.input_raw, created_at: a.scan.created_at, started_at: started, completed_at: a.scan.completed_at, reason: DONE.has(st) && !done ? a.scan.state_reason : null },
    stage, candidates, stop, hero_upload: heroUpload, teaser, viewer: { signed_in: v.signedIn, claimed: v.claimed },
    files: files.map((f: Any) => ({ name: clip(f.name, 120), state: f.state, kind: f.family })),
    feed: buildFeed(a.scan, events, ev, opps, t?.url ?? null),
    found: ev.filter((e) => (e.kind === "fact" || e.kind === "quote") && e.entity_match === "matched").length,
    brief, eta, now: new Date().toISOString(),
    notify: nrow[0]?.notify_email ? { email: maskEmail(nrow[0].notify_email), sent: !!nrow[0].notify_sent_at } : null,
  }, 200, PRIVATE);
});

/** Brief v10 (step 4 for firm briefs): the full view model for /brief/:id. Signed-in owners only; anon gets 403 locked. */
v3.get("/scans/:id/brief", async (c) => {
  const a = (await authorizeScan(c, c.req.param("id"))) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const v = await accessFor(c, a);
  if (v.access === "anon") return c.json({ error: "locked", viewer: { signed_in: v.signedIn, claimed: v.claimed } }, 403, PRIVATE);
  return c.json(await briefView(a.db, a.scan, v.access), 200, PRIVATE);
});

/** "Email me when it's ready": stores one address on the scan (capability token or owner). If the brief is already done, sends now. */
v3.post("/scans/:id/notify", async (c) => {
  const a = (await authorizeScan(c, c.req.param("id"))) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `notify:${ip}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const { email } = await c.req.json<{ email?: string }>().catch(() => ({ email: undefined }));
  if (!validEmail(email)) return c.json({ error: "email_invalid" }, 400, PRIVATE);
  const e = email.trim().toLowerCase();
  // One email per scan: a second request before sending replaces the address; after sending it is refused.
  const r = await a.db.update<Any>("scans", `id=eq.${a.scan.id}&notify_sent_at=is.null`, { notify_email: e, notify_requested_at: new Date().toISOString() });
  if (!r.length) return c.json({ error: "already_sent" }, 409, PRIVATE);
  const st = a.scan.state; let sent = false;
  if (st === "succeeded" || st === "partial") sent = (await sendReadyEmail(c.env, a.db, a.scan.id, new URL(c.req.url).origin)).sent;
  return c.json({ ok: true, email: maskEmail(e), sent }, 200, PRIVATE);
});
/** "Send it again" from the sealed brief: a fresh link to the address already on this scan. Never takes or returns an address. */
v3.post("/scans/:id/notify/again", async (c) => {
  const a = (await authorizeScan(c, c.req.param("id"))) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `notify-again:${a.scan.id}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const r = await sendAgain(c.env, a.db, a.scan.id, new URL(c.req.url).origin);
  if (r.sent) return c.json({ ok: true }, 200, PRIVATE);
  const code = r.reason === "rate_limited" ? 429 : r.reason === "not_requested" ? 404 : r.reason === "not_ready" || r.reason === "already_sent" ? 409 : 502;
  return c.json({ error: r.reason }, code, PRIVATE);
});
/** An expired link from the ready email: the nonce in its redirect proves it came from that email, so a fresh one goes to the same address. */
v3.post("/scans/:id/notify/resend", async (c) => {
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `notify-resend:${id}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const { n } = await c.req.json<{ n?: string }>().catch(() => ({ n: undefined }));
  if (!n || !/^[0-9a-f]{64}$/.test(n)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const r = await resendReadyEmail(c.env, new Db(c.env), id, n, new URL(c.req.url).origin);
  return r.sent ? c.json({ ok: true }, 200, PRIVATE) : c.json({ error: r.reason }, r.reason === "not_found" ? 404 : 502, PRIVATE);
});
/** After the magic link from the ready email: the signed-in user whose email asked for it, holding the nonce, owns the scan. */
v3.post("/scans/:id/notify/claim", async (c) => {
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const u = await currentUser(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const { n } = await c.req.json<{ n?: string }>().catch(() => ({ n: undefined }));
  if (!n || !/^[0-9a-f]{64}$/.test(n)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const db = new Db(c.env);
  const [s] = await db.select<Any>("scans", `id=eq.${id}&select=id,owner_user_id,notify_email,notify_claim_hash`);
  if (!s || !hashMatches(s.notify_claim_hash, await sha256Hex(n)) || String(s.notify_email ?? "").toLowerCase() !== u.email) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (s.owner_user_id && s.owner_user_id !== u.id) return c.json({ error: "claimed_by_other" }, 409, PRIVATE);
  if (!s.owner_user_id) await db.update("scans", `id=eq.${id}&owner_user_id=is.null`, { owner_user_id: u.id, claimed_at: new Date().toISOString() });
  await audit(db, { actor: `user:${u.id}`, action: "scan.claimed_via_notify", entity: "scan", entity_id: id, scan_id: id });
  return c.json({ ok: true, brief_url: `/brief/${id}` }, 200, PRIVATE);
});
