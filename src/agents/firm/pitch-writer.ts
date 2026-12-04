import { createAgent, createNetwork, createState, createTool, type Tool } from "@inngest/agent-kit";
import { z } from "zod";
import type { Env } from "../../env";
import type { Db } from "../../lib/db";
import { LlmMeter, usageOf } from "../../lib/meter";
import { firmModel } from "./kit";
import { StaRouter } from "../../lib/llm";
import { undash } from "./copy";
import { AGENTS } from "./catalog";
import { applyClaimCheck, itemLine, itemOfPlace, CLAIM_SCHEMA, claimCheckPrompt, copyDeskPrompt, DRAFT_SCHEMA, editorRead, guardDraft, isBreak, partsFor, partText, render, salvage, writerPrompt,
  type ClaimVerdict, type DraftIn, type GuardCtx, type OtherDraft, type PartSpec, type Place, type Problem, type Rendered, type Source } from "./pitch-desk";
import { firstSentence, sameShape, templatePhrases } from "./copy-style";
import { normalizeDraft, outletLanguage, type OutletLanguage } from "./pitch-sense";
import { checkPlan, dropRepeats, factsFrom, gapQuestions, PLAN_SCHEMA, planBlock, planPrompt, repeatNote, repeats, type Fact, type Gap, type PlacePlan, type PlanTarget, type PriorAngle, type Repeat } from "./pitch-plan";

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

interface WriterState { done: boolean; styleSent: boolean; repeatSent: boolean; repeatsAtAccept: Repeat[]; sentBack: string[]; warnings: string[]; turns: number; draft: DraftIn | null; problems: Problem[]; last: DraftIn | null; capped: string | null; tokens: { p: number; c: number } }

export interface WriterInput { place: Place; subject: { name: string; lead?: string | null; voice: "we" | "I" }; pack: Source[]; scanId: string | null; today: string;
  /** Drafts already written for this customer at other places: the writer and the Copy Desk open this one differently. */
  others?: OtherDraft[];
  /** The angle plan, when the caller planned several places in one call (planPitches); otherwise the writer plans this place. */
  plan?: { plan: PlacePlan | null; facts: Fact[] } | null;
  /** StaRouter alias for the writer turns (default "balanced"); the planner, Copy Desk and claim check keep theirs. */
  writerAlias?: "balanced" | "smart" | "fast";
  /** Lab model comparisons only: stop after the writer (no Copy Desk, no claim check). */
  writerOnly?: boolean }
export interface WriterResult {
  ok: boolean; reason?: string; rendered?: Rendered; turns: number; llm_calls: number; tokens: { p: number; c: number };
  guard: { passed: boolean; dropped: { part: string; text: string; reason: string }[]; warnings: string[];
    copy_desk?: { ran: boolean; kept_writer: string[]; reasons?: string[]; error?: string };
    editor?: { template: string[]; same_opening: string[]; same_subject: string[]; opening: string };
    repeats?: { writer_retry: boolean; at_writer: number; dropped: Repeat[]; left: Repeat[]; copy_desk_reverted: string[] };
    questions?: Gap[]; plan_warnings?: string[]; sent_back?: string[]; plan_error?: string; claim_check?: { ran: boolean; checked: number; flagged: { part: string; text: string; problem: string; action: string; fix?: string }[]; error?: string } };
  /** The writer's draft before the Copy Desk and the claim check (shown as "before" on review tools). */
  writer?: Rendered;
  /** The angle plan this draft followed, and the facts it was allocated from. */
  plan?: PlacePlan | null; facts?: { id: string; text: string; refs: string[] }[];
  /** The language the draft is written in (v6): the outlet's publishing language when known, else English (null). */
  language?: OutletLanguage | null;
  /** Tokens and the model StaRouter routed to, per stage (for cost comparisons). */
  usage?: { stage: string; model: string | null; prompt: number; completion: number }[];
}

/** Deterministic Copy Desk last resort, applied to every segment before any check: no dash reaches a check or the customer. */
const clean = (d: DraftIn): DraftIn => ({ parts: d.parts.map((p) => ({ key: p.key, segments: p.segments.map((s) => (isBreak(s) ? s : { ...s, text: undash(String(s.text ?? "").trim()) }))
  // An empty segment says nothing: dropped here instead of costing a writer turn.
  .filter((s) => isBreak(s) || s.text) })) });
