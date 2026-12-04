import { distance } from "fastest-levenshtein";
import type { PartSpec, Place, PlaceType, Source } from "./pitch-desk";
import { angleIsHistory, isTrivia, placeholderQuestion } from "./pitch-sense";
import { MISSION } from "../../lib/mission";
import { ITEM, isItemType, itemTypeOf } from "../../lib/item-types";

/**
 * Pitch Desk angle planner and repetition check (2026-11-27, after Sam's read of v4: "Most are just repetitions that
 * don't make sense"). Generic domain logic, no customer facts:
 * - factsFrom(): the source pack split into atomic facts (sentences, timeline items) and clustered, so the same fact read
 *   on three pages is ONE fact with three refs. Without this the writer sees three "different" sources and says it three times.
 * - The planner (one StaRouter call for one or several places of one customer) picks ONE angle per place for that place's
 *   readers and allocates the facts to parts, each fact at most once per draft, each part with its own job (PART_JOBS);
 *   across a customer's drafts the angle and the lead fact vary. checkPlan() enforces the "once" rule deterministically.
 * - repeats(): the hard check on a written draft: two sentences (in any parts) with substantially the same content
 *   (fastest-levenshtein edit ratio for near-verbatim lines, content-word Dice for paraphrase), or one fact stated twice
 *   (fact coverage by IDF-weighted recall). The later sentence is the one flagged, so dropping it keeps the first telling.
 * - Thin sources: a part with no fact left gets a gap: a [placeholder] in the draft and a question for the customer
 *   (the Interviewer's queue), never filler.
 */

/** What each part is for, so no two parts say the same thing. */
export const PART_JOBS: Record<string, string> = {
  subject_line: "the hook for this outlet's readers in under 10 words (the body may expand it, never restate it word for word)",
  name: "the name only",
  tagline: "the difference: the one thing a browser comparing similar listings would remember",
  short_description: "what someone can do with it, concretely",
  long_description: "new detail the short description does not give (how it works, who is behind it, where it stands); never a restatement",
  description: "the product in use: what someone does with it in the first minute, then what is live",
  maker_comment: "why it was built (the moment or frustration), then one question to fellow makers; no fact the description already gives",
  category: "the place's own category wording",
  contact: "website and contact only",
  body: "one story: the news or angle for these readers first, then the one or two facts that back it, then one ask; every sentence adds something new",
};
const QUESTION_JOB = "answer exactly this question with facts no other answer uses; mark a gap when the facts do not answer it";
export const jobFor = (key: string) => PART_JOBS[key] ?? QUESTION_JOB;

// ---------------- words ----------------
const STOP = new Set(("a an the and or but of to in on at for from by with as is are was were be been being it its it's this that these those we our us you your i my me they their them he she his her " +
  "has have had do does did can will would could should may might not no so if than then there here about into over under up out also just very more most all any each every one who what which when where why how " +
  "hi hello dear thanks thank regards best now today new get got use used using make made way like via per across " +
  "before after around between during within without until since against among through while").split(" "));
