import type { ExaResult } from "../../lib/exa";
import type { EvidenceDraft, Subject } from "../desk";

export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
/** Deterministic check: a supporting passage must literally occur in the retrieved text. */
export function passageSupported(passage: string, text: string | undefined): boolean {
  if (!text || !passage || passage.length < 12) return false;
  return norm(text).includes(norm(passage));
}
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
export function mentionsSubject(r: ExaResult, s: Subject): boolean {
  const hay = norm(`${r.title ?? ""} ${r.text ?? ""} ${(r.highlights ?? []).join(" ")}`);
  const names = [s.name, ...s.aliases].filter(Boolean).map((n) => norm(n!));
  return names.some((n) => n.length > 2 && hay.includes(n)) || (!!s.host && hay.includes(s.host));
}
/** Highlight-based evidence (no LLM): exact source sentences, labeled unverified until the quality gate checks them. */
export function highlightEvidence(r: ExaResult, s: Subject, kind: EvidenceDraft["kind"], originClass: string, via: string): EvidenceDraft[] {
  const hl = (r.highlights ?? []).filter((h) => h.length > 20).slice(0, 2);
  return hl.map((h) => ({
    kind, claim: `${r.title ?? hostOf(r.url)}: ${h.slice(0, 280)}`, passage: h, url: r.url, title: r.title, publishedAt: r.publishedDate,
    originClass, entityMatch: mentionsSubject(r, s) ? "matched" : "unknown", verification: "unverified", retrievedVia: via,
  }));
}
export const label = (s: Subject) => s.name ?? s.host ?? s.input;
