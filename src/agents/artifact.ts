import type { Db } from "../lib/db";
import type { Llm } from "../lib/llm";
import { ROLES, assertOwns } from "./roles";
import { withMission } from "../lib/mission";

/**
 * Free prep artifact (plan 24 §2): after the person picks a direction, build ONE evidence pack.
 * "What you can already show" is copied verbatim from the verified brief (never LLM-written).
 * The LLM only proposes an outline and the questions to answer in the person's own words;
 * every outline section either cites brief evidence ids or is marked as needing their input.
 * No invented facts, numbers, outlets, quotes or acceptance odds.
 */
export const SCHEMA = {
  type: "object", additionalProperties: false, required: ["title", "angle", "outline", "questions"],
  properties: {
    title: { type: "string" }, angle: { type: "string" },
    outline: { type: "array", items: { type: "object", additionalProperties: false, required: ["heading", "contents", "evidence_ids"],
      properties: { heading: { type: "string" }, contents: { type: "string" }, evidence_ids: { type: "array", items: { type: "string" } } } } },
    questions: { type: "array", items: { type: "string" } },
  },
} as const;
type Out = { title: string; angle: string; outline: { heading: string; contents: string; evidence_ids: string[] }[]; questions: string[] };

export async function buildArtifact(db: Db, llm: Llm, briefId: string, index: number) {
  assertOwns(ROLES.fact_checker, "briefs");
  const [b] = await db.select<{ id: string; content: any }>("briefs", `id=eq.${briefId}&select=id,content`);
  const g = b?.content?.strategy;
  if (!g || g.state !== "ready") return { ok: false, reason: "no_strategy" };
  const dir = g.directions?.[index];
  if (!dir) return { ok: false, reason: "bad_direction" };
  const s = b.content.sections ?? {};
  const all = [...(s.identity ?? []), ...(s.coverage ?? []), ...(s.presence ?? []), ...(s.work ?? []), ...(s.route_evidence ?? []), ...(s.comparables ?? [])];
  const byId = new Map<string, any>(all.map((e: any) => [e.evidence_id, e]));
  const show = dir.evidence_ids.map((i: string) => byId.get(i)).filter(Boolean)
    .map((e: any) => ({ evidence_id: e.evidence_id, claim: e.claim, quote: e.quote ?? null, url: e.url ?? null, label: e.label ?? null }));
  const dests = (g.destinations ?? []).filter((d: any) => d.evidence_ids.some((i: string) => dir.evidence_ids.includes(i)));
  const lines = all.slice(0, 40).map((e: any) => `${e.evidence_id} | ${String(e.claim ?? "").slice(0, 200)}`).join("\n");
  const ask = (alias: "balanced" | "fast") => llm.json<Out>({ alias, schemaName: "evidence_pack", schema: SCHEMA as unknown as Record<string, unknown>, maxTokens: 1800, messages: [
    { role: "system", content: withMission("You prepare a one-page evidence pack outline the person will fill in themselves. Use ONLY the evidence lines; cite ids exactly. Never invent results, numbers, clients, quotes or outlets. A section with no supporting evidence gets evidence_ids [] and its contents say what the person must supply. 4 to 6 sections. 'questions' are 3 to 5 one-sentence questions asking for their own words, measurements or proof. Plain English, no hype.") },
    { role: "user", content: `Direction: ${dir.headline}\nWhy: ${dir.why}\nOpen question: ${dir.question}\nTarget destinations: ${dests.map((d: any) => `${d.name} (still needed: ${d.missing_proof})`).join("; ") || "none yet"}\n\nEVIDENCE (id | claim):\n${lines}` },
  ] });
  let r; try { try { r = await ask("balanced"); } catch { r = await ask("fast"); } }
  catch (e) { console.error("artifact_llm_failed", String(e).slice(0, 300)); return { ok: false, reason: "llm_failed" }; }
  const ids = new Set(all.map((e: any) => e.evidence_id));
  const artifact = {
    kind: "evidence_pack", direction_index: index, direction: dir.headline, created_at: new Date().toISOString(),
    title: r.data.title.slice(0, 140), angle: r.data.angle.slice(0, 400), can_show: show,
    outline: r.data.outline.slice(0, 6).map((o) => { const ev = o.evidence_ids.filter((i) => ids.has(i)); return { heading: o.heading.slice(0, 100), contents: o.contents.slice(0, 400), evidence_ids: ev, needs_input: ev.length === 0 }; }),
    questions: r.data.questions.slice(0, 5).map((q) => q.slice(0, 240)),
    destinations: dests.map((d: any) => ({ name: d.name, url: d.url, missing_proof: d.missing_proof })),
    note: "Draft outline only. Fill it in with your own words and measurements; nothing is sent anywhere.",
  };
  const strategy = { ...g, chosen: { index, at: artifact.created_at } };
  await db.update("briefs", `id=eq.${briefId}`, { content: { ...b.content, strategy, artifact } });
  return { ok: true, artifact };
}