const stem = (w: string) => { let x = w.toLowerCase().replace(/[’']s$/, ""); if (x.length > 4) x = x.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, ""); return x; };
/** Content-word stems of a text, without the names of the customer, its lead and the place (they appear everywhere). */
export function contentStems(text: string, names: string[] = []): string[] {
  let t = ` ${String(text ?? "").replace(/\[[^\]]*\]/g, " ")} `;
  for (const n of [...names].filter(Boolean).sort((a, b) => b.length - a.length)) t = t.split(n).join(" ");
  return (t.toLowerCase().match(/[a-z0-9\u00c0-\u024f][a-z0-9\u00c0-\u024f'’.-]*[a-z0-9\u00c0-\u024f]|[a-z0-9]/g) ?? [])
    .map((w) => w.replace(/[’']/g, "'")).filter((w) => (w.length > 2 || /\d/.test(w)) && !STOP.has(w)).map(stem);
}
const uniq = <T,>(xs: T[]) => [...new Set(xs)];
/** Dice coefficient of two content-word sets (order-free; catches paraphrase that keeps the content words). */
export function dice(a: string[], b: string[]): number {
  const A = new Set(a); const B = new Set(b); if (!A.size || !B.size) return 0;
  let both = 0; A.forEach((x) => { if (B.has(x)) both++; });
  return (2 * both) / (A.size + B.size);
}
/** Near-verbatim ratio from the edit distance of the normalised strings (fastest-levenshtein). */
export function editRatio(a: string, b: string): number {
  const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f ]+/g, " ").replace(/\s+/g, " ").trim();
  const x = n(a); const y = n(b); const m = Math.max(x.length, y.length); if (!m) return 0;
  return 1 - distance(x, y) / m;
}

// ---------------- facts ----------------
export interface Fact { id: string; text: string; refs: string[]; stems: string[] }
const SEG = typeof Intl !== "undefined" && (Intl as any).Segmenter ? new (Intl as any).Segmenter("en", { granularity: "sentence" }) : null;
/** Sentences of a source passage, with timeline/list markers ("1. 2025, ...", "- ") split into their own items. */
export function sentencesOf(text: string): string[] {
  const t = String(text ?? "").replace(/\s+/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/#+\s*/g, "").trim();
  const chunks = t.split(/\s(?=\d{1,2}\.\s)|\s-\s(?=[A-Z])/).map((x) => x.replace(/^\d{1,2}\.\s/, "").trim()).filter(Boolean);
  const out: string[] = [];
  for (const c of chunks) {
    const parts = SEG ? [...SEG.segment(c)].map((s: any) => String(s.segment).trim()) : c.split(/(?<=[.!?])\s+(?=[A-Z])/);
    out.push(...parts.filter((s) => s.length > 2));
  }
  return out;
}
/**
 * The pack as atomic facts: every sentence of every source, merged when two say the same thing (Dice >= 0.6 or one's
 * content words are 80%+ inside the other's), keeping every ref that states it. The fact text is the clearest member
 * (the shortest with all the merged content). Facts with no content words (a bare "5796 Likes") stay, as numbers.
 */
export function factsFrom(pack: Source[], names: string[] = [], max = 60): Fact[] {
  const out: Fact[] = [];
  for (const s of pack) for (const sent of sentencesOf(s.text)) {
    const st = uniq(contentStems(sent, names)); if (!st.length) continue;
    const hit = out.find((f) => sameFact(f.stems, st));
    if (hit) {
      if (!hit.refs.includes(s.ref)) hit.refs.push(s.ref);
      // Keep the member that carries more content; ties go to the shorter wording.
      if (st.length > hit.stems.length || (st.length === hit.stems.length && sent.length < hit.text.length)) { hit.text = sent; }
      hit.stems = uniq([...hit.stems, ...st]);
      continue;
    }
    out.push({ id: "", text: sent, refs: [s.ref], stems: st });
  }
  return out.slice(0, max).map((f, i) => ({ ...f, id: `F${i + 1}` }));
}
/** Two sentences state one fact: Dice >= 0.6, one inside the other (80%+), or they share a link or number and Dice >= 0.35. */
export function sameFact(a: string[], b: string[]) {
  const d = dice(a, b); if (d >= 0.6 || containment(a, b) >= 0.8 || containment(b, a) >= 0.8) return true;
  const marks = (x: string[]) => x.filter((w) => /\d|\.[a-z]{2,}|@/.test(w));
  const B = new Set(marks(b)); return d >= 0.35 && marks(a).some((w) => B.has(w));
}
const containment = (small: string[], big: string[]) => { if (!small.length) return 0; const B = new Set(big); return small.filter((x) => B.has(x)).length / small.length; };

/** Facts a sentence states: IDF-weighted share of the fact's content words the sentence carries (>= 0.6, at least 2 words). */
export function factsIn(text: string, facts: Fact[], names: string[] = []): string[] {
  const st = new Set(contentStems(text, names)); if (st.size < 2) return [];
  const df = new Map<string, number>(); for (const f of facts) for (const w of new Set(f.stems)) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log(1 + facts.length / (df.get(w) ?? 1));
  return facts.filter((f) => {
    const ws = uniq(f.stems); if (ws.length < 2) return false;
    const shared = ws.filter((w) => st.has(w)); if (shared.length < 2) return false;
    const tot = ws.reduce((a, w) => a + idf(w), 0); const got = shared.reduce((a, w) => a + idf(w), 0);
    // A shared link or number lowers the bar: "runs in your browser at x.app" and "is live at x.app" state one fact.
    const marked = shared.some((w) => /\d|\.[a-z]{2,}|@/.test(w));
    return got / tot >= (marked ? 0.45 : 0.55);
  }).map((f) => f.id);
}

// ---------------- repetition check ----------------
export interface SegLike { text: string; kind: string; sources?: string[] }
export interface Repeat { part: string; seg: number; text: string; earlier: { part: string; text: string }; why: "same_content" | "same_fact"; fact?: string }
/** Parts that are labels, not prose: never compared. */
const LABEL_PARTS = new Set(["name", "category", "contact"]);
const isBreakText = (t: string) => /^\s*(\\n|\n)+\s*$/.test(t);
/**
 * Every later sentence that repeats an earlier one in the same draft. Same content: edit ratio >= 0.8, or content-word
 * Dice >= 0.55 with 4+ content words each. Same fact: a claim stating a fact an earlier claim already stated. The subject
 * line is a headline, so the body may expand its fact; only a near-copy of the subject line counts there (Dice >= 0.75).
 * Greetings, sign-offs and short asks (under 4 content words) are never compared; neither are placeholders.
 */
export function repeats(d: { parts: { key: string; segments: SegLike[] }[] }, facts: Fact[], names: string[] = []): Repeat[] {
  const seen: { part: string; text: string; stems: string[]; facts: string[]; kind: string }[] = [];
  const out: Repeat[] = [];
  for (const p of d.parts) {
    if (LABEL_PARTS.has(p.key)) continue;
    p.segments.forEach((s, i) => {
      const t = String(s.text ?? "").trim();
      if (!t || isBreakText(t) || s.kind === "placeholder") return;
      const st = uniq(contentStems(t, names));
      const fs = s.kind === "claim" ? factsIn(t, facts, names) : [];
      if (st.length >= 4 || fs.length) {
        for (const e of seen) {
          const headline = e.part === "subject_line" || p.key === "subject_line";
          const near = editRatio(t, e.text) >= 0.8;
          const para = !headline && st.length >= 4 && e.stems.length >= 4 && dice(st, e.stems) >= 0.55;
          const copyOfHead = headline && dice(st, e.stems) >= 0.7 && st.length >= 3;
          if (near || para || copyOfHead) { out.push({ part: p.key, seg: i, text: t, earlier: { part: e.part, text: e.text }, why: "same_content" }); return; }
          if (!headline && e.kind === "claim" && s.kind === "claim") {
            const f = fs.find((x) => e.facts.includes(x));
            if (f) { out.push({ part: p.key, seg: i, text: t, earlier: { part: e.part, text: e.text }, why: "same_fact", fact: f }); return; }
          }
        }
      }
      seen.push({ part: p.key, text: t, stems: st, facts: fs, kind: s.kind });
    });
  }
  return out;
}

// ---------------- the plan ----------------
export interface Gap { part: string; need: string; question: string }
export interface PlacePlan { place: string; angle: string; readers: string; lead_fact: string | null; parts: { key: string; job: string; facts: string[] }[]; gaps: Gap[] }
export const PLAN_SCHEMA = { type: "object", additionalProperties: false, required: ["places"], properties: { places: { type: "array", items: { type: "object", additionalProperties: false,
  required: ["place", "angle", "readers", "lead_fact", "parts", "gaps"], properties: {
    place: { type: "string" }, angle: { type: "string" }, readers: { type: "string" }, lead_fact: { type: "string" },
    parts: { type: "array", items: { type: "object", additionalProperties: false, required: ["key", "facts"], properties: { key: { type: "string" }, facts: { type: "array", items: { type: "string" } } } } },
    gaps: { type: "array", items: { type: "object", additionalProperties: false, required: ["part", "need", "question"], properties: { part: { type: "string" }, need: { type: "string" }, question: { type: "string" } } } },
  } } } } } as const;

export interface PlanTarget { place: Place; specs: PartSpec[] }
export interface PriorAngle { place: string; angle: string; lead: string | null }
/** One planner call for one or several places of one customer. Made-up examples only; the facts come from the pack. */
export function planPrompt(targets: PlanTarget[], facts: Fact[], subject: { name: string; lead?: string | null }, prior: PriorAngle[] = []) {
  const placeLines = targets.map((t, i) => `${i + 1}. ${t.place.name} (${ITEM[isItemType(t.place.item_type) ? t.place.item_type : itemTypeOf(t.place.channel_type)].line})${t.place.url ? ` ${t.place.url}` : ""}
   Who reads it / why it fits (our research): ${t.place.fit_reason ?? "not stated"}
   How it takes submissions: ${t.place.access ?? "not stated"}${t.place.missing_proof ? `\n   Note: ${t.place.missing_proof}` : ""}
   Parts: ${t.specs.map((s) => `${s.key} (${s.label}; job: ${jobFor(s.key)})`).join("; ")}`).join("\n");
  const system = `${MISSION}

You are the planning editor on the customer's PR team. Before anyone writes, you decide for each place below the ONE angle that suits that place's readers, and which facts go in which part. Writers then use only the facts you give each part.
RULES
- One angle per place: one sentence naming the story or benefit THIS place's readers care about (from "who reads it"), and "readers": who they are, in a few words. The angle comes from the facts; never invent an audience need, a problem, a result or a number the facts do not state.
- lead_fact: the one fact id that opens the draft (the body's first fact; a subject line may preview it). Across the places below${prior.length ? " and the drafts already written" : ""}, use a different angle and, when the facts allow it, a different lead fact for each place.
- Allocate fact ids to parts. Each fact at most ONCE per place (one part, one time). Each part keeps to its job. A subject line may preview the lead fact (the body then tells it once). Labels (name, category, contact) take no facts unless the part needs a link or email.
- Facts that say nearly the same thing count as one: pick one of them, never both.
- Fewer is better: give a part only the facts it needs (often one or two). Leave out facts that do not serve the angle.
- Never lead with trivia: a rename, a former name or a founding date is background, never the lead_fact, unless the angle is that story. Leave out facts that are true but off the place's subject (a personal holiday in a business pitch) unless the angle is about them.
- When a part's job needs information the facts lack (a result, a reason, a team member, why this program), give that part no padding facts; add a gap: what is missing in a few words, and one plain question the customer can answer (the draft shows that question as its placeholder). Never give a part both a fact and a gap for the same thing (it goes to them before the draft is final). Never fill a gap with a fact already used in another part.
- Example of the craft (a made-up bakery; never reuse its facts): facts F1 "bakes overnight and delivers before 7am", F2 "based in Leeds", F3 "free delivery for the first month", F4 "founded by two night-shift nurses". For a local news desk: angle "shift workers in Leeds get bread before they leave", lead F1; body F1, F2. For a directory: tagline F1; short_description F3; long_description F4, F2. For a startup program: Why join gets a gap ("what the program would change", question "What would this program let you do in the next six months that you can't do now?").
Return one entry per place, in order, with "place" set to the place name exactly as given.`;
  const user = `CUSTOMER: ${subject.name}${subject.lead ? ` (led by ${subject.lead})` : ""}
FACTS (the only facts that exist; ids are what you allocate):
${facts.map((f) => `${f.id}: ${f.text}`).join("\n")}
${prior.length ? `\nDRAFTS ALREADY WRITTEN FOR THIS CUSTOMER (use a different angle and lead):\n${prior.map((p) => `- ${p.place}: angle "${p.angle}"${p.lead ? `, lead "${p.lead}"` : ""}`).join("\n")}\n` : ""}
PLACES:
${placeLines}`;
  return { system, user };
}

/**
 * The deterministic half of the plan: unknown fact ids out; a fact (or a near-same fact) used twice in one place keeps its
 * first use; parts the place does not have are dropped; a lead fact that is not in any part is put in the first prose
 * part. Warns when two places share an angle or a lead fact and the facts had room to vary.
 */
export function checkPlan(raw: any, targets: PlanTarget[], facts: Fact[], prior: PriorAngle[] = []): { plans: PlacePlan[]; warnings: string[] } {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const warnings: string[] = [];
  const list: any[] = Array.isArray(raw?.places) ? raw.places : [];
  const plans = targets.map((t, i) => {
    const r = list.find((x) => String(x?.place ?? "").trim().toLowerCase() === t.place.name.toLowerCase()) ?? list[i] ?? {};
    const used: string[] = [];
    const sameAsUsed = (id: string) => used.some((u) => u === id || sameFact(byId.get(u)!.stems, byId.get(id)!.stems));
    const parts = t.specs.map((s) => {
      const rp = (Array.isArray(r.parts) ? r.parts : []).find((p: any) => String(p?.key) === s.key);
      const fs: string[] = [];
      // A subject line is a headline: it previews a fact the body then tells once, so its facts do not use up the fact.
      const head = s.kind === "subject";
      for (const id of (rp?.facts ?? []).map(String)) { if (!byId.has(id) || (!head && sameAsUsed(id)) || fs.includes(id)) continue; if (!head) used.push(id); fs.push(id); }
      return { key: s.key, job: jobFor(s.key), facts: fs };
    });
    let lead = byId.has(String(r.lead_fact ?? "")) ? String(r.lead_fact) : null;
    // v6: trivia (a rename, a founding date) never leads unless the angle is that story; it moves to the end of its part.
    const history = angleIsHistory(String(r.angle ?? ""));
    if (!history) {
      for (const p of parts) if (p.key !== "subject_line") p.facts.sort((a, b) => Number(isTrivia(byId.get(a)!.text)) - Number(isTrivia(byId.get(b)!.text)));
      if (lead && isTrivia(byId.get(lead)!.text)) {
        const first = parts.find((p) => !["subject_line", "name", "category", "contact"].includes(p.key));
        const alt = first?.facts.find((id) => !isTrivia(byId.get(id)!.text)) ?? null;
        warnings.push(`${t.place.name}: lead fact ${lead} is trivia (a rename or a date)${alt ? `; led with ${alt} instead` : "; no lead"}`);
        lead = alt;
      }
    }
    // The lead fact is told in the body (or the first prose part), even when the subject line previews it.
    if (lead && !used.includes(lead)) {
      const first = parts.find((p) => !["subject_line", "name", "category", "contact"].includes(p.key));
      if (first && !sameAsUsed(lead)) { first.facts.unshift(lead); used.push(lead); }
    }
    const gaps: Gap[] = (Array.isArray(r.gaps) ? r.gaps : []).filter((g: any) => t.specs.some((s) => s.key === String(g?.part)) && String(g?.question ?? "").trim())
      .map((g: any) => ({ part: String(g.part), need: String(g.need ?? "").trim().slice(0, 140), question: String(g.question).trim().slice(0, 240) }));
    return { place: t.place.name, angle: String(r.angle ?? "").trim().slice(0, 300), readers: String(r.readers ?? "").trim().slice(0, 160), lead_fact: lead, parts, gaps };
  });
  const all = [...prior.map((p) => ({ place: p.place, angle: p.angle, lead: p.lead })), ...plans.map((p) => ({ place: p.place, angle: p.angle, lead: p.lead_fact ? byId.get(p.lead_fact)!.text : null }))];
  for (let i = prior.length; i < all.length; i++) for (let j = 0; j < i; j++) {
    if (all[i].lead && all[j].lead && dice(contentStems(all[i].lead!), contentStems(all[j].lead!)) >= 0.6 && facts.length >= all.length) warnings.push(`${all[i].place}: same lead fact as ${all[j].place}`);
    if (all[i].angle && all[j].angle && dice(contentStems(all[i].angle), contentStems(all[j].angle)) >= 0.6) warnings.push(`${all[i].place}: angle close to ${all[j].place}`);
  }
  return { plans, warnings };
}

/** The plan as the writer and the Copy Desk read it. */
export function planBlock(plan: PlacePlan | null | undefined, facts: Fact[]): string {
  if (!plan) return "";
  const byId = new Map(facts.map((f) => [f.id, f]));
  const lines = plan.parts.map((p) => {
    const fs = p.facts.map((id) => byId.get(id)).filter(Boolean) as Fact[];
    const gap = plan.gaps.find((g) => g.part === p.key);
    return `- ${p.key} (job: ${p.job}): ${fs.length ? fs.map((f) => `${f.id} "${f.text}" [cite ${f.refs.join(", ")}]`).join("; ") : "no facts"}${gap ? `; GAP (${gap.need}): write this placeholder exactly "${gapPlaceholder(gap)}", unless a line you write already answers it` : ""}`;
  }).join("\n");
  return `THE PLAN (the planning editor chose this; follow it):
ANGLE: ${plan.angle || "not set"}${plan.readers ? ` (readers: ${plan.readers})` : ""}
LEAD: ${plan.lead_fact ? `${plan.lead_fact} "${byId.get(plan.lead_fact)?.text ?? ""}"` : "the fact that matters most to these readers"}
PARTS AND THEIR FACTS:
${lines}
- Use in each part only the facts the plan gives it, each fact ONCE in the whole draft. Never restate a fact in other words in another part or another sentence: a reader notices.
- Length limits are ceilings, not targets. When a part's facts run out, stop: two plain lines beat four that repeat. A part with "no facts" is one short line that does its job without a fact (a question, an ask) or its GAP placeholder.
- Every sentence must make sense to a stranger on first read: no circular lines ("we bake in Leeds, where we bake"), no audience framing the facts do not support, no sentence that only restates the one before.`;
}

/** Placeholder text for a gap, as the draft shows it. */
export const gapPlaceholder = (g: Gap) => { const q = String(g.question ?? "").trim().replace(/^\[|\]$/g, ""); return `[${/\?$/.test(q) ? q : `${q || g.need || "What should go here"}?`}]`; };
export function typeHasProse(t: PlaceType) { return t !== "program_application"; }

// ---------------- wiring helpers (2026-11-28) ----------------
/** What the writer is told when its draft repeats itself (the one retry the hard repeat check allows). */
export function repeatNote(rs: Repeat[]): string {
  return `problems (the draft repeats itself; a reader notices): \n${rs.map((r) => `- ${r.part}: "${r.text}" says again what ${r.earlier.part} already says ("${r.earlier.text}")${r.why === "same_fact" ? ` (same fact ${r.fact})` : ""}`).join("\n")}
Say each fact once in the whole draft. Cut the later line, or give that part a different fact the plan allows, or make it shorter. A short part is fine; never pad. Submit the whole draft again.`;
}
/**
 * The last repeat pass on a finished draft: every later sentence that repeats an earlier one is dropped, unless it is the
 * only claim left in its part (then it stays and is reported in `left`).
 */
export function dropRepeats<D extends { parts: { key: string; segments: (SegLike & { sources: string[] })[] }[] }>(d: D, facts: Fact[], names: string[] = []) {
  const rs = repeats(d, facts, names);
  const dropped: Repeat[] = []; const left: Repeat[] = [];
  const parts = d.parts.map((p) => {
    const mine = rs.filter((r) => r.part === p.key);
    if (!mine.length) return p;
    const content = (i: number) => p.segments[i].kind === "claim"; // a part left with only a [placeholder] would read as empty
    const idx = new Set(mine.map((r) => r.seg));
    const keepsContent = p.segments.some((_, i) => !idx.has(i) && content(i));
    if (!keepsContent) { left.push(...mine); return p; }
    dropped.push(...mine);
    return { ...p, segments: p.segments.filter((_, i) => !idx.has(i)) };
  });
  return { draft: { ...d, parts } as D, dropped, left };
}
/** Gap questions for the customer (the Interviewer's queue): plan gaps whose part kept its placeholder, plus any other placeholder. */
export function gapQuestions(plan: PlacePlan | null | undefined, parts: { key: string; segments: { text: string; kind: string }[] }[], labels: Record<string, string> = {}): Gap[] {
  const out: Gap[] = []; const usedGaps = new Set<Gap>();
  for (const p of parts) for (const s of p.segments) {
    if (s.kind !== "placeholder") continue;
    const need = String(s.text).replace(/^\[|\]$/g, "").trim();
    const g = plan?.gaps.find((x) => x.part === p.key && !usedGaps.has(x)); if (g) usedGaps.add(g);
    // v6: the placeholder is itself the question to the customer.
    const q = placeholderQuestion(s.text);
    if (q) out.push({ part: p.key, need: g?.need ?? need, question: q });
    else if (g) out.push(g);
    else out.push({ part: p.key, need, question: `${labels[p.key] ? `For "${labels[p.key]}": ` : ""}can you tell us ${need.replace(/^(add |the )/i, "").replace(/\.$/, "")}?` });
  }
  return out;
}
