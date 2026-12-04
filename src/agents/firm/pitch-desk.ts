import { lint, undash } from "./copy";
import { BANNED_PHRASES, COPY_STYLE, LANGUAGE_RULE, PITCH_CRAFT, PITCH_EXAMPLES, TEMPLATE_PHRASES, firstSentence, sameShape, templatePhrases } from "./copy-style";
import { AGENTS } from "./catalog";
import { jobFor } from "./pitch-plan";
import { languageLine, senseProblems, type OutletLanguage, type SenseCtx } from "./pitch-sense";
import { MISSION } from "../../lib/mission";
import { ITEM, formatOf, isItemType, itemTypeOf, type ItemType } from "../../lib/item-types";

/**
 * Pitch Desk (2026-11-27). The firm drafts a pitch or submission for one place the brief chose, for the customer to
 * approve. Domain logic only: which kind of place it is, what the draft must contain there, the source pack the writer
 * may use (approved voice lines, cited brief evidence, self_supplied file facts) and the fact guard. The writing loop is
 * an AgentKit agent (pitch-writer.ts); the Copy Desk agent (copy chief) then rewrites it for engagement, the hard checks
 * run again, and one model call checks every sentence's meaning against its cited quotes (claim check). Readability,
 * plain-language and wordiness notes come from the Copy Desk linters (retext-simplify, text-readability, write-good).
 * Nothing here sends anything.
 */
export const PLACE_TYPES = ["directory_listing", "saas_showcase", "journalist_email", "podcast_guest", "program_application"] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

/**
 * Place Bank / brief category -> the draft format (outreach.place_type). The item type (lib/item-types.ts) names what it is;
 * the format is the shape the writer fills. Only press outlets, journalists and expert requests are journalist emails
 * (Pro only); articles, newsletters, communities, talks and unknown channels are email-shaped items of their own.
 */
export function placeType(channel: string | null | undefined): PlaceType {
  return formatOf(itemTypeOf(channel));
}
/** What the item is, for a place: its stored item_type, else from its channel. */
export const itemOfPlace = (p: { item_type?: unknown; channel_type?: string | null }): ItemType => (isItemType(p.item_type) ? p.item_type : itemTypeOf(p.channel_type));
export const CHANNEL: Record<PlaceType, string> = { directory_listing: "web_form", saas_showcase: "web_form", journalist_email: "email", podcast_guest: "email", program_application: "web_form" };

export interface PartSpec { key: string; label: string; maxWords: number; minWords?: number; required: boolean; kind: "subject" | "short" | "body" }
const DEFAULT_PROGRAM_QUESTIONS = [
  "What does your company do, in one or two sentences?",
  "What problem do you solve, and for whom?",
  "Who is on the team?",
  "What stage are you at, and what have you done so far?",
  "Why do you want to join this program?",
];
/** Awards ask about the work and its results, not "why join"; used when the brief gives an award no questions of its own. */
export const DEFAULT_AWARD_QUESTIONS = [
  "What does your company do, in one or two sentences?",
  "What makes your product stand out from others in its field?",
  "What results can you show (growth, users, revenue, recognition)?",
  "Who is on the team?",
  "Why does this recognition matter to you now?",
];
/** Email-shaped items that are not journalist emails or podcast requests: their own subject and body labels and length ceilings. */
const ITEM_PARTS: Partial<Record<ItemType, [string, number, string, number]>> = {
  talk_proposal: ["Talk title", 12, "Talk proposal", 200], article: ["Working title", 12, "Article proposal", 200],
  newsletter_feature: ["Subject line", 10, "Feature request", 150], community_post: ["Post title", 12, "Post", 220],
  review_request: ["Subject line", 10, "Review request", 150], release: ["Headline", 12, "Release", 400], data_story: ["Headline", 12, "Data story", 350],
  rapid_reaction: ["Subject line", 10, "Reaction", 200], wire_piece: ["Headline", 12, "Article", 600], editor_email: ["Subject line", 10, "Email", 150],
};
/** The parts a draft must have for each place type. Program applications answer the place's own questions when the brief has them. */
export function partsFor(type: PlaceType, questions?: string[], item?: ItemType): PartSpec[] {
  const ip = item && type === "podcast_guest" ? ITEM_PARTS[item] : undefined;
  if (ip) return [
    { key: "subject_line", label: ip[0], maxWords: ip[1], required: true, kind: "subject" },
    { key: "body", label: ip[2], maxWords: ip[3], required: true, kind: "body" },
  ];
  switch (type) {
    case "directory_listing": return [
      { key: "name", label: "Name", maxWords: 6, required: true, kind: "short" },
      { key: "tagline", label: "Tagline", maxWords: 12, required: true, kind: "short" },
      { key: "short_description", label: "Short description", maxWords: 45, required: true, kind: "body" },
      { key: "long_description", label: "Long description", maxWords: 130, required: true, kind: "body" },
      { key: "category", label: "Category", maxWords: 6, required: true, kind: "short" },
      { key: "contact", label: "Website and contact", maxWords: 20, required: false, kind: "short" },
    ];
    case "saas_showcase": return [
      { key: "name", label: "Name", maxWords: 6, required: true, kind: "short" },
      { key: "tagline", label: "Tagline", maxWords: 10, required: true, kind: "short" },
      { key: "description", label: "Description", maxWords: 90, required: true, kind: "body" },
      { key: "maker_comment", label: "Maker's first comment", maxWords: 120, required: true, kind: "body" },
    ];
    case "journalist_email": return [
      { key: "subject_line", label: "Subject line", maxWords: 10, required: true, kind: "subject" },
      { key: "body", label: "Email", maxWords: 150, required: true, kind: "body" },
    ];
    case "podcast_guest": return [
      { key: "subject_line", label: "Subject line", maxWords: 10, required: true, kind: "subject" },
      { key: "body", label: "Guest request", maxWords: 170, required: true, kind: "body" },
    ];
    case "program_application": return (questions?.length ? questions : DEFAULT_PROGRAM_QUESTIONS).slice(0, 8)
      .map((q, i) => ({ key: `q${i + 1}`, label: q, maxWords: 110, required: true, kind: "body" as const }));
  }
}

