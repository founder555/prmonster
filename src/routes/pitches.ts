import { Hono, type Context } from "hono";
import { readOnlyBody, subjectActive } from "../lib/workspaces";
import type { Env } from "../env";
import { Db, audit } from "../lib/db";
import { currentUser, type User } from "../lib/auth";
import { inngest } from "../inngest/client";
import { PITCH_EVENT, approvePitch, createPitch, editPitch, ownedPitch, pitchView, rejectPitch } from "../agents/firm/pitch-service";

/**
 * Pitch Desk API (owner only; 404 for anything the signed-in user does not own). Nothing here sends.
 *   POST /api/pitches              {brief_id, place:{index}|{url}} -> 202 {id, state:"draft"}; the writer runs on Inngest
 *   GET  /api/pitches/:id          the draft, claims with sources, body_hash
 *   POST /api/pitches/:id/approve  {body_hash, accept_placeholders?} -> approved_at set (still no send)
 *   POST /api/pitches/:id/edit     {parts:[{key,text}]} -> back to awaiting_approval, approval cleared
 *   POST /api/pitches/:id/reject   {reason?} -> cancelled
 * Off unless PITCH_DESK_ENABLED="true".
 */
export interface PitchDeps { db: (env: Env) => Db; user: (c: Context<{ Bindings: Env }>) => Promise<User | null>; send: (e: { name: string; data: unknown; id?: string }) => Promise<unknown> }
const PRIVATE = { "cache-control": "no-store" };
export function pitchApi(deps: PitchDeps = { db: (env) => new Db(env), user: currentUser, send: (e) => inngest.send(e) }) {
  const app = new Hono<{ Bindings: Env }>();
  app.use("*", async (c, next) => { if (c.env.PITCH_DESK_ENABLED !== "true") return c.json({ error: "not_found" }, 404); await next(); });
  const who = async (c: Context<{ Bindings: Env }>) => { const u = await deps.user(c); return u; };
  const json = async (c: Context) => { try { return await c.req.json(); } catch { return {}; } };
  app.post("/", async (c) => {
    const u = await who(c); if (!u) return c.json({ error: "sign_in_required" }, 401, PRIVATE);
    const db = deps.db(c.env); const r = await createPitch(db, u.id, await json(c));
    if (r.status !== 202) return c.json({ error: r.error }, r.status, PRIVATE);
    await deps.send({ name: PITCH_EVENT, data: { outreach_id: r.id }, id: `pitch-${r.id}` });
    await audit(db, { actor: `user:${u.id}`, action: "pitch.requested", entity: "outreach", entity_id: r.id }).catch(() => {});
    return c.json({ id: r.id, status: r.state, place: r.place }, 202, PRIVATE);
  });
  const load = async (c: Context<{ Bindings: Env }>) => {
    const u = await who(c); if (!u) return { res: c.json({ error: "sign_in_required" }, 401, PRIVATE) };
    const db = deps.db(c.env); const o = await ownedPitch(db, u.id, c.req.param("id") ?? "");
    if (!o) return { res: c.json({ error: "not_found" }, 404, PRIVATE) };
    return { u, db, o };
  };
  app.get("/:id", async (c) => { const x = await load(c); if ("res" in x) return x.res; return c.json(pitchView(x.o), 200, PRIVATE); });
  const act = (name: "approve" | "edit" | "reject") => async (c: Context<{ Bindings: Env }>) => {
    const x = await load(c); if ("res" in x) return x.res;
    // View only workspace (over the plan's workspaces): drafts stay readable, nothing is approved or edited.
    if (name !== "reject" && x.o.subject_id && !(await subjectActive(x.db as never, x.o.subject_id, x.u.id))) return c.json(await readOnlyBody(x.db as never, x.u.id), 402, PRIVATE);
    const body = await json(c);
    const r: any = name === "approve" ? await approvePitch(x.db, x.u.id, x.o, body) : name === "edit" ? await editPitch(x.db, x.o, body, deps.send as any) : await rejectPitch(x.db, x.o, body);
    if (r.status === 200) await audit(x.db, { actor: `user:${x.u.id}`, action: `pitch.${name}`, entity: "outreach", entity_id: x.o.id }).catch(() => {});
    const { status, ...rest } = r;
    return c.json(status === 200 ? rest.view : rest, status, PRIVATE);
  };
  app.post("/:id/approve", act("approve")); app.post("/:id/edit", act("edit")); app.post("/:id/reject", act("reject"));
  return app;
}
export const pitches = pitchApi();
