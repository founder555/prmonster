import { BudgetDenied, BudgetGuard } from "../lib/budget";
import { Db, audit, scanEvent } from "../lib/db";
import { Exa } from "../lib/exa";
import { makeLlm } from "../lib/llm";
import { LlmCapped, LlmMeter, llmClosed, scanLlmUsage, type LlmPhase } from "../lib/meter";
import { Daytona } from "../lib/daytona";
import { runDesk, type Subject } from "../agents/desk";
import { FREE_SCAN_DESKS } from "../agents/desks";
import { buildPitch } from "../agents/pitch";
import { AGENTS, SCOUTS } from "../agents/firm/catalog";
import { post, type TaskRow } from "../agents/firm/runtime";
import { runAgentTask } from "../agents/firm/kit";
import { classifySubject, composeBrief, type Profile } from "../agents/firm/brief";
import { computeScore } from "../agents/firm/score";
import { runCopyDesk } from "../agents/firm/copy";
import { heroDecision } from "../agents/firm/profiles";
import { CONFIRMED, checkImages, findImages, DEFAULT_SOURCES, subjectTypeOf } from "../agents/firm/picture";
import { ingestWebset, websetRequest, type ExaRest } from "../agents/firm/harvest";
import { EVENTS, getRuntimeEnv, inngest } from "./client";

/**
 * The agent firm on Inngest. agentRun runs ONE agent task on AgentKit (durable inference and tool steps). firmScan is the
 * engagement: identity -> classification -> Chief of Staff rounds (plan, delegate, review) with specialists in
 * parallel -> Fact-checker and Outlet-fit Critic -> Interviewer -> Brief Editor -> pitch -> Copy Desk. firmRescore reruns the
 * relevant work when the customer answers questions. placeHarvest grows the shared Place Bank on a schedule.
 */
const TERMINAL = new Set(["succeeded", "partial", "failed", "cancelled", "expired"]);
const today = () => new Date().toISOString().slice(0, 10);

function deps(pool: string, scanId?: string, phase: LlmPhase = "agent") {
  const env = getRuntimeEnv(); const db = new Db(env);
  const exa = env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, pool, scanId), env.EXA_BASE_URL || undefined) : null;
  const daytona = (env as any).DAYTONA_API_KEY ? new Daytona((env as any).DAYTONA_API_KEY) : null;
  return { db, exa, llm: makeLlm(env, new LlmMeter(db, scanId ?? null, scanId ? phase : "other")), daytona, today: today(), env };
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

