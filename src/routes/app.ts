/**
 * /api/app: thin owner-only routes for the approval queue and the stop switch (blueprint 33 §2.2, §4.6).
 * Off unless APP_APPROVALS_ENABLED="true" (wrangler var, default unset = off): every route answers 404 app_off.
 *   GET  /subjects/:id/approvals        pending cards, in route order (listings first, journalists last)
 *   POST /approvals/:id/decide          { decision: approved|rejected, shown_hash, reason? } binds to the hash shown
 *   POST /subjects/:id/stop             { reason? } revoke mandate + stop everything (DB first, then the Inngest event)
 *   POST /subjects/:id/resume           clears the tenant kill switch only (a new mandate is still needed)
 */
import { Hono } from "hono";
import type { Env } from "../env";
import { currentUser, type User } from "../lib/auth";
import { Db } from "../lib/db";
import { decideApproval, type ApprovalRow, type QueueDb, type Send } from "../lib/approvals";
import { byRoute } from "../lib/routes";
import { resumeSubject, stopSubject, userOwnsSubject } from "../lib/subject";
import { inngest, setRuntimeEnv } from "../inngest/client";

export interface AppDeps { db: (env: Env) => QueueDb; user: (c: any) => Promise<User | null>; send: (env: Env) => Send }
export const defaultDeps: AppDeps = {
  db: (env) => new Db(env),
  user: (c) => currentUser(c),
  send: (env) => (e) => { setRuntimeEnv(env); return inngest.send(e); },
};

const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const UUID = /^[0-9a-f-]{36}$/i;
export const appEnabled = (env: Pick<Env, "APP_APPROVALS_ENABLED">) => env.APP_APPROVALS_ENABLED === "true";

export function makeAppRoutes(deps: AppDeps = defaultDeps) {
  const r = new Hono<{ Bindings: Env }>();
  r.use("*", async (c, next) => { if (!appEnabled(c.env)) return c.json({ error: "app_off" }, 404, PRIVATE); await next(); });

  r.get("/subjects/:id/approvals", async (c) => {
    const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
    const u = await deps.user(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
    const db = deps.db(c.env);
    if (!(await userOwnsSubject(db, id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
    const rows = await db.select<ApprovalRow & { requested_at?: string; summary?: string | null }>("approvals",
      `subject_id=eq.${id}&state=eq.pending&select=id,kind,ref_id,payload_hash,state,route_kind,route_rank,title,summary,expires_at,requested_at&limit=200`);
    const items = rows.map((x) => ({ ...x, created_at: x.requested_at })).sort(byRoute).map(({ created_at: _c, ...x }) => x);
    return c.json({ items }, 200, PRIVATE);
  });

  r.post("/approvals/:id/decide", async (c) => {
    const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
    const b = await c.req.json<{ decision?: string; shown_hash?: string; reason?: string }>().catch(() => ({} as Record<string, string | undefined>));
    if (b.decision !== "approved" && b.decision !== "rejected") return c.json({ error: "bad_decision" }, 400, PRIVATE);
    if (typeof b.shown_hash !== "string" || !b.shown_hash) return c.json({ error: "bad_hash" }, 400, PRIVATE);
    const u = await deps.user(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
    const db = deps.db(c.env);
    const [a] = await db.select<{ subject_id: string }>("approvals", `id=eq.${id}&select=subject_id`);
    if (!a || !(await userOwnsSubject(db, a.subject_id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
    const res = await decideApproval(db, deps.send(c.env), { approvalId: id, userId: u.id, decision: b.decision, shownHash: b.shown_hash, via: "app",
      reason: typeof b.reason === "string" ? b.reason.slice(0, 500) : undefined });
    if (!res.ok) return c.json({ error: res.error }, res.error === "not_found" ? 404 : 409, PRIVATE);
    return c.json({ ok: true, state: res.row.state }, 200, PRIVATE);
  });

  r.post("/subjects/:id/stop", async (c) => {
    const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
    const u = await deps.user(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
    const db = deps.db(c.env);
    if (!(await userOwnsSubject(db, id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
    const b = await c.req.json<{ reason?: string }>().catch(() => ({} as { reason?: string }));
    const counts = await stopSubject(db, deps.send(c.env), id, (typeof b.reason === "string" && b.reason.slice(0, 200)) || "revoked by customer", `user:${u.id}`);
    return c.json({ ok: true, counts }, 200, PRIVATE);
  });

  r.post("/subjects/:id/resume", async (c) => {
    const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "bad_id" }, 400, PRIVATE);
    const u = await deps.user(c); if (!u) return c.json({ error: "signed_out" }, 401, PRIVATE);
    const db = deps.db(c.env);
    if (!(await userOwnsSubject(db, id, u.id))) return c.json({ error: "not_found" }, 404, PRIVATE);
    return c.json({ ok: await resumeSubject(db, deps.send(c.env), id, `user:${u.id}`) }, 200, PRIVATE);
  });
  return r;
}
export const appRoutes = makeAppRoutes();
