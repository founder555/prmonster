/**
 * Phase 2 autodrafts (docs/plans/34-phase2-plan.md §2; Sam approved S1, S2, S7 defaults 2026-12-01 14:30).
 *   runMatchPlan   builds a subject's matches from its live brief: the places the brief's team named (opportunities, in the
 *                  brief's plan order) plus verified Place Bank rows the brief matched (destinations). With EXA_DECISIONS on
 *                  (default) each new team place gets an open check (checkOpen): read live, Exa quotes as evidence, the judge
 *                  decides with a quote; skipped only when that quote is on a LIVE page or the live read found the site dead
 *                  or parked; anything else queues as before (bank rows are skipped: the Place Verifier owns their open_state).
 *   runDispatch    takes the top queued matches up to today's cap and starts one draft per match: verified listings with a
 *                  form go to the Submission Desk (dry run), the rest to the Pitch Desk; journalists only on a plan with
 *                  journalist_pitching (Pro). The desks then write the approval card (pitch-service.saveDraft,
 *                  submission-desk.runPlan). DRAFTING ONLY: nothing here sends or submits; SUBMISSIONS_LIVE is untouched.
 * Dedupe: matches are unique per (subject, place); a match is claimed (proposed/queued -> drafting) before any work; the
 * draft row carries match_id (unique while live, migration 32) and operation_key match:<id>; Inngest events carry id
 * match:<id>; a place that already has a live draft or open submission is skipped.
 * Caps: plan_limits drafts_per_day / drafts_per_month via usage_consume; StaRouter's global day cap (llm_caps.daily) is
 * respected by leaving room for DRAFT_LLM_CALLS per draft; the per-scan cap stays enforced by LlmMeter at call time.
 */
import { subjectActive } from "./workspaces";
import { PLAN_CAPS, PRO_REWRITE_KEY } from "./plan-caps";
import { routeKindOf, routeRank, type Difficulty, type RouteKind } from "./routes";
import { CHANNEL, placeFromBrief } from "../agents/firm/pitch-desk";
import { sha256Hex } from "./crypto";
import { undash, type Exa } from "./exa";
import { BudgetDenied } from "./budget";
import type { Llm } from "./llm";
import { gatherEvidence, judgeBatch, openFrom, type JudgeSubject, type Judged, type PlaceEvidence } from "../agents/firm/evidence";
import type { fetchPage, Renderer } from "../agents/firm/verify";
import { placeFit, type FitProfile } from "./place-fit";
import { GROWTH_CAPS, WD_KINDS, checkAndBank, exaCandidates, splitKnown, topupQuery, wikidataCandidates, type Candidate, type GrowthDb, type PageFetch, type WdKind } from "./bank-growth";
export interface DecideSubject { name: string; url?: string | null; one_line?: string | null }

type Any = Record<string, any>;
export interface AutoDb {
  select<T = any>(t: string, q: string): Promise<T[]>;
  insert<T = any>(t: string, rows: unknown): Promise<T[]>;
  update<T = any>(t: string, q: string, p: unknown): Promise<T[]>;
  rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T>;
}
export type Send = (e: { name: string; data: Record<string, unknown>; id?: string }) => Promise<unknown>;

export const PITCH_EVENT = "prmonster/pitch.requested";
export const SUBMISSION_PLAN_EVENT = "prmonster/submissions.plan";
/** Same set the Submission Desk route accepts (routes/submissions.ts SHOWABLE). */
export const FORM_CATEGORIES = new Set(["listing_directory", "launch_showcase", "review_platform", "marketplace", "community", "award", "gallery_exhibition"]);
/** Measured on the v5 drafts: about 4 StaRouter calls per pitch draft; 5 leaves room for the angle plan. */
export const DRAFT_LLM_CALLS = 5;
export const MAX_MATCHES_PER_PLAN = 60;
export const MAX_BANK_PER_PLAN = 40;

/** AUTODRAFT_SUBJECTS: empty/unset = nobody (default), "*" = every paying subject, else a comma list of subject ids. */
export function allowlisted(env: { AUTODRAFT_SUBJECTS?: string }, subjectId: string): boolean {
  const v = String(env.AUTODRAFT_SUBJECTS ?? "").trim();
  if (!v) return false; if (v === "*") return true;
  return v.split(",").map((s) => s.trim().toLowerCase()).includes(subjectId.toLowerCase());
}

export const normUrl = (u: unknown) => String(u ?? "").trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/+$/, "");

export interface MatchSeed {
  destination_id: string | null; opportunity_id: string | null; route_kind: RouteKind; difficulty: Difficulty | null;
  rank: number; reason: string | null; created_by: string; url: string | null; category: string | null; name?: string | null;
}
export interface DestRow { id: string; category?: string | null; channel_type?: string | null; verify_status?: string | null; do_not_misroute?: boolean | null;
  pay_to_play?: boolean | null; open_state?: string | null; difficulty?: Difficulty | null; submit_url?: string | null;
  // For the fit gate (place-fit.ts): who the place is for, read from the row itself.
  name?: string | null; official_url?: string | null; domain?: string | null; place_type?: string | null; segments?: string[] | null; audience_topics?: string[] | null; geographies?: string[] | null;
  evidence_passage?: string | null; evidence_url?: string | null }
