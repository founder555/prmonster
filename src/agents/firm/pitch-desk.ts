import { lint, undash } from "./copy";
import { BANNED_PHRASES } from "./copy-style";

/**
 * Pitch Desk (2026-11-27). The firm drafts a pitch or submission for one place the brief chose, for the customer to
 * approve. Domain logic only: which kind of place it is, what the draft must contain there, the source pack the writer
 * may use (approved voice lines, cited brief evidence, self_supplied file facts) and the fact guard. The writing loop is
 * an AgentKit agent (pitch-writer.ts); readability, plain-language and wordiness checks come from the Copy Desk linters
 * (retext-simplify, text-readability, write-good). Nothing here sends anything.
 */
export const PLACE_TYPES = ["directory_listing", "saas_showcase", "journalist_email", "podcast_guest", "program_application"] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

/** Place Bank / brief category -> what we draft there. */
export function placeType(channel: string | null | undefined): PlaceType {
  switch (String(channel ?? "")) {
    case "listing_directory": case "review_platform": case "marketplace": case "backlink_resource": case "research_deposit": return "directory_listing";
    case "launch_showcase": case "gallery_exhibition": return "saas_showcase";
    case "podcast": case "speaking_event": return "podcast_guest";
    case "grant_program": case "award": return "program_application";
    default: return "journalist_email"; // press_outlet, journalist, newsletter, contributed_article, community
  }
}
export const CHANNEL: Record<PlaceType, string> = { directory_listing: "web_form", saas_showcase: "web_form", journalist_email: "email", podcast_guest: "email", program_application: "web_form" };

export interface PartSpec { key: string; label: string; maxWords: number; minWords?: number; required: boolean; kind: "subject" | "short" | "body" }
const DEFAULT_PROGRAM_QUESTIONS = [
  "What does your company do, in one or two sentences?",
  "What problem do you solve, and for whom?",
  "Who is on the team?",
  "What stage are you at, and what have you done so far?",
  "Why do you want to join this program?",
];
/** The parts a draft must have for each place type. Program applications answer the place's own questions when the brief has them. */
export function partsFor(type: PlaceType, questions?: string[]): PartSpec[] {
  switch (type) {
    case "directory_listing": return [
      { key: "name", label: "Name", maxWords: 6, required: true, kind: "short" },
      { key: "tagline", label: "Tagline", maxWords: 12, required: true, kind: "short" },
      { key: "short_description", label: "Short description", maxWords: 45, minWords: 12, required: true, kind: "body" },
      { key: "long_description", label: "Long description", maxWords: 130, minWords: 30, required: true, kind: "body" },
      { key: "category", label: "Category", maxWords: 6, required: true, kind: "short" },
      { key: "contact", label: "Website and contact", maxWords: 20, required: false, kind: "short" },
    ];
    case "saas_showcase": return [
      { key: "name", label: "Name", maxWords: 6, required: true, kind: "short" },
      { key: "tagline", label: "Tagline", maxWords: 10, required: true, kind: "short" },
      { key: "description", label: "Description", maxWords: 90, minWords: 25, required: true, kind: "body" },
      { key: "maker_comment", label: "Maker's first comment", maxWords: 120, minWords: 30, required: true, kind: "body" },
    ];
    case "journalist_email": return [
      { key: "subject_line", label: "Subject line", maxWords: 10, required: true, kind: "subject" },
      { key: "body", label: "Email", maxWords: 160, minWords: 70, required: true, kind: "body" },
    ];
    case "podcast_guest": return [
      { key: "subject_line", label: "Subject line", maxWords: 10, required: true, kind: "subject" },
      { key: "body", label: "Guest request", maxWords: 170, minWords: 70, required: true, kind: "body" },
    ];
    case "program_application": return (questions?.length ? questions : DEFAULT_PROGRAM_QUESTIONS).slice(0, 8)
      .map((q, i) => ({ key: `q${i + 1}`, label: q, maxWords: 110, minWords: 8, required: true, kind: "body" as const }));
  }
}

