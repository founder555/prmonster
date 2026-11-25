import type { Db } from "./db";

/**
 * StaRouter call meter (migration 15). Every call passes llm_gate first: agents stop at the per-scan cap (300) and the
 * global daily ceiling (3,000); the editor, pitch and copy desk ('compose') get a small headroom past both so a capped
 * scan still ends with a whole brief. The ('provider','llm') kill switch stops everything.
 */
export type LlmPhase = "agent" | "compose" | "other";
export interface GateResult { ok: boolean; reason: string; scan_calls: number; day_calls: number; scan_cap: number; day_cap: number; wind_down: boolean }
export class LlmCapped extends Error { constructor(public reason: string) { super(`llm_capped:${reason}`); } }

export class LlmMeter {
  constructor(readonly db: Db, readonly scanId: string | null, readonly phase: LlmPhase) {}
  async gate(n = 1): Promise<GateResult> {
    const [r] = await this.db.rpc<GateResult[]>("llm_gate", { p_scan: this.scanId, p_phase: this.phase, p_n: n });
    return r ?? { ok: false, reason: "gate_unavailable", scan_calls: 0, day_calls: 0, scan_cap: 0, day_cap: 0, wind_down: true };
  }
  async tokens(prompt: number, completion: number) {
    if (!prompt && !completion) return;
    try { await this.db.rpc("llm_record_tokens", { p_scan: this.scanId, p_prompt: Math.round(prompt), p_completion: Math.round(completion) }); }
    catch (e) { console.error("llm_tokens_failed", String(e).slice(0, 200)); }
  }
}

/** OpenAI-style usage block (chat completions or responses) -> token counts. */
export function usageOf(raw: unknown): { prompt: number; completion: number } {
  let o: any = raw; if (typeof o === "string") { try { o = JSON.parse(o); } catch { o = null; } }
  const u = o?.usage ?? {};
  return { prompt: Number(u.prompt_tokens ?? u.input_tokens ?? 0) || 0, completion: Number(u.completion_tokens ?? u.output_tokens ?? 0) || 0 };
}

export interface ScanLlmUsage { calls: number; agent_calls: number; compose_calls: number; prompt_tokens: number; completion_tokens: number; denied: number; capped_at: string | null }
export async function scanLlmUsage(db: Db, scanId: string): Promise<ScanLlmUsage & { cap: number; wind_down_at: number; capped: boolean; winding_down: boolean }> {
  const [u] = await db.select<ScanLlmUsage>("llm_usage_scan", `scan_id=eq.${scanId}&select=calls,agent_calls,compose_calls,prompt_tokens,completion_tokens,denied,capped_at`);
  const caps = await db.select<{ key: string; value: number }>("llm_caps", "select=key,value");
  const cap = caps.find((c) => c.key === "per_scan")?.value ?? 300; const pct = caps.find((c) => c.key === "wind_down_pct")?.value ?? 90;
  const x: ScanLlmUsage = u ?? { calls: 0, agent_calls: 0, compose_calls: 0, prompt_tokens: 0, completion_tokens: 0, denied: 0, capped_at: null };
  const wind = Math.floor((cap * pct) / 100);
  return { ...x, cap, wind_down_at: wind, capped: !!x.capped_at || x.calls >= cap, winding_down: x.calls >= wind };
}
/** True when today's global ceiling is spent or the llm kill switch is on: new scans should not start research. */
export async function llmClosed(db: Db): Promise<string | null> {
  const k = await db.select<{ key: string }>("kill_switches", "active=is.true&or=(scope.eq.global,and(scope.eq.provider,key.eq.llm))&select=key");
  if (k.length) return "kill_switch";
  const day = new Date().toISOString().slice(0, 10);
  const [d] = await db.select<{ calls: number }>("llm_usage_day", `day=eq.${day}&select=calls`);
  const [c] = await db.select<{ value: number }>("llm_caps", "key=eq.daily&select=value");
  return d && d.calls >= (c?.value ?? 3000) ? "daily_cap" : null;
}
