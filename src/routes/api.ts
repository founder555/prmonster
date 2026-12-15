import { requestOrigin } from "../lib/site";
import { makeLlm } from "../lib/llm";
import { digestNotifier } from "../lib/novu";
import { digestItem, labelItems } from "../lib/approval-notify";
import { PUBLIC_ORIGIN } from "../lib/notify";
import { checkClaim, limitBody } from "../lib/workspaces";
import { LlmMeter } from "../lib/meter";
import { buildStrategy } from "../agents/strategy";
import { buildArtifact } from "../agents/artifact";
import { buildPitch, cleanAnswers } from "../agents/pitch";
import { redactBrief, type Access } from "../lib/redact";
import { Hono, type Context } from "hono";
import { sendFunctions } from "../inngest/send";
import { serve } from "inngest/hono";
import type { Env } from "../env";
import { Db, DbError, audit } from "../lib/db";
import { newToken, newTraceId, sha256Hex } from "../lib/crypto";
import { parseScanInput } from "../lib/input";
import { MAX_FILE_BYTES, ACCEPT, extractFile, putUpload, safeName, sha256, sniffFile, type Sniffed } from "../lib/files";
import { proposeFallback } from "../agents/firm/document";
import { reverseImageSearch, reverseProvider } from "../lib/reverse";
import { Daytona } from "../lib/daytona";
import { EVENTS, inngest, setRuntimeEnv } from "../inngest/client";
import { functions } from "../inngest/scan";
import { firmFunctions, loadConfirmedIdentity, locateScan } from "../inngest/firm";
import { appFunctions } from "../inngest/app";
import { submissionFunctions } from "../inngest/submissions";
import { deskFunctions } from "../inngest/desks";
import { ladderFunctions } from "../inngest/ladder";
import { impactFunctions } from "../inngest/impact";
import { cfBrowserRead, vpsRead, browserbaseRead, daytonaRead, findSocial, ownHost, recordSocial, socialLines, sourcesOn, type Platform } from "../agents/firm/social";
import { clock, todayLine } from "../lib/datecheck";
import { runCopyDesk } from "../agents/firm/copy";
import { inlineImage } from "../agents/firm/picture";
import { heroDecision, siteHeroCandidates, storeImage } from "../agents/firm/profiles";
import { composeBrief, matchBank } from "../agents/firm/brief";
import { fitSweep } from "../agents/firm/fit";
import { briefView } from "./brief10";
import { IDENTITY_SCHEMA, describedCandidates, identityPrompt } from "../agents/desks/identity";
import { identityOptions, thumbOk, wikiQids } from "../agents/firm/identity-cluster";
import { Exa, decisionsConfig } from "../lib/exa";
import { imageSize } from "image-size";
import ct from "countries-and-timezones";
import { countryZone } from "../lib/locate";
import { BudgetGuard } from "../lib/budget";
import { clearSession, currentUser, emailMatchesHost, setSession, startSignIn, validEmail } from "../lib/auth";
import { cleanAnswer, type AnswerType } from "../agents/firm/questions";
import { loadRescore } from "./rescore";
import { runnerOn, VpsBrowser } from "../lib/runner";
import { pickRenderer, verifyBatch } from "../agents/firm/verify";
import { PLACE_COLS, toPlaceIn } from "../agents/firm/place-desk";

type C = Context<{ Bindings: Env }>;
export const api = new Hono<{ Bindings: Env }>();

const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const inngestReady = (env: Env) => !!(env.INNGEST_EVENT_KEY && env.INNGEST_SIGNING_KEY);

api.use("*", async (c, next) => { setRuntimeEnv(c.env); await next(); });

api.get("/health", async (c) => {
  let db = false; try { db = await new Db(c.env).health(); } catch { db = false; }
  return c.json({ ok: db, service: "prmonster", db, durable_engine: inngestReady(c.env), llm: !!c.env.STAROUTER_API_KEY, research: !!c.env.EXA_API_KEY,
    abuse_protection: { turnstile: !!c.env.TURNSTILE_SECRET_KEY, rate_limit: !!c.env.SCAN_LIMITER } }, db ? 200 : 503,
    { "x-pm-origin": requestOrigin(c) }); // which origin return links get (prmonster.app behind the edge)
});

