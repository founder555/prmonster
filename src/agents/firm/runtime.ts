import type { Db } from "../../lib/db";
import type { Exa, ExaResult } from "../../lib/exa";
import type { Llm, ChatMessage } from "../../lib/llm";
import type { Daytona } from "../../lib/daytona";
import { ROLES, assertOwns, assertTool } from "../roles";
import { canonicalize } from "../sources";
import { AGENTS, FINDING_TYPES, PLACE_CATEGORIES, systemPrompt, type AgentDef, type ToolName } from "./catalog";

/**
 * Agent runtime: one reasoning turn = think + up to 6 tool calls + observations. Each turn runs as its own
 * durable Inngest step, so a crash resumes at the last finished turn. The model decides its own next steps;
 * the runtime enforces the role's permissions, the literal-passage rule, the research budget and the turn cap.
 */
export interface TaskRow { id: string; scan_id: string | null; agent: string; role: string; goal: string; context: any; round: number; max_turns: number; created_by: string }
export interface AgentState { turn: number; history: ChatMessage[]; pages: Record<string, { title: string | null; text: string; date: string | null }>; done: boolean; summary: string | null; deskJobId: string | null; calls: number }
export interface RuntimeDeps { db: Db; exa: Exa | null; llm: Llm; daytona: Daytona | null; today: string }

const norm = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
const clip = (s: unknown, n: number) => { const t = String(s ?? ""); return t.length > n ? t.slice(0, n) + "…" : t; };
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const okUrl = (u: unknown): u is string => typeof u === "string" && /^https?:\/\/[^\s]+$/.test(u) && u.length < 2000;

const TOOL_DOCS: Record<ToolName, string> = {
  web_search: `web_search {query, num?: 1-10, category?: "company"|"news"|"research paper"|"pdf"|"github"|"personal site"|"linkedin profile", include_domains?: [..], exclude_domains?: [..], after?: "YYYY-MM-DD"} -> results with url, title, date and the page text (pages become readable for findings).`,
  read_pages: `read_pages {urls: [up to 5]} -> full text of each page (via crawler).`,
  browse: `browse {url} -> open one page in a real browser on the agents' computer (JS-rendered): text, links and any forms. Use for submission pages and listings that need JavaScript.`,
  run_python: `run_python {code} -> run a short Python 3 analysis on data you already have (no web access). Print what you need.`,
  record_finding: `record_finding {type: ${FINDING_TYPES.join("|")}, url, passage: exact text copied from that page, claim: one plain sentence, origin: owned|profile|directory|earned|contributed|paid|partner|affiliated|unknown, published_at?: "YYYY-MM-DD", about_subject: "yes"|"unsure"} -> saves a sourced finding. Rejected if the passage is not literally on a page you read in this task.`,
  propose_place: `propose_place {name, url: the place's own page, category: ${PLACE_CATEGORIES.join("|")}, why_fit: one sentence grounded in evidence, how_to: the concrete way in, cost?: as stated, deadline?: "YYYY-MM-DD", evidence_url: page proving fit, evidence_passage?: exact text from it} -> adds a place where the subject belongs (and to the firm's registry).`,
  post: `post {kind: finding|question|request|objection|handoff|note, body, to?: agent id} -> message on the shared board.`,
  read_board: `read_board {} -> latest messages from all agents.`,
  delegate: `delegate {agent: presence_scout|press_scout|showcase_scout|voice_scout|archivist, goal: specific instructions for this subject} -> assigns work for this round.`,
  ask_customer: `ask_customer {question, why, kind: text|choice|link|number, options?: [..], affects: [findability|proof|story|authority]} -> a question for the customer.`,
  verdict: `verdict {evidence_id, verdict: supported|contradicted|unrelated|affiliated, note} -> rules on a finding after you re-read it.`,
  rate_place: `rate_place {opportunity_id, keep: true|false, fit_score: 1-5, note: one line, how_to?: the most useful step in} -> rules on a proposed place.`,
  add_to_bank: `add_to_bank {places: [up to 15 of {name, url: the place's own submission or listing page, category, segments: [..], topics: [..], regions: ["global"|country|region], submission: free_listing|editorial_pitch|application|paid|community_post|unknown, how_to, cost?, passage?: exact text from that page proving the route is open}]} -> adds places to the shared Place Bank (deduplicated).`,
  finish: `finish {summary} -> end your task with what you found and what is still unknown.`,
};

