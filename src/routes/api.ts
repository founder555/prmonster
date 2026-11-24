import { makeLlm } from "../lib/llm";
import { buildStrategy } from "../agents/strategy";
import { Hono, type Context } from "hono";
import { serve } from "inngest/hono";
import type { Env } from "../env";
import { Db, DbError, audit } from "../lib/db";
import { newToken, newTraceId, sha256Hex } from "../lib/crypto";
import { parseScanInput } from "../lib/input";
import { EVENTS, inngest, setRuntimeEnv } from "../inngest/client";
import { functions } from "../inngest/scan";
import { clearSession, currentUser, emailMatchesHost, setSession, startSignIn, validEmail } from "../lib/auth";

type C = Context<{ Bindings: Env }>;
export const api = new Hono<{ Bindings: Env }>();

const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const inngestReady = (env: Env) => !!(env.INNGEST_EVENT_KEY && env.INNGEST_SIGNING_KEY);

api.use("*", async (c, next) => { setRuntimeEnv(c.env); await next(); });

api.get("/health", async (c) => {
  let db = false; try { db = await new Db(c.env).health(); } catch { db = false; }
  return c.json({ ok: db, service: "prmonster", db, durable_engine: inngestReady(c.env), llm: !!c.env.STAROUTER_API_KEY, research: !!c.env.EXA_API_KEY,
    abuse_protection: { turnstile: !!c.env.TURNSTILE_SECRET_KEY, rate_limit: !!c.env.SCAN_LIMITER } }, db ? 200 : 503);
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
  let body: { input?: unknown; turnstile_token?: string; country?: string };
  try { body = await c.req.json(); } catch { return c.json({ error: "json_required" }, 400, PRIVATE); }
  if (!(await turnstileOk(c, body.turnstile_token))) return c.json({ error: "challenge_failed" }, 403, PRIVATE);
  const input = parseScanInput(body.input);
  if ("error" in input) return c.json({ error: input.error }, 400, PRIVATE);
  const country = (body.country ?? c.req.header("cf-ipcountry") ?? "").toUpperCase().slice(0, 2) || null;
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
  let dispatched = false;
  if (inngestReady(c.env)) {
    try { await inngest.send({ name: EVENTS.scanRequested, data: { scan_id: row.scan_id }, id: `scan-${row.scan_id}` }); dispatched = true;
      await db.update("scans", `id=eq.${row.scan_id}`, { state: "queued" }); }
    catch { /* stays 'accepted'; the outbox sweeper dispatches it */ }
  } else {
    await db.rpc("append_scan_event", { p_scan: row.scan_id, p_kind: "warning", p_stage: "intake", p_message: "Saved. Research starts once the background engine is connected.", p_data: { reason: "durable_engine_not_connected" } });
  }
  return c.json({ scan_id: row.scan_id, token, state: dispatched ? "queued" : "accepted", dispatched,
    result_url: `/scan/${row.scan_id}#t=${token}`, trace_id: traceId }, 201, PRIVATE);
});

async function authorizeScan(c: C, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const token = c.req.header("x-scan-token") ?? c.req.query("t");
  if (!token || token.length < 32) return null;
  const db = new Db(c.env);
  const rows = await db.rpc<{ id: string; state: string; state_reason: string | null; input_raw: string; created_at: string; completed_at: string | null; trace_id: string }[]>(
    "scan_by_token", { p_scan: id, p_token_hash: await sha256Hex(token) });
  return rows[0] ? { db, scan: rows[0] } : null;
}

