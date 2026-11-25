import { BudgetDenied, BudgetGuard } from "../lib/budget";
import { Db, audit, scanEvent } from "../lib/db";
import { Exa } from "../lib/exa";
import { makeLlm } from "../lib/llm";
import { Daytona } from "../lib/daytona";
import { runDesk, type Subject } from "../agents/desk";
import { FREE_SCAN_DESKS } from "../agents/desks";
import { buildPitch } from "../agents/pitch";
import { AGENTS, SCOUTS } from "../agents/firm/catalog";
import { post, type TaskRow } from "../agents/firm/runtime";
import { runAgentTask } from "../agents/firm/kit";
import { classifySubject, composeBrief, type Profile } from "../agents/firm/brief";
import { computeScore } from "../agents/firm/score";
import { EVENTS, getRuntimeEnv, inngest } from "./client";

/**
 * The agent firm on Inngest. agentRun runs ONE agent task on AgentKit (durable inference and tool steps). firmScan is the
 * engagement: identity -> classification -> Chief of Staff rounds (plan, delegate, review) with specialists in
 * parallel -> Fact-checker and Outlet-fit Critic -> Interviewer -> Brief Editor -> pitch. firmRescore reruns the
 * relevant work when the customer answers questions. placeHarvest grows the shared Place Bank on a schedule.
 */
const TERMINAL = new Set(["succeeded", "partial", "failed", "cancelled", "expired"]);
const today = () => new Date().toISOString().slice(0, 10);

function deps(pool: string, scanId?: string) {
  const env = getRuntimeEnv(); const db = new Db(env);
  const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, pool, scanId), env.EXA_BASE_URL || undefined) : null;
  const daytona = (env as any).DAYTONA_API_KEY ? new Daytona((env as any).DAYTONA_API_KEY) : null;
  return { db, exa, llm: makeLlm(env), daytona, today: today() };
}
async function setState(db: Db, id: string, state: string, reason: string | null, extra: Record<string, unknown> = {}) {
  await db.update("scans", `id=eq.${id}`, { state, state_reason: reason, ...extra });
  await scanEvent(db, id, "state", "pipeline", reason ?? state, { state });
}
async function newTask(db: Db, scanId: string | null, agent: string, goal: string, round: number, createdBy: string, extra: string | null, subject: unknown, cellId?: string) {
  const def = AGENTS[agent];
  const [t] = await db.insert<{ id: string }>("agent_tasks", { scan_id: scanId, agent, role: def.role, goal: goal.slice(0, 3000), context: { subject, extra }, round, created_by: createdBy, max_turns: def.maxTurns, ...(cellId ? { cell_id: cellId } : {}) });
  return t.id;
}

/** One agent task: think-act-observe turns until it finishes or hits its turn budget. */
export const agentRun = inngest.createFunction(
  { id: "agent-run", name: "Agent task", retries: 2, concurrency: [{ limit: 5 }], timeouts: { finish: "25m" }, triggers: [{ event: EVENTS.agentRun }],
    onFailure: async ({ event, error }) => { const db = new Db(getRuntimeEnv()); const id = (event.data as any)?.event?.data?.task_id;
      if (id) await db.update("agent_tasks", `id=eq.${id}`, { state: "failed", error: String(error?.message ?? "").slice(0, 400), finished_at: new Date().toISOString() }); } },
  async ({ event, step }) => {
    const taskId = (event.data as { task_id: string }).task_id;
    const task = await step.run("load", async () => { const { db } = deps("exa:free_scan");
      const [t] = await db.select<TaskRow>("agent_tasks", `id=eq.${taskId}&select=id,scan_id,agent,role,goal,context,round,max_turns,created_by`); return t ?? null; });
    if (!task) return { missing: true };
    const d = deps(task.scan_id ? "exa:free_scan" : "exa:harvest", task.scan_id ?? undefined);
    let res: { summary: string; turns: number; calls: number };
    try { res = await runAgentTask(task, d, getRuntimeEnv(), step); }
    catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes("budget_denied")) throw e;
      await step.run("budget-stop", async () => { await post(d.db, task.scan_id, task.id, task.agent, "note", "Stopped at the research budget limit.");
        await d.db.update("agent_tasks", `id=eq.${task.id}`, { state: "done", result: { summary: "Stopped at the research budget limit." }, finished_at: new Date().toISOString() }); });
      res = { summary: "Stopped at the research budget limit.", turns: 0, calls: 0 };
    }
    return { task_id: taskId, ...res };
  },
);