const TURN_SCHEMA = { type: "object", additionalProperties: false, required: ["thought", "calls"], properties: {
  thought: { type: "string" },
  calls: { type: "array", maxItems: 6, items: { type: "object", additionalProperties: false, required: ["tool", "args_json"], properties: { tool: { type: "string" }, args_json: { type: "string" } } } },
} } as const;

export function initialState(): AgentState { return { turn: 0, history: [], pages: {}, done: false, summary: null, deskJobId: null, calls: 0 }; }

/** Board snapshot written as short lines, newest last. */
export async function boardLines(db: Db, scanId: string | null, limit = 40) {
  const rows = await db.select<{ id: number; from_agent: string; to_agent: string | null; kind: string; body: string }>("agent_messages", `${scanId ? `scan_id=eq.${scanId}` : "scan_id=is.null"}&select=id,from_agent,to_agent,kind,body&order=id.desc&limit=${limit}`);
  return rows.reverse().map((m) => `#${m.id} ${m.from_agent}${m.to_agent ? " -> " + m.to_agent : ""} [${m.kind}]: ${clip(m.body, 400)}`).join("\n") || "(board is empty)";
}

export async function post(db: Db, scanId: string | null, taskId: string | null, from: string, kind: string, body: string, to: string | null = null, refs: unknown[] = []) {
  await db.insert("agent_messages", { scan_id: scanId, task_id: taskId, from_agent: from, to_agent: to, kind, body: body.slice(0, 2000), refs });
}

