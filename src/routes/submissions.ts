/**
 * /api/submissions: the Submission Desk.
 *   POST /plan          { scan_id, destination_id, mode?: "dry_run" | "live", approved_fields?, draft_ref? } -> queues a plan (one browser
 *                       at a time on Inngest). Operator token or the scan's owner. Only verified, routable places.
 *   GET  /:id           the submission, its plan (fields, questions, stops) and proof rows. Operator or owner.
 *   POST /:id/approve   { stops_approved?: string[] } owner only: records approved_at + the payload hash of the exact values,
 *                       then queues the run. The run presses submit only if liveGate passes (mandate, approval, stops,
 *                       SUBMISSIONS_LIVE); otherwise it is a dry run (fill + screenshot, never submit).
 * Off (404) unless SUBMISSION_DESK_ENABLED="true".
 */
import { Hono, type Context } from "hono";
import type { Env } from "../env";
import { Db, audit } from "../lib/db";
import { currentUser } from "../lib/auth";
import { sha256Hex } from "../lib/crypto";
import { inngest } from "../inngest/client";
import { SUBMISSION_EVENTS } from "../inngest/submissions";
import { approvalPayload, HANDOFF_ONLY, type SubjectKey } from "../agents/firm/submit-form";
import { debugOk } from "./api";
import { closeItemCard } from "../lib/approvals";

export const submissions = new Hono<{ Bindings: Env }>();
const PRIVATE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHOWABLE = new Set(["listing_directory", "launch_showcase", "review_platform", "marketplace", "community", "award", "gallery_exhibition"]);
const FIELD_KEYS = new Set<SubjectKey>(["product_name", "website_url", "contact_email", "contact_name", "tagline", "short_description", "long_description", "category", "tags", "pricing_model", "country", "city", "twitter_url", "linkedin_url", "github_url", "app_store_url", "play_store_url", "launch_date", "company_name", "maker_role", "video_url"]);
type C = Context<{ Bindings: Env }>;
const on = (c: C) => (c.env as any).SUBMISSION_DESK_ENABLED === "true";

/** Who may act on a scan: the operator token, or the signed-in owner of the scan. */
async function access(c: C, db: Db, scanId: string): Promise<{ ops: boolean; userId: string | null; scan: any } | null> {
  const [scan] = await db.select<any>("scans", `id=eq.${scanId}&select=id,subject_id,owner_user_id`); if (!scan) return null;
  if (await debugOk(c)) return { ops: true, userId: null, scan };
  const u = await currentUser(c); if (u && scan.owner_user_id && u.id === scan.owner_user_id) return { ops: false, userId: u.id, scan };
  return null;
}