/** Columns runMatchPlan and runDispatch read for a bank row. */
export const DEST_COLS = "id,category,channel_type,verify_status,do_not_misroute,pay_to_play,open_state,difficulty,submit_url,name,official_url,domain,place_type,segments,audience_topics,geographies,evidence_passage,evidence_url";
/** Fit of a bank row for this subject (place-fit), or null when the row or the profile is missing (= no fit). */
export function bankFitFor(d: DestRow | undefined, profile: FitProfile | null | undefined) { return d && profile ? placeFit(d, profile) : null; }
export const usableDest = (d: DestRow | undefined) => !!d && d.verify_status === "verified" && !d.do_not_misroute && !d.pay_to_play && d.open_state !== "closed";

/**
 * Seeds from the brief. Order: places the brief's plan (strategy.destinations) names, in that order; then the rest of the
 * team's places; then verified Place Bank rows the brief matched. Journalists are seeded too (they wait as 'proposed'
 * until a plan allows them). Pure.
 */
export function seedsFromBrief(content: Any, dests: Map<string, DestRow>): MatchSeed[] {
  const profile: FitProfile | null = content?.firm?.profile ?? null;
  const plan: Any[] = content?.strategy?.destinations ?? []; const team: Any[] = content?.firm?.places?.team ?? []; const bank: Any[] = content?.firm?.places?.bank ?? [];
  const planOrder = new Map<string, number>(); plan.forEach((d, i) => { const u = normUrl(d?.url); if (u && !planOrder.has(u)) planOrder.set(u, i); });
  const out: MatchSeed[] = []; const seen = new Set<string>();
  const teamSorted = team.filter((t) => t?.id).map((t, i) => ({ t, k: planOrder.get(normUrl(t.url)) ?? 1000 + i })).sort((a, b) => a.k - b.k);
  for (const { t } of teamSorted) {
    const key = `o:${t.id}`; if (seen.has(key)) continue; seen.add(key);
    const cat = t.category ?? t.channel_type ?? null;
    out.push({ destination_id: null, opportunity_id: String(t.id), route_kind: routeKindOf(cat), difficulty: null, rank: out.length + 1, reason: t.why ?? t.fit_reason ?? null,
      created_by: "desk:match-plan", url: t.url ?? null, category: cat, name: t.name ?? null });
  }
  let nBank = 0;
  for (const b of bank) {
    if (!b?.id || nBank >= MAX_BANK_PER_PLAN) continue;
    const d = dests.get(String(b.id)); if (!usableDest(d)) continue;
    const key = `d:${b.id}`; if (seen.has(key)) continue; seen.add(key);
    if (out.some((o) => o.url && normUrl(o.url) === normUrl(b.url))) continue; // the team already named this place
    // Fit gate (2026-12-05): a shared row matches only when its region, who it takes and its field fit THIS subject; a brief
    // written before the gate (Kate's) still lists unfit rows, so the gate runs here too. The reason is written for this
    // subject: the row's how_to is another subject's agent's wording and never becomes this subject's reason.
    const fit = bankFitFor(d, profile); if (!fit?.ok) continue;
    const cat = d!.category ?? d!.channel_type ?? b.category ?? null;
    out.push({ destination_id: String(b.id), opportunity_id: null, route_kind: routeKindOf(cat), difficulty: d!.difficulty ?? null, rank: out.length + 1, reason: fit.why,
      created_by: "desk:match-plan", url: b.url ?? null, category: cat, name: b.name ?? null }); nBank++;
  }
  return out.slice(0, MAX_MATCHES_PER_PLAN);
}

/** The subject's live brief: newest version of its active scan (set by anchor_subject or migration 32's backfill). */
export async function liveBrief(db: AutoDb, subjectId: string): Promise<{ scanId: string; brief: Any } | null> {
  const [s] = await db.select<Any>("subjects", `id=eq.${subjectId}&select=id,active_scan_id`);
  if (!s?.active_scan_id) return null;
  const [b] = await db.select<Any>("briefs", `scan_id=eq.${s.active_scan_id}&select=id,scan_id,version,content&order=version.desc&limit=1`);
  return b ? { scanId: s.active_scan_id, brief: b } : null;
}

export interface OpenChecks { asked: number; open: number; closed: number; unsettled: number; dead: number; stopped?: string }
export interface OpenDeps { exa: Exa | null; llm?: Llm | null; renderer?: Renderer | null; fetcher?: typeof fetchPage; profile?: JudgeSubject["profile"] | null; now?: Date }
/**
 * Open check on new team places (not bank rows: the Place Verifier owns their open_state). Exa never decides: each place
 * is read live, Exa adds dated quotes, the judge says open or closed with a quote, and a match is skipped only when that
 * quote is on a LIVE page (or the live read found the domain dead or parked). No judge, an unquoted or indexed-only
 * answer, or any error = queued as before.
 */