async function turnstileOk(c: C, token: string | undefined): Promise<boolean> {
  if (!c.env.TURNSTILE_SECRET_KEY) return c.env.PUBLIC_LAUNCH !== "true"; // mandatory once public
  if (!token) return false;
  const body = new FormData(); body.set("secret", c.env.TURNSTILE_SECRET_KEY); body.set("response", token);
  const ip = c.req.header("cf-connecting-ip"); if (ip) body.set("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  return ((await r.json()) as { success?: boolean }).success === true;
}

api.post("/scans", async (c) => {
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `scan:${ip}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  let body: { input?: unknown; turnstile_token?: string; country?: string; engine?: string };
  // File scans (2026-11-26): multipart with field 'file' (one file, up to 25 MB) and optional 'input' (a name or link).
  let upload: { buf: Uint8Array; name: string; sn: Sniffed; sha: string } | null = null;
  if ((c.req.header("content-type") ?? "").startsWith("multipart/form-data")) {
    const len = Number(c.req.header("content-length") ?? 0); if (len > MAX_FILE_BYTES + 64 * 1024) return c.json({ error: "file_too_large", detail: "Files can be up to 25 MB." }, 413, PRIVATE);
    let form: Record<string, unknown>; try { form = await c.req.parseBody(); } catch { return c.json({ error: "multipart_invalid" }, 400, PRIVATE); }
    const f = form["file"];
    body = { input: typeof form["input"] === "string" && String(form["input"]).trim() ? String(form["input"]) : undefined, turnstile_token: typeof form["turnstile_token"] === "string" ? String(form["turnstile_token"]) : undefined,
      country: typeof form["country"] === "string" ? String(form["country"]) : undefined, engine: typeof form["engine"] === "string" ? String(form["engine"]) : undefined };
    if (f instanceof File) {
      const buf = new Uint8Array(await f.arrayBuffer()); const name = String(f.name || "file").replace(/[\u0000-\u001f<>]/g, "").slice(-200) || "file";
      const sn = await sniffFile(buf, name, f.type);
      if (!sn.ok) return c.json({ error: sn.error, detail: sn.detail }, sn.error === "file_too_large" ? 413 : 415, PRIVATE);
      upload = { buf, name, sn, sha: await sha256(buf) };
    } else if (!body.input) return c.json({ error: "file_or_input_required" }, 400, PRIVATE);
  } else {
    try { body = await c.req.json(); } catch { return c.json({ error: "json_required" }, 400, PRIVATE); }
  }
  if (!(await turnstileOk(c, body.turnstile_token))) return c.json({ error: "challenge_failed" }, 403, PRIVATE);
  const parsed = upload && !body.input ? null : parseScanInput(body.input);
  if (parsed && "error" in parsed) return c.json({ error: parsed.error }, 400, PRIVATE);
  // A file alone: the scan is named after the file until the Document Desk decides what it promotes.
  const input = parsed ?? { kind: "file" as const, raw: upload!.name.replace(/\.[a-z0-9]{1,8}$/i, "").replace(/[_]+/g, " ").slice(0, 200) || "Your file", normalized: `file:${upload!.sha}` };
  // The visitor's IP country is kept apart and never decides dates (2026-11-26): a scan run through a server abroad is not the
  // customer's country. Only an explicit country in the request counts; otherwise locate.ts reads it from confirmed pages.
  const asked = String(body.country ?? "").toUpperCase().slice(0, 2);
  const country = asked && ct.getCountry(asked) ? asked : null;
  const ipCountry = (c.req.header("cf-ipcountry") ?? "").toUpperCase().slice(0, 2) || null;
  const idem = c.req.header("idempotency-key")?.slice(0, 100) || crypto.randomUUID();
  const token = newToken(); const traceId = newTraceId();
  const db = new Db(c.env);
  let row: { scan_id: string; created: boolean; state: string };
  try {
    [row] = await db.rpc<{ scan_id: string; created: boolean; state: string }[]>("create_scan", {
      p_idempotency_key: await sha256Hex(`${ip}|${idem}`), p_input_raw: input.raw, p_input_kind: input.kind, p_input_normalized: input.normalized,
      p_access_token_hash: await sha256Hex(token), p_trace_id: traceId, p_country: country });
  } catch (e) {
    if (e instanceof DbError && e.code === "PM002") return c.json({ error: "scans_paused" }, 503, PRIVATE);
    throw e;
  }
  if (!row.created) return c.json({ error: "duplicate_request", scan_id: row.scan_id, state: row.state }, 409, PRIVATE);
  let fileRow: { id: string; name: string } | null = null;
  if (upload) {
    // Private bucket, stored under a safe name; the original is never executed or served back.
    try {
      const fid = crypto.randomUUID(); const path = `${row.scan_id}/${fid}-${safeName(upload.name)}`;
      await putUpload(c.env, path, upload.buf, upload.sn.mime);
      [fileRow] = await db.insert<{ id: string; name: string }>("scan_files", { id: fid, scan_id: row.scan_id, name: upload.name, ext: upload.sn.ext, declared_mime: null, sniffed_mime: upload.sn.sniffed, family: upload.sn.family,
        size_bytes: upload.buf.byteLength, sha256: upload.sha, storage_path: path, state: "uploaded" });
    } catch (e) {
      await db.update("scans", `id=eq.${row.scan_id}`, { state: "failed", state_reason: "We couldn't save your file. Please try again." });
      return c.json({ error: "file_store_failed" }, 502, PRIVATE);
    }
  }
  // Engine: the agent firm runs a scan when it is the default, or when an operator asks for it explicitly.
  const firm = c.env.FIRM_DEFAULT === "true" || (body.engine === "firm" && (await debugOk(c)));
  await db.update("scans", `id=eq.${row.scan_id}`, { ...(firm ? { engine: "firm" } : {}), ip_country: ipCountry, ...(country ? { country_source: "user", timezone: countryZone(country) } : {}) });
  let dispatched = false;
  if (inngestReady(c.env)) {
    try { await inngest.send({ name: EVENTS.scanRequested, data: { scan_id: row.scan_id }, id: `scan-${row.scan_id}` }); dispatched = true;
      await db.update("scans", `id=eq.${row.scan_id}`, { state: "queued" }); }
    catch { /* stays 'accepted'; the outbox sweeper dispatches it */ }
  } else {
    await db.rpc("append_scan_event", { p_scan: row.scan_id, p_kind: "warning", p_stage: "intake", p_message: "Saved. Research starts once the background engine is connected.", p_data: { reason: "durable_engine_not_connected" } });
  }
  return c.json({ scan_id: row.scan_id, token, state: dispatched ? "queued" : "accepted", dispatched, ...(fileRow ? { file: { id: fileRow.id, name: fileRow.name, kind: upload!.sn.ext } } : {}),
    result_url: `/scan/${row.scan_id}#t=${token}`, trace_id: traceId }, 201, PRIVATE);
});

type ScanRow = { id: string; state: string; state_reason: string | null; input_raw: string; created_at: string; completed_at: string | null; trace_id: string; owner_user_id: string | null };
/** Capability access (token in x-scan-token) or owner access (signed-in user who claimed the scan). */
export async function authorizeScan(c: C, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const db = new Db(c.env);
  const token = c.req.header("x-scan-token") ?? c.req.query("t");
  if (token && token.length >= 32) {
    const rows = await db.rpc<ScanRow[]>("scan_by_token", { p_scan: id, p_token_hash: await sha256Hex(token) });
    if (rows[0]) return { db, scan: rows[0], viaToken: true };
  }
  const u = await currentUser(c); if (!u) return null;
  const rows = await db.select<ScanRow>("scans", `id=eq.${id}&owner_user_id=eq.${u.id}&select=id,state,state_reason,input_raw,created_at,completed_at,trace_id,owner_user_id`);
  return rows[0] ? { db, scan: rows[0], viaToken: false, user: u } : null;
}
export type Authorized = NonNullable<Awaited<ReturnType<typeof authorizeScan>>> & { user?: { id: string; email: string } };
/** The viewer's tier for this scan: 'free' only when signed in and the scan is claimed by them. */
export async function accessFor(c: C, a: Authorized): Promise<{ access: Access; signedIn: boolean; claimed: boolean }> {
  const u = a.user ?? (await currentUser(c));
  const claimed = !!u && a.scan.owner_user_id === u.id;
  return { access: claimed ? "free" : "anon", signedIn: !!u, claimed };
}
const OWNED = new Set(["owned", "profile", "directory"]);

api.get("/scans/:id", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const [events, briefs, ev, v] = await Promise.all([
    a.db.select<{ seq: number; kind: string; stage: string; message: string; data: any; created_at: string }>("scan_events", `scan_id=eq.${a.scan.id}&select=seq,kind,stage,message,data,created_at&order=seq.asc&limit=200`),
    a.db.select<{ id: string; version: number; state: string; content: any; created_at: string }>("briefs", `scan_id=eq.${a.scan.id}&select=id,version,state,content,created_at&order=version.desc&limit=1`),
    a.db.select<{ kind: string; entity_match: string; desk_jobs: { desk_id: string } | null; sources: { url: string; domain: string | null; origin_class: string | null } | null }>("evidence_items",
      `scan_id=eq.${a.scan.id}&select=kind,entity_match,desk_jobs(desk_id),sources(url,domain,origin_class)&limit=500`),
    accessFor(c, a),
  ]);
  const brief = briefs[0] ?? null;
  // Live counters: verified-shaped evidence as it lands; once the brief exists, its verified counts win.
  const ok = ev.filter((e) => (e.kind === "fact" || e.kind === "quote") && e.entity_match === "matched");
  const subjHost = (() => { try { return new URL(a.scan.input_raw.startsWith("http") ? a.scan.input_raw : `https://${a.scan.input_raw}`).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  const hostOf = (u?: string | null) => { try { return u ? new URL(u).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
  const sec = brief?.content?.sections;
  const coverage: { url?: string }[] = sec ? sec.coverage ?? [] : ok.filter((e) => e.desk_jobs?.desk_id === "coverage" && !OWNED.has(e.sources?.origin_class ?? "")).map((e) => ({ url: e.sources?.url }));
  const outlets = [...new Set(coverage.map((x) => hostOf(x.url)).filter((h) => h && h !== subjHost))].slice(0, 12);
  const live = {
    mentions: coverage.length,
    profiles: sec ? (sec.presence ?? []).length : ok.filter((e) => e.desk_jobs?.desk_id === "coverage" && OWNED.has(e.sources?.origin_class ?? "")).length,
    work: sec ? (sec.work ?? []).length : ok.filter((e) => e.desk_jobs?.desk_id === "work_evidence").length,
    matched: brief?.content?.strategy ? (brief.content.strategy.destinations ?? []).length : null,
    outlets,
  };
  const { id, state, state_reason, input_raw, created_at, completed_at } = a.scan;
  const candEv = state === "awaiting_information" ? [...events].reverse().find((e) => e.stage === "identity_candidates") : null;
  const candidates = (candEv?.data?.candidates ?? []) as { name: string; what: string; url: string; source: string }[];
  return c.json({
    candidates, image_candidates: candEv?.data?.image_candidates ?? [], hero_upload: candEv?.data?.hero_upload ?? null,
    scan: { id, state, state_reason, input_raw, created_at, completed_at },
    events: events.map((e) => ({ seq: e.seq, kind: e.kind, stage: e.stage, message: e.message, data: e.data?.state ? { state: e.data.state } : {}, created_at: e.created_at })),
    live, access: v.access, locked: v.access !== "paid", viewer: { signed_in: v.signedIn, claimed: v.claimed },
    brief: brief ? { id: brief.id, version: brief.version, state: brief.state, created_at: brief.created_at, content: redactBrief(brief.content, v.access) } : null,
  }, 200, PRIVATE);
});

/** Server-sent events: streams new scan_events after Last-Event-ID; client reconnects (EventSource does it automatically). */
api.get("/scans/:id/events", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  let after = Number(c.req.header("last-event-id") ?? c.req.query("after") ?? 0) || 0;
  const enc = new TextEncoder(); const db = a.db; const scanId = a.scan.id;
  const stream = new ReadableStream({
    async start(ctrl) {
      const end = Date.now() + 25_000;
      while (Date.now() < end) {
        const rows = await db.select<{ seq: number; kind: string; stage: string; message: string; data: unknown }>("scan_events", `scan_id=eq.${scanId}&seq=gt.${after}&select=seq,kind,stage,message,data&order=seq.asc&limit=50`);
        for (const r of rows) { after = r.seq; ctrl.enqueue(enc.encode(`id: ${r.seq}\nevent: ${r.kind}\ndata: ${JSON.stringify(r)}\n\n`)); }
        if (rows.some((r) => r.kind === "result" || (r.kind === "state" && ["failed", "cancelled", "expired"].includes((r.data as { state?: string })?.state ?? "")))) break;
        ctrl.enqueue(enc.encode(": keepalive\n\n"));
        await new Promise((res) => setTimeout(res, 1500));
      }
      ctrl.enqueue(enc.encode("retry: 2000\n\n")); ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", ...PRIVATE } });
});

/**
 * The answer to a "Which one is you?" or "Is one of these you?" stop. {picks:[i,...]} selects every option that is them
 * (2026-11-26, multi-select); {pick:i} (one option, older clients) still works. {url} gives a page about them, {none:true}
 * says none of these are them, {skip:true} continues without an answer. Only options we showed can be picked.
 */
api.post("/scans/:id/identity", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const body = await c.req.json<{ url?: string; pick?: number; picks?: unknown; skip?: boolean; none?: boolean }>().catch(() => ({} as { url?: string; pick?: number; picks?: unknown; skip?: boolean; none?: boolean }));
  if (a.scan.state !== "awaiting_information") return c.json({ error: "not_waiting" }, 409, PRIVATE);
  if (!inngestReady(c.env)) return c.json({ error: "durable_engine_not_connected" }, 503, PRIVATE);
  let data: Record<string, unknown> = { scan_id: a.scan.id };
  const picks = Array.isArray(body.picks) ? [...new Set(body.picks.map(Number))] : typeof body.pick === "number" ? [body.pick] : null;
  if (picks && picks.length) {
    const rows = await a.db.select<{ data: any }>("scan_events", `scan_id=eq.${a.scan.id}&stage=eq.identity_candidates&select=data&order=seq.desc&limit=1`);
    const list: any[] = rows[0]?.data?.candidates ?? [];
    if (picks.some((i) => !Number.isInteger(i) || i < 0 || i >= list.length || !list[i]?.url)) return c.json({ error: "bad_pick" }, 400, PRIVATE);
    const chosen = picks.map((i) => list[i]);
    const urls = [...new Set(chosen.flatMap((x) => (Array.isArray(x.urls) && x.urls.length ? x.urls : [x.url]).map(String)))];
    const aliases = [...new Set(chosen.flatMap((x) => (Array.isArray(x.aliases) ? x.aliases : [x.name]).map(String)))];
    const imageIds = chosen.map((x) => x.image_id).filter((x) => typeof x === "string");
    data = { ...data, url: urls[0], urls, picks, aliases, image_ids: imageIds, picked: true };
  } else if (body.none) data = { ...data, none: true };
  else if (!body.skip) {
    const input = parseScanInput(body.url); if ("error" in input || input.kind !== "url") return c.json({ error: "url_required" }, 400, PRIVATE);
    data = { ...data, url: input.normalized };
  }
  await inngest.send({ name: EVENTS.identityProvided, data });
  await audit(a.db, { actor: "visitor:capability", action: "scan.identity_provided", entity: "scan", entity_id: a.scan.id, scan_id: a.scan.id, detail: { picks: picks ?? [], none: !!body.none, skip: !!body.skip } });
  return c.json({ ok: true }, 202, PRIVATE);
});

/**
 * "What should we promote?" (file scans, 2026-11-26): {picks:[option indexes]} and/or {other:"free text"}. Several picks are
 * allowed; "Something else" carries what the customer typed. The Document Desk's options are in the latest identity_candidates
 * event with stop 'promote'.
 */
api.post("/scans/:id/promote", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const body = await c.req.json<{ picks?: unknown; other?: unknown }>().catch(() => ({} as { picks?: unknown; other?: unknown }));
  if (a.scan.state !== "awaiting_information") return c.json({ error: "not_waiting" }, 409, PRIVATE);
  if (!inngestReady(c.env)) return c.json({ error: "durable_engine_not_connected" }, 503, PRIVATE);
  const [ev] = await a.db.select<{ data: any }>("scan_events", `scan_id=eq.${a.scan.id}&stage=eq.identity_candidates&select=data&order=seq.desc&limit=1`);
  if (ev?.data?.stop !== "promote") return c.json({ error: "not_waiting" }, 409, PRIVATE);
  const list: any[] = ev.data.candidates ?? [];
  const picks = Array.isArray(body.picks) ? [...new Set(body.picks.map(Number))] : [];
  if (picks.some((i) => !Number.isInteger(i) || i < 0 || i >= list.length)) return c.json({ error: "bad_pick" }, 400, PRIVATE);
  const other = typeof body.other === "string" ? body.other.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) : "";
  if (!picks.length && other.length < 2) return c.json({ error: "pick_or_other_required" }, 400, PRIVATE);
  await inngest.send({ name: EVENTS.identityProvided, data: { scan_id: a.scan.id, promote: true, picks, other: other || null } });
  await audit(a.db, { actor: "visitor:capability", action: "scan.promote_chosen", entity: "scan", entity_id: a.scan.id, scan_id: a.scan.id, detail: { picks, other: !!other } });
  return c.json({ ok: true }, 202, PRIVATE);
});

/**
 * The customer confirms their hero image: one of the candidates we showed ({candidate_id}), their own upload
 * (multipart field 'image'), or none ({none:true} keeps the neutral fallback). Only a user choice ever puts a
 * person's or artist's image on the brief. The latest brief is updated in place.
 */
api.post("/scans/:id/hero", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const db = a.db; const scanId = a.scan.id; const ct = c.req.header("content-type") ?? "";
  let chosenId: string | null = null; let none = false;
  if (ct.startsWith("multipart/form-data")) {
    const form = await c.req.parseBody(); const f = form["image"];
    if (!(f instanceof File)) return c.json({ error: "image_required" }, 400, PRIVATE);
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return c.json({ error: "png_jpeg_or_webp_only" }, 415, PRIVATE);
    if (f.size > 5 * 1024 * 1024) return c.json({ error: "max_5mb" }, 413, PRIVATE);
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const buf = await f.arrayBuffer(); let dim: { width?: number; height?: number } = {}; try { dim = imageSize(new Uint8Array(buf)); } catch { /* size unknown */ }
    const url = await storeImage(c.env, `${scanId}/upload-${Date.now()}.${ext}`, buf, f.type);
    const [row] = await db.insert<{ id: string }>("hero_candidates", { scan_id: scanId, url, source_url: null, kind: "uploaded", match_basis: "user_uploaded", match_evidence: "Uploaded by you", confidence: 1, found_by: "customer", width: dim.width ?? null, height: dim.height ?? null });
    chosenId = row.id;
  } else {
    const body = await c.req.json<{ candidate_id?: string; none?: boolean }>().catch(() => ({} as { candidate_id?: string; none?: boolean }));
    if (body.none) none = true;
    else { if (!/^[0-9a-f-]{36}$/.test(String(body.candidate_id))) return c.json({ error: "candidate_id_or_upload_required" }, 400, PRIVATE);
      const [row] = await db.select<{ id: string }>("hero_candidates", `id=eq.${body.candidate_id}&scan_id=eq.${scanId}&select=id`); if (!row) return c.json({ error: "unknown_candidate" }, 404, PRIVATE); chosenId = row.id; }
  }
  await db.update("hero_candidates", `scan_id=eq.${scanId}&chosen=is.true`, { chosen: false, chosen_by: null });
  if (chosenId) await db.update("hero_candidates", `id=eq.${chosenId}`, { chosen: true, chosen_by: "user" });
  const rows = await db.select<any>("hero_candidates", `scan_id=eq.${scanId}&select=*&order=created_at.asc&limit=60`);
  const [b] = await db.select<any>("briefs", `scan_id=eq.${scanId}&select=id,content&order=version.desc&limit=1`);
  let hero: unknown = null;
  if (b?.content?.firm) {
    const [scan] = await db.select<{ input_kind: string }>("scans", `id=eq.${scanId}&select=input_kind`);
    const d = heroDecision(b.content.firm.profile?.entity_kind ?? "unknown", scan?.input_kind === "url", none ? rows.map((r: any) => ({ ...r, chosen: false })) : rows, b.content.firm.profile);
    hero = none && !["company", "organisation", "project"].includes(b.content.firm.profile?.entity_kind) ? { url: null, source: null, kind: "neutral", confirmed_by: "user_declined" } : d.hero;
    await db.update("briefs", `id=eq.${b.id}`, { content: { ...b.content, firm: { ...b.content.firm, hero, hero_candidates: d.candidates, hero_needs_confirmation: false } } });
  }
  await audit(db, { actor: "visitor:capability", action: "scan.hero_chosen", entity: "scan", entity_id: scanId, scan_id: scanId, detail: { candidate_id: chosenId, none } });
  return c.json({ ok: true, hero, candidate_id: chosenId }, 200, PRIVATE);
});

api.post("/scans/:id/cancel", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (["succeeded", "partial", "failed", "cancelled", "expired"].includes(a.scan.state)) return c.json({ error: "already_finished" }, 409, PRIVATE);
  await a.db.update("scans", `id=eq.${a.scan.id}`, { state: "cancelled", state_reason: "Cancelled by visitor" });
  await a.db.rpc("append_scan_event", { p_scan: a.scan.id, p_kind: "state", p_stage: "pipeline", p_message: "Cancelled", p_data: { state: "cancelled" } });
  if (inngestReady(c.env)) await inngest.send({ name: EVENTS.scanCancelled, data: { scan_id: a.scan.id } });
  return c.json({ ok: true }, 200, PRIVATE);
});


// ---- Accounts: passwordless sign-in, session, claim ----
api.post("/auth/start", async (c) => {
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `auth:${ip}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const { email } = await c.req.json<{ email?: string }>().catch(() => ({ email: undefined }));
  if (!validEmail(email)) return c.json({ error: "email_invalid" }, 400, PRIVATE);
  const r = await startSignIn(c.env, email.trim().toLowerCase(), requestOrigin(c));
  return r.ok ? c.json({ ok: true }, 200, PRIVATE) : c.json({ error: r.error }, r.error === "email_rate_limited" ? 429 : 502, PRIVATE);
});
api.post("/auth/session", async (c) => {
  const b = await c.req.json<{ access_token?: string; refresh_token?: string; expires_in?: number }>().catch(() => ({} as Record<string, never>));
  if (!b.access_token || !b.refresh_token) return c.json({ error: "tokens_required" }, 400, PRIVATE);
  const u = await setSession(c, b.access_token, b.refresh_token, Number(b.expires_in) || 3600);
  if (!u) return c.json({ error: "invalid_session" }, 401, PRIVATE);
  const db = new Db(c.env); await audit(db, { actor: `user:${u.id}`, action: "auth.signed_in", entity: "user", entity_id: u.id });
  return c.json({ email: u.email }, 200, PRIVATE);
});
api.post("/auth/signout", (c) => { clearSession(c); return c.json({ ok: true }, 200, PRIVATE); });
api.get("/me", async (c) => {
  const u = await currentUser(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const scans = await new Db(c.env).rpc("scans_for_user", { p_user: u.id });
  return c.json({ email: u.email, scans }, 200, PRIVATE);
});
api.post("/scans/:id/strategy", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `strategy:${c.req.param("id")}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const db = new Db(c.env);
  const [b] = await db.select<{ id: string }>("briefs", `scan_id=eq.${c.req.param("id")}&select=id&order=version.desc&limit=1`);
  if (!b) return c.json({ error: "no_brief" }, 409, PRIVATE);
  const r = await buildStrategy(db, makeLlm(c.env, new LlmMeter(db, c.req.param("id"), "compose")), b.id);
  return c.json(r, r.ok ? 200 : 502, PRIVATE);
});
api.post("/scans/:id/direction", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  if ((await accessFor(c, a)).access === "anon") return c.json({ error: "save_required" }, 403, PRIVATE);
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `artifact:${a.scan.id}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const body = await c.req.json<{ index?: number }>().catch(() => ({} as { index?: number }));
  const index = Number(body.index ?? 0); if (index !== 0) return c.json({ error: "upgrade_required" }, 402, PRIVATE); // free tier: first angle only
  const [b] = await a.db.select<{ id: string }>("briefs", `scan_id=eq.${a.scan.id}&select=id&order=version.desc&limit=1`);
  if (!b) return c.json({ error: "no_brief" }, 409, PRIVATE);
  const r = await buildArtifact(a.db, makeLlm(c.env, new LlmMeter(a.db, c.req.param("id"), "compose")), b.id, index);
  return c.json(r, r.ok ? 200 : (r.reason === "llm_failed" ? 502 : 409), PRIVATE);
});
api.post("/scans/:id/pitch", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  if ((await accessFor(c, a)).access === "anon") return c.json({ error: "save_required" }, 403, PRIVATE);
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `pitch:${a.scan.id}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const body = await c.req.json<{ index?: number; answers?: unknown }>().catch(() => ({} as { index?: number; answers?: unknown }));
  const index = Number(body.index ?? 0); if (index !== 0) return c.json({ error: "upgrade_required" }, 402, PRIVATE); // free tier: first destination only
  const [b] = await a.db.select<{ id: string }>("briefs", `scan_id=eq.${a.scan.id}&select=id&order=version.desc&limit=1`);
  if (!b) return c.json({ error: "no_brief" }, 409, PRIVATE);
  const r = await buildPitch(a.db, makeLlm(c.env, new LlmMeter(a.db, c.req.param("id"), "compose")), b.id, index, cleanAnswers(body.answers));
  if (r.ok) await audit(a.db, { actor: `user:${a.scan.owner_user_id}`, action: "pitch.drafted", entity: "scan", entity_id: a.scan.id, scan_id: a.scan.id });
  return c.json(r, r.ok ? 200 : (r.reason === "llm_failed" ? 502 : 409), PRIVATE);
});
api.post("/waitlist", async (c) => {
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  if (c.env.SCAN_LIMITER) { const { success } = await c.env.SCAN_LIMITER.limit({ key: `waitlist:${ip}` }); if (!success) return c.json({ error: "rate_limited" }, 429, PRIVATE); }
  const b = await c.req.json<{ plan?: string; email?: string; scan_id?: string }>().catch(() => ({} as Record<string, string | undefined>));
  if (b.plan !== "starter" && b.plan !== "pro") return c.json({ error: "bad_plan" }, 400, PRIVATE);
  const u = await currentUser(c);
  const email = (u?.email ?? b.email ?? "").trim().toLowerCase();
  if (!validEmail(email)) return c.json({ error: "email_invalid" }, 400, PRIVATE);
  const db = new Db(c.env);
  let scanId: string | null = null;
  if (u && b.scan_id && /^[0-9a-f-]{36}$/.test(b.scan_id)) { const r = await db.select<{ id: string }>("scans", `id=eq.${b.scan_id}&owner_user_id=eq.${u.id}&select=id`); scanId = r[0]?.id ?? null; }
  try { await db.insert("upgrade_intents", { user_id: u?.id ?? null, email, plan: b.plan, scan_id: scanId, source: scanId ? "brief" : "web" }); }
  catch (e) { if (!(e instanceof DbError && e.code === "23505")) throw e; }
  await audit(db, { actor: u ? `user:${u.id}` : "visitor", action: "upgrade.intent", entity: "plan", entity_id: undefined, detail: { plan: b.plan } });
  return c.json({ ok: true, message: "You're on the list. We'll open your plan shortly." }, 200, PRIVATE);
});
api.post("/scans/:id/claim", async (c) => {
  const u = await currentUser(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const verified = a.scan.input_raw ? emailMatchesHost(u.email, a.scan.input_raw.startsWith("http") ? a.scan.input_raw : `https://${a.scan.input_raw}`) : false;
  try {
    if (!a.viaToken) return c.json({ ok: true, verified, subject_owned: false, already: true }, 200, PRIVATE);
    // Workspaces (2026-12-04): a scan of a new brand or person beyond the plan's workspaces is not saved to the account.
    const chk = await checkClaim(a.db, u.id, a.scan.id);
    if (!chk.ok) return c.json(limitBody(chk.tier, chk.limit), 402, PRIVATE);
    const [r] = await a.db.rpc<{ scan_id: string; subject_id: string | null; subject_owned: boolean }[]>("claim_scan",
      { p_scan: a.scan.id, p_token_hash: await sha256Hex(c.req.header("x-scan-token") ?? c.req.query("t") ?? ""), p_user: u.id, p_verified: verified });
    return c.json({ ok: true, verified, subject_owned: r?.subject_owned ?? false }, 200, PRIVATE);
  } catch (e) {
    if (e instanceof DbError && e.code === "PM409") return c.json({ error: "claimed_by_other" }, 409, PRIVATE);
    if (e instanceof DbError && e.code === "PM404") return c.json({ error: "not_found" }, 404, PRIVATE);
    throw e;
  }
});

/** Operator-only: DEBUG_TOKEN (constant-time) or an active hashed key in ops_keys, sent as x-debug-token. */
export async function debugOk(c: C) {
  const got = c.req.header("x-debug-token") ?? ""; if (got.length < 24) return false;
  const want = c.env.DEBUG_TOKEN;
  if (want && got.length === want.length) { let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ got.charCodeAt(i); if (d === 0) return true; }
  const rows = await new Db(c.env).select<{ id: string }>("ops_keys", `key_hash=eq.${await sha256Hex(got)}&active=is.true&select=id`);
  return rows.length > 0;
}

/** The team at work: tasks, latest reasoning steps and the board (for the live scan view and the brief's "work done"). */
api.get("/scans/:id/team", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = a.scan.id;
  const [tasks, steps, board] = await Promise.all([
    a.db.select<any>("agent_tasks", `scan_id=eq.${id}&select=id,agent,state,round,turns,goal,result,created_by,created_at,finished_at&order=created_at.asc&limit=100`),
    a.db.select<any>("agent_steps", `scan_id=eq.${id}&select=id,agent,turn,thought,tool,tool_input,created_at&order=id.desc&limit=60`),
    a.db.select<any>("agent_messages", `scan_id=eq.${id}&select=id,from_agent,to_agent,kind,body,created_at&order=id.desc&limit=60`),
  ]);
  const clipS = (x: unknown, n: number) => String(x ?? "").slice(0, n);
  return c.json({
    tasks: tasks.map((t) => ({ id: t.id, agent: t.agent, state: t.state, round: t.round, turns: t.turns, goal: clipS(t.goal, 300), summary: clipS(t.result?.summary, 500), by: t.created_by })),
    steps: steps.reverse().map((x) => ({ id: x.id, agent: x.agent, turn: x.turn, thought: clipS(x.thought, 300), tool: x.tool,
      target: clipS(x.tool_input?.query ?? x.tool_input?.url ?? x.tool_input?.name ?? (x.tool_input?.urls ?? []).join(", "), 160), at: x.created_at })),
    board: board.reverse().map((m) => ({ id: m.id, from: m.from_agent, to: m.to_agent, kind: m.kind, body: clipS(m.body, 600), at: m.created_at })),
  }, 200, PRIVATE);
});

/** Questions only the customer can answer. Answering reruns the relevant work and rescores the brief. */
api.get("/scans/:id/questions", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const qs = await a.db.select<any>("customer_questions", `scan_id=eq.${a.scan.id}&select=id,question,why,kind,options,affects,state,answer,example,answer_type,unit,check_id,answer_file_id&order=created_at.asc&limit=10`);
  return c.json({ questions: qs }, 200, PRIVATE);
});
api.post("/scans/:id/answers", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  // JSON {answers:[{id, answer}]}, or multipart (2026-11-27): field 'answers' (that JSON) plus 'file:<question id>' uploads for
  // questions that ask for proof or a photo. Files go through the scan upload pipeline: sniffed, 25 MB, private bucket.
  let list: { id?: string; answer?: string }[] = []; const files = new Map<string, { buf: Uint8Array; name: string; sn: Sniffed; sha: string }>();
  if ((c.req.header("content-type") ?? "").startsWith("multipart/form-data")) {
    const len = Number(c.req.header("content-length") ?? 0); if (len > 2 * MAX_FILE_BYTES + 64 * 1024) return c.json({ error: "file_too_large", detail: "Files can be up to 25 MB each." }, 413, PRIVATE);
    let form: Record<string, unknown>; try { form = await c.req.parseBody(); } catch { return c.json({ error: "multipart_invalid" }, 400, PRIVATE); }
    try { list = JSON.parse(String(form["answers"] ?? "[]")).answers ?? JSON.parse(String(form["answers"] ?? "[]")); } catch { return c.json({ error: "json_required" }, 400, PRIVATE); }
    for (const [k, v] of Object.entries(form)) {
      const qid = k.startsWith("file:") ? k.slice(5) : ""; if (!/^[0-9a-f-]{36}$/.test(qid) || !(v instanceof File) || files.size >= 2) continue;
      const buf = new Uint8Array(await v.arrayBuffer()); const name = String(v.name || "file").replace(/[\u0000-\u001f<>]/g, "").slice(-200) || "file";
      const sn = await sniffFile(buf, name, v.type);
      if (!sn.ok) return c.json({ error: sn.error, detail: sn.detail, question_id: qid }, sn.error === "file_too_large" ? 413 : 415, PRIVATE);
      files.set(qid, { buf, name, sn, sha: await sha256(buf) });
    }
  } else {
    let body: { answers?: { id?: string; answer?: string }[] }; try { body = await c.req.json(); } catch { return c.json({ error: "json_required" }, 400, PRIVATE); }
    list = body.answers ?? [];
  }
  if (!Array.isArray(list)) list = [];
  for (const qid of files.keys()) if (!list.some((x) => x.id === qid)) list.push({ id: qid, answer: "" });
  list = list.filter((x) => /^[0-9a-f-]{36}$/.test(String(x.id)) && (String(x.answer ?? "").trim().length >= 1 || files.has(String(x.id)))).slice(0, 6);
  if (!list.length) return c.json({ error: "no_answers" }, 400, PRIVATE);
  const open = await a.db.select<{ id: string; answer_type: string | null; unit: string | null; kind: string }>("customer_questions", `scan_id=eq.${a.scan.id}&state=eq.open&select=id,answer_type,unit,kind`);
  let n = 0;
  for (const x of list) {
    const q = open.find((o) => o.id === x.id); if (!q) continue;
    let fileId: string | null = null; const f = files.get(q.id); let text = cleanAnswer((q.answer_type ?? (q.kind === "link" ? "url" : q.kind)) as AnswerType, String(x.answer ?? ""), q.unit);
    if (f) {
      try { fileId = crypto.randomUUID(); const path = `${a.scan.id}/answers/${fileId}-${safeName(f.name)}`;
        await putUpload(c.env, path, f.buf, f.sn.mime);
        await a.db.insert("scan_files", { id: fileId, scan_id: a.scan.id, question_id: q.id, name: f.name, ext: f.sn.ext, declared_mime: null, sniffed_mime: f.sn.sniffed, family: f.sn.family,
          size_bytes: f.buf.byteLength, sha256: f.sha, storage_path: path, state: "uploaded" });
      } catch (e) { console.error("answer_file_store_failed", String(e).slice(0, 200)); return c.json({ error: "file_store_failed", question_id: q.id }, 502, PRIVATE); }
      text = [text, `File: ${f.name}`].filter(Boolean).join(" ");
    }
    const r = await a.db.update<any>("customer_questions", `id=eq.${q.id}&scan_id=eq.${a.scan.id}&state=eq.open`,
      { answer: text.slice(0, 1000), answered_at: new Date().toISOString(), state: "answered", ...(fileId ? { answer_file_id: fileId } : {}) });
    n += r.length;
  }
  if (!n) return c.json({ error: "nothing_open" }, 409, PRIVATE);
  if (!inngestReady(c.env)) return c.json({ error: "durable_engine_not_connected" }, 503, PRIVATE);
  await inngest.send({ name: EVENTS.answersProvided, data: { scan_id: a.scan.id } });
  return c.json({ ok: true, answered: n, files: files.size, rescoring: true }, 202, PRIVATE);
});
/** What the rescore after answers is doing right now, from the rows it writes (rescore.ts). The brief page polls it. */
api.get("/scans/:id/rescore", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")) as Authorized | null; if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  if ((await accessFor(c, a)).access === "anon") return c.json({ error: "save_required" }, 403, PRIVATE);
  return c.json(await loadRescore(a.db, a.scan.id), 200, PRIVATE);
});

