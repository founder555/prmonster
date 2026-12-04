import { franc } from "franc-min";
import { getDomain } from "tldts";
import type { PlaceType } from "./pitch-desk";
import { ITEM, type ItemType } from "../../lib/item-types";

/**
 * Pitch Desk sense rules (2026-11-28, v6, after the v5 read: 7 of 10 drafts fell short on sense, not on repeats).
 * Generic domain logic, no customer facts. Deterministic parts live here; the parts only a reader can judge (an ask that
 * implies data we do not have, a line that does not serve its field's job, a placeholder beside a real line for the same
 * slot) are judged in the one claim-check call (pitch-desk.ts claimCheckPrompt) and applied by applyClaimCheck.
 *  1. First person: in emails and maker comments the sender never names themselves in full and never talks about
 *     themselves in the third person; the sign-off is the first name only (normalizeDraft fixes a full-name sign-off).
 *  4. Placeholders: a [placeholder] is a plain question to the customer ("[What moment made you build it?]").
 *  5. Language: the outlet's publishing language when known (our notes on the place, else franc on the outlet's own pages
 *     in the pack); English otherwise.
 *  6. Opening hook: no trivia opener (a rename, a founding date) unless the angle is about it.
 *  7. Customer name: the Name field is the listing name exactly as the brief has it.
 */

/** Parts written in the sender's own voice. */
export function firstPersonParts(type: PlaceType, item?: ItemType): string[] {
  if (item && ITEM[item].third) return [];
  return type === "journalist_email" || type === "podcast_guest" ? ["body"] : type === "saas_showcase" ? ["maker_comment"] : [];
}
/** The part whose first line is the opening hook, per place type (subject lines are headlines and judged with the body). */
export function openingParts(type: PlaceType): string[] {
  switch (type) {
    case "journalist_email": case "podcast_guest": return ["body"];
    case "directory_listing": return ["tagline", "short_description"];
    case "saas_showcase": return ["tagline", "description"];
    case "program_application": return ["q1"];
  }
}
export const firstName = (lead: string | null | undefined) => String(lead ?? "").trim().split(/\s+/)[0] ?? "";

const SIGN_OFF = /^(best|thanks|thank you|regards|kind regards|warm regards|cheers|all the best|met vriendelijke groet(en)?|groeten|bedankt|merci|cordialement|viele grüße|mit freundlichen grüßen|saludos|grazie)\b[ ,.!]*/i;
/**
 * Deterministic fixes before any check: the Name field is the customer's listing name exactly; a sign-off that carries the
 * sender's full name keeps the first name only ("Thanks, Samuel Adu-Berekorang" -> "Thanks, Samuel").
 */
export function normalizeDraft<D extends { parts: { key: string; segments: { text: string; kind: string; sources: string[] }[] }[] }>(d: D, o: { name: string; lead?: string | null; type: PlaceType; item?: ItemType }): D {
  const lead = String(o.lead ?? "").trim(); const first = firstName(lead);
  const fp = new Set(firstPersonParts(o.type, o.item));
  return { ...d, parts: d.parts.map((p) => {
    if (p.key === "name") return { ...p, segments: [{ text: o.name, kind: "connective", sources: [] }] };
    if (!fp.has(p.key) || !lead || lead.split(/\s+/).length < 2) return p;
    return { ...p, segments: p.segments.map((s) => {
      const t = String(s.text ?? "").trim();
      // A bare name line is a sign-off whatever the writer labelled it.
      if (t.replace(/[.,]+$/, "") === lead) return { ...s, text: first, kind: "connective", sources: [] };
      if (s.kind !== "connective") return s;
      if (SIGN_OFF.test(t) && t.includes(lead)) return { ...s, text: t.split(lead).join(first) };
      return s;
    }) };
  }) };
}