export async function checkOpen(deps: OpenDeps, subject: DecideSubject, seeds: MatchSeed[], opPrefix: string) {
  const closed = new Map<MatchSeed, { quote: string | null; url: string | null; why: "closed_on_own_page" | "dead_on_live_read" }>(); const stat: OpenChecks = { asked: 0, open: 0, closed: 0, unsettled: 0, dead: 0 };
  /** Per place: what the policy concluded and from which kind of evidence (for logs and the lab). */
  const detail = new Map<MatchSeed, { state: string; source: string | null; quote: string | null }>();
  const { exa, llm } = deps; if (!exa?.decisions.on || exa.decisions.matchMax <= 0) return { closed, stat, detail };
  const now = deps.now ?? new Date(); const today = now.toISOString().slice(0, 10);
  const todo = seeds.filter((s) => s.opportunity_id && s.url && /^https?:\/\//.test(s.url)).slice(0, exa.decisions.matchMax);
  const evs = new Map<MatchSeed, PlaceEvidence>();
  for (const s of todo) {
    stat.asked++;
    try { evs.set(s, await gatherEvidence({ name: String(s.name ?? s.url), url: String(s.url), category: s.category }, { exa, renderer: deps.renderer, fetcher: deps.fetcher, opKey: `${opPrefix}:open:${s.opportunity_id}`, today: now })); }
    catch (e) { if (e instanceof BudgetDenied) { stat.stopped = e.reason; break; } }
  }
  for (const [s, ev] of evs) if (ev.dead) detail.set(s, { state: ev.dead.hard ? "dead" : "unread", source: "live", quote: ev.dead.why });
  for (const [s, ev] of evs) if (ev.dead?.hard) { stat.dead++; closed.set(s, { quote: ev.dead.why, url: ev.pages[0]?.final_url ?? null, why: "dead_on_live_read" }); }
  const ask = [...evs].filter(([, ev]) => !ev.dead); for (const [, ev] of evs) if (ev.dead && !ev.dead.hard) stat.unsettled++; // an outage is not a verdict
  const js: JudgeSubject = { name: subject.name, url: subject.url, profile: { one_line: subject.one_line ?? "", segments: [], topics: [], regions: [], entity_kind: "unknown", ...(deps.profile ?? {}) } };
  const judged = new Map<MatchSeed, Judged>();
  if (llm?.configured) for (let i = 0; i < ask.length; i += 4) {
    const batch = ask.slice(i, i + 4).map(([s, ev], k) => ({ s, id: String(k), place: { name: String(s.name ?? s.url), url: String(s.url), category: s.category, fit_reason: s.reason }, ev }));
    try { for (const j of await judgeBatch(llm, "balanced", js, batch, today)) { const b = batch.find((x) => x.id === j.id); if (b) judged.set(b.s, j); } }
    catch (e) { if (e instanceof Error && e.message.startsWith("llm_capped")) break; console.error("open_judge_failed", String(e).slice(0, 160)); }
  }
  for (const [s, ev] of ask) {
    const j = judged.get(s); if (!j) { stat.unsettled++; detail.set(s, { state: "no_judge", source: null, quote: null }); continue; }
    const o = openFrom(j, ev, now); detail.set(s, { state: o.state, source: o.source, quote: o.quote });
    if (o.state === "closed" && o.source === "live") { stat.closed++; closed.set(s, { quote: o.quote, url: ev.pages.find((p) => o.quote && p.text.includes(o.quote.slice(0, 40)))?.final_url ?? ev.pages[0]?.final_url ?? null, why: "closed_on_own_page" }); }
    else if ((o.state === "open" || o.state === "rolling") && o.source === "live") stat.open++;
    else stat.unsettled++;
  }
  return { closed, stat, detail };
}

/**
 * The subject's seeds and which are not yet matched (runMatchPlan's pool). extraBankIds: Place Bank rows the daily top-up just
 * found and the Place Verifier passed for this subject; they join the brief's bank list (same fit gate, same judge).
 */
export async function planPool(db: AutoDb, subjectId: string, extraBankIds: string[] = []) {
  const live = await liveBrief(db, subjectId); if (!live) return null;
  const extra = extraBankIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const ids = [...new Set([...(live.brief.content?.firm?.places?.bank ?? []).map((b: Any) => b?.id).filter((x: unknown) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x as string)) as string[], ...extra])];
  const dests = new Map<string, DestRow>();
  for (let i = 0; i < ids.length && i < 400; i += 100) {
    const rows = await db.select<DestRow>("destinations", `id=in.(${ids.slice(i, i + 100).join(",")})&select=${DEST_COLS}`);
    for (const r of rows) dests.set(r.id, r);
  }
  // Top-up finds go first in the bank list: they were found for this subject today (a long brief list would otherwise crowd them out).
  const content = extra.length ? { ...live.brief.content, firm: { ...(live.brief.content?.firm ?? {}), places: { ...(live.brief.content?.firm?.places ?? {}),
    bank: [...extra.filter((id) => dests.has(id)).map((id) => { const d = dests.get(id)!; return { id, url: d.official_url ?? null, name: d.name ?? null, category: d.category ?? null }; }), ...(live.brief.content?.firm?.places?.bank ?? [])] } } } : live.brief.content;
  const seeds = seedsFromBrief(content, dests);
  const have = await db.select<Any>("matches", `subject_id=eq.${subjectId}&select=destination_id,opportunity_id&limit=1000`);
  const haveD = new Set(have.map((h) => h.destination_id).filter(Boolean)); const haveO = new Set(have.map((h) => h.opportunity_id).filter(Boolean));
  const fresh = seeds.filter((s) => !(s.destination_id && haveD.has(s.destination_id)) && !(s.opportunity_id && haveO.has(s.opportunity_id)));
  return { live, dests, seeds, fresh, profile: (live.brief.content?.firm?.profile ?? null) as FitProfile | null };
}