const asDraft = (args: any): DraftIn => clean({ parts: (args?.parts ?? []).map((p: any) => ({ key: String(p.key), segments: (p.segments ?? []).map((s: any) => ({ text: String(s.text ?? ""), kind: s.kind, sources: (s.sources ?? []).map(String) })) })) });

/**
 * The angle planner (pitch-plan.ts) for one or several places of one customer: one metered StaRouter call (alias smart),
 * then the deterministic checkPlan (each fact once per place, unknown ids out, lead fact placed). A failed call returns no
 * plans (writers then write without one) and says why; it never blocks a draft.
 */
export async function planPitches(targets: PlanTarget[], pack: Source[], subject: { name: string; lead?: string | null }, prior: PriorAngle[], llm: StaRouter, step: any, usage?: WriterResult["usage"]) {
  const names = [subject.name, subject.lead ?? ""].filter(Boolean);
  const facts = factsFrom(pack, names);
  if (!facts.length) return { facts, plans: targets.map(() => null as PlacePlan | null), warnings: [] as string[], error: "no_facts" };
  try {
    const pr = planPrompt(targets, facts, subject, prior);
    const r: any = await step.run("pitch-plan", () => llm.json<any>({ alias: "smart", schemaName: "pitch_plan", schema: PLAN_SCHEMA as any, maxTokens: 4000, timeoutMs: 120_000,
      messages: [{ role: "system", content: pr.system }, { role: "user", content: pr.user }] }));
    usage?.push({ stage: "plan", model: r?.model ?? null, prompt: r?.usage?.prompt ?? 0, completion: r?.usage?.completion ?? 0 });
    const c = checkPlan(r?.data, targets, facts, prior);
    return { facts, plans: c.plans as (PlacePlan | null)[], warnings: c.warnings, error: undefined as string | undefined };
  } catch (e) {
    return { facts, plans: targets.map(() => null as PlacePlan | null), warnings: [] as string[], error: String((e as Error)?.message ?? e).slice(0, 160) };
  }
}

