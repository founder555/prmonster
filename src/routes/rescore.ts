/**
 * Rescore progress (2026-11-27, Sam: "it doesn't feel real"). After the customer answers, the brief page polls this view.
 * Every line comes from rows the rescore really wrote: the answered questions (which checks they can move), the rescore
 * scan events (started, review, result), the agent_tasks the run opened (who is working and whether they finished) and
 * the brief versions before and after (the score change and which checks moved). Nothing is estimated or animated here.
 */
import type { Db } from "../lib/db";
import { CHECKS } from "../agents/firm/questions";

type Any = Record<string, any>;
const DIM_LABEL: Record<string, string> = { findability: "Findability", proof: "Proof", story: "Story", authority: "Authority" };
/** What each agent does in a rescore, in the customer's terms. */
const DOING: Record<string, string> = {
  chief_of_staff: "Planning the follow-up on your answers",
  presence_scout: "Checking where you are listed", press_scout: "Looking for coverage of what you told us", showcase_scout: "Checking awards, grants and showcases you mentioned",
  voice_scout: "Checking podcasts and stages you mentioned", profiles_desk: "Checking the profiles you named", archivist: "Looking for public proof of what you told us",
  document_desk: "Reading the file you sent", fact_checker: "Re-reading every claim against its source", outlet_fit_critic: "Re-rating the places that fit you",
  interviewer: "Writing any new questions", copy_desk: "Putting the new brief in plain words",
};

export interface RescoreInput {
  answered: { id: string; question: string; answered_at: string | null; check_id: string | null; affects: string[] | null; answer_file_id?: string | null }[];
  events: { seq: number; kind: string; stage: string; message: string; created_at: string }[];
  tasks: { agent: string; state: string; created_at: string; started_at: string | null; finished_at: string | null }[];
  briefs: { version: number; created_at: string; score: Any | null }[];
  files?: { id: string; name: string; state: string }[];
  now?: number;
}

const flat = (score: Any | null) => {
  const out: Record<string, { label: string; dim: string; points: number; max: number }> = {};
  for (const [dim, d] of Object.entries((score?.dimensions ?? {}) as Record<string, Any>)) for (const c of d?.checks ?? []) out[c.id] = { label: c.label, dim, points: Math.max(0, Number(c.points) || 0), max: c.max };
  return out;
};