const invoke = (step: any, id: string, taskId: string) => step.invoke(id, { function: agentRun, data: { task_id: taskId }, timeout: "30m" }).catch((e: unknown) => ({ error: String(e).slice(0, 200) }));

async function teamPhase(step: any, scanId: string, subject: any, profile: Profile, opts: { rounds: number; firstRoundExtra: string; label: string }) {
  for (let round = 1; round <= opts.rounds; round++) {
    const chiefId = await step.run(`${opts.label}chief-r${round}`, async () => {
      const { db } = deps("exa:free_scan", scanId);
      const done = await db.select<any>("agent_tasks", `scan_id=eq.${scanId}&state=eq.done&agent=neq.chief_of_staff&select=agent,goal,result,round&order=created_at.asc&limit=40`);
      const counts = await db.select<{ section: string }>("evidence_items", `scan_id=eq.${scanId}&select=section&limit=1000`);
      const places = await db.select<{ id: string }>("opportunities", `scan_id=eq.${scanId}&select=id&limit=1000`);
      const extra = round === 1 ? opts.firstRoundExtra
        : `Round ${round}. Work so far:\n${done.map((t: any) => `- ${t.agent} (r${t.round}): ${String(t.result?.summary ?? "").slice(0, 500)}`).join("\n")}\nFindings: ${counts.length}. Places proposed: ${places.length}.\nDecide: delegate follow-up work that would materially change the brief (gaps, contradictions, strong leads), or finish if the picture is complete enough.`;
      return newTask(db, scanId, "chief_of_staff", round === 1 ? "Plan this engagement and delegate the research." : "Review the board and decide the next round.", round, "system", extra, { ...subject, profile });
    });
    await invoke(step, `${opts.label}run-chief-r${round}`, chiefId);
    const tasks: string[] = await step.run(`${opts.label}tasks-r${round}`, async () => {
      const { db } = deps("exa:free_scan", scanId);
      const rows = await db.select<{ id: string }>("agent_tasks", `scan_id=eq.${scanId}&round=eq.${round}&created_by=eq.chief_of_staff&state=eq.queued&select=id`);
      if (round > 1) return rows.map((r) => r.id);
      // Round 1: the chief shapes the goals, but the core bench always runs so every brief rests on the same evidence base.
      if (rows.length) {
        const ids = rows.map((r) => r.id);
        const have = new Set((await db.select<{ agent: string }>("agent_tasks", `scan_id=eq.${scanId}&round=eq.1&created_by=eq.chief_of_staff&select=agent`)).map((r) => r.agent));
        for (const a of SCOUTS) if (!have.has(a)) ids.push(await newTask(db, scanId, a, `Research ${subject.name ?? subject.input} (${profile.one_line}) for your mission. Segments: ${profile.segments.join(", ")}. Topics: ${profile.topics.join(", ")}. Regions: ${profile.regions.join(", ")}.`, round, "chief_of_staff", null, { ...subject, profile }));
        return ids;
      }
      // The chief must not leave the client unresearched: fall back to the full specialist bench.
      const ids: string[] = [];
      for (const a of SCOUTS) ids.push(await newTask(db, scanId, a, `Research ${subject.name ?? subject.input} (${profile.one_line}) for your mission. Segments: ${profile.segments.join(", ")}. Topics: ${profile.topics.join(", ")}. Regions: ${profile.regions.join(", ")}.`, round, "chief_of_staff", null, { ...subject, profile }));
      return ids;
    });
    if (!tasks.length) break;
    await step.run(`${opts.label}event-r${round}`, async () => { const { db } = deps("exa:free_scan", scanId);
      await scanEvent(db, scanId, "progress", "agents", `Round ${round}: ${tasks.length} specialists working`, { round, tasks: tasks.length }); });
    await Promise.all(tasks.map((t) => invoke(step, `${opts.label}run-${t}`, t)));
  }
}

