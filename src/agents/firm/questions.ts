/**
 * Customer questions (2026-11-27, Sam's voice note 00:42 EET). Every question the Interviewer asks must stand on its own:
 * the question itself names exactly what it wants (a number question names the number), a "why we ask" line ties it to
 * the score check it can move, a concrete example answer shows the shape, and answer_type decides the input the page
 * shows (number with unit, link, file upload, yes/no, choice buttons; text is always allowed as a fallback).
 * Pure functions only, so the rules are unit-tested (test/questions.test.ts).
 */
export const ANSWER_TYPES = ["text", "number", "url", "file", "yes_no", "choice"] as const;
export type AnswerType = (typeof ANSWER_TYPES)[number];

/** Score checks (score.ts) a question can move, with their dimension and the label the page shows. */
export const CHECKS: Record<string, { dim: "findability" | "proof" | "story" | "authority"; label: string }> = {
  own_site: { dim: "findability", label: "Your own site is readable" },
  profiles: { dim: "findability", label: "Public profiles that link to you" },
  listings: { dim: "findability", label: "Listed in directories" },
  third_party: { dim: "findability", label: "Others mention you by name" },
  work_pages: { dim: "proof", label: "Concrete proof of your work" },
  numbers: { dim: "proof", label: "Numbers anyone can check" },
  validation: { dim: "proof", label: "Someone independent vouches for you" },
  recent: { dim: "proof", label: "Something dated in the last 120 days" },
  one_line: { dim: "story", label: "A clear one-line description in your words" },
  person: { dim: "story", label: "A person behind it" },
  angles: { dim: "story", label: "Angles backed by more than one source" },
  timing: { dim: "story", label: "A reason to write about you now" },
  earned: { dim: "authority", label: "Earned coverage" },
  quoted: { dim: "authority", label: "Quoted, bylined or on stage" },
  beat_fit: { dim: "authority", label: "Reporters already cover your space" },
  places: { dim: "authority", label: "Places that take submissions like yours" },
};
export const CHECK_IDS = Object.keys(CHECKS);

export interface QuestionIn { question?: unknown; why?: unknown; example?: unknown; answer_type?: unknown; kind?: unknown; unit?: unknown; options?: unknown; choices?: unknown; check?: unknown; affects?: unknown }
export interface QuestionOut { question: string; why: string; example: string; answer_type: AnswerType; unit: string | null; options: string[]; check_id: string; affects: string[]; kind: "text" | "choice" | "link" | "number" }