export async function runMatchPlan(db: AutoDb, subjectId: string, opts: Partial<OpenDeps> & { extraBankIds?: string[] } = {}): Promise<{ created: number; existing: number; skipped?: string; open_checks?: OpenChecks }> {
  const pool = await planPool(db, subjectId, opts.extraBankIds ?? []); if (!pool) return { created: 0, existing: 0, skipped: "no_live_brief" };
  const { live, dests, seeds, fresh } = pool;
  const prof = live.brief.content?.firm?.profile ?? null;
  const subject: DecideSubject = { name: String(live.brief.content?.subject ?? ""), url: await subjectUrl(db, live.scanId), one_line: prof?.one_line ?? null };
  const { closed, stat } = await checkOpen({ exa: opts.exa ?? null, llm: opts.llm ?? null, renderer: opts.renderer, fetcher: opts.fetcher, profile: prof, now: opts.now }, subject, fresh, `mp:${subjectId}:${live.brief.id}`);
  // Shared places: the judge rules on fit for THIS subject before any is queued. Not judged (no model, capped, error) = not
  // queued now and judged on a later run; judged unfit = kept as a skipped match with the judge's reason for this subject.
  const bankJudged = await judgeBankFit(opts.llm ?? null, subject, prof, fresh.filter((x) => x.destination_id && !x.opportunity_id), dests, opts.now ?? new Date());
  let created = 0; let deferred = 0;
  for (const s of fresh) {
    if (s.destination_id && !s.opportunity_id) {
      const j = bankJudged.get(s);
      if (!j) { deferred++; continue; }
      if (!j.keep) {
        await db.insert("matches", { subject_id: subjectId, destination_id: s.destination_id, opportunity_id: null, route_kind: s.route_kind, difficulty: s.difficulty,
          rank: s.rank, reason: undash(j.reason).slice(0, 500), state: "skipped", blocked_reason: "not_a_fit", created_by: s.created_by }).then(() => { created++; }, (e: any) => { if (e?.code !== "23505") throw e; });
        continue;
      }
      s.reason = j.reason;
    }
    const shut = closed.get(s);
    if (shut) { // closed on its LIVE page (judge's quote) or dead on the live read: kept as a skipped match (never drafts), with the page's words
      const reason = shut.why === "dead_on_live_read" ? `Its site is down or parked today: ${shut.quote ?? "no page"}.` : shut.quote ? `Closed now. Its own page says: "${shut.quote}"` : "Closed now, per its own page.";
      await db.insert("matches", { subject_id: subjectId, destination_id: s.destination_id, opportunity_id: s.opportunity_id, route_kind: s.route_kind, difficulty: s.difficulty,
        rank: s.rank, reason: undash(reason).slice(0, 500), state: "skipped",
        blocked_reason: shut.why, created_by: s.created_by }).then(() => { created++; }, (e: any) => { if (e?.code !== "23505") throw e; });
      continue;
    }
    try {
      await db.insert("matches", { subject_id: subjectId, destination_id: s.destination_id, opportunity_id: s.opportunity_id, route_kind: s.route_kind, difficulty: s.difficulty,
        rank: s.rank, reason: s.reason ? String(s.reason).slice(0, 500) : null, state: "queued", created_by: s.created_by });
      created++;
    } catch (e: any) {
      // PM007: a journalist match cannot be queued without the plan feature; keep it proposed (it never drafts).
      if (e?.code === "PM007") { await db.insert("matches", { subject_id: subjectId, destination_id: s.destination_id, opportunity_id: s.opportunity_id, route_kind: s.route_kind,
        difficulty: s.difficulty, rank: s.rank, reason: s.reason ? String(s.reason).slice(0, 500) : null, state: "proposed", created_by: s.created_by }).then(() => { created++; }, () => {}); continue; }
      if (e?.code === "23505") continue; // raced with another plan run
      throw e;
    }
  }
  return { created, existing: seeds.length - fresh.length, ...(deferred ? { deferred } : {}), ...(stat.asked ? { open_checks: stat } : {}) };
}

/** Keep a shared place only on a judge fit of 3 or more. */
export const BANK_FIT_MIN = 3;
/**
 * The existing judge (judgeBatch) on shared Place Bank seeds, for THIS subject: who it takes, region, field. Evidence = the
 * row's own page quote from the Place Verifier (never another subject's how_to). Returns a verdict per judged seed; seeds
 * without a verdict are not queued. No model = nothing judged (fail closed).
 */
export async function judgeBankFit(llm: Llm | null, subject: DecideSubject, profile: Any | null, seeds: MatchSeed[], dests: Map<string, DestRow>, now: Date) {
  const out = new Map<MatchSeed, { keep: boolean; reason: string }>();
  if (!llm?.configured || !seeds.length) return out;
  const today = now.toISOString().slice(0, 10);
  const js: JudgeSubject = { name: subject.name, url: subject.url, profile: { one_line: subject.one_line ?? "", segments: [], topics: [], regions: [], entity_kind: "unknown", ...(profile ?? {}) } };
  const items = seeds.slice(0, MAX_BANK_PER_PLAN).map((s, k) => {
    const d = dests.get(String(s.destination_id)); const url = String(d?.official_url ?? s.url ?? "");
    const ev: PlaceEvidence = { place: { name: String(s.name ?? d?.name ?? url), url, category: s.category }, pages: [], dead: null, method: ["bank_row"], exa_calls: 0,
      indexed: d?.evidence_passage ? [{ url: String(d.evidence_url ?? url), title: String(d.name ?? ""), published: null, stale: false, highlights: [String(d.evidence_passage).slice(0, 600)] }] : [] };
    return { s, id: String(k), place: { name: String(s.name ?? d?.name ?? url), url, category: s.category, fit_reason: `Shared Place Bank row, found while working for a different customer. Judge ONLY whether it takes THIS subject (who it is for, region, field); keep=false if it is for another kind of entity or another country. Our pre-check: ${s.reason ?? "none"}` }, ev };
  });
  for (let i = 0; i < items.length; i += 6) {
    const batch = items.slice(i, i + 6);
    try {
      for (const j of await judgeBatch(llm, "balanced", js, batch, today)) {
        const b = batch.find((x) => x.id === j.id); if (!b) continue;
        const keep = j.keep && j.fit_score >= BANK_FIT_MIN; const why = undash(String(j.reason ?? "").replace(/\s+/g, " ").trim()).slice(0, 300);
        out.set(b.s, { keep, reason: keep ? (why || String(b.s.reason ?? "")) : `Left out: ${why || "the judge found it does not fit you"}` });
      }
    } catch (e) { if (e instanceof Error && e.message.startsWith("llm_capped")) break; console.error("bank_fit_judge_failed", String(e).slice(0, 160)); }
  }
  return out;
}