/** Per-scan StaRouter usage, logged to scan_events (kind progress, stage 'usage'). */
async function usageEvent(db: Db, scanId: string, message: string, extra: Record<string, unknown> = {}) {
  const u = await scanLlmUsage(db, scanId);
  const exa = await db.select<{ actual_usd: number | null; estimated_usd: number | null; state: string }>("budget_reservations", `scan_id=eq.${scanId}&select=actual_usd,estimated_usd,state&limit=2000`).catch(() => []);
  const exaUsd = Math.round(exa.reduce((a, r) => a + Number(r.state === "settled" ? r.actual_usd ?? 0 : r.state === "released" ? 0 : r.estimated_usd ?? 0), 0) * 10000) / 10000;
  await scanEvent(db, scanId, "progress", "usage", message, { llm_calls: u.calls, agent_calls: u.agent_calls, compose_calls: u.compose_calls, prompt_tokens: u.prompt_tokens,
    completion_tokens: u.completion_tokens, denied: u.denied, cap: u.cap, capped: u.capped, exa_usd: exaUsd, ...extra });
  return u;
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
    let res: { summary: string; turns: number; calls: number; llm_calls?: number; capped?: string | null };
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
    if (round > 1) {
      const lim = await step.run(`${opts.label}llm-check-r${round}`, async () => { const { db } = deps("exa:free_scan", scanId); const u = await scanLlmUsage(db, scanId);
        if (u.winding_down) await usageEvent(db, scanId, "Research limit reached. The team is wrapping up with what it has.", { round });
        return { stop: u.winding_down }; });
      if (lim.stop) break;
    }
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
  const lim = await step.run(`${label}llm-check-review`, async () => { const { db } = deps("exa:free_scan", scanId); const u = await scanLlmUsage(db, scanId); return { capped: u.capped, calls: u.calls }; });
  if (lim.capped) return; // at the cap the critics and interviewer would be stopped at once; the editor composes from what exists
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

/**
 * Picture desk: one AgentKit agent picks the sources for this kind of subject, gathers and checks images (size + vision via
 * StaRouter, inside the scan's call caps). If the agent stops without checking anything, the default sources for the type run
 * deterministically. Returns the up-to-4 same-name candidates to put in the identity stop when nothing is confirmed.
 */
async function picturePhase(step: any, scanId: string, subject: any, profile: Profile, notes: string, label: string) {
  const taskId = await step.run(`${label}picture-task`, async () => { const { db } = deps("exa:free_scan", scanId);
    await scanEvent(db, scanId, "progress", "picture", "Picture Desk: finding an image that is really you");
    const type = subjectTypeOf(profile, profile.entity_kind);
    return newTask(db, scanId, "picture_desk", `Find the hero image for ${subject.name} (${profile.one_line}). Subject type: ${type.replace(/_/g, " ")}${subject.host ? `; own site ${subject.host}` : "; no own site"}. Suggested sources: ${DEFAULT_SOURCES[type].join(", ")}.`, 1, "system", notes, subject); });
  await invoke(step, `${label}run-picture`, taskId);
  return step.run(`${label}picture-decide`, async () => {
    const d = deps("exa:free_scan", scanId); const type = subjectTypeOf(profile, profile.entity_kind);
    let rows = await d.db.select<any>("hero_candidates", `scan_id=eq.${scanId}&select=*&order=created_at.asc&limit=60`);
    if (!rows.some((r: any) => r.checked_at) && d.env) {
      const ps = { name: subject.name, host: subject.host, anchor: subject.anchor, profile, locations: [], type, scanId, runKey: `fb${String(taskId).slice(0, 6)}`, context: [profile.one_line, ...profile.topics, ...profile.regions, notes.slice(0, 2000)].join("\n") };
      try { await findImages(d.db, d.env, d.exa, ps, DEFAULT_SOURCES[type], subject.name); await checkImages(d.db, d.llm, ps); } catch (e) { console.error("picture_fallback_failed", String(e).slice(0, 200)); }
      rows = await d.db.select<any>("hero_candidates", `scan_id=eq.${scanId}&select=*&order=created_at.asc&limit=60`);
    }
    const dec = heroDecision(profile.entity_kind, !!subject.host, rows, profile);
    await scanEvent(d.db, scanId, "progress", "picture", dec.hero.url ? "Picture Desk found an image that is yours" : "Picture Desk: no confirmed image yet",
      { hero: dec.hero, candidates: dec.candidates.length, type });
    if (dec.hero.url || type === "business") return { ask: null };
    // Up to 4 distinct same-name entries (one image each), best first.
    const seen = new Set<string>(); const offer: any[] = [];
    for (const c of dec.candidates) { if (CONFIRMED.has(c.match) || (c.score ?? 0) <= 0 || !c.source) continue; const k = c.entity ?? c.source; if (seen.has(k)) continue; seen.add(k); offer.push(c); if (offer.length >= 4) break; }
    if (!offer.length) return { ask: null };
    return { ask: { candidates: offer.map((c) => ({ name: String(c.entity ?? subject.name).split(",")[0].slice(0, 90), what: String(c.entity ?? c.match_evidence ?? "").split(",").slice(1).join(",").trim().slice(0, 140), url: c.source, source: c.source_api, image: c.url })),
      images: offer.map((c, i) => ({ id: c.id, url: c.url, source_url: c.source, kind: c.kind, identity_index: i })) } };
  });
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
      const closed = await llmClosed(db);
      if (closed) { await setState(db, scanId, "failed", closed === "daily_cap" ? "Our research team is at today's capacity. Please try again tomorrow." : "Research is paused right now. Please try again later.", { pause_reason: `llm_${closed}` }); return null; }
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
      await step.run("await-identity", async () => { const d = deps("exa:free_scan", scanId); const db = d.db;
        // The same stop confirms the image: top candidates from each match's own page, plus an upload option. Nothing is shown as theirs until they pick.
        const imgs: any[] = [];
        try {
          const urls = ident.candidates.slice(0, 4).map((c: any) => c.url).filter(Boolean);
          const pages = urls.length && d.exa ? await d.exa.contents(`${scanId}:identity-images`, urls, { imageLinks: 3 }) : [];
          for (const [i, c] of ident.candidates.slice(0, 4).entries()) {
            const pg: any = pages.find((p: any) => p.url === c.url || p.id === c.url); const img = pg?.image ?? pg?.extras?.imageLinks?.[0];
            if (img) imgs.push({ scan_id: scanId, url: img, source_url: c.url, kind: "profile_image", match_basis: "pending_user", match_evidence: `Image on the page for match ${i + 1}: ${c.name}`, confidence: 0.3, identity_index: i, found_by: "identity_verifier" });
          }
        } catch (e) { console.error("identity_images_failed", String(e).slice(0, 200)); }
        const saved = imgs.length ? await db.insert<any>("hero_candidates", imgs, { upsertOn: "scan_id,url", ignoreDuplicates: true }) : [];
        await scanEvent(db, scanId, "finding", "identity_candidates", "Several matches found", { candidates: ident.candidates,
          image_candidates: saved.slice(0, 4).map((r: any) => ({ id: r.id, url: r.url, source_url: r.source_url, kind: r.kind, identity_index: r.identity_index })),
          hero_upload: { endpoint: `/api/scans/${scanId}/hero`, accepts: ["candidate_id", "upload (multipart field 'image', png/jpeg/webp, max 5 MB)", "none"] } });
        await setState(db, scanId, "awaiting_information", "Several matches found. Pick the one that is you."); });
      const reply = await step.waitForEvent("identity-reply", { event: EVENTS.identityProvided, timeout: "30m", if: `async.data.scan_id == "${scanId}"` });
      const url = (reply?.data as any)?.url as string | undefined;
      if (url) { s = { ...s, anchor: url }; ambiguous = false;
        await step.run("identity-picked", async () => { const { db } = deps("exa:free_scan", scanId);
          const idx = ident.candidates.findIndex((c: any) => c.url === url);
          if (idx >= 0) await db.update("hero_candidates", `scan_id=eq.${scanId}&identity_index=eq.${idx}&match_basis=eq.pending_user`, { match_basis: "user_confirmed", confidence: 0.7, match_evidence: "Image from the match you confirmed as you" });
          await setState(db, scanId, "running", "Thanks. Continuing with the one you picked."); }); }
    }
    const profile: Profile = await step.run("classify", async () => {
      const d = deps("exa:free_scan", scanId);
      let p: Profile;
      try { p = await classifySubject(d.llm, s.input, s.name ?? null, `${ident.summary}\n${(ident.patch?.themes ?? []).join(", ")}\n${ident.evidence.join("\n")}`); }
      catch (e) { if (!(e instanceof LlmCapped)) throw e; p = { entity_kind: "unknown", segments: ["startup_founder"], topics: [], regions: ["global"], one_line: s.name ?? s.host ?? s.input }; }
      await post(d.db, scanId, null, "matcher", "finding", `Profile: ${p.one_line}. Segments ${p.segments.join(", ")}; topics ${p.topics.join(", ")}; regions ${p.regions.join(", ")}.`);
      if (s.subjectId) await d.db.update("subjects", `id=eq.${s.subjectId}`, { ...(s.name ? { display_name: s.name } : {}) });
      return p;
    });
    const subject: any = { input: s.input, name: s.name ?? s.host ?? s.input, host: s.host ?? null, anchor: s.anchor ?? null, subject_id: s.subjectId, themes: s.themes };
    const pic = await picturePhase(step, scanId, { ...subject, profile }, profile, `Identity notes:\n${ident.summary}\n${ident.evidence.join("\n")}`, "");
    // Several plausible same-name images and nothing confirmed: ask once, in the same "Which one is you?" stop (only if identity did not already stop).
    if (pic.ask && !ident.gaps.some((g: string) => g.startsWith("Identity ambiguous") || g.startsWith("Several different"))) {
      await step.run("await-picture", async () => { const { db } = deps("exa:free_scan", scanId);
        await scanEvent(db, scanId, "finding", "identity_candidates", "Is one of these you?", { origin: "picture_desk", candidates: pic.ask!.candidates, image_candidates: pic.ask!.images,
          hero_upload: { endpoint: `/api/scans/${scanId}/hero`, accepts: ["candidate_id", "upload (multipart field 'image', png/jpeg/webp, max 5 MB)", "none"] } });
        await setState(db, scanId, "awaiting_information", "We found pictures that may be you. Pick yours or upload one."); });
      const reply = await step.waitForEvent("picture-reply", { event: EVENTS.identityProvided, timeout: "20m", if: `async.data.scan_id == "${scanId}"` });
      const url = (reply?.data as any)?.url as string | undefined;
      await step.run("picture-picked", async () => { const { db } = deps("exa:free_scan", scanId);
        if (url && pic.ask!.candidates.some((c: any) => c.url === url)) await db.update("hero_candidates", `scan_id=eq.${scanId}&source_url=eq.${encodeURIComponent(url)}&rejected_reason=is.null`, { match_basis: "user_confirmed", match_evidence: "You confirmed this is you" });
        await setState(db, scanId, "running", url ? "Thanks. Continuing with the one you picked." : "Thanks. Continuing."); });
      if (url && !subject.anchor && pic.ask.candidates.some((c: any) => c.url === url)) subject.anchor = url;
    }
    await teamPhase(step, scanId, subject, profile, { rounds: 3, label: "",
      firstRoundExtra: `Identity notes:\n${ident.summary}\n${ident.evidence.join("\n")}\nProfile: ${JSON.stringify(profile)}\nSpecialists available: ${SCOUTS.map((a) => `${a} (${AGENTS[a].title})`).join(", ")}. Each specialist gets ${8} turns.` });
    await reviewPhase(step, scanId, subject, profile);
    const brief = await step.run("editor", async () => { const d = deps("exa:free_scan", scanId, "compose");
      await scanEvent(d.db, scanId, "progress", "strategy", "Brief Editor writing your diagnosis");
      return composeBrief(d.db, d.llm, scanId, { subject: subject.name, profile, ambiguous }); });
    await step.run("pitch", async () => { const d = deps("exa:free_scan", scanId, "compose"); try { await buildPitch(d.db, d.llm, brief.briefId, 0); } catch (e) { console.error("pitch_failed", String(e).slice(0, 200)); } });
    await step.run("copy-desk", async () => { const d = deps("exa:free_scan", scanId, "compose");
      await scanEvent(d.db, scanId, "progress", "strategy", "Copy Desk editing every line of your brief");
      try { return await runCopyDesk(d.db, d.llm, scanId, brief.briefId); } catch (e) { console.error("copy_desk_failed", String(e).slice(0, 300)); return { error: String(e).slice(0, 200) }; } });
    await step.run("result", async () => { const { db } = deps("exa:free_scan", scanId);
      try { await usageEvent(db, scanId, "Model calls and research spend for this scan", { phase: "scan" }); } catch (e) { console.error("usage_event_failed", String(e).slice(0, 200)); }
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
      const rows = fresh.map((q: any) => ({ claim: `${q.question} Your answer: ${String(q.answer).slice(0, 600)}`, q })).filter((x: any) => !have.has(x.claim)).map((x: any) => ({
        scan_id: scanId, subject_id: scan?.subject_id ?? null, kind: "fact", origin: "customer_verbatim", claim: x.claim, supporting_passage: String(x.q.answer).slice(0, 1000),
        entity_match: "matched", verification: "unverified", retrieved_via: "customer", found_by: "interviewer",
        section: (x.q.affects ?? []).includes("proof") && /\d/.test(x.q.answer) ? "metric" : (x.q.affects ?? []).includes("story") ? "person" : (x.q.affects ?? []).includes("findability") ? "presence" : "work" }));
      if (rows.length) await db.insert("evidence_items", rows);
      // A finished scan is terminal (scans_state_guard, PM001), so a rescore never moves its state: it reports progress as events.
      await scanEvent(db, scanId, "progress", "rescore", "Your answers are in. The team is following up.", { answered: fresh.length });
      return { content: b?.content ?? null, answers: fresh.map((q: any) => `Q: ${q.question}\nA: ${q.answer}`).join("\n\n"), subjectId: scan?.subject_id, input: scan?.input_normalized };
    });
    if (!ctx.content) return { missing: true };
    const profile: Profile = ctx.content.firm?.profile ?? { entity_kind: "unknown", segments: ["startup_founder"], topics: [], regions: ["global"], one_line: "" };
    const subject = { input: ctx.input, name: ctx.content.subject, subject_id: ctx.subjectId };
    const label = `re${String((event as any).id ?? (event as any).ts ?? "x").replace(/[^a-z0-9]/gi, "").slice(-8)}-`;
    await teamPhase(step, scanId, subject, profile, { rounds: 1, label,
      firstRoundExtra: `The customer answered questions. Their answers are their own claims, now on record:\n${ctx.answers}\nDelegate follow-up only where an answer opens new research (verify a claim publicly, search places it unlocks, find coverage they mention). Previous score ${ctx.content.firm?.score?.total ?? "?"}/100.` });
    await reviewPhase(step, scanId, subject, profile, label);
    const brief = await step.run(`${label}editor`, async () => { const d = deps("exa:free_scan", scanId, "compose"); return composeBrief(d.db, d.llm, scanId, { subject: subject.name, profile, ambiguous: false }); });
    await step.run(`${label}copy-desk`, async () => { const d = deps("exa:free_scan", scanId, "compose");
      try { return await runCopyDesk(d.db, d.llm, scanId, brief.briefId); } catch (e) { console.error("copy_desk_failed", String(e).slice(0, 300)); return { error: String(e).slice(0, 200) }; } });
    await step.run(`${label}done`, async () => { const { db } = deps("exa:free_scan", scanId);
      try { await usageEvent(db, scanId, "Model calls and research spend after the rescore", { phase: "rescore" }); } catch (e) { console.error("usage_event_failed", String(e).slice(0, 200)); }
      await scanEvent(db, scanId, "result", "result", "Rescored", { brief_id: brief.briefId, score: brief.score, places: brief.places, version: brief.version });
      await scanEvent(db, scanId, "state", "rescore", "Rescored with your answers", { version: brief.version }); });
    return brief;
  },
);