/** A rename, a former name or a bare date: background, never the hook (unless the angle is about it). */
const TRIVIA = /\b(renamed|rebrand(?:ed|ing)?|formerly|previously (?:called|known)|first name|former name|old name|under (?:its|the|a) (?:first |old |former |original )?name|was called|used to be called)\b|^\s*(?:in|since|back in|from)?\s*(?:19|20)\d{2}\b|^\s*(?:the (?:project|company|business|idea)|we|it|work)\s+(?:began|begun|started|was founded|was started|launched|kicked off)\s+(?:in|back in)\s+(?:19|20)\d{2}\b|^\s*(?:founded|started|launched|begun) in (?:19|20)\d{2}\b/i;
export const isTrivia = (text: string) => TRIVIA.test(String(text ?? "").replace(/^[^\w\[]+/, ""));
/** The angle itself is the history (a rename story, an anniversary): then a trivia opener is the point. */
export const angleIsHistory = (angle: string | null | undefined) => /\b(renam|rebrand|former name|anniversar|years? (?:on|in|since)|history|origin story)\w*/i.test(String(angle ?? ""));

// ---------------- language ----------------
export const LANGS: Record<string, string> = { eng: "English", nld: "Dutch", fra: "French", deu: "German", ell: "Greek", spa: "Spanish", ita: "Italian", por: "Portuguese", pol: "Polish", swe: "Swedish", dan: "Danish", nob: "Norwegian", fin: "Finnish", tur: "Turkish", ces: "Czech", ron: "Romanian", hun: "Hungarian" };
const BY_NAME = new Map(Object.entries(LANGS).map(([c, n]) => [n.toLowerCase(), c] as const));
// "Flemish" is how Belgian notes name Dutch.
BY_NAME.set("flemish", "nld");
export interface OutletLanguage { code: string; name: string; why: "notes" | "outlet_pages" }
/** The language franc reads in a text (ISO 639-3), or null when the text is too short or unclear. */
export function detectLanguage(text: string, minLength = 40): string | null {
  const t = String(text ?? "").replace(/\[[^\]]*\]/g, " ").replace(/https?:\/\/\S+|\S+@\S+/g, " ").trim();
  if (t.length < minLength) return null;
  const c = franc(t, { minLength, only: Object.keys(LANGS) });
  return c && c !== "und" ? c : null;
}
/**
 * The outlet's publishing language: what our notes on the place say ("publishes in Dutch", "a French-language daily",
 * "this podcast is in English"), else what the outlet's own pages in the source pack are written in (two passages or 200+
 * characters from the place's own domain), else null (write in English).
 */
export function outletLanguage(place: { name: string; url: string | null; fit_reason?: string; access?: string; missing_proof?: string }, pack: { url: string | null; text: string }[]): OutletLanguage | null {
  const notes = `${place.name} ${place.fit_reason ?? ""} ${place.access ?? ""} ${place.missing_proof ?? ""}`;
  const names = [...BY_NAME.keys()].map((n) => n[0].toUpperCase() + n.slice(1)).join("|");
  const m = notes.match(new RegExp(`\\b(?:in|publishes in|written in|broadcasts in|is in)\\s+(${names})\\b|\\b(${names})[- ](?:language|speaking)\\b|\\((${names})\\)`, "i"));
  if (m) { const code = BY_NAME.get((m[1] ?? m[2] ?? m[3]).toLowerCase())!; return { code, name: LANGS[code], why: "notes" }; }
  const host = place.url ? getDomain(place.url) : null; if (!host) return null;
  const own = pack.filter((s) => s.url && getDomain(s.url) === host).map((s) => s.text);
  const text = own.join(" ");
  if (!own.length || (own.length < 2 && text.length < 200)) return null;
  const code = detectLanguage(text, 60);
  return code ? { code, name: LANGS[code], why: "outlet_pages" } : null;
}
/** The writer's and Copy Desk's language line for this draft. */
export function languageLine(lang: OutletLanguage | null): string {
  if (!lang || lang.code === "eng") return "LANGUAGE FOR THIS DRAFT: English.";
  return `LANGUAGE FOR THIS DRAFT: ${lang.name} (${lang.why === "notes" ? "our notes on the place say it publishes in" : "the outlet's own pages in the sources are written in"} ${lang.name}). Write every part in ${lang.name}, greeting, subject line and sign-off included, as a native ${lang.name} journalist would write it. Translate facts faithfully from the sources; never add to them in translation. Numbers keep their value (write them the ${lang.name} way), and names of people, products, places and outlets, links and emails stay exactly as a source has them.`;
}

