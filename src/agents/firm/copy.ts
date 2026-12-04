import { questionProblems } from "./questions";
import { clock, dateProblems, todayLine } from "../../lib/datecheck";
import { retext } from "retext";
import retextSimplify from "retext-simplify";
import { VFile } from "vfile";
import rs from "text-readability";
import writeGood from "write-good";
import type { Db } from "../../lib/db";
import type { Llm } from "../../lib/llm";
import { ROLES, assertOwns } from "../roles";
import { BANNED_PHRASES, COPY_STYLE } from "./copy-style";
import { closeTask, logStep, openTask, post, type TaskRow } from "./runtime";
import { MISSION } from "../../lib/mission";

/**
 * Copy Desk. A journalist-trained copy chief rewrites every customer-facing line of a brief into plain newsroom
 * copy. Our own code is only the domain glue: which fields are customer copy, the fact guard (no new numbers,
 * names, URLs or placeholders), and the pass loop. The checks come from proven libraries: retext-simplify
 * (plain-language substitutions), text-readability (Flesch-Kincaid grade) and write-good (wordy phrases, cliches).
 */
export type Kind = "headline" | "summary" | "label" | "body" | "action" | "how_to" | "question" | "pitch_subject" | "pitch_body";
export interface Piece { id: string; kind: Kind; text: string; context?: string }