/** The URL the subject was scanned by, when it is one (Decisions prompts name the subject by it). */
async function subjectUrl(db: AutoDb, scanId: string): Promise<string | null> {
  try { const [r] = await db.select<Any>("scans", `id=eq.${scanId}&select=input_raw`); const u = String(r?.input_raw ?? "").trim(); return /^https?:\/\//i.test(u) ? u : null; }
  catch { return null; }
}

export interface QueueMatch { id: string; route_kind: RouteKind; difficulty: Difficulty | null; route_rank?: number | null; rank?: number | null; state: string;
  destination_id: string | null; opportunity_id: string | null; created_at?: string }
export type Route = "submission" | "pitch";
/** A verified listing with a form goes to the Submission Desk; everything else to the Pitch Desk. */
export function routeFor(m: QueueMatch, dest: DestRow | undefined, submissionDeskOn: boolean): Route {
  if (submissionDeskOn && m.route_kind === "listing" && m.destination_id && usableDest(dest) && dest!.submit_url && FORM_CATEGORIES.has(String(dest!.category ?? dest!.channel_type ?? ""))) return "submission";
  return "pitch";
}
/** Today's picks: own scan finds first, then route order (easy listings first, journalists last), skip busy places, journalists only when allowed. Pure. */
/** The subject's own scan finds (team places) before shared bank places; journalists stay last (Sam 2026-12-05). */
export const sourceTier = (m: Pick<QueueMatch, "route_kind" | "opportunity_id">) => m.route_kind === "journalist" ? 2 : m.opportunity_id ? 0 : 1;
export function pickForToday(queue: QueueMatch[], o: { left: number; journalists: boolean; busy: (m: QueueMatch) => boolean }) {
  const sorted = [...queue].sort((a, b) => (sourceTier(a) - sourceTier(b)) || ((a.route_rank ?? routeRank(a.route_kind, a.difficulty)) - (b.route_rank ?? routeRank(b.route_kind, b.difficulty))) ||
    ((a.rank ?? 1e9) - (b.rank ?? 1e9)) || String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")));
  const pick: QueueMatch[] = []; const skipped: { id: string; why: string }[] = [];
  for (const m of sorted) {
    if (pick.length >= Math.max(0, o.left)) break;
    if (!["queued", "proposed"].includes(m.state)) continue;
    if (m.route_kind === "journalist" && !o.journalists) { skipped.push({ id: m.id, why: "journalist_pro_only" }); continue; }
    if (o.busy(m)) { skipped.push({ id: m.id, why: "already_drafted" }); continue; }
    pick.push(m);
  }
  return { pick, skipped };
}

const todayUtc = (now: Date) => now.toISOString().slice(0, 10);
const monthUtc = (now: Date) => `${now.toISOString().slice(0, 7)}-01`;
const num = (v: unknown) => (typeof v === "number" ? v : Number(v));

/** Drafts left today: min(day cap - used today, month cap - used this month, StaRouter day room / DRAFT_LLM_CALLS). */
export async function draftsLeft(db: AutoDb, subjectId: string, plan: string, now = new Date()) {
  const lim = await db.select<Any>("plan_limits", `plan=eq.${plan}&key=in.(drafts_per_day,drafts_per_month)&select=key,value`);
  const cap = (k: string) => { const r = lim.find((x) => x.key === k); return r ? num(r.value) : 0; }; // no cap row = no autodrafts (fail closed)
  const used = await db.select<Any>("usage_counters", `subject_id=eq.${subjectId}&key=in.(drafts_per_day,drafts_per_month)&period_start=in.(${todayUtc(now)},${monthUtc(now)})&select=key,period_start,used`);
  const u = (k: string, p: string) => num(used.find((x) => x.key === k && String(x.period_start).slice(0, 10) === p)?.used ?? 0);
  const [day] = await db.select<Any>("llm_usage_day", `day=eq.${todayUtc(now)}&select=calls`);
  const [llmCap] = await db.select<Any>("llm_caps", "key=eq.daily&select=value");
  const llmRoom = Math.floor(Math.max(0, num(llmCap?.value ?? 3000) - num(day?.calls ?? 0)) / DRAFT_LLM_CALLS);
  const dayLeft = cap("drafts_per_day") - u("drafts_per_day", todayUtc(now)); const monthLeft = cap("drafts_per_month") - u("drafts_per_month", monthUtc(now));
  return { left: Math.max(0, Math.min(dayLeft, monthLeft, llmRoom)), dayLeft, monthLeft, llmRoom };
}

/**
 * The fit gate again on every shared place already waiting for this subject (queued or proposed): a place queued before the
 * gate (2026-12-05, Kate's 18) or before the subject's profile changed is marked skipped not_a_fit with the reason written for
 * THIS subject (placeFit's why), so it never drafts. Team places (opportunities) are the subject's own finds and stay. Runs on
 * recompose (firm-recompose) and over the whole queue at the start of every dispatch.
 */
export async function refitQueued(db: AutoDb, subjectId: string, profile: FitProfile | null | undefined): Promise<{ checked: number; kept: number; skipped: { id: string; name: string | null; why: string }[] }> {
  if (!profile) return { checked: 0, kept: 0, skipped: [] };
  const q = await db.select<{ id: string; destination_id: string }>("matches", `subject_id=eq.${subjectId}&state=in.(queued,proposed)&destination_id=not.is.null&opportunity_id=is.null&select=id,destination_id&limit=1000`);
  const ids = [...new Set(q.map((m) => m.destination_id))]; const dests = new Map<string, DestRow>();
  for (let i = 0; i < ids.length; i += 100) for (const r of await db.select<DestRow>("destinations", `id=in.(${ids.slice(i, i + 100).join(",")})&select=${DEST_COLS}`)) dests.set(r.id, r);
  const skipped: { id: string; name: string | null; why: string }[] = []; let kept = 0;
  for (const m of q) {
    const d = dests.get(m.destination_id); const fit = bankFitFor(d, profile);
    if (fit?.ok) { kept++; continue; }
    const why = undash(fit?.why ?? "Left out: this place is no longer in the Place Bank.").slice(0, 500);
    const done = await db.update<Any>("matches", `id=eq.${m.id}&state=in.(queued,proposed)`, { state: "skipped", blocked_reason: "not_a_fit", reason: why });
    if (done.length) skipped.push({ id: m.id, name: d?.name ?? null, why });
  }
  return { checked: q.length, kept, skipped };
}

/** AUTODRAFT_SUBMISSION_ROUTE: listings go to the Submission Desk only when "true" (and SUBMISSION_DESK_ENABLED). Default off,
 * because /app/review does not show submission plans yet: until it does, listings are drafted by the Pitch Desk
 * (directory_listing drafts), which Review shows. */
export interface DispatchEnv { AUTODRAFT_SUBJECTS?: string; PITCH_DESK_ENABLED?: string; SUBMISSION_DESK_ENABLED?: string; AUTODRAFT_SUBMISSION_ROUTE?: string }
export async function runDispatch(db: AutoDb, send: Send, env: DispatchEnv, subjectId: string, now = new Date()) {
  if (!allowlisted(env, subjectId)) return { skipped: "not_allowlisted" };
  if (env.PITCH_DESK_ENABLED !== "true") return { skipped: "pitch_desk_off" };
  const stopped = await db.select<Any>("kill_switches", `active=is.true&or=(scope.eq.global,and(scope.eq.tenant,key.eq.${subjectId}))&select=key`);
  if (stopped.length) return { skipped: "stopped" };
  const plan = await db.rpc<string | null>("subject_plan", { p_subject: subjectId });
  if (!plan) return { skipped: "no_active_plan" };
  // Workspaces (2026-12-04): a View only workspace (beyond the plan's limit) gets no new drafts.
  if (!(await subjectActive(db, subjectId))) return { skipped: "workspace_view_only" };
  const live = await liveBrief(db, subjectId); if (!live) return { skipped: "no_live_brief" };
  const room = await draftsLeft(db, subjectId, plan, now);
  if (room.left <= 0) return { skipped: "cap_reached", ...room };
  const journalists = (await db.rpc<boolean>("plan_allows", { p_subject: subjectId, p_key: "journalist_pitching" })) === true;
  // The whole waiting queue goes through the fit gate first (not only the few picked today), so no unfit shared place waits.
  const refit = await refitQueued(db, subjectId, live.brief.content?.firm?.profile ?? null);
  const queue = await db.select<QueueMatch>("matches", `subject_id=eq.${subjectId}&state=in.(queued,proposed)&select=id,route_kind,difficulty,route_rank,rank,state,destination_id,opportunity_id,created_at&order=route_rank.asc,rank.asc&limit=100`);
  if (!queue.length) return { skipped: "nothing_queued", ...(refit.skipped.length ? { not_a_fit: refit.skipped.map((x) => x.id) } : {}) };
  // Busy places: a live Pitch Desk draft for the same place, or an open submission for the same destination.
  const out = await db.select<Any>("outreach", `subject_id=eq.${subjectId}&origin=eq.pitch_desk&state=not.in.(failed,cancelled)&select=destination,place,match_id&limit=500`);
  const subs = await db.select<Any>("submissions", `subject_id=eq.${subjectId}&state=not.in.(failed,cancelled)&select=destination_id,match_id&limit=500`);
  const busyUrl = new Set(out.flatMap((o) => [normUrl(o.destination), normUrl(o.place?.url)]).filter(Boolean));
  const busyMatch = new Set([...out, ...subs].map((x) => x.match_id).filter(Boolean)); const busyDest = new Set(subs.map((s) => s.destination_id));
  const destIds = [...new Set(queue.map((q) => q.destination_id).filter(Boolean))] as string[];
  const dests = new Map<string, DestRow & { official_url?: string | null }>();
  for (let i = 0; i < destIds.length; i += 100) for (const r of await db.select<DestRow & { official_url?: string | null }>("destinations", `id=in.(${destIds.slice(i, i + 100).join(",")})&select=${DEST_COLS}`)) dests.set(r.id, r);
  const team: Any[] = live.brief.content?.firm?.places?.team ?? []; const bank: Any[] = live.brief.content?.firm?.places?.bank ?? [];
  const urlOf = (m: QueueMatch) => m.opportunity_id ? team.find((t) => String(t.id) === m.opportunity_id)?.url : (bank.find((b) => String(b.id) === m.destination_id)?.url ?? dests.get(m.destination_id!)?.official_url);
  const busy = (m: QueueMatch) => busyMatch.has(m.id) || (!!m.destination_id && busyDest.has(m.destination_id)) || (!!urlOf(m) && busyUrl.has(normUrl(urlOf(m))));
  // Pick in route order past the cap: an item skipped below (place gone, Pro only) leaves its slot to the next one.
  const { pick, skipped } = pickForToday(queue, { left: queue.length, journalists, busy });
  skipped.unshift(...refit.skipped.map((x) => ({ id: x.id, why: "not_a_fit" as const })));
  const started: { match_id: string; route: Route; id: string }[] = []; let stopReason: string | null = null;
  for (const m of pick) {
    if (started.length >= room.left) break;
    // Claim the match first: a second dispatch run (or a retry) finds it drafting and moves on.
    // A shared place queued before the fit gate (2026-12-05) is checked again here and never drafts when it does not fit.
    if (m.destination_id && !m.opportunity_id) { const fit = bankFitFor(dests.get(m.destination_id), live.brief.content?.firm?.profile);
      if (!fit?.ok) { await db.update("matches", `id=eq.${m.id}&state=in.(queued,proposed)`, { state: "skipped", blocked_reason: "not_a_fit", reason: undash(fit?.why ?? "Left out: it does not fit you.").slice(0, 500) }); skipped.push({ id: m.id, why: "not_a_fit" }); continue; } }
    const claimed = await db.update<Any>("matches", `id=eq.${m.id}&state=in.(queued,proposed)`, { state: "drafting" });
    if (!claimed.length) { skipped.push({ id: m.id, why: "claimed_elsewhere" }); continue; }
    const route = routeFor(m, m.destination_id ? dests.get(m.destination_id) : undefined, env.SUBMISSION_DESK_ENABLED === "true" && env.AUTODRAFT_SUBMISSION_ROUTE === "true");
    let place: ReturnType<typeof placeFromBrief> = null;
    if (route === "pitch") {
      const url = urlOf(m); const cat = m.destination_id ? dests.get(m.destination_id)?.category : undefined;
      place = placeFromBrief(live.brief.content, { url: url ? String(url) : undefined, category: cat ?? undefined });
      if (!place) { await db.update("matches", `id=eq.${m.id}`, { state: "blocked", blocked_reason: "place_not_in_brief" }); skipped.push({ id: m.id, why: "place_not_in_brief" }); continue; }
      // Only a real journalist email (press outlet, journalist, expert request) is Pro only: the plan gate refuses it at save
      // time, so never start one. Articles, newsletters and community posts are their own items and stay on Starter.
      if (place.type === "journalist_email" && !journalists) { await db.update("matches", `id=eq.${m.id}`, { state: "proposed", blocked_reason: "journalist_pro_only" }).catch(() => []);
        skipped.push({ id: m.id, why: "journalist_pro_only" }); continue; }
    }
    const dayR = (await db.rpc<Any[]>("usage_consume", { p_subject: subjectId, p_key: "drafts_per_day", p_n: 1, p_period_start: todayUtc(now) }))?.[0];
    const monR = dayR?.ok ? (await db.rpc<Any[]>("usage_consume", { p_subject: subjectId, p_key: "drafts_per_month", p_n: 1, p_period_start: monthUtc(now) }))?.[0] : null;
    if (!dayR?.ok || !monR?.ok) { await db.update("matches", `id=eq.${m.id}&state=eq.drafting`, { state: "queued" }); stopReason = (monR ?? dayR)?.reason ?? "limit_reached"; break; }
    try {
      if (route === "submission") {
        const [row] = await db.insert<Any>("submissions", { scan_id: live.scanId, subject_id: subjectId, destination_id: m.destination_id, mode: "dry_run", state: "planning",
          approved_fields: {}, created_by: "desk:dispatch", match_id: m.id });
        await send({ name: SUBMISSION_PLAN_EVENT, data: { submission_id: row.id, match_id: m.id }, id: `match:${m.id}` });
        started.push({ match_id: m.id, route, id: row.id });
      } else {
        if (!place) continue;
        const destination = place.url ?? place.name;
        const [o] = await db.insert<Any>("outreach", { subject_id: subjectId, scan_id: live.scanId, brief_id: live.brief.id, origin: "pitch_desk", channel: CHANNEL[place.type],
          destination, recipient_hash: await sha256Hex(`place:${destination.toLowerCase()}`), body: "", state: "draft", place, place_type: place.type,
          operation_key: `match:${m.id}`, match_id: m.id });
        await send({ name: PITCH_EVENT, data: { outreach_id: o.id, match_id: m.id }, id: `match:${m.id}` });
        started.push({ match_id: m.id, route, id: o.id });
      }
    } catch (e: any) {
      if (e?.code === "23505" || e?.code === "PM007") { await db.update("matches", `id=eq.${m.id}`, { state: e.code === "PM007" ? "proposed" : "blocked", blocked_reason: e.code === "PM007" ? "journalist_pro_only" : "duplicate" }); skipped.push({ id: m.id, why: e.code }); continue; }
      await db.update("matches", `id=eq.${m.id}&state=eq.drafting`, { state: "queued" }); throw e;
    }
  }
  return { plan, left_before: room.left, started, skipped, stop: stopReason };
}

/**
 * [S7] Brief rewrites a day. Free subjects (no plan) are not capped, so the free brief flow is unchanged. Starter: the
 * plan_limits row (3). Pro gets more (PLAN_CAPS.pro.brief_rewrites_per_day), counted under PRO_REWRITE_KEY and capped here.
 */
export async function briefRewriteAllowed(db: Pick<AutoDb, "rpc">, subjectId: string | null | undefined, now = new Date()): Promise<boolean> {
  if (!subjectId) return true;
  const plan = await db.rpc<string | null>("subject_plan", { p_subject: subjectId }).catch(() => null);
  if (plan === "pro") {
    const r = (await db.rpc<Any[]>("usage_consume", { p_subject: subjectId, p_key: PRO_REWRITE_KEY, p_n: 1, p_period_start: todayUtc(now) }))?.[0];
    if (!r || r.reason === "no_active_plan") return true;
    return r.ok && num(r.used ?? 0) <= PLAN_CAPS.pro.brief_rewrites_per_day;
  }
  const r = (await db.rpc<Any[]>("usage_consume", { p_subject: subjectId, p_key: "brief_rewrites_per_day", p_n: 1, p_period_start: todayUtc(now) }))?.[0];
  return !r || r.ok || r.reason === "no_active_plan";
}

/** Which of these subjects are on Pro (subject_plan per id, 20 at a time). Used to put Pro first and give it a second run. */
export async function proSubjects(db: Pick<AutoDb, "rpc">, ids: string[]): Promise<Set<string>> {
  const pro = new Set<string>();
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = ids.slice(i, i + 20);
    const plans = await Promise.all(chunk.map((id) => db.rpc<string | null>("subject_plan", { p_subject: id }).catch(() => null)));
    chunk.forEach((id, k) => { if (plans[k] === "pro") pro.add(id); });
  }
  return pro;
}

/** Pro first, then everyone else, each keeping its order. */
export const proFirst = (ids: string[], pro: Set<string>) => [...ids.filter((x) => pro.has(x)), ...ids.filter((x) => !pro.has(x))];

/**
 * Daily planning top-up (Sam, 2026-12-05 14:16): when a subject's fitting pool is thin (fewer than GROWTH_CAPS.topupThin
 * unmatched seeds), a small discovery for its region and field: one Exa search (operation key topup:<subject>:<day>, so at
 * most one a subject a day, inside the exa:free_scan pool) plus one free Wikidata page for its country. Each find's own page
 * is read before it is saved (lib/bank-growth.ts checkAndBank: live, not parked, not spam, pay-to-play marked); scope needs
 * evidence (its page names the subject's region, or Wikidata's country, or a global quote). Saved unverified; the caller has
 * the Place Verifier read them and passes the verified ones to runMatchPlan as extraBankIds.
 */
export interface TopUpDeps { exa: Exa | null; fetcher: PageFetch; wikidata?: ((code: string, kind: WdKind) => Promise<any>) | null; now?: Date }
export interface TopUp { thin: boolean; pool: number; skipped?: string; query?: string; kind?: string; candidates?: number; new: number; dup: number; rejected: number; ids: string[]; notes?: string[] }
export async function topUpPool(db: AutoDb & GrowthDb, subjectId: string, deps: TopUpDeps): Promise<TopUp> {
  const now = deps.now ?? new Date(); const day = now.toISOString().slice(0, 10);
  const pool = await planPool(db, subjectId); if (!pool) return { thin: false, pool: 0, skipped: "no_live_brief", new: 0, dup: 0, rejected: 0, ids: [] };
  if (pool.fresh.length >= GROWTH_CAPS.topupThin) return { thin: false, pool: pool.fresh.length, new: 0, dup: 0, rejected: 0, ids: [] };
  const q = topupQuery(pool.profile, now);
  if (!q) return { thin: true, pool: pool.fresh.length, skipped: "no_region_or_field", new: 0, dup: 0, rejected: 0, ids: [] };
  const cands: Candidate[] = []; const notes: string[] = [];
  const hint = q.region ? { label: q.region.label, codes: q.region.codes } : null;
  if (deps.exa) {
    try { const res = await deps.exa.search(`topup:${subjectId}:${day}`, { query: q.query, numResults: 15, cap: 25, type: "auto" });
      cands.push(...exaCandidates(res, { category: q.kind.category, place_type: q.kind.place_type, regionHint: hint, topic: q.topic || null, query: q.query, mission: `topup:${q.kind.id}`, via: "topup" }).direct); }
    catch (e) { notes.push(`exa: ${e instanceof BudgetDenied ? e.reason : String(e).slice(0, 80)}`); }
  }
  if (deps.wikidata && q.region && /^[A-Z]{2}$/.test(q.region.id)) {
    const kind = WD_KINDS[Math.floor(now.getTime() / 864e5) % WD_KINDS.length];
    try { cands.push(...wikidataCandidates(await deps.wikidata(q.region.id, kind), q.region.id, kind)); } catch (e) { notes.push(`wikidata: ${String(e).slice(0, 80)}`); }
  }
  const split = await splitKnown(db, cands);
  const fitFor = `a ${q.topic || "subject"}${q.region ? ` subject in ${q.region.label}` : " subject"}`;
  const banked = await checkAndBank(db, deps.fetcher, split.fresh, { discoveredBy: `topup:${q.kind.id}`, scanId: pool.live.scanId, fitFor, topics: (pool.profile?.topics ?? []).map(String), max: GROWTH_CAPS.topupChecks });
  return { thin: true, pool: pool.fresh.length, query: q.query, kind: q.kind.id, candidates: cands.length, new: banked.added, dup: split.dup + banked.dup, rejected: banked.rejected, ids: banked.ids, ...(notes.length ? { notes } : {}) };
}