api.get("/scans/:id", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const [events, briefs] = await Promise.all([
    a.db.select("scan_events", `scan_id=eq.${a.scan.id}&select=seq,kind,stage,message,data,created_at&order=seq.asc&limit=200`),
    a.db.select("briefs", `scan_id=eq.${a.scan.id}&select=id,version,state,content,created_at&order=version.desc&limit=1`),
  ]);
  const { trace_id: _t, ...scan } = a.scan;
  return c.json({ scan, events, brief: briefs[0] ?? null }, 200, PRIVATE);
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

api.post("/scans/:id/identity", async (c) => {
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const { url } = await c.req.json<{ url?: string }>().catch(() => ({ url: undefined }));
  const input = parseScanInput(url); if ("error" in input || input.kind !== "url") return c.json({ error: "url_required" }, 400, PRIVATE);
  if (a.scan.state !== "awaiting_information") return c.json({ error: "not_waiting" }, 409, PRIVATE);
  if (!inngestReady(c.env)) return c.json({ error: "durable_engine_not_connected" }, 503, PRIVATE);
  await inngest.send({ name: EVENTS.identityProvided, data: { scan_id: a.scan.id, url: input.normalized } });
  await audit(a.db, { actor: "visitor:capability", action: "scan.identity_provided", entity: "scan", entity_id: a.scan.id, scan_id: a.scan.id });
  return c.json({ ok: true }, 202, PRIVATE);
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
  const r = await startSignIn(c.env, email.trim().toLowerCase(), new URL(c.req.url).origin);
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
  const r = await buildStrategy(db, makeLlm(c.env), b.id);
  return c.json(r, r.ok ? 200 : 502, PRIVATE);
});
api.post("/scans/:id/claim", async (c) => {
  const u = await currentUser(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
  const a = await authorizeScan(c, c.req.param("id")); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const verified = a.scan.input_raw ? emailMatchesHost(u.email, a.scan.input_raw.startsWith("http") ? a.scan.input_raw : `https://${a.scan.input_raw}`) : false;
  try {
    const [r] = await a.db.rpc<{ scan_id: string; subject_id: string | null; subject_owned: boolean }[]>("claim_scan",
      { p_scan: a.scan.id, p_token_hash: await sha256Hex(c.req.header("x-scan-token") ?? c.req.query("t") ?? ""), p_user: u.id, p_verified: verified });
    return c.json({ ok: true, verified, subject_owned: r?.subject_owned ?? false }, 200, PRIVATE);
  } catch (e) {
    if (e instanceof DbError && e.code === "PM409") return c.json({ error: "claimed_by_other" }, 409, PRIVATE);
    if (e instanceof DbError && e.code === "PM404") return c.json({ error: "not_found" }, 404, PRIVATE);
    throw e;
  }
});

const inngestHandler = serve({ client: inngest, functions });
api.on(["GET", "POST", "PUT"], "/inngest", (c) => {
  if (!c.env.INNGEST_SIGNING_KEY && c.env.INNGEST_DEV !== "1") return c.json({ error: "durable_engine_not_connected", detail: "Set INNGEST_SIGNING_KEY and INNGEST_EVENT_KEY, then sync this URL in Inngest." }, 503);
  return inngestHandler(c);
});

/** TEMP operator diagnostics, guarded by DEBUG_TOKEN secret. Removed after debugging. */
api.get("/_debug/inngest", async (c) => {
  const env = c.env as Env & { DEBUG_TOKEN?: string; INNGEST_ENV?: string };
  if (!env.DEBUG_TOKEN || c.req.header("x-debug-token") !== env.DEBUG_TOKEN) return c.json({ error: "not_found" }, 404);
  const sk = env.INNGEST_SIGNING_KEY ?? ""; const auth = { authorization: `Bearer ${sk}` };
  const out: Record<string, unknown> = { signing_prefix: sk.slice(0, 13), signing_len: sk.length, event_key_len: (env.INNGEST_EVENT_KEY ?? "").length,
    INNGEST_DEV: env.INNGEST_DEV ?? null, INNGEST_ENV: env.INNGEST_ENV ?? null };
  const ev = c.req.query("event");
  if (ev) { const r = await fetch(`https://api.inngest.com/v1/events/${ev}/runs`, { headers: auth }); out.runs = { status: r.status, body: (await r.text()).slice(0, 3000) }; }
  const path = c.req.query("path");
  if (path) { const r = await fetch(`https://api.inngest.com${path}`, { method: c.req.query("method") ?? "GET", headers: { ...auth, "content-type": "application/json" }, body: c.req.query("body") || undefined }); out.proxy = { status: r.status, body: (await r.text()).slice(0, 60000) }; }
  const name = c.req.query("name");
  if (name) { const r = await fetch(`https://api.inngest.com/v1/events?name=${encodeURIComponent(name)}&limit=5`, { headers: auth }); out.events = { status: r.status, body: (await r.text()).slice(0, 3000) }; }
  if (c.req.query("send") === "1") { try { out.send = await inngest.send({ name: "prmonster/debug.ping", data: { at: Date.now() } }); } catch (e) { out.send_error = String(e); } }
  return c.json(out, 200, PRIVATE);
});