async function reviewPhase(step: any, scanId: string, subject: any, profile: Profile, label = "") {
  const [fc, oc] = await step.run(`${label}critics`, async () => {
    const { db } = deps("exa:free_scan", scanId);
    const ev = await db.select<any>("evidence_items", `scan_id=eq.${scanId}&verification=neq.contradicted&select=id,section,claim,supporting_passage,found_by,sources(url,origin_class)&limit=150`);
    const pl = await db.select<any>("opportunities", `scan_id=eq.${scanId}&select=id,name,url,category,fit_reason,how_to,fees,deadline_at,found_by&limit=150`);
    await scanEvent(db, scanId, "progress", "quality", "Fact-checker and critic reviewing the team's work");
    const a = await newTask(db, scanId, "fact_checker", "Challenge the team's findings. Re-read anything doubtful and rule on it.", 9, "system",
      ev.map((e: any) => `${e.id} | ${e.section} | ${e.sources?.origin_class} | ${e.sources?.url} | ${String(e.claim).slice(0, 200)} | "${String(e.supporting_passage ?? "").slice(0, 200)}" | by ${e.found_by}`).join("\n"), { ...subject, profile });
    const b = await newTask(db, scanId, "outlet_fit_critic", "Rate every proposed place for this subject. Keep only real fits.", 9, "system",
      pl.map((p: any) => `${p.id} | ${p.category} | ${p.name} | ${p.url} | why: ${String(p.fit_reason ?? "").slice(0, 200)} | how: ${String(p.how_to ?? "").slice(0, 160)} | cost: ${p.fees ?? "?"} | deadline: ${p.deadline_at?.slice(0, 10) ?? "?"}`).join("\n"), { ...subject, profile });
    return [a, b];
  });
  await Promise.all([invoke(step, `${label}run-fact-checker`, fc), invoke(step, `${label}run-critic`, oc)]);
  const iv = await step.run(`${label}interviewer`, async () => {
    const { db } = deps("exa:free_scan", scanId);
    const s = await computeScore(db, scanId);
    const weak = Object.entries(s.dimensions).flatMap(([d, v]) => v.checks.filter((c) => c.points < c.max).map((c) => `${d}: ${c.label} ${c.points}/${c.max} (${c.detail})`));
    const asked = await db.select<any>("customer_questions", `scan_id=eq.${scanId}&select=question,state,answer&limit=20`);
    return newTask(db, scanId, "interviewer", "Write the questions only the customer can answer that would change their score or unlock places.", 9, "system",
      `Score now ${s.total}/100. Weak checks:\n${weak.join("\n")}\nAlready asked:\n${asked.map((q: any) => `- ${q.question} [${q.state}] ${q.answer ?? ""}`).join("\n") || "(none)"}`, { ...subject, profile });
  });
  await invoke(step, `${label}run-interviewer`, iv);
}

