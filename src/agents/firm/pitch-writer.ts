import { createAgent, createNetwork, createState, createTool, type Tool } from "@inngest/agent-kit";
import { z } from "zod";
import type { Env } from "../../env";
import type { Db } from "../../lib/db";
import { LlmMeter, usageOf } from "../../lib/meter";
import { firmModel } from "./kit";
import { guardDraft, partsFor, render, salvage, writerPrompt, type DraftIn, type Place, type Problem, type Rendered, type Source } from "./pitch-desk";

/**
 * The Pitch Writer agent on Inngest AgentKit: one agent, one tool (submit_draft, forced every step). The tool handler runs
 * the fact guard and the Copy Desk checks; problems go back to the agent, which rewrites (at most PITCH_MAX_TURNS model
 * calls). When the turns run out, segments with hard problems (unsourced claims, invented numbers, names or links,
 * guarantee language) are dropped and the rest is kept only if every required part still has a sourced claim.
 * Every inference passes the shared LLM meter (llm_gate), like the firm's other agents.
 */
export const PITCH_MAX_TURNS = 3;

const SEGMENT = z.object({ text: z.string(), kind: z.enum(["claim", "connective", "placeholder"]), sources: z.array(z.string()).describe("refs like V1, E3; required for claims, empty otherwise") });
const SUBMIT = z.object({ parts: z.array(z.object({ key: z.string(), segments: z.array(SEGMENT) })) });

interface WriterState { done: boolean; styleSent: boolean; warnings: string[]; turns: number; draft: DraftIn | null; problems: Problem[]; last: DraftIn | null; capped: string | null; tokens: { p: number; c: number } }

export interface WriterInput { place: Place; subject: { name: string; lead?: string | null; voice: "we" | "I" }; pack: Source[]; scanId: string | null; today: string }
export interface WriterResult {
  ok: boolean; reason?: string; rendered?: Rendered; turns: number; llm_calls: number; tokens: { p: number; c: number };
  guard: { passed: boolean; dropped: { part: string; text: string; reason: string }[]; warnings: string[] };
}

export async function runPitchWriter(input: WriterInput, db: Db, env: Env, step: any): Promise<WriterResult> {
  const specs = partsFor(input.place.type, input.place.questions);
  const subjectNames = [input.subject.name, input.subject.lead ?? ""].filter(Boolean);
  const gctx = { pack: input.pack, place: input.place, subjectNames, specs };
  const meter = new LlmMeter(db, input.scanId, "compose");
  let infer = 0;

  const submit = createTool({
    name: "submit_draft", description: "Submit the whole draft. Returns 'accepted' or the problems to fix.", parameters: SUBMIT,
    handler: async (args: any, { network }: Tool.Options<WriterState>) => {
      const st = network!.state.data;
      if (args && typeof args === "object" && "__parse_error" in args) return "error: your submit_draft call arrived cut off. Call it again with the whole draft.";
      const d: DraftIn = { parts: (args?.parts ?? []).map((p: any) => ({ key: String(p.key), segments: (p.segments ?? []).map((s: any) => ({ text: String(s.text ?? ""), kind: s.kind, sources: (s.sources ?? []).map(String) })) })) };
      const problems = guardDraft(d, gctx);
      st.last = d; st.problems = problems;
      // Accepted with no problems, or with style-only problems once the writer has had one pass at them (saves a model call).
      if (!problems.length || (st.styleSent && !problems.some((p) => p.hard))) { st.done = true; st.draft = d; st.warnings = problems.map((p) => `${p.part}: ${p.reason}`); return "accepted"; }
      if (!problems.some((p) => p.hard)) st.styleSent = true;
      return `problems (fix these and submit the whole draft again):\n${problems.map((p) => `- ${p.part}${p.seg >= 0 ? ` segment ${p.seg + 1}` : ""}: ${p.reason}`).join("\n")}`;
    },
  });

  const system = writerPrompt(input.place, input.subject, input.pack, specs, input.today);
  const lifecycle: any = {
    onStart: async ({ network, prompt, history }: any) => {
      infer++;
      const g = await step.run(`pitch-llm-gate-${infer}`, () => meter.gate());
      if (!g.ok) { network.state.data.capped = g.reason; return { prompt, history: history ?? [], stop: true }; }
      return { prompt, history: history ?? [], stop: false };
    },
    onResponse: async ({ network, result }: any) => { const u = usageOf(result.raw); const t = network.state.data.tokens; t.p += u.prompt; t.c += u.completion; return result; },
  };
  const agent = createAgent<WriterState>({ name: "pitch_writer", description: "Pitch Desk writer", system, tools: [submit], tool_choice: "submit_draft", model: firmModel(env, "balanced"), lifecycle });
  const state = createState<WriterState>({ done: false, styleSent: false, warnings: [], turns: 0, draft: null, problems: [], last: null, capped: null, tokens: { p: 0, c: 0 } });
  const network = createNetwork<WriterState>({ name: "pitch-desk", agents: [agent], defaultModel: firmModel(env, "balanced"), maxIter: PITCH_MAX_TURNS, defaultState: state,
    router: ({ network: n, callCount }) => { n.state.data.turns = callCount; return n.state.data.done || n.state.data.capped || callCount >= PITCH_MAX_TURNS ? undefined : agent; } });
  const run: any = await network.run(`Draft the ${input.place.type.replace(/_/g, " ")} for ${input.place.name}.`);
  const st: WriterState = (run?.state ?? network.state).data;
  try { await step.run("pitch-llm-tokens", () => meter.tokens(st.tokens.p, st.tokens.c)); } catch { /* metering is best effort */ }
  const base = { turns: Math.max(st.turns, infer), llm_calls: infer - (st.capped ? 1 : 0), tokens: st.tokens };
  if (st.draft) return { ok: true, rendered: render(st.draft, specs, input.pack), ...base, guard: { passed: true, dropped: [], warnings: st.warnings } };
  if (!st.last) return { ok: false, reason: st.capped ? `llm_capped:${st.capped}` : "no_draft", ...base, guard: { passed: false, dropped: [], warnings: [] } };
  const kept = salvage(st.last, st.problems, specs);
  const warnings = st.problems.filter((p) => !p.hard).map((p) => `${p.part}: ${p.reason}`);
  if (!kept) return { ok: false, reason: "guard_rejected", ...base, guard: { passed: false, dropped: [], warnings: st.problems.map((p) => `${p.part}: ${p.reason}`) } };
  // Re-check the kept draft: only soft (style) problems may remain.
  const left = guardDraft(kept.draft, gctx).filter((p) => p.hard);
  if (left.length) return { ok: false, reason: "guard_rejected", ...base, guard: { passed: false, dropped: kept.dropped, warnings: left.map((p) => `${p.part}: ${p.reason}`) } };
  return { ok: true, rendered: render(kept.draft, specs, input.pack), ...base, guard: { passed: kept.dropped.length === 0, dropped: kept.dropped, warnings } };
}