/** Operator: grow the Place Bank now, and read its size. */
api.post("/ops/harvest", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const cells = Number(c.req.query("cells") ?? 2); const count = Number(c.req.query("count") ?? 100);
  const ids = (c.req.query("cell_ids") ?? "").split(",").map((x) => x.trim()).filter((x) => /^[a-z_]+:[a-z_]+$/.test(x));
  if (c.req.query("mode") === "grow") {
    // Bank growth now (place-missions: coverage rotation on Exa + Wikidata), same caps as the 6-hourly run.
    const exa = Math.max(0, Math.min(3, Number(c.req.query("exa") ?? 3) || 0)); const wikidata = Math.max(0, Math.min(4, Number(c.req.query("wikidata") ?? 2) || 0));
    await inngest.send({ name: "prmonster/places.missions", data: { exa, wikidata } });
    return c.json({ ok: true, mode: "grow", exa, wikidata }, 202, PRIVATE);
  }
  if (c.req.query("mode") === "agent") {
    // Agent batch: one place_harvester task per cell (Exa search + contents through the exa:harvest pool), beside the Websets path.
    const db = new Db(c.env); const n = Math.max(1, Math.min(4, cells || 1));
    const rows = await db.select<{ id: string; segment: string; category: string }>("harvest_cells", ids.length ? `id=in.(${ids.map((x) => `"${x}"`).join(",")})&select=id,segment,category` : `select=id,segment,category&order=priority.asc,places_found.asc&limit=${n}`);
    const tasks: string[] = [];
    for (const cell of rows.slice(0, n)) {
      const [t] = await db.insert<{ id: string }>("agent_tasks", { scan_id: null, agent: "place_harvester", role: "matcher", round: 1, created_by: "system", max_turns: 10, cell_id: cell.id,
        goal: `Harvest every place in category "${cell.category}" that accepts submissions from "${cell.segment}" subjects, worldwide and by region.`, context: { subject: { segment: cell.segment, category: cell.category }, extra: null } });
      await inngest.send({ name: EVENTS.agentRun, data: { task_id: t.id } }); tasks.push(t.id);
    }
    return c.json({ ok: true, mode: "agent", cells: rows.slice(0, n).map((r) => r.id), tasks }, 202, PRIVATE);
  }
  await inngest.send({ name: EVENTS.harvestRequested, data: { cells, count, ...(ids.length ? { cell_ids: ids } : {}) } });
  return c.json({ ok: true, cells, count, cell_ids: ids }, 202, PRIVATE);
});
api.get("/ops/bank", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const db = new Db(c.env);
  // Paged past PostgREST's 1,000-row cap; total is the exact count (count=exact).
  const [total, rows] = await Promise.all([db.count("destinations"),
    db.selectAll<{ category: string | null; freshness_state: string; discovered_by: string | null; verify_status: string | null; segments: string[] | null; counted: boolean }>("destinations", "select=category,freshness_state,discovered_by,verify_status,segments,counted", { max: 100_000 })]);
  const by: Record<string, number> = {}; for (const r of rows) by[r.category ?? "seed"] = (by[r.category ?? "seed"] ?? 0) + 1;
  const tally = (f: (r: typeof rows[number]) => string) => rows.reduce<Record<string, number>>((m, r) => { const k = f(r); m[k] = (m[k] ?? 0) + 1; return m; }, {});
  return c.json({ total, read: rows.length, by_verify: tally((r) => r.verify_status ?? "unchecked"), untagged: rows.filter((r) => !(r.segments ?? []).length).length, counted: rows.filter((r) => r.counted).length, checked: rows.filter((r) => r.freshness_state === "checked").length, harvested: rows.filter((r) => r.discovered_by === "place_harvester" || r.discovered_by === "exa_websets").length,
    by_state: rows.reduce<Record<string, number>>((m, r) => { m[r.freshness_state] = (m[r.freshness_state] ?? 0) + 1; return m; }, {}), by_category: by }, 200, PRIVATE);
});

