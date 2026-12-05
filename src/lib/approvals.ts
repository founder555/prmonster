/**
 * The one approval queue (blueprint 33 §3.3.3, finding 5). Item tables keep their own hash checks (outreach.approved_hash
 * via app.guard_outreach; submissions.approved_payload_hash); an approvals row is the customer-facing card that binds a
 * decision to the exact payload hash shown. The DB (app.approvals_guard) makes decisions final, refuses new cards for a
 * stopped subject, and refuses journalist cards when the plan lacks journalist_pitching.
 */
import { EVENTS } from "../inngest/client";
import { ITEM, isItemType, itemLabel, itemOfRow, type ItemType } from "./item-types";

export type ApprovalKind = "outreach" | "submission" | "question" | "stop" | "follow_up" | "reply_response";
export type ApprovalState = "pending" | "approved" | "rejected" | "stale" | "expired" | "voided";
export type Decision = "approved" | "rejected";
export interface ApprovalRow {
  id: string; subject_id: string; kind: ApprovalKind; ref_id: string; payload_hash: string; state: ApprovalState;
  route_kind?: string | null; route_rank?: number | null; match_id?: string | null; expires_at?: string | null; title?: string | null;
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
  const [a] = await db.select<ApprovalRow>("approvals", `id=eq.${d.approvalId}&select=id,subject_id,kind,ref_id,payload_hash,state,expires_at,route_kind,route_rank,match_id`);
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
  if (d.decision === "approved" && (a.kind === "outreach" || a.kind === "follow_up"))
    await db.update("outreach", `id=eq.${a.ref_id}&body_hash=eq.${a.payload_hash}`, { approved_hash: a.payload_hash, approved_at: now, approved_by: d.userId, state: "approved" });
  // A skipped item takes its match out of awaiting_approval (2026-12-05): it never drafts again for this subject.
  if (d.decision === "rejected" && a.match_id) await db.update("matches", `id=eq.${a.match_id}&state=eq.awaiting_approval`,
    { state: "skipped", blocked_reason: "customer_rejected", reason: (d.reason ? `You skipped it: ${d.reason}` : "You skipped it in Review.").slice(0, 500) });
  // A skipped item is withdrawn too (2026-12-05): the card closed but its draft stayed awaiting_approval, so Today
  // (today-view.ts) showed it again as a draft without a card. Only a draft still waiting is touched; nothing sent is.
  if (d.decision === "rejected") await withdrawRejected(db, a, now, d.reason);
  await db.insert("audit_log", { actor: `user:${d.userId}`, action: `approval.${d.decision}`, entity: "approval", entity_id: a.id, detail: { kind: a.kind, ref_id: a.ref_id, via: d.via, payload_hash: a.payload_hash } });
  await db.rpc("append_subject_event", { p_subject: a.subject_id, p_kind: "approval", p_message: d.decision === "approved" ? "You approved an item." : "You skipped an item.",
    p_actor: `user:${d.userId}`, p_refs: { approval_id: a.id, kind: a.kind }, p_visible: true });
  await send({ name: EVENTS.approvalDecided, data: { approval_id: a.id, subject_id: a.subject_id, decision: d.decision, kind: a.kind, ref_id: a.ref_id } });
  return { ok: true, row: rows[0] };
}

/** The item behind a skipped card leaves the queue: outreach (and follow-ups) still waiting are cancelled with the reason,
 * a submission not yet submitted is cancelled. Same end state as rejectPitch (pitch-service.ts) and the stop switch. */