export const TYPE_BRIEF: Record<PlaceType, string> = {
  directory_listing: "A listing the customer submits through the place's form, read by people browsing the directory. Third person ('Aloya CY ...'). Category uses the place's own wording when the brief gives it.",
  saas_showcase: "A product showcase or launch post. The maker's comment is first person from the founder (I or we), never the founder's full name.",
  journalist_email: "A short email to a reporter or news desk, first person from the founder (I or we). The sender never names themselves in full or talks about themselves in the third person; the sign-off is the first name only. Never promise attachments the sources do not show.",
  podcast_guest: "A guest request to a podcast or event host, first person from the founder (I or we), built only on topics the sources support. The sender never names themselves in full or talks about themselves in the third person; the sign-off is the first name only.",
  program_application: "Answers to an application or award entry form. First person plural ('we') for a company, first person ('I') for a person. When the sources do not answer a question, the answer is one [placeholder] that is a plain question to the customer, e.g. [What would the program let you do that you cannot do now?].",
};

/** What to write for item types that share a format with another (lib/item-types.ts); the format's brief covers the rest. */
export const ITEM_BRIEF: Partial<Record<ItemType, string>> = {
  talk_proposal: "A talk proposal to an event's organisers or call for speakers, first person from the founder (I or we). The subject line is the talk's working title. The body says what the audience will take away in two or three plain points, why the speaker can give this talk, and one clear ask. Only topics the sources support. The sign-off is the first name only.",
  article: "A proposal to the editor of an outlet that takes contributed articles or guest posts, first person from the author (I or we). The subject line is the article's working title. The body gives the article's argument in two or three sentences, why it suits this outlet's readers, what the author knows first hand (from the sources only), and offers to write it to their guidelines. It proposes the article; it is not the article. The sign-off is the first name only.",
  newsletter_feature: "A short note to a newsletter's editor suggesting the customer for a feature, a mention or a reader offer, first person (I or we). The subject line is the item as the newsletter would title it. The body says what their readers get, in a few lines, and makes one easy ask. The sign-off is the first name only.",
  community_post: "A post for an online community, written as a member sharing something useful, never an ad, first person (I or we). The subject line is the post title. The body leads with what is useful to members (a lesson, a resource, a question), names the product once, and follows the community's rules in our notes. No greeting and no sign-off.",
  review_request: "A short request to a creator or reviewer to try the product and review it honestly, first person (I or we): what it is, why it suits their audience, what they get to try. Never offer payment or anything in return for a positive review. The sign-off is the first name only.",
  release: "A news release in the third person. The subject line is the headline (the news, subject plus verb). The body opens with the news in one sentence, then the facts that prove it, then one short line on who the customer is. Only facts and quotes the sources give. No greeting and no sign-off.",
  data_story: "A data story in the third person. The subject line states the finding as a headline. The body gives the finding, how the data was gathered (from the sources only) and why it matters to readers. Never a number the sources do not give. No greeting and no sign-off.",
  rapid_reaction: "A short reaction to news, first person from the founder (I or we): what happened in one line, then the customer's view and what it means for readers, from the sources only. The sign-off is the first name only.",
  wire_piece: "An Expert Wire article in the third person that outlets may republish for free. The subject line is the headline. The body is a useful, self-contained piece built on the customer's first-hand knowledge from the sources, with at most one line on who wrote it. No greeting and no sign-off.",
  profile_fix: "Updated text for a profile or directory page the customer already has: name, tagline and descriptions brought up to standard, third person, only facts from the sources.",
  editor_email: "A short email to the editor or the person who runs this place, first person from the founder (I or we): what the customer offers their readers or members, why it fits, and one clear ask. The sign-off is the first name only.",
};
/** How the other side writes, for item types without a format of their own. */
const ITEM_CRAFT = "Write the way this place's own best pieces read for its readers: specific, plain and useful, the point first, one idea per sentence, nothing a reader could not check in the sources.";
/** Items that read as a letter (greeting and first-name sign-off). Posts, releases, data stories and Wire pieces do not. */
const LETTER: ReadonlySet<ItemType> = new Set<ItemType>(["journalist_email", "podcast_guest", "talk_proposal", "article", "newsletter_feature", "review_request", "rapid_reaction", "editor_email"]);
const OWN_BRIEF = new Set<ItemType>(["listing", "showcase", "application", "award_entry", "podcast_guest", "journalist_email"]);
export const briefFor = (p: Pick<Place, "type" | "item_type" | "channel_type">) => { const it = itemOfPlace(p); return (!OWN_BRIEF.has(it) && ITEM_BRIEF[it]) || TYPE_BRIEF[p.type]; };
export const craftFor = (p: Pick<Place, "type" | "item_type" | "channel_type">) => { const it = itemOfPlace(p); return OWN_BRIEF.has(it) || it === "profile_fix" ? PITCH_CRAFT[p.type] : ITEM_CRAFT; };
/** "a directory listing", "an article proposal": what the draft is, in a sentence. */
export const itemLine = (p: Pick<Place, "type" | "item_type" | "channel_type">) => ITEM[itemOfPlace(p)].line;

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
    // The same passage read twice (two findings quoting one page) enters once: repeats in the pack become repeats in the draft.
    const key = passage.toLowerCase();
    if (seen.has(`p:${key}`) || out.some((x) => x.kind === "voice_line" && x.text.toLowerCase() === key)) continue;
    seen.add(`p:${key}`);
    // The exact text read from the page (or file) is the fact; our own one-line summary (claim) is never citable on its own.
    void claim;
    out.push({ ref: `E${++e}`, id: it.evidence_id, kind: self ? "self_supplied" : "evidence", text: passage, quote: passage.slice(0, 600), url: it.url ?? null,
      label: self ? `Your file${it.source_title ? `: ${it.source_title}` : ""}` : (it.source_title || it.label || hostOf(it.url) || "Source") });
  }
  return out;
}
const hostOf = (u: string | null | undefined) => { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch { return null; } };

