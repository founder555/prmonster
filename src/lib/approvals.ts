/**
 * The one approval queue (blueprint 33 §3.3.3, finding 5). Item tables keep their own hash checks (outreach.approved_hash
 * via app.guard_outreach; submissions.approved_payload_hash); an approvals row is the customer-facing card that binds a
 * decision to the exact payload hash shown. The DB (app.approvals_guard) makes decisions final, refuses new cards for a
 * stopped subject, and refuses journalist cards when the plan lacks journalist_pitching.
 */
import { EVENTS } from "../inngest/client";

export type ApprovalKind = "outreach" | "submission" | "question" | "stop" | "follow_up" | "reply_response";
export type ApprovalState = "pending" | "approved" | "rejected" | "stale" | "expired" | "voided";
export type Decision = "approved" | "rejected";
export interface ApprovalRow {
  id: string; subject_id: string; kind: ApprovalKind; ref_id: string; payload_hash: string; state: ApprovalState;
  route_kind?: string | null; route_rank?: number | null; expires_at?: string | null; title?: string | null;
}

export interface QueueDb {
  select<T = unknown>(table: string, query: string): Promise<T[]>;
  insert<T = unknown>(table: string, rows: unknown): Promise<T[]>;
  update<T = unknown>(table: string, query: string, patch: unknown): Promise<T[]>;
  rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T>;
}
export type Send = (e: { name: string; data: Record<string, unknown> }) => Promise<unknown>;

/** Allowed state moves, same as app.approvals_guard. */
export function canMove(from: ApprovalState, to: ApprovalState): boolean {
  if (from === to) return true;
  if (from === "pending") return to !== "pending";
  return from === "approved" && (to === "stale" || to === "voided");
}

/** Out the door vocabulary (mirror of view public.outbound_items). */
export type OutboundStatus = "drafted" | "waiting_for_you" | "approved" | "sent" | "submitted" | "submitted_unconfirmed" | "failed" | "withdrawn" | "opted_out";
const OUTREACH: Record<string, OutboundStatus> = { draft: "drafted", awaiting_approval: "waiting_for_you", approved: "approved", queued: "approved",
  sent: "sent", uncertain: "sent", failed: "failed", cancelled: "withdrawn", suppressed: "opted_out" };
const SUBMISSION: Record<string, OutboundStatus> = { planning: "drafted", dry_run_done: "drafted", needs_input: "waiting_for_you", awaiting_approval: "waiting_for_you",
  stopped: "waiting_for_you", approved: "approved", submitting: "approved", submitted: "submitted", submitted_unconfirmed: "submitted_unconfirmed",
  failed: "failed", cancelled: "withdrawn" };
export function outboundStatus(kind: "outreach" | "submission", state: string): OutboundStatus | null {
  return (kind === "outreach" ? OUTREACH : SUBMISSION)[state] ?? null;
}

export interface RequestInput { subjectId: string; kind: ApprovalKind; refId: string; payloadHash: string; matchId?: string | null; routeKind?: string | null;
  title?: string; summary?: string; expiresAt?: string | null; requestedBy?: string }
/** Insert a pending card, then tell Inngest (the expiry timer listens; Novu notification comes in Phase 2). */
export async function requestApproval(db: QueueDb, send: Send, r: RequestInput): Promise<ApprovalRow> {
  const [row] = await db.insert<ApprovalRow>("approvals", { subject_id: r.subjectId, kind: r.kind, ref_id: r.refId, payload_hash: r.payloadHash,
    match_id: r.matchId ?? null, route_kind: r.routeKind ?? null, title: r.title ?? null, summary: r.summary ?? null,
    expires_at: r.expiresAt ?? null, requested_by: r.requestedBy ?? "system" });
  await send({ name: EVENTS.approvalRequested, data: { approval_id: row.id, subject_id: row.subject_id, kind: row.kind, expires_at: row.expires_at ?? null } });
  return row;
}

export type DecideError = "not_found" | "not_pending" | "hash_mismatch" | "stale" | "expired";
export interface DecideInput { approvalId: string; userId: string; decision: Decision; shownHash: string; via: "app" | "email"; reason?: string }
/**
 * Decide a card. The decision binds to the hash the customer saw: it must equal the card's payload hash AND, for outreach,
 * the outreach row's current body_hash (an edit in between turns the card stale). Approving outreach also sets
 * outreach.approved_hash/approved_at/approved_by and state 'approved' (the send gate still re-checks everything).
 */
