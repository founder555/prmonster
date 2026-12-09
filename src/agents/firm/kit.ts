import { createAgent, createNetwork, createState, createTool, openai, type Tool } from "@inngest/agent-kit";
import { z } from "zod";
import type { Env } from "../../env";
import { AGENTS, FINDING_TYPES, PLACE_CATEGORIES, systemPrompt, type ToolName } from "./catalog";
import { LlmMeter, usageOf } from "../../lib/meter";
import { FILE_TYPES, SUBJECT_KINDS } from "./document";
import { clock, dateBlock, todayLine } from "../../lib/datecheck";
import { boardLines, closeTask, deskFor, executeTool, logStep, openTask, toolDoc, type RuntimeDeps, type TaskRow, type ToolCtx } from "./runtime";

/**
 * Agents run on Inngest AgentKit: createAgent + createTool + a one-agent network whose router keeps the agent
 * working until it calls finish or reaches its iteration budget. AgentKit owns the reasoning loop, tool calling,
 * history and durable inference steps; our tools wrap the domain rules in runtime.ts.
 */
export interface FirmState { pages: ToolCtx["pages"]; done: boolean; summary: string | null; calls: number; iter: number;
  /** finish's structured result, the closing pass (router-forced finish), and how the task ended. */
  result: FinishResult | null; closing: string | null; tally: Record<string, number>;
  /** StaRouter inferences gated so far, tokens not yet written, and why the meter stopped us (if it did). */
  infer: number; pend: { p: number; c: number }; tokens: { p: number; c: number }; windDown: boolean; capped: string | null }