/** Operator: a brief's place counts as the page computes them now (named, shown bank, locked pool) plus a sample of the seeded places it reaches. Read-only. */
api.get("/ops/places/:id", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const db = new Db(c.env);
  const [scan] = await db.select<any>("scans", `id=eq.${id}&select=id,state,input_raw`); if (!scan) return c.json({ error: "no_scan" }, 404, PRIVATE);
  const [b] = await db.select<any>("briefs", `scan_id=eq.${id}&select=version,content->firm->profile,content->firm->places->matched_total&order=version.desc&limit=1`);
  if (!b?.profile) return c.json({ error: "not_a_firm_brief" }, 409, PRIVATE);
  const [view, bank] = await Promise.all([briefView(db, scan, "anon"), matchBank(db, b.profile)]);
  const v: any = view; const seeded = bank.places.filter((r: any) => r.verify_status === "verified" && (r.segments ?? []).length).slice(0, 10);
  const lockedIds = bank.locked.slice(0, 400).map((r) => r.id); const sample = lockedIds.length ? await db.select<any>("destinations", `id=in.(${lockedIds.filter((_, i) => i % 40 === 0).map((x) => `"${x}"`).join(",")})&select=name,official_url,category,place_type,segments,audience_topics,verify_status,discovered_by`) : [];
  return c.json({ version: b.version, profile: b.profile, stored_matched_total: b.matched_total, named: (v.named ?? []).length, pool: v.pool ?? null,
    bank: { shown: bank.places.length, verified_shown: bank.places.filter((r: any) => r.verify_status === "verified").length, locked: bank.locked.length, pool_total: bank.pool_total,
      locked_by_status: bank.locked.reduce<Record<string, number>>((m, r) => { const k = r.verify_status ?? "unchecked"; m[k] = (m[k] ?? 0) + 1; return m; }, {}) },
    sample_shown_verified: seeded.map((r: any) => ({ name: r.name, url: r.official_url, category: r.category })), sample_locked: sample }, 200, PRIVATE);
});