export interface Place { name: string; url: string | null; channel_type: string; type: PlaceType; item_type?: ItemType; fit_reason?: string; access?: string; missing_proof?: string; questions?: string[] }
/** The place the customer chose, looked up in the brief (destinations, then team places); never a place the brief does not name. */
export function placeFromBrief(content: any, pick: { index?: number; url?: string; category?: string }): Place | null {
  const dests: any[] = content?.strategy?.destinations ?? [];
  const team: any[] = content?.firm?.places?.team ?? [];
  const bank: any[] = content?.firm?.places?.bank ?? [];
  let d: any = null;
  if (typeof pick.index === "number" && Number.isInteger(pick.index)) d = dests[pick.index] ?? null;
  else if (pick.url) { const u = norm(pick.url); d = dests.find((x) => norm(x.url) === u) ?? team.find((x) => norm(x.url) === u) ?? null;
    // The brief's matched Place Bank rows (firm.places.bank) are places the brief names too; pick.category picks between two rows with one url.
    if (!d) d = bank.find((x) => norm(x.url) === u && (!pick.category || x.category === pick.category)) ?? bank.find((x) => norm(x.url) === u) ?? null;
    if (d && !d.channel_type) d = { ...d, channel_type: d.category, fit_reason: d.why, access: [d.how_to, d.cost ? `Cost: ${d.cost}` : ""].filter(Boolean).join(" ") || undefined }; }
  if (!d?.name) return null;
  const channel = d.channel_type ?? d.category ?? "press_outlet";
  return { name: String(d.name), url: d.url ?? null, channel_type: channel, type: placeType(channel), item_type: itemTypeOf(channel), fit_reason: d.fit_reason ?? undefined, access: d.access ?? undefined, missing_proof: d.missing_proof ?? undefined,
    questions: Array.isArray(d.questions) ? d.questions.map(String).slice(0, 8) : channel === "award" ? DEFAULT_AWARD_QUESTIONS : undefined };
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
    toks.forEach((t, i) => { if (i > 0 && /^[A-Z\u00c0-\u00de]/.test(t) && !/^(I|I['’](?:m|d|ll|ve)|We|Our|You|Your|AI|App|Web|iOS|Android)$/.test(t)) out.push(t.replace(/[’']s$/, "")); });
  }
  return out;
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthsIn = (s: string) => (s.toLowerCase().match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g) ?? [])
  .map((m) => MONTHS.find((x) => x.startsWith(m.slice(0, 3))) ?? m);

export interface GuardCtx { pack: Source[]; place: Place; subjectNames: string[]; specs: PartSpec[];
  /** The v6 sense rules (pitch-sense.ts): first person, trivia opener, exact name, placeholder questions, language. */
  sense?: SenseCtx }
