/**
 * What each plan gets, in one place (Sam, 2026-12-05: "Pro is more of everything. And faster."). Copy may only quote numbers
 * that are here; test/pricing-copy.test.ts checks the homepage, paywall and scan flow against these constants.
 *
 * Where each number is enforced:
 * - drafts_per_day / drafts_per_month: plan_limits rows (supabase/migrations/20261201000032_autodrafts.sql, Sam S1), read by
 *   lib/autodraft.ts draftsLeft. test/plan-caps.test.ts fails if the seed and these constants drift apart.
 * - brief_rewrites_per_day: Starter by its plan_limits row (3). Pro is counted under PRO_REWRITE_KEY (no cap row, so
 *   usage_consume records it) and capped here in code (lib/autodraft.ts briefRewriteAllowed). No migration needed.
 * - workspaces: lib/workspaces.ts WORKSPACE_LIMITS (computed from this table).
 * - desk_runs_per_day: Inngest desk-daily (06:00 Europe/Nicosia, everyone, Pro first) plus desk-pro-afternoon (14:00
 *   Europe/Nicosia, Pro only), src/inngest/desks.ts.
 * - queue_priority_s: Inngest priority.run on match-plan and desk-dispatch; a Pro subject's run starts ahead of runs queued
 *   up to this many seconds earlier.
 * - journalists: plan_limits journalist_pitching (Pro only, Sam 2026-11-27); the DB gate PM007 enforces it.
 * - emails_per_day: emails the send desk sends for one workspace in its local day (first emails and follow-ups together),
 *   lib/send-desk.ts decide/usedToday. Counted from outreach.provider_receipt.send (no migration). Never above the drafts cap.
 * - follow_up_after_days / follow_ups_max: one polite follow-up when nobody replied after this many days; a reply, a bounce,
 *   an opt-out or a stop ends it (lib/send-desk.ts followUpDue).
 * - recipient_cooldown_days: no second email to the same address from any PRmonster workspace inside this window
 *   (per-recipient dedupe, lib/send-desk.ts recentlyContacted). The follow-up in the same thread is the only exception.
 * - needs_you_per_day: "needs you" emails a day (lib/needs-you.ts pickNotify). Asks wait and go out together in one email at
 *   the digest hour; an urgent ask (a deadline inside 48 hours, a step that blocks work) goes at once, up to
 *   needs_you_urgent_per_day.
 */
export type PaidPlan = "starter" | "pro";
export interface PlanCaps {
  drafts_per_day: number; drafts_per_month: number; brief_rewrites_per_day: number; workspaces: number;
  desk_runs_per_day: number; queue_priority_s: number; journalists: boolean;
  emails_per_day: number; follow_up_after_days: number; follow_ups_max: number; recipient_cooldown_days: number;
  needs_you_per_day: number; needs_you_urgent_per_day: number;
}
export const PLAN_CAPS: Record<PaidPlan, PlanCaps> = {
  starter: { drafts_per_day: 3, drafts_per_month: 30, brief_rewrites_per_day: 3, workspaces: 1, desk_runs_per_day: 1, queue_priority_s: 0, journalists: false,
    emails_per_day: 3, follow_up_after_days: 5, follow_ups_max: 1, recipient_cooldown_days: 30, needs_you_per_day: 1, needs_you_urgent_per_day: 3 },
  pro: { drafts_per_day: 5, drafts_per_month: 80, brief_rewrites_per_day: 6, workspaces: 5, desk_runs_per_day: 2, queue_priority_s: 300, journalists: true,
    emails_per_day: 5, follow_up_after_days: 5, follow_ups_max: 1, recipient_cooldown_days: 30, needs_you_per_day: 2, needs_you_urgent_per_day: 3 },
};
/** Usage counter key for Pro brief rewrites (no plan_limits row: recorded by usage_consume, capped in code). */
export const PRO_REWRITE_KEY = "brief_rewrites_per_day_pro";
/** Inngest priority expression: Pro runs jump the queue (event.data.pro is set by desk-daily and match-plan). */
export const PRO_PRIORITY_RUN = `event.data.pro == true ? ${PLAN_CAPS.pro.queue_priority_s} : 0`;
/** Caps for a plan name; anything that is not Pro reads as Starter (the send desk never runs unpaid; this is the floor). */
export const capsFor = (plan: string | null | undefined): PlanCaps => (plan === "pro" ? PLAN_CAPS.pro : PLAN_CAPS.starter);