/** The free scan, run by the agent firm. Only scans created with engine='firm' run here. */
export const firmScan = inngest.createFunction(
  { id: "firm-scan", name: "Agent firm scan", retries: 2, idempotency: "event.data.scan_id", concurrency: [{ limit: 4 }], timeouts: { finish: "45m" },
    cancelOn: [{ event: EVENTS.scanCancelled, if: "async.data.scan_id == event.data.scan_id" }], triggers: [{ event: EVENTS.scanRequested }],
    onFailure: async ({ event, error }) => { const db = new Db(getRuntimeEnv()); const id = (event.data as any)?.event?.data?.scan_id; if (!id) return;
      const [s] = await db.select<{ state: string; engine: string }>("scans", `id=eq.${id}&select=state,engine`);
      if (s && s.engine === "firm" && !TERMINAL.has(s.state)) await setState(db, id, "failed", "The team stopped after repeated errors.", { pause_reason: String(error?.message ?? "").slice(0, 300) }); } },
  async ({ event, step, attempt }) => {
    const scanId = (event.data as { scan_id: string }).scan_id;
    const intake = await step.run("intake", async () => {
      const { db } = deps("exa:free_scan", scanId);
      const [scan] = await db.select<any>("scans", `id=eq.${scanId}&select=id,state,engine,input_kind,input_normalized,input_raw,subject_id,trace_id`);
      if (!scan || scan.engine !== "firm" || TERMINAL.has(scan.state)) return null;
      let subjectId = scan.subject_id;
      if (!subjectId) { const host = scan.input_kind === "url" ? new URL(scan.input_normalized).hostname.replace(/^www\./, "") : null;
        const [subj] = await db.insert<{ id: string }>("subjects", { primary_url: scan.input_kind === "url" ? scan.input_normalized : null, display_name: host ?? scan.input_raw });
        subjectId = subj.id; await db.update("scans", `id=eq.${scanId}`, { subject_id: subjectId }); }
      await setState(db, scanId, "running", "Your team started", { lease_owner: "inngest:firm-scan", lease_until: new Date(Date.now() + 45 * 60_000).toISOString() });
      const s: Subject = { scanId, subjectId, inputKind: scan.input_kind, input: scan.input_normalized, host: scan.input_kind === "url" ? new URL(scan.input_normalized).hostname.replace(/^www\./, "") : undefined,
        name: scan.input_kind === "url" ? undefined : scan.input_raw, aliases: [], themes: [] };
      return { s, traceId: scan.trace_id as string };
    });
    if (!intake) return { skipped: true };
    let s: Subject = intake.s;
    const ident = await step.run("identity", async () => {
      const d = deps("exa:free_scan", scanId);
      await scanEvent(d.db, scanId, "progress", "identity", "Identity Verifier: checking who this is");
      const out = await runDesk(FREE_SCAN_DESKS.identity, s, { db: d.db, exa: d.exa, llm: d.llm, attempt, traceId: intake.traceId });
      await post(d.db, scanId, null, "identity_verifier", "finding", out.summary + (out.gaps.length ? ` Gaps: ${out.gaps.join(" ")}` : ""));
      return { summary: out.summary, gaps: out.gaps, patch: out.subjectPatch ?? null, candidates: out.candidates ?? [], evidence: out.evidence.slice(0, 12).map((e) => `${e.claim} | "${e.passage ?? ""}" | ${e.url ?? ""}`) };
    });
    s = { ...s, name: s.name ?? ident.patch?.displayName ?? undefined, themes: ident.patch?.themes ?? [] };
    let ambiguous = ident.gaps.some((g: string) => g.startsWith("Identity ambiguous") || g.startsWith("Several different"));
    if (ambiguous) {
      await step.run("await-identity", async () => { const { db } = deps("exa:free_scan", scanId);
        await scanEvent(db, scanId, "finding", "identity_candidates", "Several matches found", { candidates: ident.candidates });
        await setState(db, scanId, "awaiting_information", "Several matches found. Pick the one that is you."); });
      const reply = await step.waitForEvent("identity-reply", { event: EVENTS.identityProvided, timeout: "30m", if: `async.data.scan_id == "${scanId}"` });
      const url = (reply?.data as any)?.url as string | undefined;
      if (url) { s = { ...s, anchor: url }; ambiguous = false;
        await step.run("identity-picked", async () => { const { db } = deps("exa:free_scan", scanId); await setState(db, scanId, "running", "Thanks. Continuing with the one you picked."); }); }
    }
    const profile: Profile = await step.run("classify", async () => {
      const d = deps("exa:free_scan", scanId);
      const p = await classifySubject(d.llm, s.input, s.name ?? null, `${ident.summary}\n${(ident.patch?.themes ?? []).join(", ")}\n${ident.evidence.join("\n")}`);
      await post(d.db, scanId, null, "matcher", "finding", `Profile: ${p.one_line}. Segments ${p.segments.join(", ")}; topics ${p.topics.join(", ")}; regions ${p.regions.join(", ")}.`);
      if (s.subjectId) await d.db.update("subjects", `id=eq.${s.subjectId}`, { ...(s.name ? { display_name: s.name } : {}) });
      return p;
    });
    const subject = { input: s.input, name: s.name ?? s.host ?? s.input, host: s.host ?? null, anchor: s.anchor ?? null, subject_id: s.subjectId, themes: s.themes };
    await teamPhase(step, scanId, subject, profile, { rounds: 3, label: "",
      firstRoundExtra: `Identity notes:\n${ident.summary}\n${ident.evidence.join("\n")}\nProfile: ${JSON.stringify(profile)}\nSpecialists available: ${SCOUTS.map((a) => `${a} (${AGENTS[a].title})`).join(", ")}. Each specialist gets ${8} turns.` });
    await reviewPhase(step, scanId, subject, profile);
    const brief = await step.run("editor", async () => { const d = deps("exa:free_scan", scanId);
      await scanEvent(d.db, scanId, "progress", "strategy", "Brief Editor writing your diagnosis");
      return composeBrief(d.db, d.llm, scanId, { subject: subject.name, profile, ambiguous }); });
    await step.run("pitch", async () => { const d = deps("exa:free_scan", scanId); try { await buildPitch(d.db, d.llm, brief.briefId, 0); } catch (e) { console.error("pitch_failed", String(e).slice(0, 200)); } });
    await step.run("result", async () => { const { db } = deps("exa:free_scan", scanId);
      await scanEvent(db, scanId, "result", "result", "Results ready", { brief_id: brief.briefId, brief_state: brief.state, score: brief.score, places: brief.places });
      await setState(db, scanId, brief.state === "complete" ? "succeeded" : "partial", "Results ready", { lease_owner: null, lease_until: null });
      await audit(db, { actor: "role:chief_of_staff", action: "scan.completed", entity: "scan", entity_id: scanId, scan_id: scanId, trace_id: intake.traceId, detail: { engine: "firm", score: brief.score, places: brief.places } }); });
    return { scanId, brief };
  },
);

