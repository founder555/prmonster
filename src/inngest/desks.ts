/**
 * Phase 2 desks on Inngest (docs/plans/34-phase2-plan.md §2, §4). All subject-scoped functions cancel on the stop switch.
 *   match-plan       on prmonster/brief.updated (after scan, rescore, recompose; debounced 10 min per subject) and from
 *                    desk-daily: builds the subject's matches; unless EXA_DECISIONS=off, new team places get an open check
 *                    (live read, Exa quotes as evidence, the StaRouter judge decides with a live quote), then asks desk-dispatch.
 *   desk-dispatch    on prmonster/desks.dispatch: starts today's drafts up to the plan cap (lib/autodraft.ts). One run per
 *                    subject at a time. Drafting only: nothing is sent or submitted.
 *   desk-daily       cron 06:00 Europe/Nicosia: match-plan for every allowlisted subject with a live brief.
 *   approval-digest  hourly: the 09:00 local approval digest (lib/approval-notify.ts), off unless APPROVAL_DIGEST_ENABLED;
 *                    sent through Novu when NOVU_ENABLED (lib/novu.ts), Resend if Novu fails or is off.
 * Autodrafts run only for subjects in AUTODRAFT_SUBJECTS (unset = nobody).
 */
import { EVENTS, STOP_CANCEL, getRuntimeEnv, inngest } from "./client";
import { Db } from "../lib/db";
import { BudgetGuard } from "../lib/budget";
import { Exa, decisionsConfig } from "../lib/exa";
import { allowlisted, runDispatch, runMatchPlan } from "../lib/autodraft";
import { makeLlm } from "../lib/llm";
import { LlmMeter } from "../lib/meter";
import { pickRenderer } from "../agents/firm/verify";
import { ownerEmail, runDigest } from "../lib/approval-notify";
import { digestNotifier } from "../lib/novu";

const UUID = /^[0-9a-f-]{36}$/i;
const sendFn = (e: { name: string; data: Record<string, unknown>; id?: string }) => inngest.send(e);

export const matchPlan = inngest.createFunction(
  { id: "match-plan", name: "Desks: plan matches from the brief", retries: 2, cancelOn: [STOP_CANCEL],
    concurrency: [{ limit: 1, key: "event.data.subject_id" }], debounce: { key: "event.data.subject_id", period: "10m" },
    triggers: [{ event: EVENTS.briefUpdated }] },
  async ({ event, step }) => {
    const sid = String((event.data as any)?.subject_id ?? ""); if (!UUID.test(sid)) return { skipped: "bad_subject" };
    const env = getRuntimeEnv(); if (!allowlisted(env, sid)) return { skipped: "not_allowlisted" };
    const plan = await step.run("plan", () => { const db = new Db(env);
      const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, "exa:free_scan"), env.EXA_BASE_URL || undefined, decisionsConfig(env)) : null;
      // Renderer budget 0: the VPS browser reads thin pages, Cloudflare minutes are left to the verifier and the desks.
      return runMatchPlan(db, sid, { exa, llm: makeLlm(env, new LlmMeter(db, null, "other")), renderer: pickRenderer(env as any, 0) }); });
    await step.sendEvent("dispatch", { name: EVENTS.desksDispatch, data: { subject_id: sid, cause: "match-plan" } });
    return plan;
  });

export const deskDispatch = inngest.createFunction(
  { id: "desk-dispatch", name: "Desks: start today's drafts", retries: 1, cancelOn: [STOP_CANCEL],
    concurrency: [{ limit: 1, key: "event.data.subject_id" }], triggers: [{ event: EVENTS.desksDispatch }] },
  async ({ event, step }) => {
    const sid = String((event.data as any)?.subject_id ?? ""); if (!UUID.test(sid)) return { skipped: "bad_subject" };
    return step.run("dispatch", () => { const env = getRuntimeEnv(); return runDispatch(new Db(env), sendFn, env, sid); });
  });

export const deskDaily = inngest.createFunction(
  { id: "desk-daily", name: "Desks: daily plan and dispatch", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 6 * * *" }] },
  async ({ step }) => {
    const ids = await step.run("subjects", async () => {
      const env = getRuntimeEnv(); const v = String(env.AUTODRAFT_SUBJECTS ?? "").trim(); if (!v) return [] as string[];
      const db = new Db(env);
      const rows = v === "*" ? await db.select<{ id: string }>("subjects", "active_scan_id=not.is.null&select=id&limit=1000")
        : await db.select<{ id: string }>("subjects", `id=in.(${v.split(",").map((s) => s.trim()).filter((s) => UUID.test(s)).join(",")})&active_scan_id=not.is.null&select=id`);
      return rows.map((r) => r.id);
    });
    if (ids.length) await step.sendEvent("plan-each", ids.map((id) => ({ name: EVENTS.briefUpdated, data: { subject_id: id, cause: "daily" } })));
    return { subjects: ids.length };
  });

export const approvalDigest = inngest.createFunction(
  { id: "approval-digest", name: "Approval: daily digest email", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=UTC 2 * * * *" }] },
  async ({ step }) => step.run("digest", () => { const env = getRuntimeEnv();
    return runDigest(new Db(env), env, digestNotifier(env), (uid) => ownerEmail(env, uid)); }));

export const deskFunctions = [matchPlan, deskDispatch, deskDaily, approvalDigest];