const s = (x: unknown, n: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const DASH = /[\u2012\u2013\u2014\u2015]/g;

/** Asks for figures without saying which ("any numbers?", "share some metrics", "what are your stats?"). */
const VAGUE_NUMBER = /\b(any|some|your|other|more|key|relevant|important)\s+(numbers?|figures?|metrics?|stats?|statistics|data|kpis?|results?)\b(?!\s+(?:of|for|on|about)\s+\w)|\b(?:a|one)\s+(?:[a-z]+\s+){0,2}(?:number|figure|metric|stat|statistic)\b(?!\s+(?:of|for|on)\s+\w|\s*[:,]\s*how)/i;
/** Questions with no subject at all ("Anything else?", "Can you tell us more?", "Any updates?"). */
const VAGUE_OPEN = /^(?:is there\s+)?(?:anything|something)\s+(?:else|more)\b|^(?:can|could) you (?:tell|share) (?:us )?(?:more|anything)\b|^any (?:updates?|news|thoughts|details|info(?:rmation)?|other)\b|^(?:tell|share) (?:us )?more\b/i;
/** Wording that asks for something to look at or a document: the input must be a file upload. */
const WANTS_FILE = /\b(photo|photograph|picture|headshot|portrait|image|screenshot|scan of|upload|attach|pdf|certificate|award letter|press kit|deck|invoice|contract|document)\b/i;
/** Wording that asks for a link. */
const WANTS_URL = /\b(link|url|web ?page|page where|profile page|listing page|article (?:link|url))\b/i;
/** A number question must say what is counted: "how many <thing>", "how much <thing>", or a unit. */
const NAMES_NUMBER = /\bhow (?:many|much)\s+(?!(?:numbers?|figures?|metrics?|data)\b)[a-z]+|\b(?:revenue|users?|customers?|clients?|downloads?|subscribers?|followers?|members?|students?|employees?|sales|orders|installs?|visitors?|listeners?|readers?|years?|months?|projects?|countries|cities|reviews?|rating|price|budget|funding|raised)\b/i;

/** A rewrite (copy desk) must not turn a question vague or into a statement. */
export function questionProblems(text: string): string[] {
  const t = String(text ?? "").trim(); const out: string[] = [];
  if (!t.endsWith("?")) out.push("must stay a question ending with a question mark");
  if (VAGUE_OPEN.test(t) || VAGUE_NUMBER.test(t)) out.push("too vague: keep exactly what is asked (name the number)");
  return out;
}

/**
 * Normalises one ask_customer call and returns either the cleaned question or the reason it is refused (the agent sees the
 * reason and can rewrite). Dates are checked separately (datecheck.ts) on the cleaned text.
 */
export function checkQuestion(a: QuestionIn): { ok: true; q: QuestionOut } | { ok: false; reason: string } {
  const question = s(a.question, 300).replace(DASH, ",");
  const why = s(a.why, 300).replace(DASH, ",");
  const example = s(a.example, 160).replace(DASH, ",");
  const unit = s(a.unit, 40) || null;
  const rawOpts = Array.isArray(a.choices) && a.choices.length ? a.choices : Array.isArray(a.options) ? a.options : [];
  const options = [...new Set(rawOpts.map((x) => s(x, 80)).filter(Boolean))].slice(0, 6);
  const legacy: Record<string, AnswerType> = { link: "url", number: "number", choice: "choice", text: "text" };
  let t = (ANSWER_TYPES as readonly string[]).includes(String(a.answer_type)) ? (String(a.answer_type) as AnswerType) : legacy[String(a.kind)] ?? "text";
  const check = String(a.check ?? "");
  if (!question.endsWith("?")) return { ok: false, reason: "not asked: write one plain question that ends with a question mark." };
  if ((question.match(/\?/g) ?? []).length > 1) return { ok: false, reason: "not asked: ask one thing per question (one question mark). Split it, or keep the one that matters most." };
  if (question.length < 18) return { ok: false, reason: "not asked: too short to understand without context. Say exactly what you want to know." };
  if (VAGUE_OPEN.test(question) || VAGUE_NUMBER.test(question)) return { ok: false, reason: "not asked: too vague. Name exactly what you want, for example \"How many paying customers do you have today?\" instead of \"Any numbers?\"." };
  if (!why || why.length < 20) return { ok: false, reason: "not asked: add why (one sentence on what it changes in their brief or score)." };
  if (!CHECK_IDS.includes(check)) return { ok: false, reason: `not asked: set check to the one score check this answer can move (${CHECK_IDS.join(", ")}).` };
  if (!example || example.length < 3) return { ok: false, reason: "not asked: add example (a short, concrete example answer in the shape you want)." };
  if (t === "number" && !NAMES_NUMBER.test(question)) return { ok: false, reason: "not asked: a number question must name the number, for example \"How many paying customers do you have?\"." };
  if (t === "number" && !unit) return { ok: false, reason: "not asked: add unit for a number question (customers, EUR, downloads, years...)." };
  if (t === "choice" && options.length < 2) return { ok: false, reason: "not asked: a choice question needs at least 2 choices." };
  // The input must match what the question asks for: a photo or a document is an upload, never a text box.
  if (WANTS_FILE.test(question) && t !== "file" && !/\b(link|url)\b/i.test(question)) t = "file";
  else if (t === "text" && WANTS_URL.test(question)) t = "url";
  if (t === "yes_no") { if (!/^(is|are|do|does|did|have|has|had|can|could|will|would|was|were|should)\b/i.test(question)) return { ok: false, reason: "not asked: a yes_no question must be answerable with yes or no." }; }
  const dim = CHECKS[check].dim;
  const affects = [...new Set([dim, ...(Array.isArray(a.affects) ? a.affects : []).map(String).filter((x) => ["findability", "proof", "story", "authority"].includes(x))])];
  const kind = t === "url" ? "link" : t === "number" ? "number" : t === "choice" || t === "yes_no" ? "choice" : "text";
  return { ok: true, q: { question, why, example, answer_type: t, unit: t === "number" ? unit : null, options: t === "choice" ? options : t === "yes_no" ? ["Yes", "No"] : [], check_id: check, affects, kind } };
}

/** What the page receives for one open question. Old rows (before 2026-11-27) have no answer_type: derive it from kind. */
export function questionView(q: { id: string; question: string; why: string | null; kind: string; options?: unknown; affects?: string[] | null; example?: string | null; answer_type?: string | null; unit?: string | null; check_id?: string | null }) {
  const legacy: Record<string, AnswerType> = { link: "url", number: "number", choice: "choice", text: "text" };
  let t: AnswerType = (ANSWER_TYPES as readonly string[]).includes(String(q.answer_type)) ? (q.answer_type as AnswerType) : legacy[q.kind] ?? "text";
  const opts = Array.isArray(q.options) ? (q.options as unknown[]).map(String) : [];
  if (!q.answer_type && t === "text" && WANTS_FILE.test(q.question)) t = "file";
  if (t === "choice" && opts.length < 2) t = "text";
  const chk = q.check_id && CHECKS[q.check_id] ? { id: q.check_id, label: CHECKS[q.check_id].label, dimension: CHECKS[q.check_id].dim } : null;
  return { id: q.id, ask: q.question, why: q.why ?? "", example: q.example ?? null, answer_type: t, unit: q.unit ?? null, options: t === "choice" ? opts : t === "yes_no" ? ["Yes", "No"] : [],
    check: chk, affects: q.affects ?? [], kind: q.kind };
}

/** Checks one typed answer against its type. Text is always accepted as a fallback, so this only cleans. */
export function cleanAnswer(t: AnswerType, raw: string, unit?: string | null): string {
  const v = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 1000);
  if (t === "number" && /^[\d.,\s]+$/.test(v) && unit) return `${v} ${unit}`;
  return v;
}