const PARAMS: Record<ToolName, z.ZodObject<any>> = {
  web_search: z.object({ query: z.string(), num: z.number().int().min(1).max(10).optional(), category: z.enum(["company", "news", "research paper", "pdf", "github", "personal site", "linkedin profile", "people", "tweet"]).optional(),
    include_domains: z.array(z.string()).optional(), exclude_domains: z.array(z.string()).optional(), after: z.string().optional().describe("YYYY-MM-DD") }),
  read_pages: z.object({ urls: z.array(z.string()).max(5) }),
  browse: z.object({ url: z.string() }),
  run_python: z.object({ code: z.string() }),
  record_finding: z.object({ type: z.enum(FINDING_TYPES), url: z.string(), passage: z.string().describe("exact text copied from the page"), claim: z.string(),
    origin: z.enum(["owned", "profile", "directory", "earned", "contributed", "paid", "partner", "affiliated", "unknown"]), published_at: z.string().optional(), about_subject: z.enum(["yes", "unsure"]) }),
  propose_place: z.object({ name: z.string(), url: z.string(), category: z.enum(PLACE_CATEGORIES), why_fit: z.string(), how_to: z.string(), cost: z.string().optional(), deadline: z.string().optional(),
    evidence_url: z.string().optional(), evidence_passage: z.string().optional() }),
  post: z.object({ kind: z.enum(["finding", "question", "request", "objection", "handoff", "note"]), body: z.string(), to: z.string().optional() }),
  read_board: z.object({}),
  delegate: z.object({ agent: z.enum(["presence_scout", "press_scout", "showcase_scout", "voice_scout", "archivist", "profiles_desk"]), goal: z.string() }),
  lookup_profiles: z.object({ name: z.string(), host: z.string().optional(), kind: z.enum(["company", "person", "app", "artist"]).optional() }),
  record_profile: z.object({ platform: z.string(), url: z.string(), handle: z.string().optional(), passage: z.string().describe("exact text copied from the page you read"),
    followers: z.number().int().optional().describe("only if the page states it"), followers_label: z.string().optional().describe("followers, subscribers, ratings, monthly listeners..."),
    image_url: z.string().optional(), location_seen: z.string().optional().describe("location text the page shows, if any") }),
  propose_hero: z.object({ image_url: z.string(), source_url: z.string(), kind: z.enum(["uploaded", "work", "profile_image", "site_screenshot", "og_image"]), why_it_is_them: z.string(),
    confidence: z.number().min(0).max(1) }),
  ask_customer: z.object({ question: z.string().describe("one self-contained question; a number question names the number"), why: z.string().describe("why we ask: what it changes in their brief or score"),
    example: z.string().describe("a concrete example answer showing the shape; never state their name, city, country, employer, nationality, age or a figure unless a finding says so; use blanks like [your city] or [your company] instead"), answer_type: z.enum(["text", "number", "url", "file", "yes_no", "choice"]), unit: z.string().optional().describe("number questions: what is counted"),
    choices: z.array(z.string()).optional(), check: z.enum(["own_site", "profiles", "listings", "third_party", "work_pages", "numbers", "validation", "recent", "one_line", "person", "angles", "timing", "earned", "quoted", "beat_fit", "places"]),
    affects: z.array(z.enum(["findability", "proof", "story", "authority"])).optional() }),
  verdict: z.object({ evidence_id: z.string(), verdict: z.enum(["supported", "contradicted", "unrelated", "affiliated"]), note: z.string() }),
  rate_place: z.object({ opportunity_id: z.string(), keep: z.boolean(), fit_score: z.number().int().min(1).max(5), note: z.string(), how_to: z.string().optional() }),
  add_to_bank: z.object({ places: z.array(z.object({ name: z.string(), url: z.string(), category: z.enum(PLACE_CATEGORIES), segments: z.array(z.string()), topics: z.array(z.string()),
    scope: z.enum(["regional", "global", "unknown"]).describe("global only when its own page says it takes entries from anywhere; one country or city = regional; unsure = unknown"),
    regions: z.array(z.string()).describe("countries or regions it takes entries from; [] when global or unknown"), scope_evidence: z.string().optional().describe("exact text from its own page about who may enter; required for global"), submission: z.enum(["free_listing", "editorial_pitch", "application", "paid", "community_post", "unknown"]), how_to: z.string(), cost: z.string().optional(), passage: z.string().optional() })).max(15) }),
  find_images: z.object({ sources: z.array(z.enum(["own_site", "wikidata", "musicbrainz", "deezer", "discogs", "spotify", "thesportsdb", "openlibrary", "social"])).min(1),
    name: z.string().optional().describe("the name the subject is publicly known by"), alt_name: z.string().optional() }),
  check_images: z.object({}),
  drop_image: z.object({ candidate_id: z.string(), reason: z.string() }),
  read_file: z.object({ file_id: z.string().optional(), from: z.number().int().min(0).optional() }),
  record_file_fact: z.object({ file_id: z.string().optional(), type: z.enum(["identity", "person", "work", "metric", "validation", "timely", "presence"]), passage: z.string().describe("exact text copied from the file"), claim: z.string() }),
  propose_subjects: z.object({ file_type: z.enum(FILE_TYPES), obvious: z.boolean(), reason: z.string(), ignored: z.array(z.string()).optional(),
    options: z.array(z.object({ kind: z.enum(SUBJECT_KINDS), name: z.string(), line: z.string(), evidence: z.string().describe("exact quote from the file"), query: z.string(), urls: z.array(z.string()).optional(), names: z.array(z.string()).optional() })).min(1).max(5) }),
  find_social: z.object({ platforms: z.array(z.enum(["facebook", "instagram", "tiktok", "youtube", "x", "crunchbase", "producthunt"])).optional() }),
  verify_places: z.object({ ids: z.array(z.string()).min(1).max(12) }),
  render_page: z.object({ url: z.string() }),
  record_place_verdict: z.object({ destination_id: z.string(), status: z.enum(["verified", "needs_review", "dead", "parked", "spam", "no_route", "closed", "pay_to_play"]),
    quote: z.string().describe("exact text copied from a page you read"), evidence_url: z.string(), submit_url: z.string().optional(), category: z.enum(PLACE_CATEGORIES).optional(), notes: z.string() }),
  finish: z.object({ summary: z.string().describe("what you found and what is still unknown, in a few sentences"),
    status: z.enum(["complete", "partial"]).optional().describe("partial if work you were asked to do is left undone"),
    found: z.array(z.string()).max(12).optional().describe("the main results, one short line each (ids or names where you have them)"),
    open: z.array(z.string()).max(8).optional().describe("what is still unknown or left to do") }),
};

