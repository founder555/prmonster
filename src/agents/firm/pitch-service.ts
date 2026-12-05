import type { Env } from "../../env";
import type { Db } from "../../lib/db";
import { sha256Hex } from "../../lib/crypto";
import { cannotFill } from "../../lib/place-fit";
export { cannotFill };
import { clock, todayLine } from "../../lib/datecheck";
import { CHANNEL, checkEdit, openingOf, placeFromBrief, sourcePack, type OtherDraft, type Place, type Rendered, type Source, type VoiceLine } from "./pitch-desk";
import { runPitchWriter, type WriterResult } from "./pitch-writer";
import { closeItemCard, requestItemApproval, type Send } from "../../lib/approvals";
import { routeKindOf } from "../../lib/routes";
import { itemOfRow } from "../../lib/item-types";

/**
 * Pitch Desk records. A draft is one outreach row: created in state draft, filled by the pitch-draft Inngest function and
 * moved to awaiting_approval; approve sets approved_at/approved_by/approved_hash (= the body_hash the customer saw) and
 * state approved. Nothing in this file (or anywhere in the Pitch Desk) sends: there is no queue step and no mail call.
 */
type Any = Record<string, any>;
export const PITCH_EVENT = "prmonster/pitch.requested";
const COLS = "id,subject_id,scan_id,brief_id,channel,destination,subject_line,body,body_hash,approved_at,approved_by,approved_hash,state,place,place_type,draft,claims,guard,edited_at,rejected_at,reject_reason,last_error,created_at,updated_at";
export const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** The brief, its scan and subject, when the user owns the scan; null otherwise (callers answer 404, never 403, to not leak ids). */
export async function ownedBrief(db: Db, userId: string, briefId: string) {
  if (!isUuid(briefId)) return null;
  const [b] = await db.select<Any>("briefs", `id=eq.${briefId}&select=id,scan_id,version,content`);
  if (!b) return null;
  const [s] = await db.select<Any>("scans", `id=eq.${b.scan_id}&owner_user_id=eq.${userId}&select=id,subject_id,owner_user_id`);
  return s ? { brief: b, scan: s } : null;
}
export async function ownedPitch(db: Db, userId: string, id: string) {
  if (!isUuid(id)) return null;
  const [o] = await db.select<Any>("outreach", `id=eq.${id}&origin=eq.pitch_desk&select=${COLS}`);
  if (!o?.scan_id) return null;
  const [s] = await db.select<Any>("scans", `id=eq.${o.scan_id}&owner_user_id=eq.${userId}&select=id`);
  return s ? o : null;
}

/** POST /api/pitches: a draft row for a place the brief names. The writer runs in the background (Inngest). */
export async function createPitch(db: Db, userId: string, body: Any) {
  const owned = await ownedBrief(db, userId, String(body?.brief_id ?? ""));
  if (!owned) return { status: 404 as const, error: "brief_not_found" };
  const pick = body?.place ?? {};
  const place = placeFromBrief(owned.brief.content, { index: typeof pick.index === "number" ? pick.index : undefined, url: typeof pick.url === "string" ? pick.url.slice(0, 500) : undefined });
  if (!place) return { status: 422 as const, error: "place_not_in_brief" };
  if (!owned.scan.subject_id) return { status: 409 as const, error: "no_subject" };
  const destination = place.url ?? place.name;
  const row = {
    subject_id: owned.scan.subject_id, scan_id: owned.scan.id, brief_id: owned.brief.id, origin: "pitch_desk",
    channel: CHANNEL[place.type], destination, recipient_hash: await sha256Hex(`place:${destination.toLowerCase()}`),
    body: "", state: "draft", place, place_type: place.type, operation_key: `pitch:${crypto.randomUUID()}`,
  };
  const [o] = await db.insert<Any>("outreach", row);
  return { status: 202 as const, id: o.id as string, state: "draft", place };
}

