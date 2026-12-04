import type { Env } from "../env";
import { jsonrepair } from "jsonrepair";
import { LlmCapped, usageOf, type LlmMeter } from "./meter";
import { enforceSchema, providerSchema } from "./llm-schema";

/** StaRouter is the only LLM layer (standing rule). Everything goes through this interface. */
export type Alias = "fast" | "balanced" | "smart" | "json" | "long" | "auto" | "vision";
export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export interface ChatMessage { role: "system" | "user" | "assistant"; content: string | ContentPart[] }
export interface JsonRequest { alias: Alias; messages: ChatMessage[]; schemaName: string; schema: Record<string, unknown>; maxTokens?: number; neverDowngrade?: boolean; timeoutMs?: number }
export interface LlmResult<T> { data: T; model: string | null; downgraded: boolean; usage?: { prompt: number; completion: number } }
export class LlmNotConfigured extends Error { constructor() { super("starouter_not_configured"); } }

export interface Llm {
  readonly configured: boolean;
  json<T>(req: JsonRequest): Promise<LlmResult<T>>;
}

export class StaRouter implements Llm {
  readonly configured = true;
  constructor(private key: string, private base = "https://starouter.lovable.app/api/public/v1", private timeoutMs = 45_000, readonly meter: LlmMeter | null = null) {}
  async json<T>(req: JsonRequest): Promise<LlmResult<T>> {
    // Every call is counted (and capped) per scan and per day before it goes out; tokens are recorded from usage after.
    if (this.meter) { const g = await this.meter.gate(); if (!g.ok) throw new LlmCapped(g.reason); }
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), req.timeoutMs ?? this.timeoutMs);
    try {
      const r = await fetch(`${this.base}/chat/completions`, {
        method: "POST", signal: ctrl.signal,
        headers: { authorization: `Bearer ${this.key}`, "content-type": "application/json", ...(req.neverDowngrade ? { "x-starouter-never-downgrade": "true" } : {}) },
        body: JSON.stringify({
          // providerSchema: the smart route (Anthropic) 400s on maxItems/minimum/maximum and similar; enforceSchema below applies them.
          model: req.alias, messages: req.messages, max_tokens: req.maxTokens ?? 1200, temperature: 0,
          response_format: { type: "json_schema", json_schema: { name: req.schemaName, strict: true, schema: providerSchema(req.schema) } },
        }),
      });
      if (!r.ok) throw new Error(`starouter_${r.status}`);
      const body = (await r.json()) as { choices?: { message?: { content?: string } }[]; usage?: unknown; model?: string };
      const u = usageOf(body);
      if (this.meter) await this.meter.tokens(u.prompt, u.completion);
      const content = body.choices?.[0]?.message?.content;
      if (!content) throw new Error("starouter_empty");
      // A model sometimes returns slightly broken JSON (an unterminated string, seen 2026-11-25 on the brief editor): jsonrepair
      // fixes syntax only; the caller still checks the fields it needs.
      let data: T; try { data = JSON.parse(content) as T; } catch (e) { try { data = JSON.parse(jsonrepair(content)) as T; console.error("llm_json_repaired", req.schemaName, String(e).slice(0, 120)); } catch { throw e; } }
      data = enforceSchema(data, req.schema);
      return { data, model: r.headers.get("x-starouter-model") ?? body.model ?? null, downgraded: r.headers.get("x-starouter-downgraded") === "true", usage: u };
    } finally { clearTimeout(t); }
  }
}

/** Used until an sr_ key exists. Callers must degrade honestly (deterministic path), never fabricate. */
export class NullLlm implements Llm {
  readonly configured = false;
  async json<T>(): Promise<LlmResult<T>> { throw new LlmNotConfigured(); }
}

export function makeLlm(env: Env, meter: LlmMeter | null = null): Llm {
  return env.STAROUTER_API_KEY ? new StaRouter(env.STAROUTER_API_KEY, env.STAROUTER_BASE_URL || undefined, undefined, meter) : new NullLlm();
}