export interface FinishResult { summary: string; status: "complete" | "partial"; found: string[]; open: string[]; ended_by: "finish" | "closing_step" | "step_limit" | "model_cap" }
/** finish arguments as stored in agent_tasks.result (and returned by the task). */
export function finishResult(args: any, endedBy: FinishResult["ended_by"]): FinishResult {
  const list = (x: unknown, n: number) => (Array.isArray(x) ? x : []).map((v) => String(v ?? "").trim().slice(0, 300)).filter(Boolean).slice(0, n);
  return { summary: String(args?.summary ?? "").slice(0, 2000), status: args?.status === "partial" || endedBy !== "finish" ? "partial" : "complete", found: list(args?.found, 12), open: list(args?.open, 8), ended_by: endedBy };
}
/** The structured partial result when a task ends without finish (closing step refused or the model cap stopped it). */
export function partialResult(tally: Record<string, number>, lastText: string | null, endedBy: "step_limit" | "model_cap", maxTurns: number): FinishResult {
  const did = Object.entries(tally).filter(([t]) => t !== "finish").map(([t, n]) => `${n} ${t}`).join(", ");
  const head = endedBy === "model_cap" ? "Stopped at the model-call limit before calling finish." : `Stopped at the step limit (${maxTurns} steps) before calling finish.`;
  return { summary: `${head}${did ? ` Did: ${did}.` : ""}${lastText ? ` Last note: ${lastText.slice(0, 600)}` : ""} What was recorded is on the board.`, status: "partial",
    found: Object.entries(tally).filter(([t]) => /^(record_|propose_|rate_place|verdict|add_to_bank|ask_customer|delegate)/.test(t)).map(([t, n]) => `${n} x ${t}`), open: ["task ended before the agent summarised it"], ended_by: endedBy };
}
/**
 * The network's router (AgentKit's code router). The working agent runs while it calls tools and has steps left; once its
 * budget is spent, or it answers in plain text without a tool call, the router hands one closing step to the same agent
 * restricted to finish (tool_choice finish), so every task ends with a structured result. Nothing runs after that.
 */
export function routeNext(d: Pick<FirmState, "done" | "closing">, callCount: number, maxTurns: number, last: { toolCalls?: unknown[] } | undefined): "work" | "close" | "stop" {
  if (d.done || d.closing) return "stop";
  if (callCount >= maxTurns) return "close";
  if (callCount > 0 && last && !(last.toolCalls?.length)) return "close";
  return "work";
}

/** StaRouter is the only LLM layer; AgentKit talks to it through its OpenAI-compatible adapter. */
export function firmModel(env: Env, alias: string) {
  return openai({ model: alias, apiKey: env.STAROUTER_API_KEY, baseUrl: (env.STAROUTER_BASE_URL || "https://starouter.lovable.app/api/public/v1").replace(/\/?$/, "/"),
    // AgentKit's OpenAI adapter sends parallel_tool_calls:false; routes that honour it allowed one tool per step, so the
    // critic and the interviewer spent their whole budget one call at a time and never reached finish. Defaults merge last.
        // Room for a step with many calls (a critic rating ten places, a fact-checker ruling on many findings): at 3000 tokens such
    // a step was cut off mid-arguments (2026-11-26, a0ce2afb/f97a82ab fact-checker and critic failed).
    defaultParameters: { max_completion_tokens: 8000, parallel_tool_calls: true } as any });
}

