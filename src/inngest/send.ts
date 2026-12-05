/**
 * Send desk and "needs you" on Inngest (src/lib/send-desk.ts, src/lib/needs-you.ts).
 *   send-desk        hourly at :20 UTC, and right after a customer approves an email item (approval.decided) or asks to
 *                    send now (send.requested): sends what may go, or a dry run while SUBMISSIONS_LIVE / EMAIL_SEND_LIVE are off.
 *   send-follow-ups  daily 07:30 UTC: the one polite follow-up for real sends with no reply after N days.
 *   needs-you        hourly at :40 UTC, and at once for an urgent ask: bundles open asks into one email (NEEDS_YOU_ENABLED).
 *   ask-answered     the customer answered: the team picks the work back up (a fresh plan and dispatch for the subject).
 * One send desk run at a time (concurrency 1), so two runs never race on one item; Resend's idempotency key backs it up.
 */
import { EVENTS, STOP_CANCEL, getRuntimeEnv, inngest } from "./client";
import { Db } from "../lib/db";
import { runFollowUps, runSendDesk, type BuiltEmail, type Mailer } from "../lib/send-desk";
import { ASK_ANSWERED, ASK_CREATED, needsYouNotifier, runNeedsYou } from "../lib/needs-you";
import { ownerEmail } from "../lib/approval-notify";
import type { Env } from "../env";

export const SEND_REQUESTED = "prmonster/send.requested";
const UUID = /^[0-9a-f-]{36}$/i;

/** Resend, the proven sender already wired for PRmonster's own mail. */
export function resendMailer(env: Pick<Env, "RESEND_API_KEY">): Mailer {
  return { send: async (e: BuiltEmail, key: string) => {
    if (!env.RESEND_API_KEY) return { ok: false, error: "mail_not_configured" };
    const r = await fetch("https://api.resend.com/emails", { method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify({ from: e.from, to: e.to, reply_to: e.reply_to, subject: e.subject, text: e.text, html: e.html, headers: e.headers, tags: e.tags }) });
    if (!r.ok) return { ok: false, error: `resend_${r.status}` };
    const j = await r.json<{ id: string }>(); return { ok: true, id: j.id };
  } };
}
const deps = (env: Env) => ({ emailOf: (uid: string) => ownerEmail(env, uid), mailer: resendMailer(env) });

export const sendDesk = inngest.createFunction(
  { id: "send-desk", name: "Send desk: send approved emails (dry run while flags are off)", retries: 1, concurrency: [{ limit: 1 }],
    triggers: [{ cron: "TZ=UTC 20 * * * *" }, { event: EVENTS.approvalDecided }, { event: SEND_REQUESTED }] },
  async ({ event, step }) => {
    const d = (event?.data ?? {}) as { decision?: string; kind?: string; ref_id?: string; subject_id?: string; outreach_id?: string };
    if (event?.name === EVENTS.approvalDecided && !(d.decision === "approved" && (d.kind === "outreach" || d.kind === "follow_up"))) return { skipped: "not_an_email_yes" };
    const only = event?.name === EVENTS.approvalDecided ? { outreachId: UUID.test(String(d.ref_id)) ? d.ref_id : undefined }
      : event?.name === SEND_REQUESTED ? { subjectId: UUID.test(String(d.subject_id)) ? d.subject_id : undefined, outreachId: UUID.test(String(d.outreach_id)) ? d.outreach_id : undefined } : {};
    return step.run("send", () => { const env = getRuntimeEnv(); return runSendDesk(new Db(env), env, deps(env), only); });
  });

export const sendFollowUps = inngest.createFunction(
  { id: "send-follow-ups", name: "Send desk: one follow-up when nobody replied", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=UTC 30 7 * * *" }] },
  async ({ step }) => step.run("follow-ups", () => { const env = getRuntimeEnv(); return runFollowUps(new Db(env), deps(env), (e) => inngest.send(e)); }));

export const needsYou = inngest.createFunction(
  { id: "needs-you", name: "Needs you: tell the customer what only they can give", retries: 1, concurrency: [{ limit: 1 }],
    triggers: [{ cron: "TZ=UTC 40 * * * *" }, { event: ASK_CREATED }] },
  async ({ event, step }) => {
    if (event?.name === ASK_CREATED && !(event.data as any)?.urgent) return { skipped: "waits_for_the_bundle" };
    return step.run("needs-you", () => { const env = getRuntimeEnv(); return runNeedsYou(new Db(env), env, needsYouNotifier(env), (uid) => ownerEmail(env, uid)); });
  });

export const askAnswered = inngest.createFunction(
  { id: "ask-answered", name: "Needs you: answered, the team picks the work back up", retries: 2, cancelOn: [STOP_CANCEL], triggers: [{ event: ASK_ANSWERED }] },
  async ({ event, step }) => {
    const d = event.data as { subject_id?: string; ask_id?: string; ref?: Record<string, unknown> };
    if (!d.subject_id || !UUID.test(d.subject_id)) return { skipped: "bad_subject" };
    await step.sendEvent("resume", { name: EVENTS.briefUpdated, data: { subject_id: d.subject_id, cause: "ask_answered", ask_id: d.ask_id ?? null } });
    if (d.ref && typeof d.ref.outreach_id === "string") await step.sendEvent("send-now", { name: SEND_REQUESTED, data: { subject_id: d.subject_id, outreach_id: d.ref.outreach_id } });
    return { resumed: d.subject_id };
  });

export const sendFunctions = [sendDesk, sendFollowUps, needsYou, askAnswered];