export async function runPitchWriter(input: WriterInput, db: Db, env: Env, step: any): Promise<WriterResult> {
  const item = itemOfPlace(input.place);
  const specs = partsFor(input.place.type, input.place.questions, item);
  const subjectNames = [input.subject.name, input.subject.lead ?? ""].filter(Boolean);
  const language = outletLanguage(input.place, input.pack);
  const gctx: GuardCtx = { pack: input.pack, place: input.place, subjectNames, specs };
  const meter = new LlmMeter(db, input.scanId, "compose");
  const llm = new StaRouter(env.STAROUTER_API_KEY ?? "", env.STAROUTER_BASE_URL || undefined, 120_000, meter);
  const usage: NonNullable<WriterResult["usage"]> = [];
  let infer = 0; let planCalls = 0;

  // 1. Plan the angle first (one angle per place; vary angle and lead across the customer's drafts), unless the caller did.
  let plan: PlacePlan | null = input.plan?.plan ?? null; let facts: Fact[] = input.plan?.facts ?? [];
  let planWarnings: string[] = []; let planError: string | undefined;
  if (!input.plan) {
    const prior: PriorAngle[] = (input.others ?? []).filter((o) => o.angle).map((o) => ({ place: o.place, angle: String(o.angle), lead: o.lead ?? null }));
    const pl = await planPitches([{ place: input.place, specs }], input.pack, input.subject, prior, llm, step, usage);
    // The meter refused the planner: no writer call either (the same cap would refuse it).
    if (/^llm_capped:/.test(pl.error ?? "")) return { ok: false, reason: pl.error!, turns: 0, llm_calls: 0, tokens: { p: 0, c: 0 }, guard: { passed: false, dropped: [], warnings: [] } };
    planCalls = pl.error === "no_facts" ? 0 : 1;
    plan = pl.plans[0]; facts = pl.facts; planWarnings = pl.warnings; planError = pl.error;
  }
  if (!facts.length) facts = factsFrom(input.pack, subjectNames);
  // v6 sense rules on every check from here (first person, trivia opener, exact name, placeholder questions, language).
  gctx.sense = { type: input.place.type, item, name: input.subject.name, lead: input.subject.lead ?? null, angle: plan?.angle ?? null, language };
  const norm = (d: DraftIn) => normalizeDraft(d, { name: input.subject.name, lead: input.subject.lead ?? null, type: input.place.type, item });

  const submit = createTool({
    name: "submit_draft", description: "Submit the whole draft. Returns 'accepted' or the problems to fix.", parameters: SUBMIT,
    handler: async (args: any, { network }: Tool.Options<WriterState>) => {
      const st = network!.state.data;
      if (args && typeof args === "object" && "__parse_error" in args) return "error: your submit_draft call arrived cut off. Call it again with the whole draft.";
      const d = norm(asDraft(args));
      const problems = guardDraft(d, gctx);
      st.last = d; st.problems = problems;
      // Hard (fact) problems go back; style is the Copy Desk's job after the writer, so it never costs a writer turn.
      const hard = problems.filter((p) => p.hard);
      if (hard.length) st.sentBack.push(...hard.map((p) => `${p.part}: ${p.reason}`).slice(0, 12));
      if (hard.length) return `problems (fix these and submit the whole draft again):\n${hard.map((p) => `- ${p.part}${p.seg >= 0 ? ` segment ${p.seg + 1}` : ""}: ${p.reason}`).join("\n")}`;
      // The hard repeat check: a draft that says a thing twice goes back once; the second time it is accepted and the
      // later repeats are dropped at the end (dropRepeats).
      const rs = repeats(d, facts, subjectNames);
      if (rs.length && !st.repeatSent) { st.repeatSent = true; st.sentBack.push(...rs.map((r) => `${r.part}: repeats ${r.earlier.part}`)); return repeatNote(rs); }
      st.done = true; st.draft = d; st.repeatsAtAccept = rs; st.warnings = problems.map((p) => `${p.part}: ${p.reason}`); return "accepted";
    },
  });

  const system = writerPrompt(input.place, input.subject, input.pack, specs, input.today, input.others ?? [], planBlock(plan, facts), language);
  const lifecycle: any = {
    onStart: async ({ network, prompt, history }: any) => {
      infer++;
      const g = await step.run(`pitch-llm-gate-${infer}`, () => meter.gate());
      if (!g.ok) { network.state.data.capped = g.reason; return { prompt, history: history ?? [], stop: true }; }
      return { prompt, history: history ?? [], stop: false };
    },
    onResponse: async ({ network, result }: any) => { const u = usageOf(result.raw); const t = network.state.data.tokens; t.p += u.prompt; t.c += u.completion;
      let m: string | null = null; try { const raw = typeof result.raw === "string" ? JSON.parse(result.raw) : result.raw; m = raw?.model ?? null; } catch { /* model name is best effort */ }
      usage.push({ stage: "writer", model: m, prompt: u.prompt, completion: u.completion }); return result; },
  };
  const alias = input.writerAlias ?? "balanced";
  const agent = createAgent<WriterState>({ name: "pitch_writer", description: "Pitch Desk writer", system, tools: [submit], tool_choice: "submit_draft", model: firmModel(env, alias), lifecycle });
  const state = createState<WriterState>({ done: false, styleSent: false, repeatSent: false, repeatsAtAccept: [], sentBack: [], warnings: [], turns: 0, draft: null, problems: [], last: null, capped: null, tokens: { p: 0, c: 0 } });
  const network = createNetwork<WriterState>({ name: "pitch-desk", agents: [agent], defaultModel: firmModel(env, alias), maxIter: PITCH_MAX_TURNS, defaultState: state,
    router: ({ network: n, callCount }) => { n.state.data.turns = callCount; return n.state.data.done || n.state.data.capped || callCount >= PITCH_MAX_TURNS ? undefined : agent; } });
  const run: any = await network.run(`Draft ${itemLine(input.place)} for ${input.place.name}.`);
  const st: WriterState = (run?.state ?? network.state).data;
  try { await step.run("pitch-llm-tokens", () => meter.tokens(st.tokens.p, st.tokens.c)); } catch { /* metering is best effort */ }
  const base = { turns: Math.max(st.turns, infer), llm_calls: planCalls + infer - (st.capped ? 1 : 0), tokens: st.tokens };
  const planOut = { plan, facts: facts.map((f) => ({ id: f.id, text: f.text, refs: f.refs })), usage, language };
  let writerDraft: DraftIn | null = st.draft; let dropped: { part: string; text: string; reason: string }[] = [];
  if (!writerDraft) {
    if (!st.last) return { ok: false, reason: st.capped ? `llm_capped:${st.capped}` : "no_draft", ...base, ...planOut, guard: { passed: false, dropped: [], warnings: [] } };
    const kept = salvage(st.last, st.problems, specs);
    if (!kept) return { ok: false, reason: "guard_rejected", ...base, ...planOut, guard: { passed: false, dropped: [], warnings: st.problems.map((p) => `${p.part}: ${p.reason}`) } };
    // Re-check the kept draft: only soft (style) problems may remain.
    // A whole-part sense note (the email never names the product, the wrong language) is reported, not fatal, once turns run out.
    const left = guardDraft(kept.draft, gctx).filter((p) => p.hard && !(p.seg < 0 && p.reason.startsWith("sense:")));
    if (left.length) return { ok: false, reason: "guard_rejected", ...base, ...planOut, guard: { passed: false, dropped: kept.dropped, warnings: left.map((p) => `${p.part}: ${p.reason}`) } };
    writerDraft = kept.draft; dropped = kept.dropped;
  }
  const atWriter = repeats(writerDraft, facts, subjectNames).length;
  const post = input.writerOnly ? { draft: writerDraft, copy: { ran: false, kept_writer: [] as string[], reasons: [] as string[], repeat_reverted: [] as string[] }, claim: { ran: false, checked: 0, flagged: [] as { part: string; text: string; problem: string; action: string; fix?: string }[] } }
    : await polish(writerDraft, input, gctx, specs, meter, env, step, base, { plan, facts, usage, llm, language, norm });
  // 3. The last repeat pass: later repeats left after the Copy Desk and the claim fixes are dropped (never a part's only line).
  const dr = dropRepeats(post.draft, facts, subjectNames);
  const final = norm(dr.draft);
  const warnings = guardDraft(final, gctx).filter((p) => !p.hard || p.reason.startsWith("sense:")).map((p) => `${p.part}: ${p.reason}`);
  const rendered = render(final, specs, input.pack);
  const editor = editorRead(rendered, input.others ?? [], subjectNames, input.place.type);
  warnings.push(...editor.template.map((t) => `editor: template phrase ${t}`), ...editor.same_opening.map((p) => `editor: opens like the draft for ${p}`), ...editor.same_subject.map((p) => `editor: subject line like the draft for ${p}`),
    ...dr.left.map((r) => `repeat left: ${r.part} "${r.text}" repeats ${r.earlier.part}`), ...planWarnings.map((w) => `plan: ${w}`));
  const questions = gapQuestions(plan, final.parts, Object.fromEntries(specs.map((x) => [x.key, x.label])));
  return { ok: true, rendered, writer: render(writerDraft, specs, input.pack), ...base, ...planOut,
    // A line cut for being off its field's job is the fix working, not a failed check.
    guard: { passed: dropped.length === 0 && !post.claim.flagged.some((f) => f.action === "dropped" && !/^off the field's job/.test(f.problem)) && !dr.left.length,
      dropped: [...dropped, ...post.claim.flagged.filter((f) => f.action === "dropped").map((f) => ({ part: f.part, text: f.text, reason: `claim check: ${f.problem}` })), ...dr.dropped.map((r) => ({ part: r.part, text: r.text, reason: `repeats ${r.earlier.part}: "${r.earlier.text}"` }))],
      warnings, copy_desk: post.copy, claim_check: post.claim, editor,
      repeats: { writer_retry: st.repeatSent, at_writer: atWriter, dropped: dr.dropped, left: dr.left, copy_desk_reverted: post.copy.repeat_reverted },
      questions, plan_warnings: planWarnings, sent_back: st.sentBack, ...(planError ? { plan_error: planError } : {}) } };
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
export async function polish(writerDraft: DraftIn, input: WriterInput, gctx: GuardCtx, specs: PartSpec[], meter: LlmMeter, env: Env, step: any, base: { llm_calls: number; tokens: { p: number; c: number } },
  ctx: { plan?: PlacePlan | null; facts?: Fact[]; usage?: WriterResult["usage"]; llm?: StaRouter; language?: OutletLanguage | null; norm?: (d: DraftIn) => DraftIn } = {}) {
  const norm = ctx.norm ?? ((d: DraftIn) => d);
  const llm = ctx.llm ?? new StaRouter(env.STAROUTER_API_KEY ?? "", env.STAROUTER_BASE_URL || undefined, 120_000, meter);
  const facts = ctx.facts ?? []; const names = gctx.subjectNames;
  const copy: { ran: boolean; kept_writer: string[]; reasons: string[]; repeat_reverted: string[]; error?: string } = { ran: false, kept_writer: [], reasons: [], repeat_reverted: [] };
  let draft = writerDraft;
  try {
    const pr = copyDeskPrompt(input.place, input.subject, writerDraft, specs, input.pack, input.others ?? [], planBlock(ctx.plan, facts), ctx.language ?? null);
    const r: any = await step.run("pitch-copy-desk", () => llm.json<DraftIn>({ alias: AGENTS.copy_desk.alias, schemaName: "pitch_copy_desk", schema: DRAFT_SCHEMA as any, maxTokens: 6000, timeoutMs: 120_000,
      messages: [{ role: "system", content: pr.system }, { role: "user", content: pr.user }] }));
    base.llm_calls++; ctx.usage?.push({ stage: "copy_desk", model: r?.model ?? null, prompt: r?.usage?.prompt ?? 0, completion: r?.usage?.completion ?? 0 });
    const rewrite = norm(asDraft(r?.data));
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
    // A rewritten part that brings in a repeat the writer's version did not have goes back to the writer's version.
    const writerReps = new Set(repeats(writerDraft, facts, names).map((x) => x.part));
    for (const rp of repeats(draft, facts, names)) {
      if (writerReps.has(rp.part) || copy.kept_writer.includes(rp.part) || copy.repeat_reverted.includes(rp.part)) continue;
      const w = writerDraft.parts.find((p) => p.key === rp.part); if (!w) continue;
      draft = { parts: draft.parts.map((p) => (p.key === rp.part ? w : p)) };
      copy.repeat_reverted.push(rp.part); copy.kept_writer.push(rp.part); copy.reasons.push(`${rp.part}: the rewrite repeats ${rp.earlier.part}`);
    }
    copy.ran = true;
  } catch (e) { copy.error = String((e as Error)?.message ?? e).slice(0, 160); }
  const claim: { ran: boolean; checked: number; flagged: { part: string; text: string; problem: string; action: string; fix?: string }[]; error?: string } = { ran: false, checked: 0, flagged: [] };
  try {
    const pr = claimCheckPrompt(draft, input.pack, input.place, { specs, angle: ctx.plan?.angle ?? null, language: ctx.language ?? null });
    const r: any = await step.run("pitch-claim-check", () => llm.json<{ items: ClaimVerdict[] }>({ alias: "smart", schemaName: "pitch_claim_check", schema: CLAIM_SCHEMA as any, maxTokens: 3000, timeoutMs: 120_000,
      messages: [{ role: "system", content: pr.system }, { role: "user", content: pr.user }] }));
    base.llm_calls++; ctx.usage?.push({ stage: "claim_check", model: r?.model ?? null, prompt: r?.usage?.prompt ?? 0, completion: r?.usage?.completion ?? 0 });
    const applied = applyClaimCheck(draft, (r?.data?.items ?? []).map((v: any) => ({ ...v, fix: undash(String(v?.fix ?? "")) })), gctx);
    const ok = specs.every((s) => !s.required || applied.draft.parts.find((p) => p.key === s.key)?.segments.some((x) => x.kind !== "connective" && !isBreak(x)));
    claim.ran = true; claim.checked = pr.count; claim.flagged = applied.flagged;
    if (ok) draft = applied.draft; else claim.error = "a required part lost every line; kept the hard-checked draft";
  } catch (e) { claim.error = String((e as Error)?.message ?? e).slice(0, 160); }
  void base.tokens;
  return { draft, copy, claim };
}