/** Runs one agent task to completion inside the calling Inngest function. */
export async function runAgentTask(task: TaskRow, deps: RuntimeDeps, env: Env, step: any) {
  const def = AGENTS[task.agent]; if (!def) throw new Error(`unknown_agent:${task.agent}`);
  let country: string | null | undefined = task.scan_id ? undefined : null; let zone: string | null = null;
  const deskJobId: string = await step.run("open-task", () => openTask(task, deps, deskFor(def.id)));
  const tools = def.tools.map((name) => createTool({
    name, description: toolDoc(name), parameters: PARAMS[name],
    handler: async (args: any, { network, step: st }: Tool.Options<FirmState>) => {
      const state = network!.state.data;
      // Arguments the model cut off or garbled (patched AgentKit parser marks them): never executed, the agent is told to retry.
      if (args && typeof args === "object" && "__parse_error" in args) return `error: your ${name} call arrived cut off or malformed (${String((args as any).__parse_error).slice(0, 120)}). Call it again, with fewer calls in one step.`;
      state.calls++;
      state.tally[name] = (state.tally[name] ?? 0) + 1;
      if (name === "finish") {
        state.done = true; state.result = finishResult(args, state.closing ? "closing_step" : "finish");
        // A bare finish (seen: the critic rated 9 places and finished with an empty summary) still says what was done.
        if (!state.result.summary.trim()) state.result.summary = `Finished without a summary. Did: ${Object.entries(state.tally).filter(([t]) => t !== "finish").map(([t, n]) => `${n} ${t}`).join(", ") || "nothing"}.`;
        state.summary = state.result.summary;
      }
      // Side effects run once inside a durable step; page text comes back so the state can be rebuilt on replay.
      const r = await (st ?? step).run(`${name}-${state.calls}`, async () => {
        const ctx: ToolCtx = { pages: { ...state.pages }, deskJobId, turn: state.iter, calls: state.calls };
        let out: string;
        try { out = await executeTool(name, args, def, task, ctx, deps); } catch (e) { out = `error: ${String(e instanceof Error ? e.message : e).slice(0, 200)}`; }
        await logStep(deps.db, task, state.iter, name, args, out);
        const added: ToolCtx["pages"] = {}; for (const [k, v] of Object.entries(ctx.pages)) if (!state.pages[k]) added[k] = v;
        return { out, added };
      });
      Object.assign(state.pages, r.added);
      const keys = Object.keys(state.pages); if (keys.length > 24) for (const k of keys.slice(0, keys.length - 24)) delete state.pages[k];
      return r.out;
    },
  }));
  const system = async ({ network }: { network?: any }) => {
      // The customer's own date and time zone (scan country); agents that write to the customer get the full date block.
      if (country === undefined) { try { const [sc] = await deps.db.select<{ country: string | null; timezone: string | null }>("scans", `id=eq.${task.scan_id}&select=country,timezone`); country = sc?.country ?? null; zone = sc?.timezone ?? null; } catch { country = null; } }
      const clk = clock(new Date(), country, zone);
      const dates = def.tools.includes("ask_customer") ? dateBlock(clk) : todayLine(clk);
      const board = await boardLines(deps.db, task.scan_id, 30);
      const it = network?.state.data.iter ?? 0;
      return `${systemPrompt(def)}\n\n${dates}\nSUBJECT: ${JSON.stringify(task.context?.subject ?? {})}\nYOUR TASK (round ${task.round}, from ${task.created_by}): ${task.goal}\n${task.context?.extra ? `CONTEXT:\n${String(task.context.extra).slice(0, 9000)}\n` : ""}BOARD (latest):\n${board}\n${stepLine(it, task.max_turns, !!network?.state.data.windDown, network?.state.data.closing ?? null)}`;
  };
  const stepLine = (it: number, max: number, windDown: boolean, closing: string | null) => closing
    ? `CLOSING STEP: ${closing === "step_limit" ? "your step budget is used up" : "you answered without calling a tool"}. Call finish now and nothing else: summary, status (partial if work you were asked to do is left), found (the main results, one line each), open (what is still unknown).`
    : `Step ${it + 1} of ${max} (${max - it - 1} left after this one). You may call several tools in one step (up to about 10), including finish together with your last record calls.${it + 1 >= max || windDown ? " This is your LAST working step: record what matters and call finish in this same step." : ""}`;
  // AgentKit sends inference through step.ai.infer (the Inngest executor makes the HTTP call), so the count and cap
  // live here: a memoized gate step before every inference, and token usage read from the raw response after it.
  const lifecycle: any = {
      onStart: async ({ network, prompt, history: h }: any) => {
        const history = h ?? [];
        const st = network!.state.data; st.infer++;
        const pend = st.pend; st.pend = { p: 0, c: 0 };
        const g = await step.run(`llm-gate-${st.infer}`, async () => { await meter.tokens(pend.p, pend.c); return meter.gate(); });
        if (!g.ok) {
          st.capped = g.reason; st.done = true;
          st.summary ??= `Stopped at the ${g.reason === "daily_cap" ? "daily" : "scan's"} model-call limit (${g.reason}). What I recorded is on the board.`;
          return { prompt, history, stop: true };
        }
        if (g.wind_down && !st.windDown) st.windDown = true;
        if (!st.windDown) return { prompt, history, stop: false };
        const note = `\n\nThe engagement is at its research limit (${g.scan_calls} of ${g.scan_cap} model calls). Record anything important you have already read, then call finish now. Do not start new searches.`;
        const p2 = prompt.map((m: any, i: number) => (i === 0 && m.type === "text" && m.role === "system" && typeof m.content === "string" ? { ...m, content: m.content + note } : m));
        return { prompt: p2 as any, history, stop: false };
      },
      onResponse: async ({ network, result }: any) => {
        const st = network!.state.data; const u = usageOf(result.raw);
        st.pend = { p: st.pend.p + u.prompt, c: st.pend.c + u.completion }; st.tokens = { p: st.tokens.p + u.prompt, c: st.tokens.c + u.completion };
        return result;
      },
    };
  const agent = createAgent<FirmState>({ name: def.id, description: def.title, tools, system, model: firmModel(env, def.alias), lifecycle });
  // The closing step: the same agent, prompt and history, but only finish and tool_choice forcing it (AgentKit routing).
  const closer = createAgent<FirmState>({ name: `${def.id}_close`, description: `${def.title} (closing)`, tools: tools.filter((t) => t.name === "finish"), tool_choice: "finish", system,
    model: firmModel(env, def.alias), lifecycle });
  const meter = new LlmMeter(deps.db, task.scan_id, task.scan_id ? "agent" : "other");
  const state = createState<FirmState>({ pages: {}, done: false, summary: null, calls: 0, iter: 0, infer: 0, pend: { p: 0, c: 0 }, tokens: { p: 0, c: 0 }, windDown: false, capped: null,
    result: null, closing: null, tally: {} });
  const network = createNetwork<FirmState>({
    name: `${def.id}-${task.id.slice(0, 8)}`, agents: [agent, closer], defaultModel: firmModel(env, def.alias), maxIter: task.max_turns + 1, defaultState: state,
    router: ({ network: n, callCount, lastResult }) => {
      const d = n.state.data; d.iter = callCount;
      const next = routeNext(d, callCount, task.max_turns, lastResult);
      if (next === "close") { d.closing = callCount >= task.max_turns ? "step_limit" : "no_tool_call"; return closer; }
      return next === "work" ? agent : undefined;
    },
  });
  // network.run() works on its own NetworkRun copy of the state: read the summary, turns and token counts from that run.
  const run: any = await network.run(`Begin: ${task.goal}`);
  const st = (run?.state ?? network.state) as typeof network.state;
  const data = st.data; const results: any[] = (st as any).results ?? [];
  // Turns = model steps the network actually ran (the router's call count, or the results it kept).
  data.iter = Math.max(data.iter, results.length);
  const lastText = [...results].reverse().flatMap((r) => [...(r.output ?? [])].reverse()).find((m: any) => m.type === "text" && m.role === "assistant" && typeof m.content === "string" && m.content.trim())?.content ?? null;
  const result: FinishResult = data.result ?? partialResult(data.tally, lastText, data.capped ? "model_cap" : "step_limit", task.max_turns);
  if (data.capped && data.summary && !data.result) result.summary = data.summary;
  const pend = data.pend; data.pend = { p: 0, c: 0 };
  const turns = data.iter;
  await step.run("close-task", async () => { await meter.tokens(pend.p, pend.c); return closeTask(task, deps.db, deskJobId, result, turns, data.calls); });
  return { summary: result.summary, status: result.status, ended_by: result.ended_by, turns, calls: data.calls, llm_calls: data.infer - (data.capped ? 1 : 0), prompt_tokens: data.tokens.p, completion_tokens: data.tokens.c, capped: data.capped };
}