/** Operator: run the Profiles desk on an existing firm scan (own-site hero candidates + one profiles_desk agent task). */
api.post("/ops/profiles/:id", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const db = new Db(c.env);
  const [b] = await db.select<any>("briefs", `scan_id=eq.${id}&select=content&order=version.desc&limit=1`);
  const [scan] = await db.select<any>("scans", `id=eq.${id}&select=input_kind,input_normalized,subject_id`);
  if (!b?.content?.firm?.profile || !scan) return c.json({ error: "not_a_firm_brief" }, 409, PRIVATE);
  const host = scan.input_kind === "url" ? new URL(scan.input_normalized).hostname.replace(/^www\./, "") : null;
  const profile = b.content.firm.profile;
  // Who they are, as the scan settled it: confirmed pages and names, and where they are based (for the name-plus-location rule).
  const conf = await loadConfirmedIdentity(db, id).catch(() => null);
  const [sx] = await db.select<any>("scans", `id=eq.${id}&select=country,country_evidence`);
  const [subjRow] = scan.subject_id ? await db.select<any>("subjects", `id=eq.${scan.subject_id}&select=aliases`).catch(() => []) : [];
  const countryName = sx?.country ? (ct.getCountry(String(sx.country).toUpperCase())?.name ?? null) : null;
  const locations = [sx?.country_evidence?.city, countryName].filter((x): x is string => !!x);
  const anchors = conf?.urls ?? [];
  const subject = { input: scan.input_normalized, name: b.content.subject, host, anchor: anchors[0] ?? null, anchors, aliases: [...new Set([...(conf?.aliases ?? []), ...(subjRow?.aliases ?? [])])], locations,
    subject_id: scan.subject_id, profile, ...(conf ? { identity_confirmed: true } : {}) };
  if (c.req.query("social")) {
    // Direct run of the social finder (no LLM): finds, verifies and saves matched profiles; returns what it found and rejected.
    const exa = c.env.EXA_API_KEY ? new Exa(c.env.EXA_API_KEY, new BudgetGuard(db, "exa:free_scan", id), c.env.EXA_BASE_URL || undefined, decisionsConfig(c.env)) : null;
    const daytona = c.env.DAYTONA_API_KEY ? new Daytona(c.env.DAYTONA_API_KEY) : null;
    const own = ownHost(host, anchors);
    const plats = (c.req.query("platforms") ?? "").split(",").filter(Boolean) as Platform[];
    // ?own_site=1 with ?dry=1 tries the "Linked from your site" rule before its flag is on (nothing is saved on a dry run).
    const env = c.req.query("own_site") === "1" && c.req.query("dry") ? { ...c.env, PROFILES_OWN_SITE_LINK_ENABLED: "true" } as typeof c.env : c.env;
    const r = await findSocial(env, exa, daytona, { ...subject, host: own, siteUrl: own ? `https://${own}` : null }, { opKey: `ops-social:${id}:${Date.now()}`, platforms: plats.length ? plats : undefined, maxBrowser: Number(c.req.query("max_browser") ?? 6) });
    const saved = c.req.query("dry") ? [] : await recordSocial(db, r, { scanId: id, subjectId: scan.subject_id ?? null, deskJobId: null, foundBy: "profiles_desk", today: new Date().toISOString().slice(0, 10) });
    return c.json({ ok: true, subject: { name: subject.name, host: own, anchors, aliases: subject.aliases, locations }, lines: socialLines(r).split("\n"), saved,
      hits: r.hits.map(({ text, ...h }) => h), sources: r.sources, own_site_link: r.own_site_link, exa_calls: r.exa_calls, browser_reads: r.browser_reads, notes: r.notes }, 200, PRIVATE);
  }
  const exaImg = async (u: string) => { const k = c.env.EXA_API_KEY; if (!k) return [] as string[]; const r = await fetch("https://api.exa.ai/contents", { method: "POST", headers: { "x-api-key": k, "content-type": "application/json" }, body: JSON.stringify({ urls: [u], extras: { imageLinks: 10 } }) }); const d: any = await r.json(); const x = d.results?.[0]; return [x?.image, ...(x?.extras?.imageLinks ?? [])].filter(Boolean) as string[]; };
  const hero = host ? await siteHeroCandidates(db, c.env, id, `https://${host}`, exaImg).catch((e) => ({ error: String(e).slice(0, 200) })) : null;
  if (c.req.query("hero_only")) {
    // Re-derive the brief's hero from the candidates in place (no new brief version, no LLM).
    const rows = await db.select<any>("hero_candidates", `scan_id=eq.${id}&select=*&order=created_at.asc&limit=60`);
    const [lb] = await db.select<any>("briefs", `scan_id=eq.${id}&select=id,content&order=version.desc,created_at.desc&limit=1`);
    const d = heroDecision(profile.entity_kind ?? "unknown", scan.input_kind === "url", rows, profile);
    if (lb?.content?.firm && !(lb.content.firm.hero?.confirmed_by === "user_declined" && !rows.some((r: any) => r.chosen)))
      await db.update("briefs", `id=eq.${lb.id}`, { content: { ...lb.content, firm: { ...lb.content.firm, hero: d.hero, hero_candidates: d.candidates, hero_needs_confirmation: d.needs_confirmation } } });
    return c.json({ ok: true, hero, decided: d.hero }, 200, PRIVATE);
  }
  const [t] = await db.insert<{ id: string }>("agent_tasks", { scan_id: id, agent: "profiles_desk", role: "scout", round: 1, created_by: "chief_of_staff", max_turns: 8,
    goal: `Find ${b.content.subject} (${profile.one_line}) on every public platform. Segments: ${(profile.segments ?? []).join(", ")}. Regions: ${(profile.regions ?? []).join(", ")}.`, context: { subject, extra: null } });
  await inngest.send({ name: EVENTS.agentRun, data: { task_id: t.id } });
  return c.json({ ok: true, task_id: t.id, hero }, 202, PRIVATE);
});