/** Customer answered questions: their words become evidence, the team follows up, then the brief is rescored. */
export const firmRescore = inngest.createFunction(
  { id: "firm-rescore", name: "Rescore after answers", retries: 2, concurrency: [{ limit: 1, key: "event.data.scan_id" }], timeouts: { finish: "40m" }, triggers: [{ event: EVENTS.answersProvided }] },
  async ({ event, step }) => {
    const scanId = (event.data as { scan_id: string }).scan_id;
    const ctx = await step.run("load", async () => {
      const { db } = deps("exa:free_scan", scanId);
      const [b] = await db.select<any>("briefs", `scan_id=eq.${scanId}&select=content,version&order=version.desc&limit=1`);
      const qs = await db.select<any>("customer_questions", `scan_id=eq.${scanId}&state=eq.answered&select=id,question,answer,affects,kind&limit=20`);
      const [scan] = await db.select<any>("scans", `id=eq.${scanId}&select=subject_id,input_normalized,input_raw`);
      const fresh = qs.filter((q: any) => q.answer);
      const prior = await db.select<{ claim: string }>("evidence_items", `scan_id=eq.${scanId}&origin=eq.customer_verbatim&select=claim&limit=100`);
      const have = new Set(prior.map((p) => p.claim));
      const rows = fresh.map((q: any) => ({ claim: `${q.question} — Your answer: ${String(q.answer).slice(0, 600)}`, q })).filter((x: any) => !have.has(x.claim)).map((x: any) => ({
        scan_id: scanId, subject_id: scan?.subject_id ?? null, kind: "fact", origin: "customer_verbatim", claim: x.claim, supporting_passage: String(x.q.answer).slice(0, 1000),
        entity_match: "matched", verification: "unverified", retrieved_via: "customer", found_by: "interviewer",
        section: (x.q.affects ?? []).includes("proof") && /\d/.test(x.q.answer) ? "metric" : (x.q.affects ?? []).includes("story") ? "person" : (x.q.affects ?? []).includes("findability") ? "presence" : "work" }));
      if (rows.length) await db.insert("evidence_items", rows);
      await setState(db, scanId, "running", "Your answers are in. The team is following up.");
      return { content: b?.content ?? null, answers: fresh.map((q: any) => `Q: ${q.question}\nA: ${q.answer}`).join("\n\n"), subjectId: scan?.subject_id, input: scan?.input_normalized };
    });
    if (!ctx.content) return { missing: true };
    const profile: Profile = ctx.content.firm?.profile ?? { entity_kind: "unknown", segments: ["startup_founder"], topics: [], regions: ["global"], one_line: "" };
    const subject = { input: ctx.input, name: ctx.content.subject, subject_id: ctx.subjectId };
    const label = `re${String((event as any).id ?? (event as any).ts ?? "x").replace(/[^a-z0-9]/gi, "").slice(-8)}-`;
    await teamPhase(step, scanId, subject, profile, { rounds: 1, label,
      firstRoundExtra: `The customer answered questions. Their answers are their own claims, now on record:\n${ctx.answers}\nDelegate follow-up only where an answer opens new research (verify a claim publicly, search places it unlocks, find coverage they mention). Previous score ${ctx.content.firm?.score?.total ?? "?"}/100.` });
    await reviewPhase(step, scanId, subject, profile, label);
    const brief = await step.run(`${label}editor`, async () => { const d = deps("exa:free_scan", scanId); return composeBrief(d.db, d.llm, scanId, { subject: subject.name, profile, ambiguous: false }); });
    await step.run(`${label}done`, async () => { const { db } = deps("exa:free_scan", scanId);
      await scanEvent(db, scanId, "result", "result", "Rescored", { brief_id: brief.briefId, score: brief.score, places: brief.places, version: brief.version });
      await setState(db, scanId, "succeeded", "Rescored with your answers"); });
    return brief;
  },
);