submissions.post("/plan", async (c) => {
  if (!on(c)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const b = await c.req.json<any>().catch(() => ({}));
  const scanId = String(b.scan_id ?? ""); const destId = String(b.destination_id ?? "");
  if (!UUID.test(scanId) || !UUID.test(destId)) return c.json({ error: "bad_ids" }, 400, PRIVATE);
  const db = new Db(c.env); const a = await access(c, db, scanId); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  const [place] = await db.select<any>("destinations", `id=eq.${destId}&select=id,name,category,verify_status,do_not_misroute,submit_url,official_url`);
  if (!place) return c.json({ error: "place_not_found" }, 404, PRIVATE);
  if (place.do_not_misroute || place.verify_status !== "verified") return c.json({ error: "place_not_verified", verify_status: place.verify_status }, 409, PRIVATE);
  if (!SHOWABLE.has(place.category)) return c.json({ error: "not_a_form_place", category: place.category }, 409, PRIVATE);
  const mode = b.mode === "live" ? "live" : "dry_run";
  const approved: Record<string, string> = {}; for (const [k, v] of Object.entries(b.approved_fields ?? {})) if (FIELD_KEYS.has(k as SubjectKey) && typeof v === "string" && v.trim()) approved[k] = v.trim().slice(0, 5000);
  const [row] = await db.insert<any>("submissions", { scan_id: scanId, subject_id: a.scan.subject_id ?? null, destination_id: destId, mode, state: "planning", approved_fields: approved,
    draft_ref: typeof b.draft_ref === "string" ? b.draft_ref.slice(0, 80) : null, created_by: a.ops ? "ops" : a.userId });
  await audit(db, { actor: a.ops ? "ops" : `user:${a.userId}`, action: "submission.plan", entity: "submissions", entity_id: row.id, scan_id: scanId, detail: { destination_id: destId, mode } });
  await inngest.send({ name: SUBMISSION_EVENTS.plan, data: { submission_id: row.id }, id: `subplan-${row.id}` });
  return c.json({ id: row.id, state: row.state, mode }, 202, PRIVATE);
});

submissions.get("/:id", async (c) => {
  if (!on(c)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const db = new Db(c.env); const [s] = await db.select<any>("submissions", `id=eq.${id}&select=*`); if (!s) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (!(await access(c, db, s.scan_id))) return c.json({ error: "not_found" }, 404, PRIVATE);
  const proofs = await db.select<any>("submission_proofs", `submission_id=eq.${id}&select=kind,storage_path,page_url,http_status,confirmation_text,captured_at&order=captured_at.asc`);
  return c.json({ ...s, proofs }, 200, PRIVATE);
});

submissions.post("/:id/approve", async (c) => {
  if (!on(c)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const id = c.req.param("id"); if (!UUID.test(id)) return c.json({ error: "not_found" }, 404, PRIVATE);
  const db = new Db(c.env); const [s] = await db.select<any>("submissions", `id=eq.${id}&select=*`); if (!s) return c.json({ error: "not_found" }, 404, PRIVATE);
  const a = await access(c, db, s.scan_id); if (!a) return c.json({ error: "not_found" }, 404, PRIVATE);
  if (a.ops || !a.userId) return c.json({ error: "customer_only", detail: "only the customer approves a submission" }, 403, PRIVATE);
  if (!s.plan) return c.json({ error: "no_plan_yet", state: s.state }, 409, PRIVATE);
  if (s.approved_at) return c.json({ error: "already_approved" }, 409, PRIVATE);
  const plan = s.plan; const b = await c.req.json<any>().catch(() => ({}));
  const open = plan.fields.filter((f: any) => f.required && (f.state === "ask" || f.state === "needs_draft"));
  if (open.length) return c.json({ error: "open_fields", fields: open.map((f: any) => ({ label: f.label, state: f.state, question: f.question })) }, 409, PRIVATE);
  const handoff = plan.stops.filter((x: any) => HANDOFF_ONLY.includes(x.code)); if (handoff.length) return c.json({ error: "handoff", stops: handoff }, 409, PRIVATE);
  const present = new Set(plan.stops.map((x: any) => x.code)); const want: string[] = Array.isArray(b.stops_approved) ? b.stops_approved.map(String) : [];
  const missing = [...present].filter((code) => !want.includes(code as string)); if (missing.length) return c.json({ error: "stops_need_approval", stops: plan.stops.filter((x: any) => missing.includes(x.code)) }, 409, PRIVATE);
  const hash = await sha256Hex(approvalPayload(plan));
  await db.update("submissions", `id=eq.${id}&approved_at=is.null`, { approved_at: new Date().toISOString(), approved_by: a.userId, approved_payload_hash: hash, stops_approved: want.filter((x) => present.has(x)), state: "approved", updated_at: new Date().toISOString() });
  await closeItemCard(db, "submission", id, "approved", a.userId);
  await audit(db, { actor: `user:${a.userId}`, action: "submission.approve", entity: "submissions", entity_id: id, scan_id: s.scan_id, detail: { hash, stops: want } });
  await inngest.send({ name: SUBMISSION_EVENTS.run, data: { submission_id: id }, id: `subrun-${id}` });
  return c.json({ id, state: "approved", payload_hash: hash }, 200, PRIVATE);
});