// ---------------- the deterministic sense checks ----------------
export interface SenseCtx { type: PlaceType; item?: ItemType; name: string; lead?: string | null; angle?: string | null; language?: OutletLanguage | null }
export interface SenseProblem { part: string; seg: number; reason: string; hard: boolean }
type SegLike = { text: string; kind: string };
const isBreak = (s: SegLike) => /^\s*(\\n|\n)+\s*$/.test(String(s.text ?? ""));
const words = (s: string) => (s.match(/[\p{L}\p{N}'’]+/gu) ?? []).length;

export function senseProblems(d: { parts: { key: string; segments: SegLike[] }[] }, c: SenseCtx): SenseProblem[] {
  const out: SenseProblem[] = [];
  const lead = String(c.lead ?? "").trim(); const first = firstName(lead);
  const parts = new Map(d.parts.map((p) => [p.key, p]));
  // 7. The listing name exactly as the brief has it.
  const nm = parts.get("name");
  if (nm) { const t = nm.segments.map((s) => s.text).join(" ").trim(); if (t !== c.name) out.push({ part: "name", seg: 0, reason: `the Name field must be "${c.name}" exactly, as the listing name`, hard: true }); }
  // 1. First person in the sender's own parts.
  for (const key of firstPersonParts(c.type, c.item)) {
    const p = parts.get(key); if (!p || !lead) continue;
    p.segments.forEach((s, i) => {
      if (isBreak(s) || s.kind === "placeholder") return;
      const t = String(s.text ?? "").trim();
      if (lead.split(/\s+/).length >= 2 && t.includes(lead)) out.push({ part: key, seg: i, reason: `the sender names themselves in full ("${lead}"); write as I or we, and sign off with the first name only ("${first}")`, hard: true });
      else if (first && new RegExp(`^${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:['’]s)?\\s+[a-z]`).test(t) && s.kind === "claim") out.push({ part: key, seg: i, reason: `the sender talks about themselves in the third person ("${t.slice(0, 40)}"); write it as I or we`, hard: true });
    });
  }
  // 6. Opening hook: no trivia opener unless the angle is history.
  if (!angleIsHistory(c.angle)) for (const key of openingParts(c.type)) {
    const p = parts.get(key); if (!p) continue;
    const i = p.segments.findIndex((s) => !isBreak(s) && s.kind !== "connective" && s.kind !== "placeholder" && String(s.text ?? "").trim());
    if (i < 0) continue;
    const t = String(p.segments[i].text);
    if (isTrivia(t)) out.push({ part: key, seg: i, reason: `opens on trivia (a rename or a date: "${t.slice(0, 60)}"); open with the news or the benefit for these readers, and put background later or cut it`, hard: true });
    break; // only the first opening part carries the hook
  }
  // Emails: the body names the product, and its first fact line is readable (one idea, 25 words at most).
  if (c.type === "journalist_email" || c.type === "podcast_guest") {
    const body = parts.get("body");
    if (body) {
      const text = body.segments.map((s) => s.text).join(" ");
      if (c.name && !text.includes(c.name)) out.push({ part: "body", seg: -1, reason: `the email never names ${c.name}; say once what the product is called`, hard: true });
      const i = body.segments.findIndex((s) => !isBreak(s) && s.kind === "claim");
      if (i >= 0) { const first1 = String(body.segments[i].text).split(/(?<=[.!?])\s+/)[0]; if (words(first1) > 25) out.push({ part: "body", seg: i, reason: `the opening sentence has ${words(first1)} words; one idea in 25 words or fewer`, hard: true }); }
    }
  }
  // 4. Placeholders are plain questions to the customer.
  for (const p of d.parts) p.segments.forEach((s, i) => {
    if (s.kind !== "placeholder") return;
    const t = String(s.text ?? "").trim();
    if (!/^\[[^\]]{3,240}\?\]$/.test(t)) out.push({ part: p.key, seg: i, reason: `a placeholder is one plain question to the customer in brackets, e.g. "[What did riders say after the first week?]", not a note ("${t.slice(0, 50)}")`, hard: true });
  });
  // 5. Language: a body written in the wrong language goes back.
  const want = c.language?.code ?? "eng";
  const prose = d.parts.filter((p) => !["name", "category", "contact"].includes(p.key)).map((p) => p.segments.filter((s) => s.kind !== "placeholder" && !isBreak(s)).map((s) => s.text).join(" ")).join(" ");
  const got = detectLanguage(prose, 80);
  if (got && got !== want && (want !== "eng" || got !== "eng") && !(want === "eng" && words(prose) < 40)) out.push({ part: d.parts.find((p) => p.key === "body")?.key ?? d.parts[0]?.key ?? "body", seg: -1, reason: `written in ${LANGS[got] ?? got}; this draft must be in ${LANGS[want] ?? want}`, hard: want !== "eng" });
  return out.map((x) => ({ ...x, reason: `sense: ${x.reason}` }));
}

/** A [placeholder] question as the customer's question (the text inside the brackets). */
export const placeholderQuestion = (t: string) => { const q = String(t ?? "").trim().replace(/^\[|\]$/g, "").trim(); return /\?$/.test(q) ? q : null; };