export async function decideApproval(db: QueueDb, send: Send, d: DecideInput): Promise<{ ok: true; row: ApprovalRow } | { ok: false; error: DecideError }> {
  const [a] = await db.select<ApprovalRow>("approvals", `id=eq.${d.approvalId}&select=id,subject_id,kind,ref_id,payload_hash,state,expires_at,route_kind,route_rank`);
  if (!a) return { ok: false, error: "not_found" };
  if (a.state !== "pending") return { ok: false, error: "not_pending" };
  if (d.shownHash !== a.payload_hash) return { ok: false, error: "hash_mismatch" };
  if (a.expires_at && Date.parse(a.expires_at) <= Date.now()) return { ok: false, error: "expired" };
  if (d.decision === "approved" && (a.kind === "outreach" || a.kind === "follow_up" || a.kind === "reply_response")) {
    const [o] = await db.select<{ body_hash: string }>("outreach", `id=eq.${a.ref_id}&select=body_hash`);
    if (!o || o.body_hash !== a.payload_hash) {
      await db.update("approvals", `id=eq.${a.id}&state=eq.pending`, { state: "stale", reason: "content changed after it was shown" });
      return { ok: false, error: "stale" };
    }
  }
  const now = new Date().toISOString();
  const rows = await db.update<ApprovalRow>("approvals", `id=eq.${a.id}&state=eq.pending`, { state: d.decision, decided_by: d.userId, decided_at: now, via: d.via, reason: d.reason ?? null });
  if (!rows.length) return { ok: false, error: "not_pending" }; // lost a race with another decision or a stop
  if (d.decision === "approved" && a.kind === "outreach")
    await db.update("outreach", `id=eq.${a.ref_id}&body_hash=eq.${a.payload_hash}`, { approved_hash: a.payload_hash, approved_at: now, approved_by: d.userId, state: "approved" });
  await db.insert("audit_log", { actor: `user:${d.userId}`, action: `approval.${d.decision}`, entity: "approval", entity_id: a.id, detail: { kind: a.kind, ref_id: a.ref_id, via: d.via, payload_hash: a.payload_hash } });
  await db.rpc("append_subject_event", { p_subject: a.subject_id, p_kind: "approval", p_message: d.decision === "approved" ? "You approved an item." : "You skipped an item.",
    p_actor: `user:${d.userId}`, p_refs: { approval_id: a.id, kind: a.kind }, p_visible: true });
  await send({ name: EVENTS.approvalDecided, data: { approval_id: a.id, subject_id: a.subject_id, decision: d.decision, kind: a.kind, ref_id: a.ref_id } });
  return { ok: true, row: rows[0] };
}

/** Expire one card if it is still pending and its deadline has passed. Never revives anything (blueprint §5). */
export async function expireApproval(db: Pick<QueueDb, "update">, approvalId: string, now = new Date()): Promise<boolean> {
  const rows = await db.update<ApprovalRow>("approvals", `id=eq.${approvalId}&state=eq.pending&expires_at=lte.${encodeURIComponent(now.toISOString())}`,
    { state: "expired", reason: "deadline passed" });
  return rows.length > 0;
}

/** Safety sweep for cards whose timer was lost (event dropped, run cancelled): every pending card past its deadline. */
export async function expireOverdue(db: Pick<QueueDb, "update">, now = new Date()): Promise<number> {
  const rows = await db.update<ApprovalRow>("approvals", `state=eq.pending&expires_at=lte.${encodeURIComponent(now.toISOString())}`,
    { state: "expired", reason: "deadline passed" });
  return rows.length;
}

/** Void every pending card of a subject (stop switch). Approved-but-unexecuted cards are voided by stop_subject in the DB. */
export async function voidPendingApprovals(db: Pick<QueueDb, "update">, subjectId: string, reason: string): Promise<number> {
  const rows = await db.update<ApprovalRow>("approvals", `subject_id=eq.${subjectId}&state=eq.pending`, { state: "voided", reason: reason || "stopped" });
  return rows.length;
}
