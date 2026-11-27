import { createAgent, createNetwork, createState, createTool, type Tool } from "@inngest/agent-kit";
import { z } from "zod";
import type { Env } from "../../env";
import type { Db } from "../../lib/db";
import { LlmMeter, usageOf } from "../../lib/meter";
import { firmModel } from "./kit";
import { StaRouter } from "../../lib/llm";
import { undash } from "./copy";
import { AGENTS } from "./catalog";
import { applyClaimCheck, CLAIM_SCHEMA, claimCheckPrompt, copyDeskPrompt, DRAFT_SCHEMA, editorRead, guardDraft, isBreak, partsFor, partText, render, salvage, writerPrompt,
  type ClaimVerdict, type DraftIn, type GuardCtx, type OtherDraft, type PartSpec, type Place, type Problem, type Rendered, type Source } from "./pitch-desk";
import { firstSentence, sameShape, templatePhrases } from "./copy-style";

/**
 * The Pitch Writer agent on Inngest AgentKit: one agent, one tool (submit_draft, forced every step). The tool handler runs
 * the fact guard and the Copy Desk checks; problems go back to the agent, which rewrites (at most PITCH_MAX_TURNS model
 * calls). When the turns run out, segments with hard problems (unsourced claims, invented numbers, names or links,
 * guarantee language) are dropped and the rest is kept only if every required part still has a sourced claim.
 * Style notes no longer go back to the writer: after it, the Copy Desk agent (AGENTS.copy_desk) rewrites the draft for
 * engagement in one call; the hard checks run again on the rewrite (a part that fails them keeps the writer's version);
 * then one claim-check call judges each sentence's meaning against its cited quotes, and unsupported lines are rewritten
 * with the checker's fix (when it passes the hard checks) or dropped. Every inference passes the shared LLM meter (llm_gate).
 */
export const PITCH_MAX_TURNS = 3;

const SEGMENT = z.object({ text: z.string(), kind: z.enum(["claim", "connective", "placeholder"]), sources: z.array(z.string()).describe("refs like V1, E3; required for claims, empty otherwise") });
const SUBMIT = z.object({ parts: z.array(z.object({ key: z.string(), segments: z.array(SEGMENT) })) });

interface WriterState { done: boolean; styleSent: boolean; warnings: string[]; turns: number; draft: DraftIn | null; problems: Problem[]; last: DraftIn | null; capped: string | null; tokens: { p: number; c: number } }

export interface WriterInput { place: Place; subject: { name: string; lead?: string | null; voice: "we" | "I" }; pack: Source[]; scanId: string | null; today: string;
  /** Drafts already written for this customer at other places: the writer and the Copy Desk open this one differently. */
  others?: OtherDraft[] }
export interface WriterResult {
  ok: boolean; reason?: string; rendered?: Rendered; turns: number; llm_calls: number; tokens: { p: number; c: number };
  guard: { passed: boolean; dropped: { part: string; text: string; reason: string }[]; warnings: string[];
    copy_desk?: { ran: boolean; kept_writer: string[]; reasons?: string[]; error?: string };
    editor?: { template: string[]; same_opening: string[]; same_subject: string[]; opening: string }; claim_check?: { ran: boolean; checked: number; flagged: { part: string; text: string; problem: string; action: string; fix?: string }[]; error?: string } };
  /** The writer's draft before the Copy Desk and the claim check (shown as "before" on review tools). */
  writer?: Rendered;
}