export async function withdrawRejected(db: Pick<QueueDb, "update">, a: Pick<ApprovalRow, "kind" | "ref_id">, now: string, reason?: string) {
  const why = (reason ? String(reason) : "").slice(0, 500) || null;
  if (a.kind === "outreach" || a.kind === "follow_up" || a.kind === "reply_response")
    await db.update("outreach", `id=eq.${a.ref_id}&state=in.(draft,awaiting_approval)`, { state: "cancelled", rejected_at: now, reject_reason: why ?? "You skipped it.",
      approved_at: null, approved_by: null, approved_hash: null });
  else if (a.kind === "submission")
    await db.update("submissions", `id=eq.${a.ref_id}&state=in.(planning,needs_input,awaiting_approval,dry_run_done,stopped)`,
      { state: "cancelled", error: `customer_rejected${why ? `: ${why}` : ""}`.slice(0, 500), updated_at: now });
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

// ---- Phase 2: the desks write their own cards (docs/plans/34-phase2-plan.md §2.3) ---------------------------------
export interface ItemDb { insert<T = any>(t: string, rows: unknown): Promise<T[]>; update<T = any>(t: string, q: string, p: unknown): Promise<T[]>; rpc?<T = any>(fn: string, a: Record<string, unknown>): Promise<T> }
/** The customer-safe feed line for a new card (Today reads it: today-view.ts preparedOf). */
export const preparedLine = (item: ItemType, name: string) => `Your team prepared ${ITEM[item].line}${name ? ` for ${name}` : ""}. It is ready for your approval.`;
/**
 * A desk finished a draft: write the pending card (the expiry timer and the digest read it), move its match to
 * awaiting_approval and log one customer-safe event. Idempotent: a second call for the same pending item is a no-op
 * (approvals_one_pending_uq, 23505); a stopped subject (PM002) or a plan without the feature (PM007) writes no card.
 * Never throws: a missing card is caught by the next dispatch, a lost draft is not.
 */
export async function requestItemApproval(db: ItemDb, send: Send | null | undefined, it: { subjectId: string; kind: "outreach" | "submission"; refId: string;
  payloadHash: string; matchId?: string | null; routeKind?: string | null; title?: string | null; type?: string | null; item?: ItemType | null; desk: "pitch" | "submission" | "rapid_reaction"; expiresAt?: string | null }) {
  try {
    // The item type rides on the card as its label in approvals.summary ("Listing · Crunchbase"), so the digest and Today
    // name it without reading the item row (no migration: summary is an existing customer-safe text column).
    const item: ItemType = isItemType(it.item) ? it.item : itemOfRow({ place_type: it.type ?? null, kind: it.kind });
    const row = await requestApproval(db as QueueDb, send ?? (async () => null), { subjectId: it.subjectId, kind: it.kind, refId: it.refId, payloadHash: it.payloadHash,
      matchId: it.matchId ?? null, routeKind: it.routeKind ?? null, title: it.title ?? undefined, summary: itemLabel(item, it.title), expiresAt: it.expiresAt ?? null, requestedBy: `desk:${it.desk}` });
    if (it.matchId) await db.update("matches", `id=eq.${it.matchId}&state=in.(queued,proposed,drafting)`, { state: "awaiting_approval" }).catch(() => []);
    const name = String(it.title ?? "").slice(0, 120);
    await db.rpc?.("append_subject_event", { p_subject: it.subjectId, p_kind: "approval", p_actor: `desk:${it.desk}`, p_visible: true,
      p_message: preparedLine(item, name),
      p_refs: { approval_id: row.id, kind: it.kind, ref_id: it.refId, match_id: it.matchId ?? null } }).catch(() => null);
    return { ok: true as const, id: row.id };
  } catch (e: any) {
    if (e?.code === "23505") return { ok: true as const, id: null, already: true };
    return { ok: false as const, error: String(e?.code ?? e?.message ?? e).slice(0, 120) };
  }
}
/** The item was decided on its own screen (/app/review uses /api/pitches): close its pending card the same way. */
export async function closeItemCard(db: ItemDb, kind: "outreach" | "submission", refId: string, state: "approved" | "rejected", userId: string | null, hash?: string | null) {
  try {
    return (await db.update("approvals", `kind=eq.${kind}&ref_id=eq.${refId}&state=eq.pending${hash ? `&payload_hash=eq.${hash}` : ""}`,
      { state, decided_by: userId, decided_at: new Date().toISOString(), via: "app" })).length;
  } catch { return 0; }
}