const exaRest: ExaRest = async (method, path, body) => {
  const key = getRuntimeEnv().EXA_API_KEY; if (!key) throw new Error("exa_not_configured");
  const r = await fetch(`https://api.exa.ai/websets/v0${path}`, { method, headers: { "x-api-key": key, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`websets_${r.status}:${(await r.text()).slice(0, 200)}`);
  return r.json() as Promise<any>;
};
type Cell = { id: string; segment: string; category: string; places_found: number; webset_id: string };

/**
 * Grows the Place Bank with Exa Websets. Each run (every 6 hours, or on demand) first ingests any finished webset
 * that was not yet banked (self-healing if an earlier run died), then starts websets for the next due cells
 * through the exa:harvest budget guard, waits for them, and banks their verified items one cell per step.
 * Stops on the 'harvest' kill switch or when the pool cap is reached.
 */
export const placeHarvest = inngest.createFunction(
  { id: "place-harvest", name: "Place Bank harvest (Exa Websets)", retries: 2, concurrency: [{ limit: 1 }], timeouts: { finish: "2h" },
    triggers: [{ cron: "TZ=UTC 15 */6 * * *" }, { event: EVENTS.harvestRequested }] },
  async ({ event, step }) => {
    const raw = (event?.data as any)?.cells;
    const n = Math.max(0, Math.min(10, raw === undefined || raw === null ? 2 : Number(raw) || 0));
    const count = Math.max(10, Math.min(250, Number((event?.data as any)?.count) || 100));
    const only: string[] | null = Array.isArray((event?.data as any)?.cell_ids) ? (event!.data as any).cell_ids.map(String).slice(0, 10) : null;
    const plan = await step.run("plan", async () => {
      const { db } = deps("exa:harvest");
      const k = await db.select<{ key: string }>("kill_switches", "active=is.true&or=(scope.eq.global,and(scope.eq.provider,key.in.(harvest,exa)))&select=key");
      if (k.length) return { killed: true, pending: [] as Cell[] };
      const pending = await db.select<Cell>("harvest_cells", "webset_id=not.is.null&ingested_at=is.null&select=id,segment,category,places_found,webset_id&limit=20");
      return { killed: false, pending };
    });
    if (plan.killed) return { skipped: "kill switch" };
    const started: Cell[] = n === 0 ? [] : await step.run("start-websets", async () => {
      const { db } = deps("exa:harvest");
      const q = only ? `id=in.(${only.map((c) => `"${c}"`).join(",")})&webset_id=is.null` : `next_run_at=lte.${new Date().toISOString()}&or=(webset_id.is.null,ingested_at.not.is.null)`;
      const rows = await db.select<any>("harvest_cells", `${q}&select=id,segment,category,runs,places_found&order=priority.asc,next_run_at.asc&limit=${n}`);
      const out: Cell[] = [];
      for (const c of rows) {
        const guard = new BudgetGuard(db, "exa:harvest");
        // Websets bills ACUs + searches (pilot: ~$2.8-3.0 search cost per 100 matches, enrichments extra and not itemized). Reserve $0.06 per match.
        let ws: any;
        try { ws = await guard.spend(`webset:${c.id}:${new Date().toISOString().slice(0, 13)}`, "websets.create", count * 0.06, async () => ({ result: await exaRest("POST", "/websets", websetRequest(c, count)) })); }
        catch (e) { if (e instanceof BudgetDenied) break; throw e; }
        await db.update("harvest_cells", `id=eq.${c.id}`, { last_run_at: new Date().toISOString(), runs: (c.runs ?? 0) + 1, next_run_at: new Date(Date.now() + 30 * 864e5).toISOString(),
          webset_id: ws.id, ingested_at: null, notes: `webset ${ws.id} started` });
        out.push({ id: c.id, segment: c.segment, category: c.category, places_found: c.places_found ?? 0, webset_id: ws.id });
      }
      return out;
    });
    const todo: Cell[] = [...plan.pending, ...started];
    if (!todo.length) return { skipped: "nothing due or budget reached" };
    const tally: Record<string, unknown> = {};
    let left = todo;
    for (let i = 0; i < 30 && left.length; i++) {
      const still: Cell[] = [];
      for (const c of left) {
        const r = await step.run(`ingest-${c.id}-${i}`, async () => { const { db } = deps("exa:harvest");
          const [fresh] = await db.select<{ places_found: number }>("harvest_cells", `id=eq.${c.id}&select=places_found`);
          return ingestWebset(db, exaRest, { ...c, places_found: fresh?.places_found ?? 0 }, c.webset_id); });
        if ((r as any).pending) still.push(c); else tally[c.id] = r;
      }
      left = still;
      if (left.length) await step.sleep(`wait-${i}`, "3m");
    }
    for (const c of left) tally[c.id] = { pending: true, note: "left for the next run" };
    return tally;
  },
);

/**
 * Operator re-run of the Picture desk on a finished scan (POST /api/ops/picture/:id): gathers and checks images, then
 * re-derives content.firm.hero and hero_candidates on the latest brief in place. No new brief version, no text change.
 */
export const pictureRefresh = inngest.createFunction(
  { id: "picture-refresh", name: "Picture desk re-run", retries: 1, concurrency: [{ limit: 2 }], timeouts: { finish: "20m" }, triggers: [{ event: EVENTS.pictureRequested }] },
  async ({ event, step }) => {
    const scanId = (event.data as { scan_id: string }).scan_id;
    const ctx = await step.run("load", async () => { const { db } = deps("exa:free_scan", scanId);
      const [b] = await db.select<any>("briefs", `scan_id=eq.${scanId}&select=content&order=version.desc&limit=1`);
      const [scan] = await db.select<any>("scans", `id=eq.${scanId}&select=input_kind,input_normalized,subject_id`);
      if (!b?.content?.firm?.profile || !scan) return null;
      const host = scan.input_kind === "url" ? new URL(scan.input_normalized).hostname.replace(/^www\./, "") : null;
      const ev = await db.select<any>("evidence_items", `scan_id=eq.${scanId}&section=in.(identity,person,presence)&select=claim&limit=15`);
      return { profile: b.content.firm.profile, subject: { input: scan.input_normalized, name: b.content.subject, host, anchor: null, subject_id: scan.subject_id }, notes: ev.map((e: any) => String(e.claim).slice(0, 200)).join("\n") };
    });
    if (!ctx) return { error: "not_a_firm_brief" };
    await picturePhase(step, scanId, { ...ctx.subject, profile: ctx.profile }, ctx.profile, `What the team verified:\n${ctx.notes}`, "pr-");
    return step.run("apply", async () => { const { db } = deps("exa:free_scan", scanId);
      const rows = await db.select<any>("hero_candidates", `scan_id=eq.${scanId}&select=*&order=created_at.asc&limit=60`);
      const [scan] = await db.select<any>("scans", `id=eq.${scanId}&select=input_kind`);
      const [lb] = await db.select<any>("briefs", `scan_id=eq.${scanId}&select=id,content&order=version.desc,created_at.desc&limit=1`);
      const d = heroDecision(ctx.profile.entity_kind ?? "unknown", scan?.input_kind === "url", rows, ctx.profile);
      if (lb?.content?.firm && !(lb.content.firm.hero?.confirmed_by === "user_declined" && !rows.some((r: any) => r.chosen)))
        await db.update("briefs", `id=eq.${lb.id}`, { content: { ...lb.content, firm: { ...lb.content.firm, hero: d.hero, hero_candidates: d.candidates, hero_needs_confirmation: d.needs_confirmation } } });
      try { await usageEvent(db, scanId, "Model calls and research spend after the picture desk re-run", { phase: "picture" }); } catch { /* reporting only */ }
      return { hero: d.hero, needs_confirmation: d.needs_confirmation, candidates: d.candidates.map((c: any) => ({ url: c.url, api: c.source_api, kind: c.kind, depicts: c.depicts, match: c.match, score: c.score, licence: c.licence })) };
    });
  },
);

export const firmFunctions = [agentRun, firmScan, firmRescore, placeHarvest, pictureRefresh];
