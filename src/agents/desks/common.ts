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

const PROFILE = ["linkedin.com","x.com","twitter.com","facebook.com","instagram.com","github.com","youtube.com","tiktok.com","threads.net","medium.com","substack.com","about.me","linktr.ee","behance.net","dribbble.com"];
const DIRECTORY = ["crunchbase.com","f6s.com","clutch.co","producthunt.com","wellfound.com","angel.co","pitchbook.com","tracxn.com","g2.com","capterra.com","dnb.com","zoominfo.com","rocketreach.co","opencorporates.com"];
const WIRE = ["prnewswire.com","businesswire.com","globenewswire.com","einpresswire.com","accesswire.com","openpr.com","prweb.com","newswire.com","issuewire.com"];
const onHost = (h: string, list: string[]) => list.some((d) => h === d || h.endsWith("." + d));
/** Origin label for a page about the subject: owned / profile / directory / paid (wire) / earned (everything else, unconfirmed). */
export function originOf(url: string, s: Subject): string {
  const h = hostOf(url); if (!h) return "unknown";
  if (s.host && (h === s.host || h.endsWith("." + s.host))) return "owned";
  if (onHost(h, PROFILE)) return "profile";
  if (onHost(h, DIRECTORY)) return "directory";
  if (onHost(h, WIRE)) return "paid";
  return "earned_reported";
}
