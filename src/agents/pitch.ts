import type { Db } from "../lib/db";
import type { Llm } from "../lib/llm";
import { ROLES, assertOwns } from "./roles";
import { MISSION } from "../lib/mission";

/**
 * Drafts ONE short pitch to one matched destination, in the client's own voice (first person),
 * grounded only in verified brief evidence. Fact-checker validation, same style as artifact.ts:
 * cited ids must exist in this brief; any number in the body that no cited evidence contains is replaced
 * by a [bracketed] placeholder for the client to fill. Nothing is sent: status is always 'draft'.
 */
export const SCHEMA = {
  type: "object", additionalProperties: false, required: ["subject", "body", "evidence_ids"],
  properties: { subject: { type: "string" }, body: { type: "string" }, evidence_ids: { type: "array", items: { type: "string" } } },
} as const;
type Out = { subject: string; body: string; evidence_ids: string[] };

export type Answer = { q: string; a: string };
/** Cleans client answers: at most 3, question <= 300 chars, answer 3..600 chars. */
export function cleanAnswers(x: unknown): Answer[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 3).map((v: any) => ({ q: String(v?.q ?? "").replace(/\s+/g, " ").trim().slice(0, 300), a: String(v?.a ?? "").replace(/\s+\n/g, "\n").trim().slice(0, 600) }))
    .filter((v) => v.q && v.a.length >= 3);
}

export async function buildPitch(db: Db, llm: Llm, briefId: string, index: number, answers: Answer[] = []) {
  assertOwns(ROLES.fact_checker, "briefs");
  const [b] = await db.select<{ id: string; content: any }>("briefs", `id=eq.${briefId}&select=id,content`);
  const g = b?.content?.strategy;
  if (!g || g.state !== "ready") return { ok: false as const, reason: "no_strategy" };
  const dest = g.destinations?.[index];
  if (!dest) return { ok: false as const, reason: "bad_destination" };
  if (!llm.configured) return { ok: false as const, reason: "llm_failed" };
  const s = b.content.sections ?? {};
  const all: any[] = [...(s.identity ?? []), ...(s.coverage ?? []), ...(s.presence ?? []), ...(s.work ?? [])];
  const byId = new Map<string, any>(all.map((e) => [e.evidence_id, e]));
  const lines = all.slice(0, 36).map((e) => `${e.evidence_id} | ${String(e.claim ?? "").slice(0, 200)} | ${String(e.passage ?? "").slice(0, 200)}`).join("\n");
  const said = answers.length ? `\n\nCLIENT'S OWN WORDS (answers they typed; use them, keep their phrasing where it reads well; facts here are the client's own claims and may be stated as theirs):\n${answers.map((x, i) => `${i + 1}. Q: ${x.q}\n   A: ${x.a}`).join("\n")}` : "";
  const voice = g.customer_type === "company_founder" ? "first person plural for the company ('we'), signed by the founder" : "first person ('I')";
  const ask = (alias: "balanced" | "fast") => llm.json<Out>({ alias, schemaName: "pitch_draft", schema: SCHEMA as unknown as Record<string, unknown>, maxTokens: 2400, messages: [
    { role: "system", content: `${MISSION}

You draft ONE short email (90 to 150 words) for the place below the client will review before anything is sent. Write in the client's own voice, ${voice}, plain and specific, no hype, no flattery of the editor. Use ONLY facts from the evidence lines and the client's own words (when given), and cite evidence ids exactly in evidence_ids. Never invent results, numbers, clients, quotes, dates, awards or outlets. Where a pitch needs a fact the evidence lacks, write a short placeholder in square brackets, e.g. [one measured result]. Do not promise or imply coverage. End with a one-line offer (an article draft, a call, or more detail). Subject line under 70 characters. Separate paragraphs with a blank line.` },
    { role: "user", content: `Destination: ${dest.name} (${dest.output_class}, ${dest.channel_type})\nWhy it fits: ${dest.fit_reason}\nStill needed: ${dest.missing_proof}\nSubject: ${b.content.subject ?? "unknown"}\n\nEVIDENCE (id | claim | exact passage):\n${lines}${said}` },
  ] });
  let r; try { try { r = await ask("balanced"); } catch { r = await ask("fast"); } }
  catch (e) { console.error("pitch_llm_failed", String(e).slice(0, 300)); return { ok: false as const, reason: "llm_failed" }; }
  const ids = [...new Set(r.data.evidence_ids.filter((i) => byId.has(i)))];
  if (!ids.length) return { ok: false as const, reason: "ungrounded" };
  const grounded = ids.map((i) => `${byId.get(i).claim ?? ""} ${byId.get(i).passage ?? ""}`).join(" ") + " " + answers.map((x) => x.a).join(" ");
  // Any figure not present in the cited evidence becomes a placeholder (unverified stats never ship).
  const guard = (t: string) => t.replace(/\[[^\]]*\]|\d[\d.,]*%?/g, (m) => (m.startsWith("[") || grounded.includes(m.replace(/[.,]$/, "")) ? m : "[figure]"));
  const pitch = {
    kind: "pitch", destination_index: index, destination: dest.name, destination_url: dest.url ?? null, created_at: new Date().toISOString(),
    subject: guard(r.data.subject.replace(/\s+/g, " ").trim()).slice(0, 120),
    body: guard(r.data.body.trim()).slice(0, 1600),
    evidence_ids: ids,
    cites: ids.slice(0, 4).map((i) => ({ evidence_id: i, claim: byId.get(i).claim, url: byId.get(i).url ?? null, label: byId.get(i).label ?? null })),
    status: "draft", used_answers: answers.length > 0,
    note: "Nothing is sent without your approval.",
  };
  await db.update("briefs", `id=eq.${briefId}`, { content: { ...b.content, pitch, ...(answers.length ? { answers } : {}) } });
  return { ok: true as const, pitch };
}
