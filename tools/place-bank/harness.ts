/**
 * Local dry-run plumbing for the Place Bank tools: the real Exa and StaRouter clients, with spend recorded where production
 * records it (Exa reservations in pool exa:harvest, StaRouter calls through llm_gate) via the Supabase management API.
 * No destinations rows are written. Needs the sandbox credential gateway (exa, starouter, supabase) and NODE_USE_ENV_PROXY=1.
 */
import { Exa } from "../../src/lib/exa";
import { StaRouter } from "../../src/lib/llm";
import { EXA_PRICING_VERSION } from "../../src/lib/budget";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const SQL = "https://api.supabase.com/v1/projects/okrcbidkmpkgjamhrbyd/database/query";
export async function sql<T = any>(q: string): Promise<T[]> {
  const r = await fetch(SQL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: q }) });
  const t = await r.text(); if (!r.ok) throw new Error(`sql ${r.status} ${t.slice(0, 200)}`); return JSON.parse(t);
}
const lit = (s: string | null | undefined) => (s == null ? "null" : `'${String(s).replace(/'/g, "''")}'`);

/** Usage ledger for this test (local file) so the caps hold across runs: Exa $8, StaRouter 400 calls. */
const LEDGER = process.env.PB_LEDGER ?? "/workspace/projects/033d1fcd-e6ba-45ac-abf1-4c0051bdda61/work/better-prbot/place-bank/test-ledger.json";
export function ledger() { return existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : { exa_usd: 0, exa_calls: 0, llm_calls: 0, prompt_tokens: 0, completion_tokens: 0, failures: [] as string[] }; }
function saveLedger(l: any) { writeFileSync(LEDGER, JSON.stringify(l, null, 2)); }
export const CAPS = { exa_usd: 8, llm_calls: 400 };

/** BudgetGuard twin: reserve_budget / settle_budget in pool exa:harvest (operation keys prefixed pbtest:). */
export class MgmtGuard {
  async spend<T>(opKey: string, operation: string, est: number, call: () => Promise<{ result: T; actualUsd?: number; providerRequestId?: string }>): Promise<T> {
    const l = ledger(); if (l.exa_usd + est > CAPS.exa_usd) throw new Error("budget_denied:test_cap_8usd");
    const key = `pbtest:${opKey}`.slice(0, 200);
    const [res] = await sql(`select * from reserve_budget(p_pool => ${lit("exa:harvest")}, p_operation_key => ${lit(key)}, p_operation => ${lit(operation)}, p_estimated => ${Math.round(est * 10000) / 10000}, p_pricing_version => ${lit(EXA_PRICING_VERSION)}, p_scan => null)`);
    if (!res?.ok) throw new Error(`budget_denied:${res?.reason}`);
    let out; try { out = await call(); } catch (e) { await sql(`select settle_budget(p_operation_key => ${lit(key)}, p_outcome => 'uncertain')`).catch(() => null); throw e; }
    const actual = Math.round((out.actualUsd ?? est) * 10000) / 10000;
    await sql(`select settle_budget(p_operation_key => ${lit(key)}, p_outcome => 'settled', p_actual => ${actual}, p_provider_request_id => ${lit(out.providerRequestId ?? null)})`);
    const l2 = ledger(); l2.exa_usd = Math.round((l2.exa_usd + actual) * 10000) / 10000; l2.exa_calls++; saveLedger(l2);
    return out.result;
  }
}
/** LlmMeter twin: llm_gate(null,'other') so the calls count against the day's 3,000; plus the local 400 cap. */
export const meter = {
  async gate() {
    const l = ledger(); if (l.llm_calls + 1 > CAPS.llm_calls) return { ok: false, reason: "test_cap_400" } as any;
    const [g] = await sql(`select * from llm_gate(p_scan => null, p_phase => 'other', p_n => 1)`); if (g?.ok) { l.llm_calls++; saveLedger(l); } return g;
  },
  async tokens(p: number, c: number) { const l = ledger(); l.prompt_tokens += p; l.completion_tokens += c; saveLedger(l); await sql(`select llm_record_tokens(p_scan => null, p_prompt => ${Math.round(p)}, p_completion => ${Math.round(c)})`).catch(() => null); },
};
export function failure(msg: string) { const l = ledger(); l.failures.push(`${new Date().toISOString()} ${msg}`); saveLedger(l);
  const last = l.failures.slice(-2).map((f: string) => f.slice(25)); if (last.length === 2 && last[0] === last[1]) throw new Error(`two identical failures: ${msg}`); }

export const exa = new Exa("gateway-injected", new MgmtGuard() as any);
export const llm = new StaRouter("gateway-injected", undefined, 120_000, meter as any);
