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
  ask_customer: z.object({ question: z.string(), why: z.string(), kind: z.enum(["text", "choice", "link", "number"]), options: z.array(z.string()).optional(), affects: z.array(z.enum(["findability", "proof", "story", "authority"])) }),
  verdict: z.object({ evidence_id: z.string(), verdict: z.enum(["supported", "contradicted", "unrelated", "affiliated"]), note: z.string() }),
  rate_place: z.object({ opportunity_id: z.string(), keep: z.boolean(), fit_score: z.number().int().min(1).max(5), note: z.string(), how_to: z.string().optional() }),
  add_to_bank: z.object({ places: z.array(z.object({ name: z.string(), url: z.string(), category: z.enum(PLACE_CATEGORIES), segments: z.array(z.string()), topics: z.array(z.string()),
    regions: z.array(z.string()), submission: z.enum(["free_listing", "editorial_pitch", "application", "paid", "community_post", "unknown"]), how_to: z.string(), cost: z.string().optional(), passage: z.string().optional() })).max(15) }),
  find_images: z.object({ sources: z.array(z.enum(["own_site", "wikidata", "musicbrainz", "deezer", "discogs", "spotify", "thesportsdb", "openlibrary", "social"])).min(1),
    name: z.string().optional().describe("the name the subject is publicly known by"), alt_name: z.string().optional() }),
  check_images: z.object({}),
  drop_image: z.object({ candidate_id: z.string(), reason: z.string() }),
  read_file: z.object({ file_id: z.string().optional(), from: z.number().int().min(0).optional() }),
  record_file_fact: z.object({ file_id: z.string().optional(), type: z.enum(["identity", "person", "work", "metric", "validation", "timely", "presence"]), passage: z.string().describe("exact text copied from the file"), claim: z.string() }),
  propose_subjects: z.object({ file_type: z.enum(FILE_TYPES), obvious: z.boolean(), reason: z.string(), ignored: z.array(z.string()).optional(),
    options: z.array(z.object({ kind: z.enum(SUBJECT_KINDS), name: z.string(), line: z.string(), evidence: z.string().describe("exact quote from the file"), query: z.string(), urls: z.array(z.string()).optional(), names: z.array(z.string()).optional() })).min(1).max(5) }),
  finish: z.object({ summary: z.string() }),
};

/** StaRouter is the only LLM layer; AgentKit talks to it through its OpenAI-compatible adapter. */
export function firmModel(env: Env, alias: string) {
  return openai({ model: alias, apiKey: env.STAROUTER_API_KEY, baseUrl: (env.STAROUTER_BASE_URL || "https://starouter.lovable.app/api/public/v1").replace(/\/?$/, "/"),
    defaultParameters: { max_completion_tokens: 3000 } as any });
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
      state.calls++;
      if (name === "finish") { state.done = true; state.summary = String(args.summary ?? "").slice(0, 2000); }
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
  const agent = createAgent<FirmState>({
    name: def.id, description: def.title, tools,
    system: async ({ network }) => {
      // The customer's own date and time zone (scan country); agents that write to the customer get the full date block.
      if (country === undefined) { try { const [sc] = await deps.db.select<{ country: string | null; timezone: string | null }>("scans", `id=eq.${task.scan_id}&select=country,timezone`); country = sc?.country ?? null; zone = sc?.timezone ?? null; } catch { country = null; } }
      const clk = clock(new Date(), country, zone);
      const dates = def.tools.includes("ask_customer") ? dateBlock(clk) : todayLine(clk);
      const board = await boardLines(deps.db, task.scan_id, 30);
      const it = network?.state.data.iter ?? 0;
      return `${systemPrompt(def)}\n\n${dates}\nSUBJECT: ${JSON.stringify(task.context?.subject ?? {})}\nYOUR TASK (round ${task.round}, from ${task.created_by}): ${task.goal}\n${task.context?.extra ? `CONTEXT:\n${String(task.context.extra).slice(0, 9000)}\n` : ""}BOARD (latest):\n${board}\nStep ${it + 1} of ${task.max_turns}.${it + 1 >= task.max_turns || network?.state.data.windDown ? " This is your LAST step: record what matters and call finish." : ""}`;
    },
    model: firmModel(env, def.alias),
    // AgentKit sends inference through step.ai.infer (the Inngest executor makes the HTTP call), so the count and cap
    // live here: a memoized gate step before every inference, and token usage read from the raw response after it.
    lifecycle: {
      onStart: async ({ network, prompt, history: h }) => {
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
      onResponse: async ({ network, result }) => {
        const st = network!.state.data; const u = usageOf(result.raw);
        st.pend = { p: st.pend.p + u.prompt, c: st.pend.c + u.completion }; st.tokens = { p: st.tokens.p + u.prompt, c: st.tokens.c + u.completion };
        return result;
      },
    },
  });
  const meter = new LlmMeter(deps.db, task.scan_id, task.scan_id ? "agent" : "other");
  const state = createState<FirmState>({ pages: {}, done: false, summary: null, calls: 0, iter: 0, infer: 0, pend: { p: 0, c: 0 }, tokens: { p: 0, c: 0 }, windDown: false, capped: null });
  const network = createNetwork<FirmState>({
    name: `${def.id}-${task.id.slice(0, 8)}`, agents: [agent], defaultModel: firmModel(env, def.alias), maxIter: task.max_turns, defaultState: state,
    router: ({ network: n, callCount }) => { n.state.data.iter = callCount; return n.state.data.done || callCount >= task.max_turns ? undefined : agent; },
  });
  // network.run() works on its own NetworkRun copy of the state: read the summary, turns and token counts from that run.
  const run: any = await network.run(`Begin: ${task.goal}`);
  const st = (run?.state ?? network.state) as typeof network.state;
  const data = st.data; data.iter = Math.max(data.iter, (st as any).results?.length ?? 0);
  const summary = data.summary ?? "Stopped at the step limit before calling finish.";
  const pend = data.pend; data.pend = { p: 0, c: 0 };
  await step.run("close-task", async () => { await meter.tokens(pend.p, pend.c); return closeTask(task, deps.db, deskJobId, summary, data.iter, data.calls); });
  return { summary, turns: data.iter, calls: data.calls, llm_calls: data.infer - (data.capped ? 1 : 0), prompt_tokens: data.tokens.p, completion_tokens: data.tokens.c, capped: data.capped };
}