/** Every reason a draft fails. hard problems drop a segment at salvage; soft ones (copy style) are sent back but never block. */
export function guardDraft(d: DraftIn, g: GuardCtx): Problem[] {
  const byRef = new Map(g.pack.map((s) => [s.ref, s]));
  const free = `${g.place.name} ${g.place.url ?? ""} ${g.subjectNames.join(" ")}`;
  const freeLow = free.toLowerCase();
  const out: Problem[] = [];
  const parts = new Map(d.parts.map((p) => [p.key, p]));
  for (const spec of g.specs) {
    const p = parts.get(spec.key);
    // A category may use the place's own wording from our notes on it ("Tag it Mobility/Transport").
    const freeHere = spec.key === "category" ? `${free} ${g.place.access ?? ""} ${g.place.fit_reason ?? ""}` : free;
    if (!p || !p.segments.length) { if (spec.required) out.push({ part: spec.key, seg: -1, reason: `missing part "${spec.label}"`, hard: true }); continue; }
    p.segments.forEach((sg, i) => {
      if (isBreak(sg)) return;
      const t = String(sg.text ?? "").trim();
      const bad = (reason: string, hard = true) => out.push({ part: spec.key, seg: i, reason, hard });
      if (!t) return bad("empty segment");
      if (GUARANTEE.test(t)) bad(`guarantee or promise language ("${t.match(GUARANTEE)![0]}")`);
      const banned = BANNED_PHRASES.filter((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(t));
      if (banned.length) bad(`banned words: ${banned.join(", ")}`, false);
      const tpl = templatePhrases(t); if (tpl.length) bad(`template phrases an editor stops at: ${tpl.join(", ")}`, false);
      if (sg.kind === "placeholder") { if (!/^\[[^\]]{3,240}\]$/.test(t)) bad("a placeholder must be one [bracketed question] to the customer"); return; }
      if (sg.kind === "connective") {
        if (numbersIn(t).length) bad("a connective line may not carry numbers; numbers are claims and need a source");
        const links = linksIn(t).filter((l) => !freeLow.includes(l)); if (links.length) bad(`a connective line may not carry links (${links.join(", ")})`);
        // A greeting or ask may name the person our notes on the place say to contact ("Hi Martin,").
        const notes = `${freeHere} ${g.place.access ?? ""} ${g.place.fit_reason ?? ""}`;
        const names = namesIn(t).filter((n) => !notes.includes(n) && !g.pack.some((s) => s.text.includes(n))); if (names.length) bad(`names not in any source: ${names.join(", ")}`);
        if (contentWords(t).length > 14) bad("connective line is too long to be a greeting, bridge or ask; make it a claim with sources");
        // A line that states something about the customer is a claim, whatever the writer labels it. Questions, offers and sign-offs stay connective.
        const subj = g.subjectNames.map((n) => n.toLowerCase());
        const lead = t.toLowerCase();
        const statesSelf = /^(we|i|our|my|us)\b/.test(lead) || subj.some((n) => n && lead.startsWith(n));
        const offerOrAsk = /\?$/.test(t) || /^(i|we)(['’]d| would| can| could| am happy| are happy| am glad| are glad)\b/.test(lead) || /^(best|thanks|thank you|regards|kind regards|warm regards)\b/.test(lead);
        // The name itself (a directory's Name field, a sign-off name) states nothing.
        const bareName = subj.includes(lead.replace(/[.,;:!?]+$/, "").trim());
        if (statesSelf && !offerOrAsk && !bareName) bad("this connective line states something about the customer; make it a claim with sources, or a placeholder");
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
      const names = namesIn(t).filter((n) => !src.includes(n) && !freeHere.includes(n));
      if (names.length) bad(`names not in the cited sources: ${names.join(", ")}`);
      const pron = (t.match(/\b(he|she|him|his|her|hers)\b/gi) ?? []).filter((w) => !new RegExp(`\\b${w}\\b`, "i").test(src));
      if (pron.length) bad(`gendered pronoun the sources do not use (${pron[0]}); use the person's name`);
      const months = monthsIn(t).filter((m) => !monthsIn(src).includes(m));
      if (months.length) bad(`dates not in the cited sources: ${months.join(", ")}`);
      // Meaning (paraphrase allowed) is judged by the model claim check (claimCheckPrompt), not by word overlap.
    });
    const text = partText(p);
    const n = (text.match(/[A-Za-z0-9'’]+/g) ?? []).length;
    // A subject line over its limit is a hard problem (an editor sees it cut off); other parts over their ceiling are style notes.
    // There is no minimum (2026-11-28): thin sources make shorter copy, never filler.
    if (n > spec.maxWords) out.push({ part: spec.key, seg: -1, reason: `${spec.label} has ${n} words; at most ${spec.maxWords}`, hard: spec.kind === "subject" });
    if (/[\u2012-\u2015]|\s-{1,2}\s/.test(text)) out.push({ part: spec.key, seg: dashSeg(p), reason: "uses a dash; use a full stop, comma or colon", hard: true });
    // The English linters only read English copy.
    if (spec.kind !== "short" && (!g.sense?.language || g.sense.language.code === "eng")) for (const issue of lint(undash(text), spec.kind === "subject" ? "pitch_subject" : "pitch_body")) out.push({ part: spec.key, seg: -1, reason: `copy desk: ${issue}`, hard: false });
  }
  if (g.sense) {
    const known = new Set(g.specs.map((s) => s.key));
    out.push(...senseProblems({ parts: d.parts.filter((p) => known.has(p.key)) }, g.sense));
  }
  return out;
}
const dashSeg = (p: { segments: Segment[] }) => Math.max(0, p.segments.findIndex((s) => /[\u2012-\u2015]|\s-{1,2}\s/.test(String(s.text ?? ""))));
export const isBreak = (s: { text: string }) => /^\s*(\\n|\n)+\s*$/.test(String(s.text ?? ""));
export const partText = (p: { segments: Segment[] }) => p.segments.map((s) => (isBreak(s) ? "\n\n" : String(s.text ?? "").trim())).filter(Boolean).join(" ")
  .replace(/ ?\n\n ?/g, "\n\n").replace(/(\n\n)+/g, "\n\n").replace(/(\]) +([?.!,;:])/g, "$1$2").trim();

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

/** A draft already written for the same customer at another place (its subject line and opening), so the next one reads differently. */
export interface OtherDraft { place: string; type: PlaceType; subject_line: string | null; opening: string; angle?: string | null; lead?: string | null }
/** The opening line of a rendered draft: the email body or podcast request after the greeting, else the tagline or first answer. */
export function openingOf(r: { parts: { key: string; text: string }[] }): string {
  const p = r.parts.find((x) => x.key === "body") ?? r.parts.find((x) => x.key === "tagline") ?? r.parts.find((x) => x.key !== "subject_line" && x.key !== "name") ?? r.parts[0];
  return p ? firstSentence(p.text) : "";
}
/**
 * The editor's read of a finished draft (2026-11-27), deterministic: template phrases left in any part, and an opening or a
 * subject line with the same shape as another draft for this customer. Warnings for review, never a fact check.
 */
export function editorRead(r: { subject_line: string | null; parts: { key: string; text: string }[] }, others: OtherDraft[], names: string[], type?: PlaceType) {
  const template = r.parts.flatMap((p) => templatePhrases(p.text).map((w) => `${p.key}: "${w}"`));
  const opening = openingOf(r);
  // Application answers state the plain fact a panel asks for; only public-facing drafts (emails, listings, showcases) must open differently.
  const same_opening = type === "program_application" ? [] : others.filter((o) => o.type !== "program_application" && o.opening && opening && sameShape(opening, o.opening, names)).map((o) => o.place);
  const same_subject = r.subject_line ? others.filter((o) => o.subject_line && sameShape(r.subject_line!, o.subject_line, names)).map((o) => o.place) : [];
  return { template, same_opening, same_subject, opening };
}
const othersBlock = (others: OtherDraft[]) => others.length ? `
OTHER DRAFTS FOR THIS CUSTOMER (written for other places; editors and moderators can see more than one, so this draft must not reuse their opening shape, subject line wording or tagline. Open with a different fact or angle that suits THIS place's readers):
${others.slice(0, 8).map((o) => `- ${o.place} (${o.type.replace(/_/g, " ")})${o.subject_line ? `: subject "${o.subject_line}"` : ""}; opens "${o.opening.slice(0, 140)}"`).join("\n")}
` : "";
const TEMPLATE_LINE = `Never use these template phrases (an editor stops reading at them): ${TEMPLATE_PHRASES.slice(0, 40).map((x) => `"${x}"`).join(", ")}.`;

/**
 * Sense check (2026-11-28, after Sam's read of v4: "Most are just repetitions that don't make sense"). Made-up examples
 * only (a bakery), never a customer's facts. The writer and the Copy Desk both get it.
 */
export const SENSE_RULES = `SENSE CHECK (every sentence must pass; examples are a made-up bakery, never reuse its facts)
- No circular sentence: it must not explain a thing by itself. Bad: "We bake bread in Leeds, where our bread is baked." Good: "We bake in Leeds."
- No restating: a sentence that says what an earlier sentence or another part already said, in other words, is cut. Bad: tagline "Bread before 7am", then description "Get your bread early, before 7am." Good: description "Order by 10pm and it is on your step at dawn."
- No awkward stacking: one idea per sentence, no list of everything the product touches. Bad: "Crumb bakes, delivers, plans and serves bread, rolls and cakes for homes, offices and cafes." Good: "Crumb delivers bread to homes before 7am."
- No framing the facts do not carry: no "for anyone who", "a chance to hear", "for readers following" unless our notes on the place say exactly that.
- No empty bridge: cut lines that only announce the next line ("Here is what we do.", "That is why we built it.").
- No ask or offer that implies something the sources do not state: no data, feature, demo, asset, event or result we do not have. Bad: "Could I walk you through our delivery data?" (no data in the sources). Good: "Would a short interview suit you?"
- Every line serves its field's job (the plan's job for that part). Cut a line that is true but off the job, such as a personal holiday in a business pitch, unless the angle is about it.
- No trivia opener: never open on a rename, a former name or a founding date unless the angle is that story. A rename, when it is worth saying at all, names both the old and the new name.
- Placeholders: one [plain question to the customer] where a fact is missing, e.g. "[What did your first customers say?]". Never a placeholder and a real line for the same thing: when a line already says it, no placeholder.
- Subject lines: at most 10 words, one idea, no colon label.
- Short is fine. When the facts run out, stop. Never pad to fill space.`;

/** The writer's instructions for one place: type rules, parts, house style essentials, and the numbered source pack. */
export function writerPrompt(place: Place, subject: { name: string; lead?: string | null; voice: "we" | "I" }, pack: Source[], specs: PartSpec[], today: string, others: OtherDraft[] = [], plan = "", language: OutletLanguage | null = null) {
  const parts = specs.map((s) => `- ${s.key}: ${s.label} (up to ${s.maxWords} words; a ceiling, not a target)`).join("\n");
  const lines = pack.map((s) => `${s.ref} [${s.kind === "voice_line" ? "approved voice line" : s.kind === "self_supplied" ? "customer's own file" : "public evidence"}${s.url ? `, ${s.url}` : ""}]: ${s.text.replace(/\s+/g, " ").slice(0, 500)}`).join("\n");
  const letter = LETTER.has(itemOfPlace(place));
  return `${MISSION}

You are the Writer on the customer's PR team at PRmonster. You draft ${itemLine(place)} the customer will read and approve before anything is sent. You never send anything.
${today}
WHAT TO WRITE: ${briefFor(place)}
HOW THE OTHER SIDE WRITES: ${craftFor(place)}
TONE: the approved voice lines (V refs) are how the customer sounds. Match their rhythm and plainness.
${PITCH_EXAMPLES}
PLACE: ${place.name}${place.url ? ` (${place.url})` : ""}
WHY IT FITS (our research): ${place.fit_reason ?? "not stated"}
HOW TO GET IN: ${place.access ?? "not stated"}
NOTE: ${place.missing_proof ?? "none"}
WHO WE WRITE FOR: ${subject.name}${subject.lead ? `, led by ${subject.lead}` : ""}. Voice: ${subject.voice === "we" ? "first person plural for the company, signed by the founder" : "first person"} (directory listings stay third person).

PARTS (call submit_draft with exactly these keys):
${parts}

HOW TO BUILD EACH PART: a list of segments, each a sentence or a short phrase.
- kind "claim": any statement of fact about the customer (what they do, where, who, when, numbers, links, what is live). It MUST list the refs (V1, E2...) it comes from. Write it in your own engaging words: paraphrase freely, but its meaning must be supported by those sources, and every number, name, link, email and date must appear in them exactly. Framing the sources do not support (a "first", "only", "popular", "growing", a problem or audience they never name) is not allowed.
- kind "connective": a greeting, a question, an offer ("I'd be glad to..."), or a sign-off with no facts in it; a sentence that tells the reader something about the customer ("We help riders...", "We want to grow...") is a claim, never connective (no numbers, no names other than the place, the customer and its lead, no links), under 14 content words.
- kind "placeholder": one [plain question to the customer] where the text needs a fact the sources lack, e.g. [How many riders used it last month?]. Never invent the fact, and never write a placeholder for something another line already says.
- Never call a person "he" or "she" unless a source does; use their name.
- Never write a number, result, customer, partner, award, quote, date or link that is not in the cited sources. Never promise or imply coverage, acceptance, rankings or results.
- House style: plain words, short sentences (most under 20 words), active voice, strong verbs, no em or en dashes and no spaced hyphens, no exclamation marks, no hype words (innovative, cutting-edge, seamless, revolutionary, leverage, unlock, empower). Do not repeat the same fact twice in one draft.
- ${TEMPLATE_LINE}
- ${LANGUAGE_RULE}
- ${languageLine(language)}
- The listing name is "${subject.name}" exactly; never shorten or change it.
- Pick the hook for THIS place's readers (WHY IT FITS says who they are and what they cover): the fact from the sources that matters most to them goes first, even when it is not the company's own headline.
- Keep a source's plans as plans, in plain words ("wants to", "is building", "next"), never copied word for word when the copy reads stiff.
- ${letter ? "For an email" : "Only if this were an email (it is not: no greeting and no sign-off here)"}: start the body with a connective greeting segment and end with a connective sign-off with ${subject.lead ? `the first name only ("${subject.lead.split(/\s+/)[0]}")` : "the sender's first name"}. The sender writes as I or we: never their full name, never about themselves in the third person. Name ${subject.name} at least once. Use a segment with text "\\n" between paragraphs.

SOURCES (the only facts you may use):
${lines}
${othersBlock(others)}${plan ? `\n${plan}\n${SENSE_RULES}\n` : ""}
If submit_draft returns problems, fix exactly those and call submit_draft again with the whole draft.`;
}


// ---------------- Copy Desk pass and claim check (2026-11-27) ----------------
export const DRAFT_SCHEMA = { type: "object", additionalProperties: false, required: ["parts"], properties: { parts: { type: "array", items: { type: "object", additionalProperties: false, required: ["key", "segments"],
  properties: { key: { type: "string" }, segments: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "kind", "sources"],
    properties: { text: { type: "string" }, kind: { type: "string", enum: ["claim", "connective", "placeholder"] }, sources: { type: "array", items: { type: "string" } } } } } } } } } } as const;

const packLines = (pack: Source[]) => pack.map((s) => `${s.ref}: ${s.text.replace(/\s+/g, " ").slice(0, 500)}`).join("\n");

/** The Copy Desk agent (AGENTS.copy_desk, journalist copy chief) rewrites a guarded draft for engagement, keeping refs and facts. */
export function copyDeskPrompt(place: Place, subject: { name: string; lead?: string | null }, d: DraftIn, specs: PartSpec[], pack: Source[], others: OtherDraft[] = [], plan = "", language: OutletLanguage | null = null) {
  const a = AGENTS.copy_desk;
  const parts = specs.map((s) => `- ${s.key}: ${s.label} (up to ${s.maxWords} words; a ceiling, not a target)`).join("\n");
  const system = `${MISSION}

You are the ${a.title} at PRmonster. ${a.mission}
Here you edit ${itemLine(place)} for ${place.name} before the customer (${subject.name}${subject.lead ? `, ${subject.lead}` : ""}) approves it. Make it read like the best copy the person on the other side sees: a reader should want to keep going after the first line. Open with what the reader gets or what is new (in a long description: what the product does for its users), never with a definition of the company and never with a minor or future detail. Cut any fact that is said twice.
WHO IS ON THE OTHER SIDE: ${place.name}${place.url ? ` (${place.url})` : ""}. Why it fits (our research): ${place.fit_reason ?? "not stated"}. How it takes submissions: ${place.access ?? "not stated"}.
READ IT AS THEIR EDITOR, THEN FIX WHAT FAILS:
1. Hook: would they read past the first line (the subject line for an email)? It must carry the news or the benefit for THEIR readers, not the company's name and a definition.
2. Angle: is there one line that only makes sense for this place (its beat, its audience, its format)? If not, use WHY IT FITS to write it from the sources.
3. Human: does it sound like a person who knows them wrote it? Cut mail-merge lines, stacked hedges, "our platform", and words copied from the sources where they read stiff. Keep plans as plans in plain words ("wants to", "is building", "next").
4. Short: cut every sentence that repeats or does not earn its place.
5. Sense: read each sentence alone, as a stranger would. Cut or rewrite any that fails the SENSE CHECK below.
${SENSE_RULES}
${plan ? `${plan}\nKeep the plan's angle and each part's job; never move a fact into a second part.` : ""}
${TEMPLATE_LINE}
${LANGUAGE_RULE}
${languageLine(language)}
In letters and maker comments the sender writes as I or we, never names themselves in full, and signs off with the first name only. The listing name is "${subject.name}" exactly.
${briefFor(place)}
${craftFor(place)}
${othersBlock(others)}

${PITCH_EXAMPLES}

${COPY_STYLE}

PITCH RULES ON TOP OF THE STYLE GUIDE
- Return the same parts (same keys), each as segments. You may merge, split, reorder or cut segments.
- Each claim segment keeps refs from the given SOURCES whose text supports it. Paraphrase is fine; its meaning must stay supported. Every number, name, link, email and date must appear in a cited source exactly.
- Never add a fact, a "first" or "only", an outcome, a number of users, a partner, an audience or a problem the sources do not state. Keep [placeholders] exactly as they are.
- A connective segment (greeting, bridge, question, offer, sign-off) states no fact about the customer. Paragraph breaks are segments with text "\\n". A topic or takeaway line ("How we chose the scope", "What riders ask for") that says anything about the customer is a claim with refs, never a connective, and is a full sentence, never a bare heading. Never return an empty segment.
- No em or en dashes, no spaced hyphens, no exclamation marks, no guarantee or promise of coverage, acceptance or results.`;
  const user = `PARTS:\n${parts}\n\nSOURCES:\n${packLines(pack)}\n\nDRAFT TO EDIT (JSON):\n${JSON.stringify(d)}`;
  return { system, user };
}

export const CLAIM_SCHEMA = { type: "object", additionalProperties: false, required: ["items"], properties: { items: { type: "array", items: { type: "object", additionalProperties: false,
  required: ["part", "seg", "verdict", "problem", "fix"], properties: { part: { type: "string" }, seg: { type: "integer" }, verdict: { type: "string", enum: ["supported", "unsupported", "off_job"] },
    problem: { type: "string" }, fix: { type: "string" } } } } } } as const;
export interface ClaimVerdict { part: string; seg: number; verdict: "supported" | "unsupported" | "off_job"; problem: string; fix: string }
/** What the claim check also needs to judge whether each line serves its field (v6): the part labels and jobs, the angle, the language. */
export interface ClaimCtx { specs?: PartSpec[]; angle?: string | null; language?: OutletLanguage | null }

/** One call checks every sentence of the draft: each claim's meaning must be supported by its cited quotes; connectives may state no fact. */
export function claimCheckPrompt(d: DraftIn, pack: Source[], place: Place, ctx: ClaimCtx = {}) {
  const byRef = new Map(pack.map((s) => [s.ref, s]));
  const spec = (k: string) => ctx.specs?.find((x) => x.key === k);
  // Placeholders are listed too (v6): only to judge whether a real line in the same part already fills their slot.
  const items = d.parts.flatMap((p) => p.segments.map((s, i) => ({ s, i, key: p.key })).filter(({ s }) => !isBreak(s)).map(({ s, i, key }) => ({
    part: key, field: spec(key)?.label ?? key, job: jobFor(key), seg: i, kind: s.kind, text: s.text, cited: s.kind === "claim" ? s.sources.map((r) => ({ ref: r, quote: byRef.get(r)?.text.replace(/\s+/g, " ").slice(0, 500) ?? "(no such source)" })) : [] })));
  const system = `${MISSION}

You are the fact-checker on the customer's PR team. For each sentence of a draft (${itemLine(place)} for ${place.name}) decide if what it SAYS is supported.
- A claim is supported when its cited quotes support its meaning. Paraphrase, shorter wording and plain restatement are fine. Ordinary inference is fine ("is live at example.com" supports "you can try it today in the browser").
- A claim is unsupported when it adds anything the quotes do not say: a new fact, a "first" or "only", an outcome, a scale ("thousands", "popular", "growing"), a problem or audience the quotes never name, a promise, a motive, or a time ("this week", "now launching") the quotes do not give, or a dropped hedge (the quote says "starts with", "on the way" or "beta" and the sentence states it as done).
- Keep the tense and the hedges of the quotes. What a quote states as a plan, a roadmap, an aspiration or a future ("starts with", "will", "plans to", "aims to", "on the way", "coming", "building toward") stays that in the sentence. A list the quote gives as where the product "starts" or what it aims at is not proof each item is live today (example, a made-up bakery: "It starts with one oven for every street, bakery and cafe" does not support "Order from every cafe in the app"). The fix keeps the hedge in plain, natural words ("wants an oven on every street", "is building toward every street, bakery and cafe"); it does not paste the quote's wording when that reads stiff, and it does not repeat a fact the draft already states.
- No event verbs without a quote stating that event: "launched", "announced", "unveiled", "released", "raised", "won", "signed", "partnered" (and "has launched", "just launched", "we launched") are unsupported unless a cited quote states that event happened, with the time the quote gives. Being available is not a launch: a quote saying the app "is live at example.com" supports "is live at example.com", not "has launched". The fix uses the neutral wording the quote gives.
- Old news stays old: a figure a quote ties to a past date or an earlier interview, or one a newer quote replaces, is not current; the fix gives its time ("in 2023") or uses the newest figure. The newest figure the quotes give may be stated plainly ("has crossed 2.5 million users"); do not wrap it in "in one of our updates" hedges.
- A connective (greeting, question, offer, sign-off) is supported unless it slips in a fact about the customer. An ask, offer or question is unsupported when it implies data, a feature, a demo, an asset, an event or a result the quotes never state (made-up bakery: "Could I walk you through our delivery data?" when no quote gives delivery data). The fix is a plain ask that implies nothing ("Would a short interview suit you?").
- Each line must also serve its FIELD's JOB (given per item) and this draft's ANGLE. A line that is true but does nothing for that job (made-up bakery: the owners' summer holiday in a pitch about their delivery numbers; a placeholder about company structure in an answer to "what do you do") gets verdict "off_job" with the problem in a few words and fix "" (it is cut), unless the angle is about it. Greetings, sign-offs and the one ask of an email serve the email.
- A [placeholder] (kind placeholder) is never "unsupported". It is "off_job" when a real line in the same part already gives what it asks for (never both a placeholder and a real line for one slot), or when it asks for something the field's job does not need. Otherwise "supported".
- Language: a sentence may be in another language than its quotes; judge its meaning across languages (a faithful translation is supported).
- Framing for this place's own readers is fine: a sentence may say who it matters to or tie a fact to the place's beat ("For riders who read your transport coverage, ...") when the PLACE NOTE below says that is who they are or what they cover. Judge only what the sentence says about the customer; never flag or cut the angle itself, and when the customer part overreaches, the fix keeps the angle and trims the claim.
PLACE NOTE (our research on ${place.name}): ${place.fit_reason ?? "none"}
ANGLE OF THIS DRAFT: ${ctx.angle || "not set"}${ctx.language && ctx.language.code !== "eng" ? `\nThe draft is written in ${ctx.language.name}; any fix must be in ${ctx.language.name} too.` : ""}
For each unsupported sentence give the problem in a few words, and a fix: the same sentence rewritten so the quotes fully support it, keeping its job in the draft and the house style (plain, natural, no dashes, no exclamation marks, none of these: ${TEMPLATE_PHRASES.slice(0, 20).join(", ")}). If no supported version keeps its job, fix is "". For supported sentences problem and fix are "". Return every item once.`;
  return { system, user: JSON.stringify(items), count: items.length };
}

/** Applies the claim check: unsupported lines are rewritten with the fix (when it passes the hard checks) or dropped. */
export function applyClaimCheck(d: DraftIn, verdicts: ClaimVerdict[], g: GuardCtx) {
  const flagged: { part: string; text: string; problem: string; action: "rewritten" | "dropped" | "kept"; fix?: string }[] = [];
  const offJob = new Set<string>();
  const parts = d.parts.map((p) => ({ key: p.key, segments: p.segments.map((s, i) => {
    const v = verdicts.find((x) => x.part === p.key && x.seg === i);
    if (!v || v.verdict === "supported") return s;
    // Off the field's job (v6): cut, unless it is the part's only line with content (then kept and reported).
    if (v.verdict === "off_job") {
      const content = p.segments.filter((x, j) => j !== i && !isBreak(x) && x.kind !== "connective" && !offJob.has(`${p.key}:${j}`));
      if (!content.length && s.kind !== "placeholder") { flagged.push({ part: p.key, text: s.text, problem: `off the field's job (kept: only line): ${v.problem}`, action: "kept" }); return s; }
      offJob.add(`${p.key}:${i}`); flagged.push({ part: p.key, text: s.text, problem: `off the field's job: ${v.problem}`, action: "dropped" }); return null;
    }
    // A placeholder is judged only for its slot; "unsupported" never applies to it.
    if (s.kind === "placeholder") return s;
    const fix = String(v.fix ?? "").trim();
    if (fix) {
      const trial = { ...s, text: fix };
      const probe: DraftIn = { parts: [{ key: p.key, segments: [trial] }] };
      const spec = g.specs.find((x) => x.key === p.key);
      const hard = spec ? guardDraft(probe, { ...g, sense: undefined, specs: [{ ...spec, required: false }] }).filter((x) => x.hard && x.seg === 0) : [];
      // The sense rules judge the fix in its place in the whole part (an email body names the product somewhere else).
      if (g.sense) { const whole: DraftIn = { parts: d.parts.map((q) => (q.key === p.key ? { key: q.key, segments: q.segments.map((x, j) => (j === i ? trial : x)) } : q)) };
        hard.push(...senseProblems(whole, g.sense).filter((x) => x.hard && x.part === p.key && x.seg === i)); }
      if (!hard.length && !templatePhrases(fix).length) { flagged.push({ part: p.key, text: s.text, problem: v.problem, action: "rewritten", fix }); return trial; }
    }
    flagged.push({ part: p.key, text: s.text, problem: v.problem, action: "dropped" });
    return null;
  }).filter(Boolean) as Segment[] }));
  return { draft: { parts }, flagged };
}