/** Deterministic Copy Desk last resort, applied to every segment before any check: no dash reaches a check or the customer. */
const clean = (d: DraftIn): DraftIn => ({ parts: d.parts.map((p) => ({ key: p.key, segments: p.segments.map((s) => (isBreak(s) ? s : { ...s, text: undash(String(s.text ?? "").trim()) })) })) });
const asDraft = (args: any): DraftIn => clean({ parts: (args?.parts ?? []).map((p: any) => ({ key: String(p.key), segments: (p.segments ?? []).map((s: any) => ({ text: String(s.text ?? ""), kind: s.kind, sources: (s.sources ?? []).map(String) })) })) });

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
      const d = asDraft(args);
      const problems = guardDraft(d, gctx);
      st.last = d; st.problems = problems;
      // Hard (fact) problems go back; style is the Copy Desk's job after the writer, so it never costs a writer turn.
      const hard = problems.filter((p) => p.hard);
      if (!hard.length) { st.done = true; st.draft = d; st.warnings = problems.map((p) => `${p.part}: ${p.reason}`); return "accepted"; }
      return `problems (fix these and submit the whole draft again):\n${hard.map((p) => `- ${p.part}${p.seg >= 0 ? ` segment ${p.seg + 1}` : ""}: ${p.reason}`).join("\n")}`;
    },
  });

  const system = writerPrompt(input.place, input.subject, input.pack, specs, input.today, input.others ?? []);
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
  let writerDraft: DraftIn | null = st.draft; let dropped: { part: string; text: string; reason: string }[] = [];
  if (!writerDraft) {
    if (!st.last) return { ok: false, reason: st.capped ? `llm_capped:${st.capped}` : "no_draft", ...base, guard: { passed: false, dropped: [], warnings: [] } };
    const kept = salvage(st.last, st.problems, specs);
    if (!kept) return { ok: false, reason: "guard_rejected", ...base, guard: { passed: false, dropped: [], warnings: st.problems.map((p) => `${p.part}: ${p.reason}`) } };
    // Re-check the kept draft: only soft (style) problems may remain.
    const left = guardDraft(kept.draft, gctx).filter((p) => p.hard);
    if (left.length) return { ok: false, reason: "guard_rejected", ...base, guard: { passed: false, dropped: kept.dropped, warnings: left.map((p) => `${p.part}: ${p.reason}`) } };
    writerDraft = kept.draft; dropped = kept.dropped;
  }
  const post = await polish(writerDraft, input, gctx, specs, meter, env, step, base);
  const final = post.draft;
  const warnings = guardDraft(final, gctx).filter((p) => !p.hard).map((p) => `${p.part}: ${p.reason}`);
  const rendered = render(final, specs, input.pack);
  const editor = editorRead(rendered, input.others ?? [], subjectNames, input.place.type);
  warnings.push(...editor.template.map((t) => `editor: template phrase ${t}`), ...editor.same_opening.map((p) => `editor: opens like the draft for ${p}`), ...editor.same_subject.map((p) => `editor: subject line like the draft for ${p}`));
  return { ok: true, rendered, writer: render(writerDraft, specs, input.pack), ...base,
    guard: { passed: dropped.length === 0 && !post.claim.flagged.some((f) => f.action === "dropped"), dropped: [...dropped, ...post.claim.flagged.filter((f) => f.action === "dropped").map((f) => ({ part: f.part, text: f.text, reason: `claim check: ${f.problem}` }))],
      warnings, copy_desk: post.copy, claim_check: post.claim, editor } };
}

/** Why a Copy Desk rewrite of one part reads worse than the writer's: a template phrase or a same-shape opening it added. */
export function worseRead(key: string, c: { segments: { text: string }[] }, w: { segments: { text: string }[] } | undefined, input: Pick<WriterInput, "others">, names: string[]) {
  const ct = partText(c as any); const wt = w ? partText(w as any) : "";
  const out: string[] = [];
  const added = templatePhrases(ct).filter((x) => !templatePhrases(wt).includes(x));
  if (added.length) out.push(`${key}: the rewrite adds template phrases (${added.join(", ")})`);
  const opener = key === "subject_line" || key === "body" || key === "tagline";
  if (opener) for (const o of input.others ?? []) {
    const theirs = key === "subject_line" ? o.subject_line : o.opening; if (!theirs) continue;
    const mine = key === "subject_line" ? ct : firstSentence(ct);
    if (sameShape(mine, theirs, names) && !(wt && sameShape(key === "subject_line" ? wt : firstSentence(wt), theirs, names))) { out.push(`${key}: the rewrite opens like the draft for ${o.place}`); break; }
  }
  return out;
}