const CATEGORY_TEXT: Record<string, string> = {
  listing_directory: "directories and listing sites where they can add a profile or listing", review_platform: "review and comparison platforms where they can list and collect reviews",
  launch_showcase: "launch platforms and product showcases where they can submit a launch", award: "awards and rankings with open entries or nominations",
  press_outlet: "publications and blogs that accept story pitches, tips or press releases", podcast: "podcasts that accept guest applications",
  speaking_event: "conferences, meetups and events with open calls for speakers", contributed_article: "publications that accept guest posts or contributed articles",
  community: "online communities where members can share or launch their work", newsletter: "newsletters that accept submissions or features",
  marketplace: "marketplaces and app stores where they can list", gallery_exhibition: "galleries, exhibitions and open calls for work",
  grant_program: "grants, accelerators and programs with open applications", research_deposit: "repositories and archives that accept deposits",
  backlink_resource: "resource pages, curated lists and tool roundups that accept suggestions",
};
const exaRest = async (method: string, path: string, body?: unknown) => {
  const key = getRuntimeEnv().EXA_API_KEY; if (!key) throw new Error("exa_not_configured");
  const r = await fetch(`https://api.exa.ai/websets/v0${path}`, { method, headers: { "x-api-key": key, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`websets_${r.status}:${(await r.text()).slice(0, 200)}`);
  return r.json() as Promise<any>;
};

/**
 * Grows the Place Bank with Exa Websets: for each grid cell, a Webset searches for every site that accepts
 * submissions from that kind of subject, verifies each against criteria, and enriches it with the submission
 * page, cost and how to submit. Verified items enter the bank tagged by segment and category.
 * Off until the 'harvest' kill switch is cleared (spend needs the owner's approval).
 */
export const placeHarvest = inngest.createFunction(
  { id: "place-harvest", name: "Place Bank harvest (Exa Websets)", retries: 1, concurrency: [{ limit: 1 }], timeouts: { finish: "2h" },
    triggers: [{ cron: "TZ=UTC 15 */6 * * *" }, { event: EVENTS.harvestRequested }] },
  async ({ event, step }) => {
    const n = Math.max(1, Math.min(6, Number((event?.data as any)?.cells) || 3));
    const count = Math.max(10, Math.min(250, Number((event?.data as any)?.count) || 100));
    const cells: { id: string; segment: string; category: string; webset: string }[] = await step.run("start-websets", async () => {
      const { db } = deps("exa:harvest");
      const k = await db.select<{ id: string }>("kill_switches", "active=is.true&or=(scope.eq.global,and(scope.eq.provider,key.in.(harvest,exa)))&select=key");
      if (k.length) return [];
      const rows = await db.select<any>("harvest_cells", `next_run_at=lte.${new Date().toISOString()}&select=id,segment,category,runs&order=priority.asc,next_run_at.asc&limit=${n}`);
      const out = [];
      for (const c of rows) {
        const who = c.segment.replace(/_/g, " ");
        const guard = new BudgetGuard(db, "exa:harvest");
        // Websets bills ACUs + searches; ~$0.02-0.06 per verified match incl. enrichments (Exa, Nov 2026). Reserve the high end.
        let ws: any;
        try { ws = await guard.spend(`webset:${c.id}:${new Date().toISOString().slice(0, 13)}`, "websets.create", count * 0.06, async () => ({ result: await exaRest("POST", "/websets", {
          externalId: `${c.id}:${Date.now()}`,
          search: { query: `${CATEGORY_TEXT[c.category] ?? c.category} that accept submissions from ${who} businesses, creators or professionals`, count,
            entity: { type: "custom", description: "A website that accepts submissions, listings, pitches or applications" },
            criteria: [{ description: `The site has a public way for ${who} subjects to submit, list, pitch or apply (a form, a submission page, an email route or an application).` },
              { description: "The site is active: content or submissions from the last 12 months." }] },
          enrichments: [{ description: "URL of the page where you submit, list, pitch or apply", format: "url" },
            { description: "Is it free or paid? If paid, the price as stated", format: "text" },
            { description: "How to submit, in one sentence", format: "text" },
            { description: "Main topics or audience of the site, comma separated", format: "text" },
            { description: "Country or region it serves, or global", format: "text" }],
          metadata: { cell: c.id },
        }) })); } catch (e) { if (e instanceof BudgetDenied) break; throw e; }
        await db.update("harvest_cells", `id=eq.${c.id}`, { last_run_at: new Date().toISOString(), runs: (c.runs ?? 0) + 1, next_run_at: new Date(Date.now() + 14 * 864e5).toISOString(), notes: `webset ${ws.id}` });
        out.push({ id: c.id, segment: c.segment, category: c.category, webset: ws.id });
      }
      return out;
    });
    if (!cells.length) return { skipped: "kill switch or nothing due" };
    for (let i = 0; i < 24; i++) {
      await step.sleep(`wait-${i}`, "3m");
      const busy = await step.run(`status-${i}`, async () => { let b = 0; for (const c of cells) { const w = await exaRest("GET", `/websets/${c.webset}`); if (w.status !== "idle") b++; } return b; });
      if (!busy) break;
    }
    return step.run("bank", async () => {
      const { db } = deps("exa:harvest"); const tally: Record<string, number> = {};
      for (const c of cells) {
        let cursor: string | null = null; let added = 0;
        do {
          const page: any = await exaRest("GET", `/websets/${c.webset}/items?limit=100${cursor ? `&cursor=${cursor}` : ""}`);
          for (const it of page.data ?? []) {
            const ok = (it.evaluations ?? []).every((e: any) => e.satisfied === "yes"); if (!ok) continue;
            const en = (k: number) => String(it.enrichments?.[k]?.result?.[0] ?? "").trim();
            const url = /^https?:\/\//.test(en(0)) ? en(0) : it.properties?.url; if (!url) continue;
            const dom = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } })(); if (!dom) continue;
            const ex = await db.select<{ id: string; segments: string[] }>("destinations", `domain=eq.${encodeURIComponent(dom)}&category=eq.${c.category}&select=id,segments&limit=1`);
            if (ex.length) { await db.update("destinations", `id=eq.${ex[0].id}`, { segments: [...new Set([...(ex[0].segments ?? []), c.segment])] }); continue; }
            const cost = en(1); const region = en(4);
            await db.insert("destinations", { name: String(it.properties?.custom?.title ?? it.properties?.description ?? dom).slice(0, 200), official_url: url, domain: dom,
              channel_type: c.category, category: c.category, segments: [c.segment], audience_topics: en(3).split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 8),
              geographies: region && !/global|worldwide|international/i.test(region) ? [region.slice(0, 60)] : ["global"],
              submission_kind: /free/i.test(cost) && !/paid|\$|€|£/.test(cost) ? "free_listing" : /paid|\$|€|£/.test(cost) ? "paid" : "unknown",
              how_to: en(2).slice(0, 600), access_notes: en(2).slice(0, 600), cost_note: cost.slice(0, 200) || null, fit_notes: String(it.properties?.description ?? "").slice(0, 400),
              evidence_url: it.properties?.url ?? null, evidence_passage: String(it.evaluations?.[0]?.reasoning ?? "").slice(0, 800),
              discovered_by: "exa_websets", freshness_state: "checked", verified_at: new Date().toISOString(), times_matched: 0 });
            added++;
          }
          cursor = page.hasMore ? page.nextCursor : null;
        } while (cursor);
        tally[c.id] = added;
        try { const w = await exaRest("GET", `/websets/${c.webset}`); const cost = (w.searches ?? []).reduce((t: number, x: any) => t + (Number(x.cost?.total) || 0), 0);
          await db.update("harvest_cells", `id=eq.${c.id}`, { notes: `webset ${c.webset}; added ${added}; cost $${cost.toFixed(2)}` }); } catch { /* cost is informational */ }
        const [cell] = await db.select<any>("harvest_cells", `id=eq.${c.id}&select=places_found`);
        await db.update("harvest_cells", `id=eq.${c.id}`, { places_found: (cell?.places_found ?? 0) + added });
      }
      return tally;
    });
  },
);

export const firmFunctions = [agentRun, firmScan, firmRescore, placeHarvest];