export const TYPE_BRIEF: Record<PlaceType, string> = {
  directory_listing: "A directory listing the customer will submit through the place's form. Neutral, factual, third person ('Aloya CY is...'). No pitch tone, no superlatives. Category uses the place's own wording when the brief gives it.",
  saas_showcase: "A product showcase or launch post. Tagline is concrete (what it does, for whom). The maker's comment is first person from the founder: why they built it, what is live now, what feedback they want.",
  journalist_email: "A short email to a reporter or news desk. First person from the founder. Lead with the news peg for this outlet's readers, then two or three facts, then one plain offer (a call, photos, a demo). No flattery, no 'I hope this finds you well', no attachments promised that the sources do not show.",
  podcast_guest: "A guest request to a podcast or event host. First person from the founder. Who they are, two or three concrete topics they can speak about from the sources, why it suits this show's listeners, one plain ask.",
  program_application: "Answers to an application form. First person plural ('we') for a company, first person ('I') for a person. Answer each question directly in its first sentence. When the sources do not answer a question, write one [placeholder] saying exactly what the customer must add.",
};

/** One thing the writer may say: an approved voice line, a cited brief finding, or a fact from the customer's own file. */
export interface Source { ref: string; id: string; kind: "voice_line" | "evidence" | "self_supplied"; text: string; quote: string; url: string | null; label: string }
export interface VoiceLine { id: string; text: string; source_url: string | null; approved_at: string | null; retired_at?: string | null }

/** Builds the pack the writer may cite. Only approved, unretired voice lines; only matched, uncontradicted brief evidence with a passage. */
export function sourcePack(content: any, voice: VoiceLine[]): Source[] {
  const out: Source[] = []; let v = 0; let e = 0;
  for (const l of voice) {
    if (!l.approved_at || l.retired_at || !String(l.text ?? "").trim()) continue;
    out.push({ ref: `V${++v}`, id: l.id, kind: "voice_line", text: l.text.trim(), quote: l.text.trim(), url: l.source_url, label: "Your words" });
  }
  const s = content?.sections ?? {};
  const seen = new Set<string>();
  for (const k of ["identity", "work", "presence", "coverage", "comparables"]) for (const it of s[k] ?? []) {
    if (!it?.evidence_id || seen.has(it.evidence_id)) continue;
    if (it.verification === "contradicted" || it.entity_match === "namesake" || it.entity_match === "ambiguous") continue;
    const passage = String(it.passage ?? "").trim().replace(/\s+/g, " "); const claim = String(it.claim ?? "").trim();
    const self = it.origin === "self_supplied";
    if (!passage || (!it.url && !self)) continue; // unsourced lines (questions, notes) never enter the pack
    seen.add(it.evidence_id);
    // The exact text read from the page (or file) is the fact; our own one-line summary (claim) is never citable on its own.
    void claim;
    out.push({ ref: `E${++e}`, id: it.evidence_id, kind: self ? "self_supplied" : "evidence", text: passage, quote: passage.slice(0, 600), url: it.url ?? null,
      label: self ? `Your file${it.source_title ? `: ${it.source_title}` : ""}` : (it.source_title || it.label || hostOf(it.url) || "Source") });
  }
  return out;
}
const hostOf = (u: string | null | undefined) => { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch { return null; } };

export interface Place { name: string; url: string | null; channel_type: string; type: PlaceType; fit_reason?: string; access?: string; missing_proof?: string; questions?: string[] }
/** The place the customer chose, looked up in the brief (destinations, then team places); never a place the brief does not name. */
export function placeFromBrief(content: any, pick: { index?: number; url?: string }): Place | null {
  const dests: any[] = content?.strategy?.destinations ?? [];
  const team: any[] = content?.firm?.places?.team ?? [];
  let d: any = null;
  if (typeof pick.index === "number" && Number.isInteger(pick.index)) d = dests[pick.index] ?? null;
  else if (pick.url) { const u = norm(pick.url); d = dests.find((x) => norm(x.url) === u) ?? team.find((x) => norm(x.url) === u) ?? null; if (d && !d.channel_type) d = { ...d, channel_type: d.category, fit_reason: d.why, access: d.how_to }; }
  if (!d?.name) return null;
  const channel = d.channel_type ?? d.category ?? "press_outlet";
  return { name: String(d.name), url: d.url ?? null, channel_type: channel, type: placeType(channel), fit_reason: d.fit_reason ?? undefined, access: d.access ?? undefined, missing_proof: d.missing_proof ?? undefined,
    questions: Array.isArray(d.questions) ? d.questions.map(String).slice(0, 8) : undefined };
}
const norm = (u: unknown) => String(u ?? "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");