/** One reasoning turn. Returns the new state; persisted by the caller's durable step. */
export async function runTurn(task: TaskRow, state: AgentState, deps: RuntimeDeps): Promise<AgentState> {
  const agent = AGENTS[task.agent]; if (!agent) throw new Error(`unknown_agent:${task.agent}`);
  const s: AgentState = { ...state, pages: { ...state.pages }, history: [...state.history], turn: state.turn + 1 };
  if (s.turn === 1) {
    if (!s.deskJobId) {
      const [job] = await deps.db.insert<{ id: string }>("desk_jobs", { scan_id: task.scan_id, desk_id: deskFor(agent.id), operation_key: `${task.scan_id}:task:${task.id}`, state: "running", attempts: 1,
        max_iterations: task.max_turns, max_sources: 40, started_at: new Date().toISOString() }, { upsertOn: "operation_key" });
      s.deskJobId = job.id;
    }
    await deps.db.update("agent_tasks", `id=eq.${task.id}`, { state: "running", started_at: new Date().toISOString() });
  }
  const docs = agent.tools.map((t) => TOOL_DOCS[t]).join("\n");
  const brief = `Today is ${deps.today}.\nSUBJECT: ${JSON.stringify(task.context?.subject ?? {})}\nYOUR TASK (round ${task.round}, from ${task.created_by}): ${task.goal}\n${task.context?.extra ? `CONTEXT:\n${clip(task.context.extra, 9000)}\n` : ""}`;
  const board = await boardLines(deps.db, task.scan_id, 30);
  const last = s.turn >= task.max_turns ? "\nThis is your LAST turn: record what matters and call finish." : "";
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt(agent, docs) },
    { role: "user", content: `${brief}\nBOARD (latest):\n${board}\n\nTurn ${s.turn} of ${task.max_turns}.${last}` },
    ...s.history.slice(-10),
  ];
  let out: { thought: string; calls: { tool: string; args_json: string }[] };
  try {
    const r = await deps.llm.json<typeof out>({ alias: agent.alias, schemaName: "agent_turn", schema: TURN_SCHEMA as unknown as Record<string, unknown>, maxTokens: 2500, messages });
    out = r.data;
  } catch (e) {
    const r = await deps.llm.json<typeof out>({ alias: "fast", schemaName: "agent_turn", schema: TURN_SCHEMA as unknown as Record<string, unknown>, maxTokens: 2000, messages });
    out = r.data;
  }
  const calls = (out.calls ?? []).slice(0, 6);
  const observations: string[] = []; const stepRows: any[] = [];
  for (const c of calls) {
    let args: any = {}; try { args = JSON.parse(c.args_json || "{}"); } catch { observations.push(`${c.tool}: bad args_json`); continue; }
    let obs: string;
    try { obs = await callTool(c.tool as ToolName, args, agent, task, s, deps); }
    catch (e) { obs = `error: ${clip(e instanceof Error ? e.message : e, 200)}`; }
    s.calls++;
    observations.push(`${c.tool} -> ${obs}`);
    stepRows.push({ task_id: task.id, scan_id: task.scan_id, agent: agent.id, turn: s.turn, thought: clip(out.thought, 1500), tool: c.tool, tool_input: args, tool_output: clip(obs, 3000) });
    if (c.tool === "finish") { s.done = true; s.summary = String(args.summary ?? "").slice(0, 2000); }
  }
  if (!calls.length) stepRows.push({ task_id: task.id, scan_id: task.scan_id, agent: agent.id, turn: s.turn, thought: clip(out.thought, 1500), tool: null });
  if (stepRows.length) await deps.db.insert("agent_steps", stepRows);
  s.history.push({ role: "assistant", content: JSON.stringify({ thought: clip(out.thought, 800), calls }) });
  s.history.push({ role: "user", content: `RESULTS:\n${observations.map((o) => clip(o, 3500)).join("\n\n") || "(no calls)"}` });
  if (s.turn >= task.max_turns && !s.done) { s.done = true; s.summary = s.summary ?? `Stopped at the turn limit. Last thought: ${clip(out.thought, 300)}`; }
  // Keep the durable state small: page text is capped, oldest pages dropped first.
  const keys = Object.keys(s.pages); if (keys.length > 24) for (const k of keys.slice(0, keys.length - 24)) delete s.pages[k];
  if (s.done) await finishTask(task, s, deps.db);
  return s;
}

async function finishTask(task: TaskRow, s: AgentState, db: Db) {
  await db.update("agent_tasks", `id=eq.${task.id}`, { state: "done", turns: s.turn, result: { summary: s.summary, calls: s.calls }, finished_at: new Date().toISOString() });
  if (s.deskJobId) await db.update("desk_jobs", `id=eq.${s.deskJobId}`, { state: "succeeded", output: { summary: s.summary }, finished_at: new Date().toISOString() });
  if (s.summary) await post(db, task.scan_id, task.id, task.agent, "handoff", `Done: ${s.summary}`);
}

const DESK: Record<string, string> = { chief_of_staff: "chief_of_staff", presence_scout: "presence_scout", press_scout: "press_scout", showcase_scout: "showcase_scout",
  voice_scout: "voice_scout", archivist: "archivist", fact_checker: "fact_checker_agent", outlet_fit_critic: "outlet_fit_critic", interviewer: "interviewer", place_harvester: "place_harvester" };
const deskFor = (a: string) => DESK[a] ?? "chief_of_staff";

const ORIGIN: Record<string, string> = { owned: "owned", profile: "profile", directory: "directory", earned: "earned_reported", contributed: "earned_contributed", paid: "paid", partner: "partner", affiliated: "partner", unknown: "unknown" };

function remember(s: AgentState, r: ExaResult) {
  if (!r.url) return;
  const text = [r.title ?? "", r.text ?? "", ...(r.highlights ?? [])].join("\n").slice(0, 9000);
  if (text.trim()) s.pages[r.url] = { title: r.title ?? null, text, date: r.publishedDate ?? null };
}

