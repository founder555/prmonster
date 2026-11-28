/**
 * Subject-level controls (blueprint 33 §4.6 "stop means stop"). stop_subject (DB, one transaction) revokes the mandate and
 * its consent, sets the tenant kill switch, voids pending approvals, cancels unsent outreach, stops queued matches and
 * cancels open submissions. Then prmonster/subject.stopped goes to Inngest: every subject-scoped function lists
 * STOP_CANCEL in cancelOn, so running and sleeping runs for that subject end. Provider actions already done stay done.
 */
import { EVENTS } from "../inngest/client";
import type { QueueDb, Send } from "./approvals";

export interface StopCounts { mandates_revoked: number; consents_revoked: number; approvals_voided: number; outreach_cancelled: number; matches_stopped: number; submissions_cancelled: number }

/** Can this signed-in user act on the subject: its verified owner, or the owner of its active (paid) scan. */
export async function userOwnsSubject(db: Pick<QueueDb, "select">, subjectId: string, userId: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(subjectId)) return false;
  const [s] = await db.select<{ owner_user_id: string | null; active_scan_id: string | null }>("subjects", `id=eq.${subjectId}&select=owner_user_id,active_scan_id`);
  if (!s) return false;
  if (s.owner_user_id === userId) return true;
  if (!s.active_scan_id) return false;
  const [a] = await db.select<{ owner_user_id: string | null }>("scans", `id=eq.${s.active_scan_id}&select=owner_user_id`);
  return a?.owner_user_id === userId;
}

export async function stopSubject(db: Pick<QueueDb, "rpc">, send: Send, subjectId: string, reason: string, actor: string): Promise<StopCounts> {
  const counts = await db.rpc<StopCounts>("stop_subject", { p_subject: subjectId, p_reason: reason, p_actor: actor });
  // The DB stop is committed first, so a failed send still leaves nothing able to go out (kill switch + voided cards);
  // the event only ends runs early. Callers retry the send; the Inngest stop handler is idempotent.
  await send({ name: EVENTS.subjectStopped, data: { subject_id: subjectId, reason, actor, db_done: true } });
  return counts;
}

export async function resumeSubject(db: Pick<QueueDb, "rpc">, send: Send, subjectId: string, actor: string): Promise<boolean> {
  const ok = await db.rpc<boolean>("resume_subject", { p_subject: subjectId, p_actor: actor });
  if (ok) await send({ name: EVENTS.subjectResumed, data: { subject_id: subjectId, actor } });
  return ok === true;
}