const DASH = /[\u2012\u2013\u2014\u2015]|\s-{1,2}\s|--/;
const simplifier = retext().use(retextSimplify);
const words = (s: string) => (s.match(/[A-Za-z0-9'’]+/g) ?? []).length;
const sentences = (s: string) => s.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

/** Every reason a piece fails the house style. Empty means it passes. */
export function lint(text: string, kind: Kind): string[] {
  const t = String(text ?? "").trim(); const out: string[] = [];
  if (!t) return ["empty"];
  if (DASH.test(t)) out.push("uses a dash (em, en or spaced hyphen); use a full stop, comma or colon");
  if (/!/.test(t) && kind !== "pitch_body") out.push("exclamation mark");
  const low = ` ${t.toLowerCase()} `;
  const banned = BANNED_PHRASES.filter((p) => new RegExp(`(^|[^a-z])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(low));
  if (banned.length) out.push(`banned words: ${banned.join(", ")}`);
  const simple = simplifyHits(t);
  if (simple.length >= (kind === "pitch_body" ? 3 : 2) || (simple.length && (kind === "headline" || kind === "label"))) out.push(`plain-language: ${simple.slice(0, 4).join("; ")}`);
  const wg = writeGood(t, { passive: false, illusion: false, so: false, thereIs: false, adverb: false, tooWordy: true, cliches: true, eprime: false, weasel: false }) as { reason: string }[];
  if (wg.length) out.push(`wordy or cliche: ${wg.slice(0, 3).map((x) => x.reason).join("; ")}`);
  const n = words(t);
  if (kind === "headline" || kind === "pitch_subject") { if (n > 12) out.push(`headline has ${n} words; keep it to 12 or fewer`); if (/[.;]$/.test(t)) out.push("headline ends with punctuation"); }
  if (kind === "label" && n > 12) out.push(`label has ${n} words; keep it to 12 or fewer`);
  const long = sentences(t).filter((s) => words(s) > 25);
  if (long.length) out.push(`${long.length} sentence(s) over 25 words`);
  if (n >= 15) { const g = rs.fleschKincaidGrade(t); if (g > 8) out.push(`reading grade ${g.toFixed(1)}; aim for 8 or lower (shorter sentences, shorter words)`); }
  return out;
}
function simplifyHits(t: string): string[] {
  const file = new VFile(t);
  try { simplifier.runSync(simplifier.parse(file), file); } catch { return []; }
  return file.messages.map((m) => String(m.reason));
}

/** Fact guard: the rewrite may not add a number, URL, email or placeholder, and may not drop a URL, email or placeholder. */
const SPELLED: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12",
  fifteen: "15", twenty: "20", thirty: "30", forty: "40", fifty: "50", hundred: "100", thousand: "1000", million: "1000000", first: "1", second: "2", third: "3", half: "0.5", dozen: "12" };
const numsOf = (s: string) => {
  const set = new Set((s.match(/\d[\d,.]*/g) ?? []).map((x) => x.replace(/,/g, "").replace(/\.$/, "")));
  for (const w of s.toLowerCase().match(/[a-z]+/g) ?? []) if (SPELLED[w]) set.add(SPELLED[w]);
  return set;
};
const linksOf = (s: string) => new Set((s.match(/https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+|\b[a-z0-9-]+\.(?:com|cy|io|ai|org|net|co|app|dev|eu|uk)\b(?:\/[^\s)]*)?|\[[^\]]+\]/gi) ?? []).map((x) => x.replace(/[.,;:]+$/, "").toLowerCase()));
export function factGuard(before: string, after: string): string[] {
  const issues: string[] = [];
  const nb = numsOf(before); const added = [...numsOf(after)].filter((x) => !nb.has(x) && x !== "1");
  if (added.length) issues.push(`adds numbers not in the original: ${added.join(", ")}`);
  const lb = linksOf(before); const la = linksOf(after);
  const newLinks = [...la].filter((x) => !lb.has(x)); const lost = [...lb].filter((x) => !la.has(x));
  if (newLinks.length) issues.push(`adds links, emails or placeholders not in the original: ${newLinks.join(", ")}`);
  if (lost.length) issues.push(`drops links, emails or placeholders from the original: ${lost.join(", ")}`);
  return issues;
}
/** Last resort for any copy (including copy the desk did not rewrite): no dashes ever reach the customer. */
export const undash = (s: string) => String(s ?? "").replace(/\s*[\u2014\u2015]\s*/g, ". ").replace(/(\d)\s*\u2013\s*(\d)/g, "$1 to $2").replace(/\s*[\u2012\u2013]\s*/g, ", ")
  .replace(/\s--?\s/g, ", ").replace(/\.\s+\./g, ".").replace(/\.\s+([a-z])/g, (_m, c) => `. ${c.toUpperCase()}`);

const KIND_NOTE: Record<Kind, string> = {
  headline: "Headline: 6 to 12 words, subject plus strong verb, no end punctuation, sentence case. Honest verdict, no drama, no promise.",
  summary: "Lead: two short sentences. First says where they stand, second names the biggest lever. Under 40 words total.",
  label: "Short label for a gap (under 12 words), plain words, no end punctuation needed.",
  body: "One to three short sentences. Most important fact first.",
  action: "Imperative instruction starting with a verb. One sentence.",
  how_to: "How to get in: imperative, concrete steps, keep every URL, email, price, deadline and eligibility rule.",
  question: "A question to the customer. Friendly, specific, answerable in under a minute. Keep it a question. Keep examples that help them answer.",
  pitch_subject: "Email subject line, under 10 words, specific.",
  pitch_body: "Pitch email in the client's own voice. Keep greeting, sign-off, line breaks and every [bracketed placeholder] exactly. 90 to 150 words.",
};
export const SCHEMA = { type: "object", additionalProperties: false, required: ["items"], properties: { items: { type: "array", items: { type: "object", additionalProperties: false,
  required: ["id", "text"], properties: { id: { type: "string" }, text: { type: "string" } } } } } } as const;

/** Customer-facing copy in a brief, by stable id. */
export function collectPieces(content: any): Piece[] {
  const f = content?.firm ?? {}; const out: Piece[] = [];
  const add = (id: string, kind: Kind, text: unknown, context?: string) => { if (typeof text === "string" && text.trim()) out.push({ id, kind, text, context }); };
  add("headline", "headline", f.headline); add("summary", "summary", f.summary);
  (f.stories ?? []).forEach((s: any, i: number) => { add(`story.${i}.title`, "headline", s.title); add(`story.${i}.angle`, "body", s.angle, `story: ${s.title}`); add(`story.${i}.why_now`, "body", s.why_now, `why now for: ${s.title}`); });
  (f.holding_back ?? []).forEach((h: any, i: number) => { add(`hold.${i}.issue`, "label", h.issue); add(`hold.${i}.why`, "body", h.why, `gap: ${h.issue}`); add(`hold.${i}.fix`, "action", h.fix, `fix for: ${h.issue}`); });
  if (f.first_move) { add("first.action", "action", f.first_move.action, `takes ${f.first_move.minutes} minutes`); add("first.why", "body", f.first_move.why, `why: ${f.first_move.action}`); }
  (f.questions ?? []).forEach((q: any, i: number) => { if (q.state && q.state !== "open") return; add(`q.${i}.question`, "question", q.question); add(`q.${i}.why`, "body", q.why, `why we ask: ${q.question}`); });
  (f.places?.team ?? []).forEach((p: any, i: number) => { add(`place.${i}.why`, "body", p.why, `place: ${p.name} (${p.category})`); add(`place.${i}.how_to`, "how_to", p.how_to, `place: ${p.name} ${p.url ?? ""}`); add(`place.${i}.critic`, "body", p.critic, `editor note on ${p.name}`); });
  if (content?.pitch?.subject) add("pitch.subject", "pitch_subject", content.pitch.subject);
  if (content?.pitch?.body) add("pitch.body", "pitch_body", content.pitch.body);
  return out;
}
function applyPieces(content: any, final: Map<string, string>) {
  const f = content.firm ?? {}; const g = (id: string, cur: any) => (final.has(id) ? final.get(id) : cur);
  f.headline = g("headline", f.headline); f.summary = g("summary", f.summary);
  (f.stories ?? []).forEach((s: any, i: number) => { s.title = g(`story.${i}.title`, s.title); s.angle = g(`story.${i}.angle`, s.angle); s.why_now = g(`story.${i}.why_now`, s.why_now); });
  (f.holding_back ?? []).forEach((h: any, i: number) => { h.issue = g(`hold.${i}.issue`, h.issue); h.why = g(`hold.${i}.why`, h.why); h.fix = g(`hold.${i}.fix`, h.fix); });
  if (f.first_move) { f.first_move.action = g("first.action", f.first_move.action); f.first_move.why = g("first.why", f.first_move.why); }
  (f.questions ?? []).forEach((q: any, i: number) => { q.question = g(`q.${i}.question`, q.question); q.why = g(`q.${i}.why`, q.why); });
  (f.places?.team ?? []).forEach((p: any, i: number) => { p.why = g(`place.${i}.why`, p.why); p.how_to = g(`place.${i}.how_to`, p.how_to); p.critic = g(`place.${i}.critic`, p.critic); });
  // Bank places are Exa-written how-tos: not rewritten (hundreds), but never shown with dashes.
  for (const b of f.places?.bank ?? []) if (b.how_to) b.how_to = undash(b.how_to);
  if (content.pitch) { content.pitch.subject = g("pitch.subject", content.pitch.subject); content.pitch.body = g("pitch.body", content.pitch.body); }
  // Legacy mirrors read by the pitch writer and /v3.
  const st = content.strategy;
  if (st) {
    st.directions = (f.stories ?? []).map((s: any, i: number) => ({ ...(st.directions?.[i] ?? {}), headline: s.title, why: s.angle, evidence_ids: s.evidence_ids, question: s.why_now }));
    if (f.first_move && st.next_move) st.next_move = { action: f.first_move.action, why: f.first_move.why };
    const byUrl = new Map((f.places?.team ?? []).map((p: any) => [p.url, p]));
    st.destinations = (st.destinations ?? []).map((d: any) => { const p: any = byUrl.get(d.url); return p ? { ...d, fit_reason: p.why, access: p.how_to ?? d.access, missing_proof: p.critic ?? d.missing_proof } : d; });
  }
  if (content.sections?.routes) { const byUrl = new Map((f.places?.team ?? []).map((p: any) => [p.url, p])); content.sections.routes = content.sections.routes.map((r: any) => { const p: any = byUrl.get(r.url); return p?.critic ? { ...r, note: p.critic } : r; }); }
}

async function rewriteBatch(llm: Llm, batch: Piece[], issues: Map<string, string[]>, prev: Map<string, string>, subject: string, today = "") {
  const items = batch.map((p) => ({ id: p.id, kind: p.kind, rule: KIND_NOTE[p.kind], original: p.text, ...(p.context ? { context: p.context } : {}),
    ...(issues.get(p.id)?.length ? { your_last_draft: prev.get(p.id), fix_these: issues.get(p.id) } : {}) }));
  const ask = (alias: "balanced" | "fast") => llm.json<{ items: { id: string; text: string }[] }>({ alias, schemaName: "copy_desk", maxTokens: 6000, timeoutMs: 120_000, schema: SCHEMA as unknown as Record<string, unknown>, messages: [
    { role: "system", content: `${MISSION}

You are the Copy Chief at the firm, trained in newsrooms. You rewrite customer-facing copy so it reads like the best newsrooms write: simple, clear, specific and engaging. You change the words, never the facts. Return every id you were given, once, with the rewritten text only.\n\n${COPY_STYLE}` },
    { role: "user", content: `${today ? `${today} Keep every date exactly as the original gives it; never move a past date into the future or the other way round.\n` : ""}SUBJECT OF THE BRIEF: ${subject}\nRewrite each item. Where fix_these is present, your last draft failed the house checks: fix exactly those problems while keeping the facts of the original.\n\n${JSON.stringify(items)}` }] });
  let r; try { r = await ask("balanced"); } catch (e) { console.error("copy_balanced_failed", String(e).slice(0, 200)); r = await ask("fast"); }
  return new Map((r.data.items ?? []).filter((x) => batch.some((p) => p.id === x.id)).map((x) => [x.id, String(x.text ?? "").trim()]));
}

/** Runs the Copy Desk over one saved brief, in place. Logged as its own agent task with steps and board messages. */
export async function runCopyDesk(db: Db, llm: Llm, scanId: string, briefId: string, opts: { maxPasses?: number } = {}) {
  assertOwns(ROLES.copy_chief, "briefs");
  const [b] = await db.select<{ id: string; content: any; version: number }>("briefs", `id=eq.${briefId}&select=id,content,version`);
  if (!b?.content?.firm) return { skipped: "not_a_firm_brief" };
  const content = structuredClone(b.content);
  const pieces = collectPieces(content);
  const [scanRow] = await db.select<{ country: string | null; timezone: string | null }>("scans", `id=eq.${scanId}&select=country,timezone`);
  const clk = clock(new Date(), scanRow?.country, scanRow?.timezone);
  // Questions and their reasons are checked against today: a rewrite that breaks a date is never kept.
  const dateIssues = (p: Piece, text: string) => (p.id.startsWith("q.") ? [...dateProblems(text, clk).map((x) => `adds a date problem: ${x}`), ...(/^q\.\d+\.question$/.test(p.id) ? questionProblems(text) : [])] : []);
  const [t] = await db.insert<{ id: string }>("agent_tasks", { scan_id: scanId, agent: "copy_desk", role: "copy_chief", goal: `Copy-edit brief v${b.version}: ${pieces.length} pieces of customer copy into newsroom style.`,
    context: { brief_id: briefId }, round: 10, created_by: "system", max_turns: opts.maxPasses ?? 3 });
  const task: TaskRow = { id: t.id, scan_id: scanId, agent: "copy_desk", role: "copy_chief", goal: "copy edit", context: {}, round: 10, max_turns: opts.maxPasses ?? 3, created_by: "system" };
  const deskJob = await openTask(task, { db, exa: null, llm, daytona: null, today: new Date().toISOString().slice(0, 10) }, "copy_desk");
  const before = new Map(pieces.map((p) => [p.id, p.text]));
  const beforeIssues = new Map(pieces.map((p) => [p.id, lint(p.text, p.kind)]));
  const best = new Map<string, { text: string; issues: string[] }>();
  const last = new Map<string, string>(); const issues = new Map<string, string[]>();
  let todo = pieces; let pass = 0; const maxPasses = opts.maxPasses ?? 3; let llmErrors = 0;
  if (llm.configured) while (todo.length && pass < maxPasses) {
    pass++;
    const batches: Piece[][] = []; for (let i = 0; i < todo.length; i += 18) batches.push(todo.slice(i, i + 18));
    const results = await Promise.all(batches.map((bt) => rewriteBatch(llm, bt, issues, last, content.subject ?? "", todayLine(clk)).catch((e) => { llmErrors++; console.error("copy_batch_failed", String(e).slice(0, 200)); return new Map<string, string>(); })));
    const next: Piece[] = []; let passed = 0;
    for (const p of todo) {
      const draft = results.find((m) => m.has(p.id))?.get(p.id);
      if (!draft) { next.push(p); continue; }
      const probs = [...factGuard(p.text, draft), ...dateIssues(p, draft), ...lint(draft, p.kind)];
      last.set(p.id, draft); issues.set(p.id, probs);
      const facts = probs.some((x) => x.startsWith("adds ") || x.startsWith("drops "));
      const cur = best.get(p.id);
      if (!facts && (!cur || probs.length <= cur.issues.length)) best.set(p.id, { text: draft, issues: probs });
      if (probs.length) next.push(p); else passed++;
    }
    await logStep(db, task, pass, "rewrite", { pass, pieces: todo.length, batches: batches.length },
      `pass ${pass}: ${passed}/${todo.length} passed the checks; ${next.length} sent back. ${next.slice(0, 6).map((p) => `${p.id}: ${(issues.get(p.id) ?? ["no draft"]).join(" | ")}`).join(" || ")}`);
    if (next.length && pass < maxPasses) await post(db, scanId, task.id, "copy_desk", "note", `Pass ${pass}: ${passed} of ${todo.length} lines pass the house style. Sending ${next.length} back for another pass (dashes, reading grade, plain words).`);
    todo = next;
  }
  // Final copy: the best fact-safe rewrite, else the original; dashes never reach the customer either way.
  const final = new Map<string, string>(); let rewritten = 0; let stillFlagged = 0;
  for (const p of pieces) {
    const bst = best.get(p.id); let text = bst ? bst.text : p.text; if (bst) rewritten++;
    text = undash(text); if (p.kind === "headline" || p.kind === "pitch_subject") text = text.replace(/[.;]+$/, "");
    if (lint(text, p.kind).length) stillFlagged++;
    final.set(p.id, text);
  }
  applyPieces(content, final);
  content.copy_desk = { method: "copy-style.ts guide; checks: retext-simplify, text-readability (Flesch-Kincaid <= 8), write-good, dash and banned-phrase rules, fact guard",
    passes: pass, pieces: pieces.length, rewritten, still_flagged: stillFlagged, llm_errors: llmErrors, at: new Date().toISOString(),
    originals: Object.fromEntries(before), flags_before: Object.fromEntries([...beforeIssues].filter(([, v]) => v.length).map(([k, v]) => [k, v])) };
  await db.update("briefs", `id=eq.${briefId}`, { content });
  // Questions live in their own table too: keep the open ones in step with the brief.
  for (const [i, q] of (content.firm.questions ?? []).entries()) {
    if (!q.id || (q.state && q.state !== "open") || !final.has(`q.${i}.question`)) continue;
    await db.update("customer_questions", `id=eq.${q.id}&state=eq.open`, { question: q.question, why: q.why });
  }
  const failedBefore = [...beforeIssues.values()].filter((v) => v.length).length;
  const summary = `Copy-edited ${pieces.length} lines in ${pass} pass${pass === 1 ? "" : "es"}: ${rewritten} rewritten, ${failedBefore} failed the house style before, ${stillFlagged} still flagged after. No facts added; dashes removed everywhere.`;
  await post(db, scanId, task.id, "copy_desk", "finding", summary);
  await closeTask(task, db, deskJob, summary, pass, pieces.length);
  return { briefId, pieces: pieces.length, passes: pass, rewritten, failedBefore, stillFlagged, llmErrors };
}
