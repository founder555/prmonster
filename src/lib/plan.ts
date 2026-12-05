/**
 * Plan features and usage (migration 20261127000029). The database enforces the journalist rule on matches, approvals and
 * outreach (PM007); these helpers let the planner check before it does work, and record usage atomically.
 * Journalist pitching is Pro only by default (Sam 2026-11-27 04:41): plan_limits ('starter','journalist_pitching') = false,
 * ('pro','journalist_pitching') = true. Change the row to change the rule; no deploy.
 */
export const JOURNALIST_PITCHING = "journalist_pitching";
export interface RpcDb { rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> }

export class PlanError extends Error { constructor(public code: "journalist_pitching_not_on_plan" | "limit_reached" | "no_active_plan", message: string) { super(message); } }

export async function planAllows(db: RpcDb, subjectId: string, key: string): Promise<boolean> {
  return (await db.rpc<boolean>("plan_allows", { p_subject: subjectId, p_key: key })) === true;
}

/** Throws before any drafting work when a journalist route is not on the subject's plan. Other routes pass. */
export async function assertRouteAllowed(db: RpcDb, subjectId: string, routeKind: string): Promise<void> {
  if (routeKind !== "journalist") return;
  if (!(await planAllows(db, subjectId, JOURNALIST_PITCHING)))
    throw new PlanError("journalist_pitching_not_on_plan", "Emails to journalists are part of the Pro plan.");
}

export interface UsageResult { ok: boolean; used: number | null; cap: number | null; reason: "ok" | "no_cap_set" | "limit_reached" | "no_active_plan" }
/** Consume n units of a monthly counter. Numeric caps are decision D4: a key with no cap row is recorded, not refused. */
export async function consumeUsage(db: RpcDb, subjectId: string, key: string, n = 1): Promise<UsageResult> {
  const rows = await db.rpc<UsageResult[]>("usage_consume", { p_subject: subjectId, p_key: key, p_n: n });
  const r = rows?.[0]; if (!r) throw new Error("usage_consume returned nothing");
  return r;
}
