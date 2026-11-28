/**
 * App foundation Inngest functions (blueprint 33 §4.1, §4.6).
 *   subject-stop      on prmonster/subject.stopped: runs stop_subject in the DB when the producer did not (e.g. a billing
 *                     or ops stop sends the event alone), then voids any card still pending (cards created in the race
 *                     between the DB stop and this run). Every other subject-scoped function lists STOP_CANCEL in cancelOn,
 *                     so Inngest itself ends their running and sleeping runs.
 *   approval-expiry   on prmonster/approval.requested with expires_at: sleeps until the deadline, then expires the card if
 *                     still pending. Cancelled by a decision on that card or by a stop of its subject.
 *   approval-sweep    hourly cron: expires pending cards past their deadline whose timer was lost.
 */
import { EVENTS, STOP_CANCEL, getRuntimeEnv, inngest } from "./client";
import { Db } from "../lib/db";
import { expireApproval, expireOverdue, voidPendingApprovals } from "../lib/approvals";

const UUID = /^[0-9a-f-]{36}$/i;

export const subjectStop = inngest.createFunction(
  { id: "subject-stop", name: "Subject: stop switch", retries: 4,
    triggers: [{ event: EVENTS.subjectStopped }] },
  async ({ event, step }) => {
    const d = event.data as { subject_id?: string; reason?: string; actor?: string; db_done?: boolean };
    if (!d.subject_id || !UUID.test(d.subject_id)) return { skipped: "bad_subject" };
    const reason = d.reason || "stopped"; const actor = d.actor || "system:inngest";
    const counts = d.db_done ? null : await step.run("db-stop", () =>
      new Db(getRuntimeEnv()).rpc<Record<string, number>>("stop_subject", { p_subject: d.subject_id, p_reason: reason, p_actor: actor }));
    const voided = await step.run("void-pending", () => voidPendingApprovals(new Db(getRuntimeEnv()), d.subject_id!, reason));
    return { subject_id: d.subject_id, counts, voided_after: voided };
  },
);

export const approvalExpiry = inngest.createFunction(
  { id: "approval-expiry", name: "Approval: expire at deadline", retries: 3,
    cancelOn: [STOP_CANCEL, { event: EVENTS.approvalDecided, if: "async.data.approval_id == event.data.approval_id" }],
    triggers: [{ event: EVENTS.approvalRequested }] },
  async ({ event, step }) => {
    const d = event.data as { approval_id?: string; subject_id?: string; expires_at?: string | null };
    if (!d.approval_id || !UUID.test(d.approval_id) || !d.expires_at || Number.isNaN(Date.parse(d.expires_at))) return { skipped: "no_deadline" };
    await step.sleepUntil("until-deadline", new Date(d.expires_at));
    const expired = await step.run("expire", () => expireApproval(new Db(getRuntimeEnv()), d.approval_id!));
    return { approval_id: d.approval_id, expired };
  },
);

export const approvalSweep = inngest.createFunction(
  { id: "approval-sweep", name: "Approval: expire overdue (sweep)", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=UTC 7 * * * *" }] },
  async ({ step }) => ({ expired: await step.run("sweep", () => expireOverdue(new Db(getRuntimeEnv()))) }),
);

export const appFunctions = [subjectStop, approvalExpiry, approvalSweep];