/** Operator: the VPS browser's state as the Worker sees it (flags, URL host, the box's /health answer). */
api.get("/ops/runner", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const e = c.env as any; let host: string | null = null; try { host = e.RUNNER_URL ? new URL(e.RUNNER_URL).host : null; } catch { host = "bad RUNNER_URL"; }
  return c.json({ enabled: runnerOn(e), flag: e.RUNNER_ENABLED ?? null, profiles_flag: e.PROFILES_VPS_BROWSER ?? null, host, token_set: !!e.RUNNER_TOKEN, health: await new VpsBrowser(e).health() }, 200, PRIVATE);
});

/** Operator: read one page through one browser path (cf_browser | vps_browser | daytona | browserbase) and say whether it rendered or was blocked. */
api.post("/ops/browse-test", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const { url, via } = await c.req.json<{ url: string; via: string }>();
  if (!/^https:\/\//.test(String(url))) return c.json({ error: "bad_url" }, 400, PRIVATE);
  const t0 = Date.now();
  try {
    if (via === "vps_browser") {
      const v = new VpsBrowser(c.env as any); if (!v.on) return c.json({ via, url, ok: false, why: "runner off (RUNNER_ENABLED / RUNNER_URL / RUNNER_TOKEN)" }, 200, PRIVATE);
      const r = await vpsRead(v, url);
      return c.json({ via, url, ok: !r.blocked, blocked: r.blocked ?? null, status: r.status ?? null, final_url: r.finalUrl ?? null, title: r.title, chars: r.text.length, sample: r.text.slice(0, 400), ms: Date.now() - t0 }, 200, PRIVATE);
    }
    const r = via === "cf_browser" ? await cfBrowserRead(c.env, url) : via === "daytona" ? (c.env.DAYTONA_API_KEY ? await daytonaRead(new Daytona(c.env.DAYTONA_API_KEY), url, true) : null)
      : via === "browserbase" ? await browserbaseRead(c.env, url) : null;
    if (!r) return c.json({ via, url, ok: false, why: via === "cf_browser" ? "no BROWSER binding" : `${via} not configured`, flags: sourcesOn(c.env) }, 200, PRIVATE);
    return c.json({ via, url, ok: !r.blocked, blocked: r.blocked ?? null, title: r.title, chars: r.text.length, sample: r.text.slice(0, 400), ms: Date.now() - t0 }, 200, PRIVATE);
  } catch (e) { return c.json({ via, url, ok: false, error: String(e instanceof Error ? e.message : e).slice(0, 300), ms: Date.now() - t0 }, 200, PRIVATE); }
});

