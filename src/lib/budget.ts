import type { Db } from "./db";

export class BudgetDenied extends Error { constructor(public reason: string) { super(`budget_denied:${reason}`); } }

/** Exa list prices checked 2026-11-23 (blueprint §8). Estimates are reserved up front; actual cost settles after. */
export const EXA_PRICING_VERSION = "exa-2026-11-23";
export const EXA_PRICES = { "search.auto": 0.007, "search.fast": 0.004, "search.deep": 0.012, "contents.text_per_page": 0.001, answer: 0.005 } as const;

/** Reserve-then-settle guard. Unknown outcome (timeout/network) => 'uncertain', keeps the reservation until reconciled. */
export class BudgetGuard {
  constructor(private db: Db, private pool: string, private scanId?: string) {}
  async spend<T>(operationKey: string, operation: string, estimatedUsd: number,
                 call: () => Promise<{ result: T; actualUsd?: number; providerRequestId?: string }>): Promise<T> {
    const [res] = await this.db.rpc<{ reservation_id: string | null; ok: boolean; reason: string }[]>("reserve_budget", {
      p_pool: this.pool, p_operation_key: operationKey, p_operation: operation, p_estimated: round4(estimatedUsd),
      p_pricing_version: EXA_PRICING_VERSION, p_scan: this.scanId ?? null,
    });
    if (!res?.ok) throw new BudgetDenied(res?.reason ?? "unknown");
    if (res.reason === "duplicate_operation_key") throw new BudgetDenied("duplicate_operation_key"); // replay: caller must use stored result
    let out: { result: T; actualUsd?: number; providerRequestId?: string };
    try { out = await call(); }
    catch (e) {
      const definite = e instanceof ProviderRejected; // 4xx => nothing billed
      await this.db.rpc("settle_budget", { p_operation_key: operationKey, p_outcome: definite ? "released" : "uncertain" });
      throw e;
    }
    await this.db.rpc("settle_budget", { p_operation_key: operationKey, p_outcome: "settled",
      p_actual: round4(out.actualUsd ?? estimatedUsd), p_provider_request_id: out.providerRequestId ?? null });
    return out.result;
  }
}
export class ProviderRejected extends Error { constructor(public status: number, msg: string) { super(msg); } }
const round4 = (n: number) => Math.round(n * 10000) / 10000;