async function callTool(tool: ToolName, a: any, agent: AgentDef, task: TaskRow, s: AgentState, deps: RuntimeDeps): Promise<string> {
  if (!agent.tools.includes(tool)) return `not allowed for ${agent.id}`;
  const role = ROLES[agent.role]; const db = deps.db;
  const op = `${task.scan_id}:${task.id}:t${s.turn}:c${s.calls}`;
  switch (tool) {
    case "web_search": {
      assertTool(role, "exa.search"); if (!deps.exa) return "research provider not connected";
      const q = String(a.query ?? "").slice(0, 400); if (!q) return "empty query";
      const res = await deps.exa.search(op, { query: q, numResults: Math.max(1, Math.min(10, Number(a.num) || 8)), type: "auto", text: true, highlights: true,
        ...(a.category ? { category: String(a.category) } : {}), ...(Array.isArray(a.include_domains) && a.include_domains.length ? { includeDomains: a.include_domains.slice(0, 10) } : {}),
        ...(Array.isArray(a.exclude_domains) && a.exclude_domains.length ? { excludeDomains: a.exclude_domains.slice(0, 20) } : {}),
        ...(a.after ? { startPublishedDate: String(a.after) } : {}) } as any);
      res.forEach((r) => remember(s, r));
      return res.length ? res.map((r, i) => `${i + 1}. ${clip(r.title, 120)} | ${r.url} | ${r.publishedDate?.slice(0, 10) ?? "undated"}\n   ${clip((r.highlights ?? []).join(" … ") || r.text, 500)}`).join("\n") : "no results";
    }
    case "read_pages": {
      assertTool(role, "exa.contents"); if (!deps.exa) return "research provider not connected";
      const urls = (Array.isArray(a.urls) ? a.urls : [a.url]).filter(okUrl).slice(0, 5); if (!urls.length) return "no valid urls";
      const res = await deps.exa.contents(op, urls); res.forEach((r) => remember(s, r));
      const missing = urls.filter((u: string) => !res.some((r) => r.url === u));
      return res.map((r) => `== ${r.url} (${clip(r.title, 100)}, ${r.publishedDate?.slice(0, 10) ?? "undated"})\n${clip(r.text, 3500)}`).join("\n\n") + (missing.length ? `\n(could not read: ${missing.join(", ")})` : "");
    }
    case "browse": {
      assertTool(role, "browser.read"); const url = a.url; if (!okUrl(url)) return "invalid url";
      if (deps.daytona) {
        const b = await deps.daytona.browse(url, 9000);
        if (b.ok && b.text) {
          s.pages[url] = { title: b.title ?? null, text: b.text, date: null }; if (b.final_url && b.final_url !== url) s.pages[b.final_url] = s.pages[url];
          return `== ${b.final_url ?? url} (${clip(b.title, 100)}, HTTP ${b.status ?? "?"})\n${clip(b.text, 3500)}\nFORMS: ${clip(JSON.stringify(b.forms ?? []), 800)}\nLINKS: ${clip((b.links ?? []).slice(0, 30).map((l) => `${l.t} <${l.h}>`).join("; "), 1500)}`;
        }
      }
      if (!deps.exa) return "browser unavailable";
      const [r] = await deps.exa.contents(op, [url]); if (!r) return "could not open the page (browser network restricted; crawler had no copy)";
      remember(s, r); return `(read via crawler; the agent computer cannot reach this site) == ${r.url}\n${clip(r.text, 3500)}`;
    }
    case "run_python": {
      assertTool(role, "sandbox.python"); if (!deps.daytona) return "agent computer not connected";
      const r = await deps.daytona.python(String(a.code ?? "").slice(0, 8000)); return `${r.ok ? "ok" : "failed"}\n${r.output}`;
    }
    case "record_finding": {
      assertOwns(role, "evidence_items");
      const type = String(a.type); if (!(FINDING_TYPES as readonly string[]).includes(type)) return `type must be one of ${FINDING_TYPES.join(", ")}`;
      const url = a.url; const passage = String(a.passage ?? "").trim(); const claim = String(a.claim ?? "").trim();
      if (!okUrl(url) || passage.length < 12 || !claim) return "rejected: need url, passage (12+ chars) and claim";
      if (a.about_subject !== "yes") { await post(db, task.scan_id, task.id, agent.id, "question", `Unsure this is the subject: ${claim} (${url})`); return "not saved; posted to the board as a question"; }
      const page = s.pages[url] ?? Object.entries(s.pages).find(([k]) => canonicalize(k).canonical === canonicalize(url).canonical)?.[1];
      if (!page) return "rejected: you have not read this page in this task. Read it first.";
      if (!norm(page.text).includes(norm(passage))) return "rejected: passage not found literally on the page. Copy it exactly.";
      const c = canonicalize(url); const origin = ORIGIN[String(a.origin ?? "unknown")] ?? "unknown";
      const [src] = await db.insert<{ id: string }>("sources", { url, canonical_url: c.canonical, family_key: c.family, domain: c.domain, title: page.title, published_at: safeDate(a.published_at ?? page.date), origin_class: origin }, { upsertOn: "url" });
      const [ev] = await db.insert<{ id: string }>("evidence_items", { scan_id: task.scan_id, subject_id: task.context?.subject?.subject_id ?? null, desk_job_id: s.deskJobId, source_id: src.id,
        kind: type === "quote" ? "quote" : "fact", origin: "source", claim: claim.slice(0, 1000), supporting_passage: passage.slice(0, 2000), entity_match: "matched",
        verification: "supported", published_at: safeDate(a.published_at ?? page.date), retrieved_via: "agent", section: type, found_by: agent.id });
      return `saved finding ${ev.id}`;
    }
    case "propose_place": {
      assertOwns(role, "opportunities");
      const url = a.url; const cat = String(a.category); const name = String(a.name ?? "").trim();
      if (!okUrl(url) || !name) return "rejected: need name and url";
      if (!(PLACE_CATEGORIES as readonly string[]).includes(cat)) return `category must be one of ${PLACE_CATEGORIES.join(", ")}`;
      const dup = await db.select<{ id: string }>("opportunities", `scan_id=eq.${task.scan_id}&url=eq.${encodeURIComponent(url)}&select=id&limit=1`);
      if (dup.length) return `already proposed (${dup[0].id})`;
      const read = !!s.pages[url];
      let evPassageOk = false;
      if (okUrl(a.evidence_url) && a.evidence_passage && s.pages[a.evidence_url]) evPassageOk = norm(s.pages[a.evidence_url].text).includes(norm(String(a.evidence_passage)));
      let destId: string | null = null;
      try {
        const existing = await db.select<{ id: string; times_matched: number }>("destinations", `official_url=eq.${encodeURIComponent(url)}&select=id,times_matched&limit=1`);
        if (existing.length) { destId = existing[0].id; await db.update("destinations", `id=eq.${destId}`, { times_matched: (existing[0].times_matched ?? 0) + 1 }); }
        else {
          const [d] = await db.insert<{ id: string }>("destinations", { name: name.slice(0, 200), official_url: url, channel_type: cat, category: cat, fit_notes: String(a.why_fit ?? "").slice(0, 400),
            access_notes: String(a.how_to ?? "").slice(0, 600), discovered_by: agent.id, discovered_scan: task.scan_id, evidence_url: okUrl(a.evidence_url) ? a.evidence_url : null,
            evidence_passage: evPassageOk ? String(a.evidence_passage).slice(0, 800) : null, how_to: String(a.how_to ?? "").slice(0, 600), cost_note: a.cost ? String(a.cost).slice(0, 200) : null,
            freshness_state: "agent_discovered", times_matched: 1 });
          destId = d.id;
        }
      } catch { /* registry write is best effort; the scan's own place still saves */ }
      const [o] = await db.insert<{ id: string }>("opportunities", { scan_id: task.scan_id, kind: cat, category: cat, name: name.slice(0, 300), url, readiness: "research_candidate",
        fit_reason: String(a.why_fit ?? "").slice(0, 600), how_to: String(a.how_to ?? "").slice(0, 600), fees: a.cost ? String(a.cost).slice(0, 200) : null,
        deadline_at: safeDate(a.deadline), found_by: agent.id, destination_id: destId, eligibility: read ? "page read by agent" : "page not yet read",
        contact_route: okUrl(a.evidence_url) ? a.evidence_url : null });
      return `saved place ${o.id}${read ? "" : " (note: you have not read the place's own page; the critic will check it)"}`;
    }
    case "post": {
      const kind = ["finding", "question", "request", "objection", "handoff", "note"].includes(a.kind) ? a.kind : "note";
      await post(db, task.scan_id, task.id, agent.id, kind, String(a.body ?? ""), a.to ? String(a.to) : null); return "posted";
    }
    case "read_board": return await boardLines(db, task.scan_id, 40);
    case "delegate": {
      assertOwns(role, "agent_tasks");
      const target = String(a.agent); const def = AGENTS[target];
      if (!def || !["presence_scout", "press_scout", "showcase_scout", "voice_scout", "archivist"].includes(target)) return "unknown specialist";
      const open = await db.select<{ id: string }>("agent_tasks", `scan_id=eq.${task.scan_id}&round=eq.${task.round}&created_by=eq.chief_of_staff&select=id`);
      if (open.length >= 8) return "round is full (8 tasks)";
      const [t] = await db.insert<{ id: string }>("agent_tasks", { scan_id: task.scan_id, parent_id: task.id, agent: target, role: def.role, goal: String(a.goal ?? "").slice(0, 2000),
        context: { subject: task.context?.subject ?? {} }, round: task.round, created_by: "chief_of_staff", max_turns: def.maxTurns });
      await post(db, task.scan_id, task.id, agent.id, "plan", `${def.title}: ${clip(a.goal, 300)}`, target);
      return `assigned ${t.id}`;
    }
    case "ask_customer": {
      assertOwns(role, "customer_questions");
      const open = await db.select<{ id: string }>("customer_questions", `scan_id=eq.${task.scan_id}&state=eq.open&select=id`);
      if (open.length >= 4) return "already 4 open questions";
      const kind = ["text", "choice", "link", "number"].includes(a.kind) ? a.kind : "text";
      const affects = (Array.isArray(a.affects) ? a.affects : []).filter((x: string) => ["findability", "proof", "story", "authority"].includes(x));
      const [q] = await db.insert<{ id: string }>("customer_questions", { scan_id: task.scan_id, brief_version: task.context?.brief_version ?? 1, question: String(a.question ?? "").slice(0, 300),
        why: String(a.why ?? "").slice(0, 300), kind, options: Array.isArray(a.options) ? a.options.slice(0, 6).map((x: unknown) => String(x).slice(0, 120)) : [], affects });
      return `asked ${q.id}`;
    }
    case "verdict": {
      assertOwns(role, "evidence_items");
      const id = String(a.evidence_id ?? ""); if (!/^[0-9a-f-]{36}$/.test(id)) return "bad evidence_id";
      const v = String(a.verdict);
      const [row] = await db.select<{ source_id: string | null }>("evidence_items", `id=eq.${id}&scan_id=eq.${task.scan_id}&select=source_id`);
      if (!row) return "not a finding of this scan";
      if (v === "supported") await db.update("evidence_items", `id=eq.${id}`, { verification: "supported" });
      else if (v === "contradicted") await db.update("evidence_items", `id=eq.${id}`, { verification: "contradicted" });
      else if (v === "unrelated") await db.update("evidence_items", `id=eq.${id}`, { entity_match: "namesake", verification: "contradicted" });
      else if (v === "affiliated" && row.source_id) await db.update("sources", `id=eq.${row.source_id}`, { origin_class: "partner" });
      else return "verdict must be supported|contradicted|unrelated|affiliated";
      await post(db, task.scan_id, task.id, agent.id, v === "supported" ? "verdict" : "objection", `${v}: ${clip(a.note, 300)}`, null, [id]);
      return "recorded";
    }
    case "rate_place": {
      assertOwns(role, "opportunities");
      const id = String(a.opportunity_id ?? ""); if (!/^[0-9a-f-]{36}$/.test(id)) return "bad opportunity_id";
      const keep = a.keep === true || a.keep === "true"; const score = Math.max(1, Math.min(5, Number(a.fit_score) || 1));
      await db.update("opportunities", `id=eq.${id}&scan_id=eq.${task.scan_id}`, { fit_score: keep ? score : 0, critic_note: String(a.note ?? "").slice(0, 400),
        readiness: keep ? "research_candidate" : "ineligible", checked_at: new Date().toISOString(), ...(a.how_to ? { how_to: String(a.how_to).slice(0, 600) } : {}) });
      return "rated";
    }
    case "add_to_bank": {
      assertOwns(role, "destinations");
      const list = (Array.isArray(a.places) ? a.places : []).slice(0, 15); let added = 0, dup = 0, bad = 0; const notes: string[] = [];
      for (const p of list) {
        const url = p?.url; const cat = String(p?.category ?? ""); const name = String(p?.name ?? "").trim();
        if (!okUrl(url) || !name || !(PLACE_CATEGORIES as readonly string[]).includes(cat)) { bad++; continue; }
        const dom = hostOf(url);
        const ex = await db.select<{ id: string; segments: string[] }>("destinations", `domain=eq.${encodeURIComponent(dom)}&category=eq.${cat}&select=id,segments&limit=1`);
        const segs = (Array.isArray(p.segments) ? p.segments : []).map(String).slice(0, 8);
        if (ex.length) { dup++; const merged = [...new Set([...(ex[0].segments ?? []), ...segs])]; await db.update("destinations", `id=eq.${ex[0].id}`, { segments: merged }); continue; }
        const page = s.pages[url]; const passage = p.passage ? String(p.passage) : "";
        const verified = !!page && (!passage || norm(page.text).includes(norm(passage)));
        const sub = ["free_listing", "editorial_pitch", "application", "paid", "community_post"].includes(p.submission) ? p.submission : "unknown";
        await db.insert("destinations", { name: name.slice(0, 200), official_url: url, domain: dom, channel_type: cat, category: cat, segments: segs,
          audience_topics: (Array.isArray(p.topics) ? p.topics : []).map(String).slice(0, 10), geographies: (Array.isArray(p.regions) && p.regions.length ? p.regions : ["global"]).map(String).slice(0, 6),
          submission_kind: sub, how_to: String(p.how_to ?? "").slice(0, 600), access_notes: String(p.how_to ?? "").slice(0, 600), cost_note: p.cost ? String(p.cost).slice(0, 200) : null,
          fit_notes: segs.join(", "), evidence_url: page ? url : null, evidence_passage: verified && passage ? passage.slice(0, 800) : null,
          discovered_by: agent.id, freshness_state: verified ? "checked" : "agent_discovered", verified_at: verified ? new Date().toISOString() : null, times_matched: 0 });
        added++; if (!page) notes.push(name);
      }
      return `added ${added}, already in bank ${dup}, invalid ${bad}${notes.length ? `. Not yet opened (unverified): ${notes.slice(0, 8).join(", ")}` : ""}`;
    }
    case "finish": return "finished";
  }
  return "unknown tool";
}
const safeDate = (d?: unknown) => { if (!d) return null; const t = Date.parse(String(d)); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