/**
 * Copy Desk agent rewrite, hard checks again, then the model claim check. Two metered calls at most. Any failure keeps the
 * best checked version so far (never an unchecked one): a failed Copy Desk call keeps the writer's draft; a failed claim
 * check keeps the draft that passed the hard checks and says so in guard.claim_check.error.
 */
export async function polish(writerDraft: DraftIn, input: WriterInput, gctx: GuardCtx, specs: PartSpec[], meter: LlmMeter, env: Env, step: any, base: { llm_calls: number; tokens: { p: number; c: number } }) {
  const llm = new StaRouter(env.STAROUTER_API_KEY ?? "", env.STAROUTER_BASE_URL || undefined, 120_000, meter);
  const copy: { ran: boolean; kept_writer: string[]; reasons: string[]; error?: string } = { ran: false, kept_writer: [], reasons: [] };
  let draft = writerDraft;
  try {
    const pr = copyDeskPrompt(input.place, input.subject, writerDraft, specs, input.pack, input.others ?? []);
    const r: any = await step.run("pitch-copy-desk", () => llm.json<DraftIn>({ alias: AGENTS.copy_desk.alias, schemaName: "pitch_copy_desk", schema: DRAFT_SCHEMA as any, maxTokens: 6000, timeoutMs: 120_000,
      messages: [{ role: "system", content: pr.system }, { role: "user", content: pr.user }] }));
    base.llm_calls++;
    const rewrite = asDraft(r?.data);
    const probs = guardDraft(rewrite, gctx).filter((p) => p.hard);
    // Per part: the rewrite when it passes the hard checks and the editor's read (no template phrase or same-shape opening
    // the writer's version did not have), else the writer's version of that part.
    draft = { parts: specs.map((sp) => {
      const w = writerDraft.parts.find((p) => p.key === sp.key); const c = rewrite.parts.find((p) => p.key === sp.key);
      const why = c?.segments.length ? [...probs.filter((p) => p.part === sp.key).map((p) => `${sp.key}: ${p.reason}`), ...worseRead(sp.key, c, w, input, gctx.subjectNames)] : [`${sp.key}: missing from the rewrite`];
      if (c && c.segments.length && !why.length) return c;
      if (w) { copy.kept_writer.push(sp.key); copy.reasons.push(...why); return w; }
      return c && c.segments.length ? c : w;
    }).filter(Boolean) as DraftIn["parts"] };
    copy.ran = true;
  } catch (e) { copy.error = String((e as Error)?.message ?? e).slice(0, 160); }
  const claim: { ran: boolean; checked: number; flagged: { part: string; text: string; problem: string; action: string; fix?: string }[]; error?: string } = { ran: false, checked: 0, flagged: [] };
  try {
    const pr = claimCheckPrompt(draft, input.pack, input.place);
    const r: any = await step.run("pitch-claim-check", () => llm.json<{ items: ClaimVerdict[] }>({ alias: "smart", schemaName: "pitch_claim_check", schema: CLAIM_SCHEMA as any, maxTokens: 3000, timeoutMs: 120_000,
      messages: [{ role: "system", content: pr.system }, { role: "user", content: pr.user }] }));
    base.llm_calls++;
    const applied = applyClaimCheck(draft, (r?.data?.items ?? []).map((v: any) => ({ ...v, fix: undash(String(v?.fix ?? "")) })), gctx);
    const ok = specs.every((s) => !s.required || applied.draft.parts.find((p) => p.key === s.key)?.segments.some((x) => x.kind !== "connective" && !isBreak(x)));
    claim.ran = true; claim.checked = pr.count; claim.flagged = applied.flagged;
    if (ok) draft = applied.draft; else claim.error = "a required part lost every line; kept the hard-checked draft";
  } catch (e) { claim.error = String((e as Error)?.message ?? e).slice(0, 160); }
  void base.tokens;
  return { draft, copy, claim };
}
