import type { Llm } from "../lib/llm";
import type { EvidenceDraft, Subject } from "./desk";
import { norm } from "./desks/common";

const MAX_QUOTE = 320, MAX_CLAIM = 180;
const clean = (s: string) => s.replace(/[#*_`>|]+/g, " ").replace(/\s+/g, " ").trim();

/** Candidate quotes: raw sentences/lines of the passage, so each is an exact substring of the source text. */
export function sentences(p: string): string[] {
  return p.split(/\n+/).flatMap((l) => l.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => clean(s).length >= 40 && s.length <= MAX_QUOTE);
}
export function pickQuote(p: string, s: Subject): string | null {
  const c = sentences(p); if (!c.length) return null;
  const names = [s.name, ...s.aliases, s.host].filter((n): n is string => !!n && n.length > 2).map(norm);
  return c.find((x) => names.some((n) => norm(x).includes(n))) ?? c[0];
}
const needs = (e: EvidenceDraft) => !!e.passage && (e.passage.length > MAX_QUOTE || e.claim.length > MAX_CLAIM || /[\n#]| \| |…/.test(e.claim));

/** Editor step: every claim becomes one plain sentence backed by a short, exact quote. Never adds facts. */
export async function condenseEvidence(ev: EvidenceDraft[], s: Subject, llm: Llm): Promise<EvidenceDraft[]> {
  const idx = ev.map((e, i) => (needs(e) ? i : -1)).filter((i) => i >= 0);
  const out = ev.map((e) => ({ ...e, claim: clean(e.claim) }));
  if (!idx.length) return out;
  let llmPicks = new Map<number, { claim: string; quote: string }>();
  if (llm.configured) {
    try {
      const items = idx.slice(0, 20).map((i) => ({ i, title: ev[i].title ?? "", passage: ev[i].passage!.slice(0, 3000) }));
      const r = await llm.json<{ items: { i: number; claim: string; quote: string }[] }>({
        alias: "fast", schemaName: "condensed", maxTokens: 2000,
        schema: { type: "object", additionalProperties: false, required: ["items"], properties: { items: { type: "array", items: { type: "object", additionalProperties: false, required: ["i", "claim", "quote"], properties: { i: { type: "integer" }, claim: { type: "string" }, quote: { type: "string" } } } } } },
        messages: [
          { role: "system", content: `You edit evidence about "${s.name ?? s.host ?? s.input}". For each item: quote = ONE sentence copied character-for-character from the passage (max ${MAX_QUOTE} chars) that best shows what the source says about the subject; claim = one plain sentence (max 160 chars) restating only what that quote says. No new facts, no praise, no markdown.` },
          { role: "user", content: JSON.stringify(items) },
        ],
      });
      llmPicks = new Map(r.data.items.map((x) => [x.i, x]));
    } catch { /* deterministic fallback below */ }
  }
  for (const i of idx) {
    const e = ev[i]; const p = e.passage!; const l = llmPicks.get(i);
    const ok = l && l.quote.length >= 20 && l.quote.length <= MAX_QUOTE && norm(p).includes(norm(l.quote)) && l.claim.length > 10;
    const quote = ok ? l!.quote : pickQuote(p, s);
    if (!quote) { out[i] = { ...e, kind: e.kind === "fact" || e.kind === "quote" ? "inference" : e.kind, claim: clean(e.claim).slice(0, MAX_CLAIM), passage: undefined }; continue; }
    const claim = ok ? clean(l!.claim).slice(0, MAX_CLAIM) : clean(quote).slice(0, MAX_CLAIM);
    out[i] = { ...e, claim, passage: quote };
  }
  return out;
}