export function rescoreView(x: RescoreInput) {
  const answeredAt = x.answered.map((q) => q.answered_at).filter(Boolean).sort().pop() ?? null;
  if (!answeredAt) return { state: "idle" as const };
  const t0 = Date.parse(answeredAt) - 5_000;
  const ev = x.events.filter((e) => Date.parse(e.created_at) >= t0);
  const start = ev.find((e) => e.stage === "rescore" && e.kind === "progress");
  const done = start ? ev.find((e) => e.kind === "result" && e.seq > start.seq) : undefined;
  const failed = start && !done ? ev.find((e) => e.kind === "warning" && e.stage === "rescore" && e.seq > start.seq) : undefined;
  // Which checks the answers can move: the question's own check, or (older questions) its dimensions.
  const fresh = x.answered.filter((q) => q.answered_at && Date.parse(q.answered_at) >= Date.parse(answeredAt) - 15 * 60_000);
  const checks: { id: string | null; label: string; dimension: string }[] = [];
  for (const q of fresh) {
    if (q.check_id && CHECKS[q.check_id]) { if (!checks.some((c) => c.id === q.check_id)) checks.push({ id: q.check_id, label: CHECKS[q.check_id].label, dimension: DIM_LABEL[CHECKS[q.check_id].dim] }); }
    else for (const d of q.affects ?? []) if (DIM_LABEL[d] && !checks.some((c) => c.id === null && c.dimension === DIM_LABEL[d])) checks.push({ id: null, label: `${DIM_LABEL[d]} checks`, dimension: DIM_LABEL[d] });
  }
  // The work, as the run really did it: one line per agent task opened after the rescore started.
  const tasks = start ? x.tasks.filter((t) => Date.parse(t.created_at) >= Date.parse(start.created_at) - 2_000 && (!done || Date.parse(t.created_at) <= Date.parse(done.created_at))) : [];
  const steps: { agent: string; text: string; state: "waiting" | "working" | "done" | "failed"; at: string }[] = [];
  const seen = new Set<string>();
  for (const t of tasks.sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
    const text = DOING[t.agent] ?? "Following up on your answers";
    const key = `${t.agent}|${text}`; const st = t.state === "done" ? "done" : t.state === "failed" || t.state === "cancelled" ? "failed" : t.state === "running" ? "working" : "waiting";
    const prev = steps.find((s) => `${s.agent}|${s.text}` === key);
    if (prev) { if (prev.state === "done" && st !== "done") prev.state = st; continue; }
    seen.add(key); steps.push({ agent: t.agent, text, state: st, at: t.started_at ?? t.created_at });
  }
  // Rescoring the 16 checks happens between the review and the new brief version (no agent task of its own).
  const before = [...x.briefs].filter((b) => Date.parse(b.created_at) <= Date.parse(answeredAt)).sort((a, b) => b.version - a.version)[0] ?? null;
  const after = start ? [...x.briefs].filter((b) => before ? b.version > before.version : Date.parse(b.created_at) > Date.parse(start.created_at)).sort((a, b) => b.version - a.version)[0] ?? null : null;
  const reviewDone = steps.length > 0 && steps.filter((s) => s.agent !== "copy_desk").every((s) => s.state === "done" || s.state === "failed");
  if (start && reviewDone) {
    const at = ev.find((e) => e.stage === "quality")?.created_at ?? start.created_at;
    const i = steps.findIndex((s) => s.agent === "copy_desk");
    const sc = { agent: "brief_editor", text: "Rescoring your checks with the new findings", state: (after ? "done" : "working") as "done" | "working", at };
    if (i >= 0) steps.splice(i, 0, sc); else steps.push(sc);
  }
  const files = (x.files ?? []).map((f) => ({ name: f.name, state: f.state === "read" ? "read" : f.state === "failed" || f.state === "unsupported" ? "unreadable" : "reading" }));
  const base = { answered_at: answeredAt, answered: fresh.length, checks, files, started_at: start?.created_at ?? null,
    elapsed_s: Math.max(0, Math.round(((x.now ?? Date.now()) - Date.parse(start?.created_at ?? answeredAt)) / 1000)), steps,
    before: before ? { version: before.version, total: before.score?.total ?? null } : null };
  if (!start) return { ...base, state: "queued" as const };
  if (failed) return { ...base, state: "failed" as const, message: failed.message };
  if (!done || !after) return { ...base, state: "running" as const };
  const A = flat(before?.score ?? null), B = flat(after.score);
  const moved = Object.keys(B).filter((k) => (A[k]?.points ?? 0) !== B[k].points).map((k) => ({ id: k, label: B[k].label, dimension: DIM_LABEL[B[k].dim] ?? B[k].dim, from: A[k]?.points ?? 0, to: B[k].points, max: B[k].max }))
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
  return { ...base, state: "done" as const, finished_at: done.created_at, after: { version: after.version, total: after.score?.total ?? null }, moved };
}

/** Loads the rows rescoreView reads for one scan. */
export async function loadRescore(db: Db, scanId: string) {
  const [answered, events, tasks, briefs, files] = await Promise.all([
    db.select<Any>("customer_questions", `scan_id=eq.${scanId}&state=eq.answered&select=id,question,answered_at,check_id,affects,answer_file_id&order=answered_at.desc&limit=20`),
    db.select<Any>("scan_events", `scan_id=eq.${scanId}&select=seq,kind,stage,message,created_at&order=seq.desc&limit=80`),
    db.select<Any>("agent_tasks", `scan_id=eq.${scanId}&select=agent,state,created_at,started_at,finished_at&order=created_at.desc&limit=60`),
    db.select<Any>("briefs", `scan_id=eq.${scanId}&select=version,created_at,score:content->firm->score&order=version.desc&limit=4`),
    db.select<Any>("scan_files", `scan_id=eq.${scanId}&question_id=not.is.null&select=id,name,state&order=created_at.desc&limit=6`).catch(() => [] as Any[]),
  ]);
  return rescoreView({ answered, events: events.reverse(), tasks, briefs, files } as any as RescoreInput);
}