// ---------------- Draft shape and the fact guard ----------------
export type SegKind = "claim" | "connective" | "placeholder";
export interface Segment { text: string; kind: SegKind; sources: string[] }
export interface DraftIn { parts: { key: string; segments: Segment[] }[] }
export interface Problem { part: string; seg: number; reason: string; hard: boolean }

/** Promise words the Copy Desk never lets through to a pitch (no guarantee language). */
const GUARANTEE = /\b(guarantee[ds]?|guaranteeing|promise[ds]?|assured?|ensures? (?:coverage|placement|results?)|risk[- ]free|100 ?%|will (?:definitely|surely) |certain to |sure to (?:rank|win|get)|will be (?:featured|published|covered|accepted|selected))/i;
const STOP = new Set(("a an the and or but of to in on at for from by with as is are was were be been being it its this that these those we our us you your i my me they their he she his her " +
  "has have had do does did can will would could should may might not no so if than then there here about into over under up out also just very more most all any each every one who what which when where why how " +
  "hi hello dear thanks thank regards best").split(" "));
const stem = (w: string) => w.toLowerCase().replace(/[’']s$/, "").replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "");
const contentWords = (s: string) => (s.toLowerCase().match(/[a-z\u00c0-\u024f][a-z\u00c0-\u024f'’-]*/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
const numbersIn = (s: string) => (s.replace(/\[[^\]]*\]/g, " ").match(/\d[\d,.]*\d|\d/g) ?? []).map((n) => n.replace(/[.,](?=\d{3}\b)/g, "").replace(/,/g, "."));
const linksIn = (s: string) => (s.match(/https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|cy|io|ai|org|net|co|app|dev|eu|uk|tech|link)\b(?:\/[^\s)]*)?/gi) ?? [])
  .map((x) => x.replace(/[.,;:]+$/, "").replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase());
/** Capitalised words that are not sentence starts: names, places, products. Each must appear in a cited source or the place. */
const namesIn = (s: string) => {
  const out: string[] = [];
  for (const sent of s.split(/(?<=[.!?:])\s+|\n+/)) {
    const toks = sent.replace(/\[[^\]]*\]/g, " ").match(/[A-Za-z\u00c0-\u024f][\w\u00c0-\u024f'’-]*/g) ?? [];
    toks.forEach((t, i) => { if (i > 0 && /^[A-Z\u00c0-\u00de]/.test(t) && !/^(I|I'm|I’m|We|Our|You|Your|AI|App|Web|iOS|Android)$/.test(t)) out.push(t.replace(/[’']s$/, "")); });
  }
  return out;
};

export interface GuardCtx { pack: Source[]; place: Place; subjectNames: string[]; specs: PartSpec[] }
/** Every reason a draft fails. hard problems drop a segment at salvage; soft ones (copy style) are sent back but never block. */
export function guardDraft(d: DraftIn, g: GuardCtx): Problem[] {
  const byRef = new Map(g.pack.map((s) => [s.ref, s]));
  const free = `${g.place.name} ${g.place.url ?? ""} ${g.subjectNames.join(" ")}`;
  const freeLow = free.toLowerCase();
  const out: Problem[] = [];
  const parts = new Map(d.parts.map((p) => [p.key, p]));
  for (const spec of g.specs) {
    const p = parts.get(spec.key);
    if (!p || !p.segments.length) { if (spec.required) out.push({ part: spec.key, seg: -1, reason: `missing part "${spec.label}"`, hard: true }); continue; }
    p.segments.forEach((sg, i) => {
      if (isBreak(sg)) return;
      const t = String(sg.text ?? "").trim();
      const bad = (reason: string, hard = true) => out.push({ part: spec.key, seg: i, reason, hard });
      if (!t) return bad("empty segment");
      if (GUARANTEE.test(t)) bad(`guarantee or promise language ("${t.match(GUARANTEE)![0]}")`);
      const banned = BANNED_PHRASES.filter((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(t));
      if (banned.length) bad(`banned words: ${banned.join(", ")}`, false);
      if (sg.kind === "placeholder") { if (!/^\[[^\]]{3,160}\]$/.test(t)) bad("a placeholder must be one [bracketed note] saying what the customer must add"); return; }
      if (sg.kind === "connective") {
        if (numbersIn(t).length) bad("a connective line may not carry numbers; numbers are claims and need a source");
        const links = linksIn(t).filter((l) => !freeLow.includes(l)); if (links.length) bad(`a connective line may not carry links (${links.join(", ")})`);
        const names = namesIn(t).filter((n) => !free.includes(n) && !g.pack.some((s) => s.text.includes(n))); if (names.length) bad(`names not in any source: ${names.join(", ")}`);
        if (contentWords(t).length > 14) bad("connective line is too long to be a greeting, bridge or ask; make it a claim with sources");
        // A line that states something about the customer is a claim, whatever the writer labels it. Questions, offers and sign-offs stay connective.
        const subj = g.subjectNames.map((n) => n.toLowerCase());
        const lead = t.toLowerCase();
        const statesSelf = /^(we|i|our|my|us)\b/.test(lead) || subj.some((n) => n && lead.startsWith(n));
        const offerOrAsk = /\?$/.test(t) || /^(i|we)(['’]d| would| can| could| am happy| are happy| am glad| are glad)\b/.test(lead) || /^(best|thanks|thank you|regards|kind regards|warm regards)\b/.test(lead);
        if (statesSelf && !offerOrAsk) bad("this connective line states something about the customer; make it a claim with sources, or a placeholder");
        return;
      }
      // claim
      const cited = sg.sources.map((r) => byRef.get(r)).filter(Boolean) as Source[];
      const unknown = sg.sources.filter((r) => !byRef.has(r));
      if (unknown.length) bad(`cites sources that do not exist: ${unknown.join(", ")}`);
      if (!cited.length) return bad("claim without a source (every claim must cite V# or E# refs)");
      const src = cited.map((s) => s.text).join(" \n ");
      const srcNums = new Set(numbersIn(src));
      const extraNums = numbersIn(t).filter((n) => !srcNums.has(n));
      if (extraNums.length) bad(`numbers not in the cited sources (invented metric?): ${extraNums.join(", ")}`);
      const srcLinks = linksIn(src).join(" ");
      const extraLinks = linksIn(t).filter((l) => !srcLinks.includes(l) && !freeLow.includes(l));
      if (extraLinks.length) bad(`links or emails not in the cited sources: ${extraLinks.join(", ")}`);
      const names = namesIn(t).filter((n) => !src.includes(n) && !free.includes(n));
      if (names.length) bad(`names not in the cited sources: ${names.join(", ")}`);
      const pron = (t.match(/\b(he|she|him|his|her|hers)\b/gi) ?? []).filter((w) => !new RegExp(`\\b${w}\\b`, "i").test(src));
      if (pron.length) bad(`gendered pronoun the sources do not use (${pron[0]}); use the person's name`);
      const cw = contentWords(t); const sw = new Set(contentWords(src));
      if (cw.length >= 4) { const miss = cw.filter((w) => !sw.has(w)); const cover = 1 - miss.length / cw.length;
        if (cover < 0.6) bad(`claim says things its sources do not (only ${Math.round(cover * 100)}% of its words are in them; not found: ${[...new Set(miss)].slice(0, 6).join(", ")})`); }
    });
    const text = partText(p);
    const n = (text.match(/[A-Za-z0-9'’]+/g) ?? []).length;
    if (n > spec.maxWords) out.push({ part: spec.key, seg: -1, reason: `${spec.label} has ${n} words; at most ${spec.maxWords}`, hard: false });
    if (spec.minWords && n < spec.minWords) out.push({ part: spec.key, seg: -1, reason: `${spec.label} has ${n} words; at least ${spec.minWords}`, hard: false });
    if (/[\u2012-\u2015]|\s-{1,2}\s/.test(text)) out.push({ part: spec.key, seg: -1, reason: "uses a dash; use a full stop, comma or colon", hard: false });
    if (spec.kind !== "short") for (const issue of lint(undash(text), spec.kind === "subject" ? "pitch_subject" : "pitch_body")) out.push({ part: spec.key, seg: -1, reason: `copy desk: ${issue}`, hard: false });
  }
  return out;
}
export const isBreak = (s: { text: string }) => /^\s*(\\n|\n)+\s*$/.test(String(s.text ?? ""));
export const partText = (p: { segments: Segment[] }) => p.segments.map((s) => (isBreak(s) ? "\n\n" : String(s.text ?? "").trim())).filter(Boolean).join(" ")
  .replace(/ ?\n\n ?/g, "\n\n").replace(/(\n\n)+/g, "\n\n").trim();

/** Drops every segment with a hard problem. Returns the kept draft and what was dropped, or null when a required part is left empty. */
export function salvage(d: DraftIn, problems: Problem[], specs: PartSpec[]) {
  const dropped: { part: string; text: string; reason: string }[] = [];
  const parts = d.parts.map((p) => ({ key: p.key, segments: p.segments.filter((s, i) => {
    const hard = problems.filter((x) => x.part === p.key && x.seg === i && x.hard);
    if (hard.length) { dropped.push({ part: p.key, text: s.text, reason: hard.map((h) => h.reason).join("; ") }); return false; }
    return true;
  }) }));
  const ok = specs.every((s) => !s.required || (parts.find((p) => p.key === s.key)?.segments.some((x) => x.kind !== "connective")));
  return ok ? { draft: { parts }, dropped } : null;
}

export interface Rendered {
  subject_line: string | null; body: string;
  parts: { key: string; label: string; text: string; segments: { text: string; kind: SegKind; sources: string[] }[] }[];
  claims: { text: string; part: string; sources: { ref: string; id: string; kind: Source["kind"]; url: string | null; label: string; quote: string }[] }[];
  placeholders: string[];
}
/** Final text through the Copy Desk's last resort (no dash ever reaches the customer) and the claim-to-source map shown on review. */
export function render(d: DraftIn, specs: PartSpec[], pack: Source[]): Rendered {
  const byRef = new Map(pack.map((s) => [s.ref, s]));
  const parts = specs.map((spec) => {
    const p = d.parts.find((x) => x.key === spec.key); const segs = (p?.segments ?? []).map((s) => ({ ...s, text: isBreak(s) ? "\n\n" : undash(String(s.text ?? "").trim()) })).filter((s) => s.text);
    return { key: spec.key, label: spec.label, text: undash(partText({ segments: segs })), segments: segs };
  }).filter((p) => p.text);
  const claims = parts.flatMap((p) => p.segments.filter((s) => s.kind === "claim").map((s) => ({ text: s.text, part: p.key,
    sources: s.sources.map((r) => byRef.get(r)).filter(Boolean).map((x) => ({ ref: x!.ref, id: x!.id, kind: x!.kind, url: x!.url, label: x!.label, quote: x!.quote })) })));
  const placeholders = parts.flatMap((p) => p.segments.filter((s) => s.kind === "placeholder").map((s) => s.text));
  const subject = parts.find((p) => p.key === "subject_line")?.text ?? null;
  const body = parts.filter((p) => p.key !== "subject_line").map((p) => (specs.length > 2 ? `${p.label}\n${p.text}` : p.text)).join("\n\n");
  return { subject_line: subject, body, parts, claims, placeholders };
}

/** A customer's own edit: Copy Desk fixes dashes; guarantee language is refused; facts it adds are recorded as the customer's own claims. */
export function checkEdit(before: Rendered, edits: { key: string; text: string }[], pack: Source[]) {
  const problems: string[] = []; const own: { part: string; numbers: string[]; links: string[] }[] = [];
  const src = pack.map((s) => s.text).join(" ");
  const srcNums = new Set(numbersIn(src)); const srcLinks = linksIn(src).join(" ");
  const parts = before.parts.map((p) => ({ ...p }));
  for (const e of edits) {
    const p = parts.find((x) => x.key === e.key); if (!p) { problems.push(`unknown part ${e.key}`); continue; }
    const text = undash(String(e.text ?? "").trim().slice(0, 4000));
    if (!text) { problems.push(`${p.label} is empty`); continue; }
    if (GUARANTEE.test(text)) problems.push(`${p.label}: guarantee or promise language ("${text.match(GUARANTEE)![0]}")`);
    const nums = numbersIn(text).filter((n) => !srcNums.has(n)); const links = linksIn(text).filter((l) => !srcLinks.includes(l));
    if (nums.length || links.length) own.push({ part: p.key, numbers: nums, links });
    p.text = text; p.segments = [{ text, kind: "claim", sources: [] }];
  }
  const subject = parts.find((p) => p.key === "subject_line")?.text ?? null;
  const body = parts.filter((p) => p.key !== "subject_line").map((p) => (parts.length > 2 ? `${p.label}\n${p.text}` : p.text)).join("\n\n");
  return { problems, own, rendered: { ...before, parts, subject_line: subject, body } as Rendered };
}

/** The writer's instructions for one place: type rules, parts, house style essentials, and the numbered source pack. */
export function writerPrompt(place: Place, subject: { name: string; lead?: string | null; voice: "we" | "I" }, pack: Source[], specs: PartSpec[], today: string) {
  const parts = specs.map((s) => `- ${s.key}: ${s.label} (${s.minWords ? `${s.minWords} to ` : "up to "}${s.maxWords} words)`).join("\n");
  const lines = pack.map((s) => `${s.ref} [${s.kind === "voice_line" ? "approved voice line" : s.kind === "self_supplied" ? "customer's own file" : "public evidence"}${s.url ? `, ${s.url}` : ""}]: ${s.text.replace(/\s+/g, " ").slice(0, 500)}`).join("\n");
  return `You are the Pitch Desk at PRmonster, a PR firm. You draft text the customer will read and approve before anything is sent. You never send anything.
${today}
WHAT TO WRITE: ${TYPE_BRIEF[place.type]}
PLACE: ${place.name}${place.url ? ` (${place.url})` : ""}
WHY IT FITS (our research): ${place.fit_reason ?? "not stated"}
HOW TO GET IN: ${place.access ?? "not stated"}
NOTE: ${place.missing_proof ?? "none"}
WHO WE WRITE FOR: ${subject.name}${subject.lead ? `, led by ${subject.lead}` : ""}. Voice: ${subject.voice === "we" ? "first person plural for the company, signed by the founder" : "first person"} (directory listings stay third person).

PARTS (call submit_draft with exactly these keys):
${parts}

HOW TO BUILD EACH PART: a list of segments, each a sentence or a short phrase.
- kind "claim": any statement of fact about the customer (what they do, where, who, when, numbers, links, what is live). It MUST list the refs (V1, E2...) it comes from, and say only what those sources say: same numbers, same names, same links, mostly the same words. Prefer the approved voice lines' own wording.
- kind "connective": a greeting, a question, an offer ("I'd be glad to..."), or a sign-off with no facts in it; a sentence that tells the reader something about the customer ("We help riders...", "We want to grow...") is a claim, never connective (no numbers, no names other than the place, the customer and its lead, no links), under 14 content words.
- kind "placeholder": one [bracketed note] where the text needs a fact the sources lack, e.g. [one measured result: riders per month]. Never invent the fact.
- Never call a person "he" or "she" unless a source does; use their name.
- Never write a number, result, customer, partner, award, quote, date or link that is not in the cited sources. Never promise or imply coverage, acceptance, rankings or results.
- House style: plain words, short sentences (most under 20 words), active voice, no em or en dashes and no spaced hyphens, no exclamation marks, no hype words (innovative, cutting-edge, seamless, revolutionary, leverage, unlock, empower).
- For an email: start the body with a connective greeting segment and end with a connective sign-off that uses ${subject.lead ? `${subject.lead}'s name` : "the customer's name"}. Use a segment with text "\\n" between paragraphs.

SOURCES (the only facts you may use):
${lines}

If submit_draft returns problems, fix exactly those and call submit_draft again with the whole draft.`;
}