/** Operator: DRY RUN of the Place Verifier on one Place Bank row (freshness path when its status is a settled one): gathers,
 *  judges and decides exactly as place-verify-batch does, returns the verdict, and never saves it. Exa and StaRouter calls
 *  go through the usual budget guard and meter. */
api.post("/ops/verify-test", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const { id } = await c.req.json<{ id: string }>().catch(() => ({ id: "" }));
  if (!/^[0-9a-f-]{36}$/.test(String(id))) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const env = c.env as any; const db = new Db(c.env); const t0 = Date.now();
  const rows = await db.select<any>("destinations", `id=eq.${id}&select=${PLACE_COLS}`); if (!rows.length) return c.json({ error: "not_found" }, 404, PRIVATE);
  const exa = c.env.EXA_API_KEY ? new Exa(c.env.EXA_API_KEY, new BudgetGuard(db, "exa:harvest"), env.EXA_BASE_URL || undefined, decisionsConfig(env)) : null;
  const renderer = runnerOn(env) ? pickRenderer(env, 0) : null;
  try {
    const r = await verifyBatch(rows.map(toPlaceIn), { exa, llm: makeLlm(c.env, new LlmMeter(db, null, "other")), renderer, opKey: `pvt:${id}:${Date.now()}`, group: 1 });
    const v = r.verdicts[0]; const g = r.gathered[0];
    return c.json({ dry_run: true, saved: false, id, name: rows[0].name, prior_status: rows[0].verify_status, decisions_on: !!exa?.decisions.on, verdict: { status: v.status, open_state: v.open_state, quote: v.quote, evidence_url: v.evidence_url, deadline_at: v.deadline_at, reasons: v.reasons, method: v.method },
      pages: g.pages.map((p) => `${p.via}:${p.status}:${p.final_url ?? p.url}:${p.text.length}`), indexed: (g.indexed ?? []).map((d) => `${d.url} ${d.published ?? "undated"}${d.stale ? " stale" : ""}`), evidence: r.evidence, llm_calls: r.llm_calls, errors: r.errors, ms: Date.now() - t0 }, 200, PRIVATE);
  } finally { await renderer?.close(); }
});

/** Operator: DRY RUN of the fit sweep (old path, no Exa) on up to `limit` places of one scan; reports which model answered each
 * StaRouter call. Reads opportunities and the latest brief's profile; never writes a rating (the update is captured, not sent). */
api.post("/ops/fit-test", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const { scan_id, limit } = await c.req.json<{ scan_id: string; limit?: number }>().catch(() => ({ scan_id: "", limit: 3 }));
  if (!/^[0-9a-f-]{36}$/.test(String(scan_id))) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const db = new Db(c.env); const t0 = Date.now(); const n = Math.max(1, Math.min(6, Number(limit) || 3));
  const [b] = await db.select<any>("briefs", `scan_id=eq.${scan_id}&select=content&order=version.desc,created_at.desc&limit=1`);
  const profile = b?.content?.firm?.profile; if (!profile?.one_line) return c.json({ error: "no_profile" }, 409, PRIVATE);
  const subject = typeof b.content.subject === "string" ? b.content.subject : (b.content.subject?.name ?? "");
  const real = makeLlm(c.env, new LlmMeter(db, null, "other")); const calls: { alias: string; model: string | null; downgraded?: boolean; error?: string }[] = [];
  const llm = { configured: real.configured, async json<T>(req: any) { try { const r = await real.json<T>(req); calls.push({ alias: req.alias, model: r.model, downgraded: r.downgraded }); return r; } catch (e) { calls.push({ alias: req.alias, model: null, error: String(e).slice(0, 160) }); throw e; } } };
  const writes: any[] = [];
  const dry = { select: async (t: string, q: string) => (await db.select<any>(t, q)).slice(0, n), update: async (_t: string, q: string, patch: any) => { writes.push({ q, patch }); return []; } } as unknown as Db;
  const r = await fitSweep(dry, llm, null, scan_id, subject, profile, { all: true });
  return c.json({ dry_run: true, saved: false, scan_id, subject, places: n, calls, ratings: writes.map((w) => ({ id: /id=eq\.([0-9a-f-]+)/.exec(w.q)?.[1], fit: w.patch.fit_score, readiness: w.patch.readiness, note: String(w.patch.critic_note ?? "").slice(0, 200) })), sweep: { rated: r.rated, failed: r.failed, llm_calls: r.llm_calls }, ms: Date.now() - t0 }, 200, PRIVATE);
});

/** Operator: one approval digest through the live sender (Novu when NOVU_ENABLED, else Resend) for one subject's pending
 * cards, always to the operator inbox OPS_DIGEST_TO, never to the owner. Writes nothing (no approval_digests row). */
const OPS_DIGEST_TO = "founder@stauniverse.tech";
api.post("/ops/digest-test", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const { subject_id } = await c.req.json<{ subject_id: string }>().catch(() => ({ subject_id: "" }));
  if (!/^[0-9a-f-]{36}$/.test(String(subject_id))) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const db = new Db(c.env);
  const [s] = await db.select<any>("subjects", `id=eq.${subject_id}&select=display_name`); if (!s) return c.json({ error: "no_subject" }, 404, PRIVATE);
  const rows = await db.select<any>("approvals", `subject_id=eq.${subject_id}&state=eq.pending&select=ref_id,title,summary,kind,route_kind,expires_at&order=route_rank.asc,requested_at.asc&limit=50`);
  const items = await labelItems(db, rows.map(digestItem));
  if (!items.length) return c.json({ error: "nothing_pending" }, 409, PRIVATE);
  const n = digestNotifier(c.env);
  const r = await n.digest(OPS_DIGEST_TO, { subjectName: String(s.display_name ?? ""), items, link: `${PUBLIC_ORIGIN}/app/review` }, `digest-test-${subject_id}-${Date.now()}`);
  return c.json({ to: OPS_DIGEST_TO, items: items.length, provider: n.provider, ...r }, r.ok ? 200 : 502, PRIVATE);
});