/** Everything the writer needs for one draft row: the brief's evidence, the subject's approved voice lines, who we write as. */
export async function loadWriterInput(db: Db, o: Any) {
  const [b] = await db.select<Any>("briefs", `id=eq.${o.brief_id}&select=id,content`);
  if (!b) throw new Error("brief_gone");
  const voice = await db.select<VoiceLine>("voice_lines", `subject_id=eq.${o.subject_id}&approved_at=not.is.null&retired_at=is.null&select=id,text,source_url,approved_at,retired_at&order=created_at.asc&limit=12`);
  const [sc] = await db.select<Any>("scans", `id=eq.${o.scan_id}&select=country,timezone`);
  const input = writerInputFrom(b.content, voice, o.place as Place, o.scan_id, todayLine(clock(new Date(), sc?.country ?? null, sc?.timezone ?? null)));
  return { ...input, others: await otherDrafts(db, o) };
}
/** The customer's other Pitch Desk drafts (newest first, live ones only), so a new draft opens differently. Best effort. */
export async function otherDrafts(db: Db, o: Any): Promise<OtherDraft[]> {
  try {
    const rows = await db.select<Any>("outreach", `subject_id=eq.${o.subject_id}&origin=eq.pitch_desk&select=id,place,place_type,subject_line,draft,guard,state&order=created_at.desc&limit=12`);
    return rows.filter((r) => r.id !== o.id && ["awaiting_approval", "approved", "queued", "sent"].includes(r.state) && Array.isArray(r.draft?.parts))
      .map((r) => ({ place: String(r.place?.name ?? r.place_type), type: r.place_type, subject_line: r.subject_line ?? null, opening: openingOf({ parts: r.draft.parts }),
        angle: r.guard?.plan?.angle ?? null, lead: r.guard?.plan?.lead ?? null })).slice(0, 8);
  } catch { return []; }
}
export function writerInputFrom(content: Any, voice: VoiceLine[], place: Place, scanId: string | null, today: string) {
  // A rapid reaction answers one news story: the story itself is a source the writer may cite (its own words, its link).
  const pack: Source[] = [...sourcePack(content, voice), ...newsSources(place)];
  const name = String(typeof content?.subject === "string" ? content.subject : content?.subject?.name ?? "the customer");
  const company = content?.strategy?.customer_type === "company_founder" || content?.firm?.profile?.entity_kind === "company";
  return { place, subject: { name, lead: leadFrom(content), voice: company ? "we" as const : "I" as const }, pack, scanId, today };
}
/** The news story a rapid reaction answers (place.story, written by lib/rapid-reaction.ts), as a citable source. */
export function newsSources(place: Place & { story?: Any }): Source[] {
  const st = place?.story; if (!st?.url) return [];
  const text = String(st.highlight || st.title || "").replace(/\s+/g, " ").trim(); if (!text) return [];
  return [{ ref: "N1", id: `news:${String(st.url).slice(0, 200)}`, kind: "evidence", text, quote: text.slice(0, 600), url: String(st.url), label: String(st.outlet || st.title || "News story").slice(0, 80) }];
}
/** The person behind the subject, as a source names them ("Samuel Adu-Berekorang leads Aloya CY ..."). */
export function leadFrom(content: Any): string | null {
  const s = content?.sections ?? {};
  const NAME = "([A-Z][\\w\\u00c0-\\u024f'-]+(?: [A-Z][\\w\\u00c0-\\u024f'-]+){1,3})";
  const pats = [new RegExp(`\\b${NAME} (?:leads|founded|runs|operates|is the founder)`), new RegExp(`\\bfounded (?:in \\d{4} )?(?:in [A-Z][\\w ,]+ )?by ${NAME}`), new RegExp(`\\b${NAME},? (?:the )?[Cc]o-?founder`)];
  const items = [...(s.work ?? []), ...(s.identity ?? []), ...(s.presence ?? []), ...(s.coverage ?? [])].filter((it: Any) => it?.entity_match !== "namesake" && it?.verification !== "contradicted");
  // First pattern across every item before the next one: "X leads Y" beats a "co-founder" mention in coverage.
  for (const re of pats) for (const it of items) {
    for (const m of `${it.passage ?? ""} ${it.claim ?? ""}`.matchAll(new RegExp(re.source, "g"))) if (!/^(I|I'm|The|This|Our|Today|Hello|Meet)\b/.test(m[1])) return m[1];
  }
  return null;
}

export async function draftCard(db: Db, o: Any, send?: Send | null) {
  return requestItemApproval(db, send, { subjectId: o.subject_id, kind: "outreach", refId: o.id, payloadHash: o.body_hash, matchId: o.match_id ?? null,
    routeKind: routeKindOf(o.place?.channel_type), title: o.place?.name ?? null, type: o.place_type, item: itemOfRow(o), desk: o.place?.desk === "rapid_reaction" ? "rapid_reaction" : "pitch",
    // A rapid reaction has a news deadline: its card expires then (the approval expiry timer reads expires_at).
    expiresAt: typeof o.place?.deadline === "string" ? o.place.deadline : null });
}
/** Saves a writer result on the row: awaiting_approval with the draft, or failed with the reason. */
export async function saveDraft(db: Db, id: string, r: WriterResult, send?: Send | null) {
  if (!r.ok || !r.rendered) {
    await db.update("outreach", `id=eq.${id}&state=eq.draft`, { state: "failed", last_error: r.reason ?? "failed", guard: { ...r.guard, turns: r.turns, llm_calls: r.llm_calls } });
    return { state: "failed", reason: r.reason };
  }
  const x = r.rendered;
  // No placeholder drafts (2026-12-05, the Kate scan: a Class Central "course" made of [questions]): a draft that its sources
  // cannot fill is not a draft. It is never shown for approval; its match is skipped with the reason, the place stays in the bank.
  const gap = cannotFill(x);
  if (gap) {
    const [f] = await db.update<Any>("outreach", `id=eq.${id}&state=eq.draft`, { state: "failed", last_error: `cannot_fill: ${gap}`, guard: { ...r.guard, turns: r.turns, llm_calls: r.llm_calls } });
    if (f?.match_id) await db.update("matches", `id=eq.${f.match_id}&state=eq.drafting`, { state: "skipped", blocked_reason: "cannot_fill", reason: `Left out: we could not fill its form from your real facts (${gap}).` }).catch(() => []);
    return { state: "failed", reason: "cannot_fill" };
  }
  // The plan's angle and lead go on the row so the customer's next draft takes a different one (otherDrafts).
  const lead = r.plan?.lead_fact ? r.facts?.find((f) => f.id === r.plan!.lead_fact)?.text ?? null : null;
  const plan = r.plan ? { angle: r.plan.angle, readers: r.plan.readers, lead } : null;
  const [u] = await db.update<Any>("outreach", `id=eq.${id}&state=eq.draft`, {
    state: "awaiting_approval", subject_line: x.subject_line, body: x.body, draft: { parts: x.parts, placeholders: x.placeholders }, claims: x.claims,
    guard: { ...r.guard, plan, turns: r.turns, llm_calls: r.llm_calls, tokens: r.tokens }, last_error: null,
  });
  if (u && r.guard.questions?.length) await askGapQuestions(db, u, r.guard.questions);
  // Phase 2: every finished draft gets its card in the one approval queue (and its match moves to awaiting_approval).
  if (u?.state === "awaiting_approval") await draftCard(db, u, send);
  return { state: u?.state ?? "awaiting_approval" };
}

/**
 * Gaps the draft could not fill (its [placeholders]) become questions in the customer's queue (customer_questions, asked by
 * the Interviewer), so the answer can fill the draft before approval. Best effort: never more than 4 open questions per
 * scan, never the same question twice.
 */
export async function askGapQuestions(db: Db, o: Any, gaps: { part: string; need: string; question: string }[]) {
  try {
    if (!o?.scan_id) return 0;
    const open = await db.select<Any>("customer_questions", `scan_id=eq.${o.scan_id}&state=eq.open&select=id,question`);
    let room = Math.max(0, 4 - open.length); let n = 0;
    const [b] = o.brief_id ? await db.select<Any>("briefs", `id=eq.${o.brief_id}&select=version`) : [];
    for (const g of gaps) {
      if (room <= 0) break;
      const q = String(g.question ?? "").trim().slice(0, 300); if (!q || open.some((x) => String(x.question).toLowerCase() === q.toLowerCase())) continue;
      await db.insert("customer_questions", { scan_id: o.scan_id, brief_version: b?.version ?? 1, asked_by: "interviewer", question: q, kind: "text",
        why: `Your draft for ${String(o.place?.name ?? "this place")} has a gap here (${String(g.need ?? "").slice(0, 120)}). Your answer fills it before you approve.` });
      open.push({ id: "", question: q }); room--; n++;
    }
    return n;
  } catch { return 0; }
}

export async function draftPitch(db: Db, env: Env, step: any, id: string, send?: Send | null) {
  const [o] = await step.run("load-pitch", () => db.select<Any>("outreach", `id=eq.${id}&origin=eq.pitch_desk&select=${COLS}`));
  if (!o) return { skipped: "not_found" };
  if (o.state !== "draft") return { skipped: `state_${o.state}` };
  const input = await step.run("load-sources", () => loadWriterInput(db, o));
  if (!input.pack.length) return step.run("save-failed", () => saveDraft(db, id, { ok: false, reason: "no_sources", turns: 0, llm_calls: 0, tokens: { p: 0, c: 0 }, guard: { passed: false, dropped: [], warnings: [] } }));
  const r = await runPitchWriter(input, db, env, step);
  return step.run("save-draft", () => saveDraft(db, id, r, send));
}

/** What the review page shows: the draft, each claim with its sources, the hash the approval must match. */
export function pitchView(o: Any) {
  return { id: o.id, status: o.state, place: o.place, place_type: o.place_type, subject_line: o.subject_line, body: o.body, body_hash: o.body_hash,
    parts: o.draft?.parts?.map((p: Any) => ({ key: p.key, label: p.label, text: p.text })) ?? [], placeholders: o.draft?.placeholders ?? [], claims: o.claims ?? [],
    guard: { passed: !!o.guard?.passed, dropped: o.guard?.dropped ?? [], warnings: o.guard?.warnings ?? [], customer_claims: o.guard?.customer_claims ?? [] },
    approved_at: o.approved_at, edited_at: o.edited_at, rejected_at: o.rejected_at, last_error: o.last_error, sends: false,
    note: "Nothing is sent. Approving records your OK on this exact text." };
}

export async function approvePitch(db: Db, userId: string, o: Any, body: Any) {
  if (o.state === "approved") return { status: 200 as const, view: pitchView(o) };
  if (o.state !== "awaiting_approval") return { status: 409 as const, error: `not_awaiting_approval:${o.state}` };
  if (String(body?.body_hash ?? "") !== o.body_hash) return { status: 409 as const, error: "stale_version" };
  if (o.draft?.placeholders?.length && !body?.accept_placeholders) return { status: 422 as const, error: "placeholders_open", placeholders: o.draft.placeholders };
  const now = new Date().toISOString();
  const [u] = await db.update<Any>("outreach", `id=eq.${o.id}&state=eq.awaiting_approval&body_hash=eq.${o.body_hash}`, { state: "approved", approved_at: now, approved_by: userId, approved_hash: o.body_hash });
  if (!u) return { status: 409 as const, error: "changed_meanwhile" };
  await closeItemCard(db, "outreach", o.id, "approved", userId, o.body_hash);
  return { status: 200 as const, view: pitchView(u) };
}

export async function editPitch(db: Db, o: Any, body: Any, send?: Send | null) {
  if (!["awaiting_approval", "approved"].includes(o.state)) return { status: 409 as const, error: `not_editable:${o.state}` };
  const edits: { key: string; text: string }[] = Array.isArray(body?.parts) ? body.parts.slice(0, 12).map((p: Any) => ({ key: String(p?.key ?? ""), text: String(p?.text ?? "") })) : [];
  if (!edits.length) return { status: 422 as const, error: "no_edits" };
  const [b] = await db.select<Any>("briefs", `id=eq.${o.brief_id}&select=content`);
  const voice = await db.select<VoiceLine>("voice_lines", `subject_id=eq.${o.subject_id}&approved_at=not.is.null&retired_at=is.null&select=id,text,source_url,approved_at,retired_at`);
  const before: Rendered = { subject_line: o.subject_line, body: o.body, parts: o.draft?.parts ?? [], claims: o.claims ?? [], placeholders: o.draft?.placeholders ?? [] };
  const r = checkEdit(before, edits, sourcePack(b?.content ?? {}, voice));
  if (r.problems.length) return { status: 422 as const, error: "edit_refused", problems: r.problems };
  const edited = new Set(edits.map((e) => e.key));
  const x = r.rendered;
  // A changed body changes body_hash; the outreach trigger then clears any approval and puts the row back to awaiting_approval.
  const [u] = await db.update<Any>("outreach", `id=eq.${o.id}`, {
    subject_line: x.subject_line, body: x.body, edited_at: new Date().toISOString(), state: "awaiting_approval",
    draft: { parts: x.parts, placeholders: x.placeholders.filter((p) => x.parts.some((q) => !edited.has(q.key) && q.text.includes(p))) },
    claims: (o.claims ?? []).filter((c: Any) => !edited.has(c.part)),
    guard: { ...(o.guard ?? {}), customer_claims: [...(o.guard?.customer_claims ?? []).filter((c: Any) => !edited.has(c.part)), ...r.own] },
    approved_at: null, approved_by: null, approved_hash: null,
  });
  // The edit changed body_hash: the old card went stale (outreach_stale_approvals); the new words get a new card.
  if (u?.state === "awaiting_approval" && u.body_hash !== o.body_hash) await draftCard(db, u, send);
  return { status: 200 as const, view: pitchView(u ?? o) };
}

export async function rejectPitch(db: Db, o: Any, body: Any) {
  if (["sent", "queued", "cancelled"].includes(o.state)) return { status: 409 as const, error: `not_rejectable:${o.state}` };
  await closeItemCard(db, "outreach", o.id, "rejected", null);
  if (o.match_id) await db.update("matches", `id=eq.${o.match_id}`, { state: "skipped" }).catch(() => []);
  const [u] = await db.update<Any>("outreach", `id=eq.${o.id}`, { state: "cancelled", rejected_at: new Date().toISOString(), reject_reason: String(body?.reason ?? "").slice(0, 500) || null, approved_at: null, approved_by: null, approved_hash: null });
  return { status: 200 as const, view: pitchView(u ?? o) };
}