/** Operator: re-run the Outlet-fit Critic (agent + fit sweep) on a finished firm scan; ratings land on the latest brief in place. ?agent=0 skips the agent. */
api.post("/ops/critic/:id", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  await inngest.send({ name: "prmonster/fit.refresh", data: { scan_id: id, agent: c.req.query("agent") !== "0" } });
  return c.json({ ok: true, scan_id: id }, 202, PRIVATE);
});

/** Operator: re-run the Picture desk on a finished firm scan; the hero is re-derived on the latest brief in place (no text change). */
api.post("/ops/picture/:id", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const ids = await inngest.send({ name: EVENTS.pictureRequested, data: { scan_id: id } });
  return c.json({ ok: true, event: ids }, 202, PRIVATE);
});
/** Operator: StaRouter's model list (to confirm the vision alias), and an optional one-image vision probe. */
api.get("/ops/starouter/models", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const base = (c.env.STAROUTER_BASE_URL || "https://starouter.lovable.app/api/public/v1").replace(/\/$/, "");
  const r = await fetch(`${base}/models`, { headers: { authorization: `Bearer ${c.env.STAROUTER_API_KEY}` } });
  const models = await r.json().catch(() => null);
  let probe: unknown = null; const img = c.req.query("image");
  if (img) {
    const t0 = Date.now();
    const p = await fetch(`${base}/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${c.env.STAROUTER_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ model: c.req.query("model") || "vision", max_tokens: 120, temperature: 0, messages: [{ role: "user", content: [{ type: "text", text: "In ten words, what does this image show?" }, { type: "image_url", image_url: { url: c.req.query("inline") ? ((await inlineImage(img)) ?? img) : img } }] }] }) });
    const j: any = await p.json().catch(() => null);
    probe = { status: p.status, model: p.headers.get("x-starouter-model"), ms: Date.now() - t0, text: j?.choices?.[0]?.message?.content ?? j };
  }
  return c.json({ status: r.status, models, probe }, 200, PRIVATE);
});

/** Operator: rewrite a firm brief from the team's existing findings (new version; no new research). Runs on Inngest (firm-recompose). ?reclassify=1 re-derives the profile from the confirmed identity. */
api.post("/ops/recompose/:id", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const ids = await inngest.send({ name: EVENTS.recomposeRequested, data: { scan_id: id, reclassify: !!c.req.query("reclassify"), questions: !!c.req.query("questions") } });
  return c.json({ ok: true, event: ids }, 202, PRIVATE);
});

/**
 * Operator: re-cluster a scan's "Which one is you?" results (read-only). Reads the stored result pages again, describes each
 * (name as written, role, organisation, place, birth date) and clusters them as the identity stop now does.
 */
api.post("/ops/identity-cluster/:id", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const db = new Db(c.env);
  const [ev] = await db.select<{ data: any }>("scan_events", `scan_id=eq.${id}&stage=eq.identity_candidates&select=data&order=seq.asc&limit=1`);
  const [scan] = await db.select<any>("scans", `id=eq.${id}&select=input_raw`);
  const stored: any[] = ev?.data?.candidates ?? []; if (!stored.length || !scan) return c.json({ error: "no_identity_stop" }, 409, PRIVATE);
  const urls = [...new Set(stored.flatMap((x) => x.urls ?? [x.url]))].slice(0, 8);
  const exa = c.env.EXA_API_KEY ? new Exa(c.env.EXA_API_KEY, new BudgetGuard(db, "exa:free_scan", id), c.env.EXA_BASE_URL || undefined, decisionsConfig(c.env)) : null;
  const pages: any[] = exa ? await exa.contents(`${id}:ops-identity-cluster:${Date.now()}`, urls, { imageLinks: 3 }) : [];
  const hits = urls.map((u) => { const p = pages.find((x) => x.url === u || x.id === u); return { url: u, title: p?.title ?? null, text: String(p?.text ?? ""), image: [p?.image, ...(p?.extras?.imageLinks ?? [])].find((x) => thumbOk(x)) ?? null }; });
  const llm = makeLlm(c.env, new LlmMeter(db, id, "other"));
  const r = await llm.json<any>({ alias: "json", schemaName: "identity", maxTokens: 1400, schema: IDENTITY_SCHEMA, messages: [{ role: "system", content: identityPrompt(false) },
    { role: "user", content: `Input: ${scan.input_raw}\nOwned or confirmed page title: n/a\nOwned or confirmed page text:\n\n\nSearch results:\n${hits.map((h, i) => `[${i}] ${h.title} (${h.url}) ${h.text.replace(/\s+/g, " ").slice(0, 400)}`).join("\n")}` }] });
  const described = describedCandidates(r.data.results ?? [], hits);
  const qids = await wikiQids(urls);
  const { options, person, set_aside } = identityOptions(described.map((d) => { const h = hits.find((x) => x.url === d.url)!; return { ...d, text: h.text, image: h.image, qid: qids[d.url] ?? null }; }), { kind: r.data.kind ?? null, input: scan.input_raw, max: 5 });
  return c.json({ stored: stored.length, described, qids, subject_person: person, options, set_aside }, 200, PRIVATE);
});

const inngestHandler = serve({ client: inngest, functions: [...functions, ...firmFunctions, ...appFunctions, ...submissionFunctions, ...deskFunctions, ...sendFunctions, ...ladderFunctions, ...impactFunctions] });
api.on(["GET", "POST", "PUT"], "/inngest", (c) => {
  if (!c.env.INNGEST_SIGNING_KEY && c.env.INNGEST_DEV !== "1") return c.json({ error: "durable_engine_not_connected", detail: "Set INNGEST_SIGNING_KEY and INNGEST_EVENT_KEY, then sync this URL in Inngest." }, 503);
  return inngestHandler(c);
});


/** Ops: where is this subject based? Re-reads explicit location statements on the scan's confirmed pages (locate.ts) and updates the scan. */
api.post("/ops/locate/:id", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
  const db = new Db(c.env);
  const [before] = await db.select<any>("scans", `id=eq.${id}&select=country,timezone,ip_country,country_source`);
  const after = await locateScan(db, id);
  return c.json({ before, after, today: todayLine(clock(new Date(), (after as any).country ?? null, (after as any).timezone ?? null)) }, 200, PRIVATE);
});

/** Ops: read one file with the live parsers (no scan) and ask for the subject options in one call. For the file-type test matrix. */
api.post("/ops/read-file", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const form = await c.req.parseBody(); const f = form["file"]; if (!(f instanceof File)) return c.json({ error: "file_required" }, 400, PRIVATE);
  const buf = new Uint8Array(await f.arrayBuffer()); const sn = await sniffFile(buf, f.name, f.type);
  if (!sn.ok) return c.json({ sniff: sn }, 415, PRIVATE);
  const db = new Db(c.env); const llm = makeLlm(c.env, new LlmMeter(db, null, "other"));
  const t0 = Date.now(); const x = await extractFile(c.env, llm, c.env.DAYTONA_API_KEY ? new Daytona(c.env.DAYTONA_API_KEY) : null, { name: f.name, ext: sn.ext, mime: sn.mime, family: sn.family }, buf);
  const ms = Date.now() - t0;
  const decide = form["decide"] === "1" && x.ok ? await proposeFallback(llm, [{ name: f.name, text: x.text }]).catch((e) => ({ error: String(e).slice(0, 200) })) : null;
  return c.json({ sniff: sn, ok: x.ok, parser: x.parser, pages: x.pages, chars: x.text.length, warnings: x.warnings, error: x.error ?? null, image_kind: x.image_kind ?? null, llm_calls: x.llm_calls + (decide ? 1 : 0), ms, head: x.text.slice(0, 1200), decide }, 200, PRIVATE);
});
api.get("/files/accept", (c) => c.json({ accept: ACCEPT, max_bytes: MAX_FILE_BYTES }, 200, { "cache-control": "public, max-age=3600" }));

/** Ops: reverse image search on a stored image (a scan's hero candidate or uploaded file). Reports not_configured until a provider key + flag exist. */
api.post("/ops/reverse-image", async (c) => {
  if (!(await debugOk(c))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const body = await c.req.json<{ image_url?: string }>().catch(() => ({} as { image_url?: string }));
  if (!body.image_url || !/^https:\/\//.test(body.image_url)) return c.json({ error: "image_url_required" }, 400, PRIVATE);
  const r = await fetch(body.image_url); if (!r.ok) return c.json({ error: `image_${r.status}` }, 502, PRIVATE);
  const buf = new Uint8Array(await r.arrayBuffer());
  return c.json({ provider: reverseProvider(c.env), result: await reverseImageSearch(c.env, buf, body.image_url) }, 200, PRIVATE);
});
