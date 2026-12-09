import type { Db } from "../../lib/db";
import type { Llm } from "../../lib/llm";
import { ROLES, assertOwns } from "../roles";
import { SEGMENTS } from "./catalog";
import { computeScore, dedupeEvidence, type Score } from "./score";
import { PLANS } from "../strategy";
import { heroDecision, isSocialUrl } from "./profiles";
import { mixOrder } from "./mix";
import { getRuntimeEnv } from "../../inngest/client";
import { withMission } from "../../lib/mission";
import { placeFit } from "../../lib/place-fit";
import { groundExample, scanSupport } from "./example-guard";
import { oneLineProblem, settleOneLine } from "./one-line";

/** Matcher: classify the subject so the Place Bank and the specialists search where it belongs. */
export interface Profile { entity_kind: string; segments: string[]; topics: string[]; regions: string[]; one_line: string }
export const PROFILE_SCHEMA = { type: "object", additionalProperties: false,
  required: ["entity_kind", "segments", "topics", "regions", "one_line"], properties: {
    entity_kind: { type: "string", enum: ["company", "person", "project", "creative_work", "organisation", "unknown"] },
    segments: { type: "array", maxItems: 3, items: { type: "string", enum: [...SEGMENTS] } },
    topics: { type: "array", maxItems: 6, items: { type: "string" } }, regions: { type: "array", maxItems: 4, items: { type: "string" } }, one_line: { type: "string" } } };
export async function classifySubject(llm: Llm, input: string, name: string | null, notes: string, confirmed = false): Promise<Profile> {
  // A malformed answer (seen 2026-11-25: invalid JSON from the balanced route) retries once on the json route before failing the scan.
  const ask = (alias: "balanced" | "json") => llm.json<Profile>({ alias, schemaName: "subject_profile", maxTokens: 1200, schema: PROFILE_SCHEMA,
    messages: [{ role: "system", content: `Classify the subject for a PR firm from the evidence only. segments: 1-3 that best describe what kind of entity this is (a mobile app company is mobile_app plus its industry). startup_founder only for a founder of a technology or venture-style startup (software, app, platform, product company, investors or an accelerator in the evidence); the founder or owner of a small service business (events, ushering, catering, cleaning, salon, shop, consultancy, agency) is local_service or agency_consultancy, never startup_founder. topics: short lowercase topic tags (e.g. 'public transport', 'ai'). regions: the countries (or regions such as EU) where the subject is based and works; 'global' only if the evidence shows no home country. one_line: what it is in under 15 words, factual: who or what the subject is (for an account: its name and what it posts about), never a remark about whether their identity is confirmed and never a remark that details are missing or unavailable. Never state a city, country or employer the evidence does not state.${confirmed ? " The customer has CONFIRMED which person or organisation they are (see the evidence): classify that one only." : ""}` },
      { role: "user", content: `Input: ${input}\nName: ${name ?? "unknown"}\nEvidence:\n${notes.slice(0, 6000)}` }] });
  let r; try { r = await ask("balanced"); } catch (e) { if (e instanceof Error && e.message.startsWith("llm_capped")) throw e; console.error("classify_retry", String(e).slice(0, 200)); r = await ask("json"); }
  const out = { ...r.data, segments: r.data.segments.length ? r.data.segments : ["professional_expert"], topics: r.data.topics.map((t) => t.toLowerCase().slice(0, 40)), regions: r.data.regions.length ? r.data.regions : ["global"] };
  return { ...out, segments: founderGuard(out, `${input}\n${name ?? ""}\n${notes}`) };
}

/** Evidence that a founder runs a tech or venture-style startup (not just "founder of" a business). */
export const STARTUP_EVIDENCE = /\b(start-?ups?|saas|software (company|product|startup|platform)|mobile app|web app|tech (company|startup|founder)|technology (company|startup)|venture[- ](backed|capital|funded)|seed (round|funding|stage)|pre-seed|series [ab]\b|raised \$|accelerator|incubator|y combinator|techstars|product hunt)\b/i;
const SERVICE_WORDS = /\b(events?|ushering|ushers?|protocol|catering|cleaning|salon|barber|beauty|shop|store|boutique|restaurant|bakery|logistics|transport services|consultancy|consulting|agency|executive services|services)\b/i;
/**
 * Kate Adu-Frimpong, 2026-12-05: her reclassify (brief v3) made "founder of Glorious-Evince Executive Services" (a small
 * ushering and events business) startup_founder, which made software and startup places fit her. startup_founder stays only
 * with startup evidence in the classifier's input; otherwise it becomes local_service (a service business) or is dropped.
 * Pure.
 */
export function founderGuard(p: { segments: string[]; one_line?: string | null; topics?: string[] | null }, evidence: string): string[] {
  if (!p.segments.includes("startup_founder")) return p.segments;
  const text = `${evidence}\n${p.one_line ?? ""}\n${(p.topics ?? []).join(", ")}`;
  if (STARTUP_EVIDENCE.test(text) || p.segments.some((x) => ["saas", "mobile_app", "ai_tool", "developer_tool", "hardware_maker", "game_studio"].includes(x))) return p.segments;
  const rest = p.segments.filter((x) => x !== "startup_founder");
  const add = SERVICE_WORDS.test(text) && !rest.includes("local_service") && !rest.includes("agency_consultancy") ? ["local_service"] : [];
  const segs = [...rest, ...add].slice(0, 3);
  return segs.length ? segs : ["professional_expert"];
}

/** Flags for the Place Bank match, read from the Worker's env when the caller does not pass them (both default off). */
export interface MatchOpts { verified?: boolean; mix?: boolean }
export function matchFlags(env?: Record<string, unknown> | null): MatchOpts {
  let e: any = env; if (!e) { try { e = getRuntimeEnv(); } catch { e = null; } }
  return { verified: e?.PLACE_VERIFY_ENABLED === "true", mix: e?.HARVEST_MIX_ENABLED === "true" };
}

/**
 * Place Bank match: banked places whose segments or topics overlap the subject's (the query), then the fit gate (place-fit.ts,
 * 2026-12-05): region fits (same country/region, or a place whose scope is really global), it takes this kind of subject, and a
 * specific field or topic is shared (professional_expert alone never qualifies). Each kept place carries `why`, written for
 * this subject; ordered by that fit (local and on-topic first), never by how often other subjects matched it.
 * PLACE_VERIFY_ENABLED: places the verifier ruled dead, parked, spam or without a route in never match, and harvested places
 * count only once verified (counted). HARVEST_MIX_ENABLED: the list is ordered by mix.ts (verified first inside each category,
 * a category share that fits the subject's kind). Both off: the order and filters are exactly as before.
 * Reads page past PostgREST's 1,000-row cap (Db.selectAll).
 *
 * Shown vs locked (Sam approved 2026-11-26 23:09; choice documented in INFRA-LOG): `places` (the ones a brief names or lists)
 * are counted places only: the curated bank plus seeded/mission places the verifier passed. With PLACE_VERIFY_ENABLED,
 * `locked` adds the seeded/mission places not yet verified (or left needs_review) that fit the subject, for the locked
 * "places take submissions like yours" count only; a place ruled dead, parked, spam, no_route, closed or pay_to_play
 * never counts there. pool_total = places + locked.
 */
const LOCK_GATE = new Set(["dead", "parked", "spam", "no_route", "closed", "pay_to_play"]);
export async function matchBank(db: Db, p: Profile, opts: MatchOpts = matchFlags()) {
  const segs = `{${p.segments.map((s) => `"${s}"`).join(",")}}`;
  const tops = p.topics.length ? `{${p.topics.map((s) => `"${s.replace(/["{},]/g, "")}"`).join(",")}}` : null;
  const or = [`segments.ov.${segs}`, ...(tops ? [`audience_topics.ov.${encodeURIComponent(tops)}`] : [])].join(",");
  const extraCols = opts.verified || opts.mix ? ",place_type,verify_status,audience_match,deadline_at,segments" : "";
  // The status gate runs here, not in the query: verify_status=not.in.(...) would also drop places not yet checked (null).
  const where = `or=(${or})${opts.verified ? "&counted=is.true" : ""}`;
  const GATING = new Set(["dead", "parked", "spam", "no_route"]);
  type Row = { id: string; name: string; official_url: string; domain: string | null; category: string | null; channel_type: string; submission_kind: string; how_to: string | null;
    cost_note: string | null; geographies: string[]; freshness_state: string; times_matched: number; place_type?: string | null; verify_status?: string | null; audience_match?: boolean | null; deadline_at?: string | null; segments?: string[]; audience_topics?: string[] };
  const common = `&do_not_misroute=eq.false&freshness_state=neq.dead`;
  const [rows, lockRows] = await Promise.all([
    db.selectAll<Row>("destinations", `${where}${common}&select=id,name,official_url,domain,category,channel_type,submission_kind,how_to,cost_note,geographies,freshness_state,times_matched,segments,audience_topics,place_type${extraCols.replace(",place_type", "").replace(",segments", "")}`, { max: 20_000 }),
    opts.verified ? db.selectAll<{ id: string; official_url: string; domain: string | null; category: string | null; channel_type: string; geographies: string[]; verify_status: string | null; name?: string; place_type?: string | null; segments?: string[]; audience_topics?: string[] }>("destinations",
      `or=(${or})&counted=is.false${common}&select=id,name,official_url,domain,category,channel_type,place_type,segments,audience_topics,geographies,verify_status`, { max: 20_000 }) : Promise.resolve([]),
  ]);
  const fitOf = new Map<string, ReturnType<typeof placeFit>>();
  const fits = (r: { id: string } & Parameters<typeof placeFit>[0]) => { let f = fitOf.get(r.id); if (!f) { f = placeFit(r, p); fitOf.set(r.id, f); } return f.ok; };
  const seen = new Set<string>(); let out: (Row & { why: string })[] = [];
  const verifiedFirst = (a: Row, b: Row) => opts.verified ? (b.verify_status === "verified" ? 1 : 0) - (a.verify_status === "verified" ? 1 : 0) : 0;
  const fitScore = (r: Row) => (fits(r), fitOf.get(r.id)?.score ?? 0);
  for (const r of rows.sort((a, b) => verifiedFirst(a, b) || fitScore(b) - fitScore(a) || (b.freshness_state === "checked" ? 1 : 0) - (a.freshness_state === "checked" ? 1 : 0) || b.times_matched - a.times_matched)) {
    const k = `${r.domain ?? r.official_url}|${r.category}`; if (seen.has(k) || (opts.verified && GATING.has(r.verify_status ?? "")) || !fits(r)) continue; seen.add(k); out.push({ ...r, why: fitOf.get(r.id)!.why });
  }
  if (opts.mix) out = mixOrder(out, p);
  const locked: typeof lockRows = [];
  for (const r of lockRows) { const k = `${r.domain ?? r.official_url}|${r.category}`; if (seen.has(k) || LOCK_GATE.has(r.verify_status ?? "") || !fits(r as any)) continue; seen.add(k); locked.push(r); }
  const byCategory: Record<string, number> = {}; for (const r of out) byCategory[r.category ?? r.channel_type] = (byCategory[r.category ?? r.channel_type] ?? 0) + 1;
  return { total: out.length, checked: out.filter((r) => r.freshness_state === "checked").length, byCategory, places: out, locked, pool_total: out.length + locked.length };
}

export const EDITOR_SCHEMA = { type: "object", additionalProperties: false, required: ["headline", "summary", "stories", "holding_back", "first_move"], properties: {
  headline: { type: "string" }, summary: { type: "string" },
  stories: { type: "array", maxItems: 4, items: { type: "object", additionalProperties: false, required: ["title", "angle", "why_now", "evidence_ids", "fits"], properties: {
    title: { type: "string" }, angle: { type: "string" }, why_now: { type: "string" }, evidence_ids: { type: "array", items: { type: "string" } }, fits: { type: "array", items: { type: "string" } } } } },
  holding_back: { type: "array", maxItems: 6, items: { type: "object", additionalProperties: false, required: ["issue", "why", "fix", "dimension"], properties: {
    issue: { type: "string" }, why: { type: "string" }, fix: { type: "string" }, dimension: { type: "string", enum: ["findability", "proof", "story", "authority"] } } } },
  first_move: { type: "object", additionalProperties: false, required: ["action", "why", "minutes"], properties: { action: { type: "string" }, why: { type: "string" }, minutes: { type: "integer" } } },
} } as const;

const SECTION_OF: Record<string, string> = { identity: "identity", presence: "presence", listing: "presence", coverage: "coverage", quote: "coverage", work: "work", metric: "work", validation: "work",
  person: "work", timely: "work", comparable: "comparables", journalist: "comparables" };
const LABEL: Record<string, string> = { owned: "Owned", profile: "Owned profile", directory: "Directory listing", paid: "Paid (press wire)", syndicated: "Syndicated", earned_reported: "Earned",
  earned_contributed: "Earned (contributed)", partner: "Partner or affiliated", self_supplied: "From your file (your own claim)", unknown: "Unlabelled" };

/** Brief Editor + composer: writes the diagnosis from the firm's findings and saves brief v3 (legacy keys kept). */
export async function composeBrief(db: Db, llm: Llm, scanId: string, ctx: { subject: string; profile: Profile; ambiguous: boolean; identity?: string | null }) {
  assertOwns(ROLES.verbatim_editor, "briefs");
  const ev = await db.select<any>("evidence_items", `scan_id=eq.${scanId}&select=id,section,kind,claim,supporting_passage,published_at,origin,verification,entity_match,identity_basis,found_by,sources(url,title,origin_class)&order=created_at.asc&limit=600`);
  const good = dedupeEvidence(ev.filter((e: any) => e.verification !== "contradicted" && e.entity_match !== "namesake" && (e.sources?.url || e.origin === "customer_verbatim")
    && !(e.sources?.url && isSocialUrl(e.sources.url) && !e.identity_basis)));
  const score: Score = await computeScore(db, scanId);
  const [prev] = await db.select<{ version: number }>("briefs", `scan_id=eq.${scanId}&select=version&order=version.desc&limit=1`);
  const version = (prev?.version ?? 0) + 1;
  await db.insert("scores", { scan_id: scanId, brief_version: version, total: score.total, dimensions: score.dimensions, method_version: score.method }, { upsertOn: "scan_id,brief_version" });
  const rawPlaces = await db.select<any>("opportunities", `scan_id=eq.${scanId}&readiness=neq.ineligible&select=id,name,url,category,fit_reason,how_to,fees,deadline_at,fit_score,critic_note,found_by,contact_route&order=fit_score.desc.nullslast,created_at.asc&limit=200`);
  // One place per site and category; closed deadlines and past-edition pages out; agent notes stripped from customer copy.
  const nowYear = new Date().getUTCFullYear(); const seenPlace = new Set<string>();
  const firstPerson = /(^|[.;]\s*)(I|We)\s(did not|didn't|could not|couldn't|have not|haven't|was unable|am unsure|cannot)[^.]*\.?/g;
  const places = rawPlaces.filter((p: any) => {
    if (p.deadline_at && new Date(p.deadline_at).getTime() < Date.now()) return false;
    const yrs = (String(p.url ?? "").match(/20\d\d/g) ?? []).map(Number); if (yrs.length && Math.max(...yrs) < nowYear && !/\/20\d\d\/\d\d\//.test(String(p.url))) return false;
    let dom = ""; try { dom = new URL(p.url).hostname.replace(/^www\./, ""); } catch { /* keep */ }
    const k = `${dom}|${["press_outlet", "journalist", "contributed_article"].includes(p.category) ? "press" : p.category}`;
    if (dom && seenPlace.has(k) && p.category !== "journalist") return false; seenPlace.add(k); return true;
  }).map((p: any) => ({ ...p, how_to: p.how_to ? String(p.how_to).replace(firstPerson, "$1").trim() : p.how_to, fit_reason: p.fit_reason ? String(p.fit_reason).replace(firstPerson, "$1").trim() : p.fit_reason }));
  const bank = await matchBank(db, ctx.profile);
  const questions = await db.select<any>("customer_questions", `scan_id=eq.${scanId}&state=neq.expired&select=id,question,why,kind,options,affects,state,answer,example,answer_type,unit,check_id&order=created_at.asc&limit=8`);
  const board = await db.select<any>("agent_messages", `scan_id=eq.${scanId}&kind=in.(objection,question,finding)&select=from_agent,kind,body&order=id.desc&limit=25`);
  const tasks = await db.select<any>("agent_tasks", `scan_id=eq.${scanId}&select=agent,state,turns,round,result&limit=100`);
  const steps = await db.select<{ id: number }>("agent_steps", `scan_id=eq.${scanId}&select=id&limit=5000`);

  const heroRows = await db.select<any>("hero_candidates", `scan_id=eq.${scanId}&select=*&order=created_at.asc&limit=60`);
  const [scanRow] = await db.select<{ input_kind: string }>("scans", `id=eq.${scanId}&select=input_kind`);
  const heroPick = heroDecision(ctx.profile.entity_kind, scanRow?.input_kind === "url", heroRows, ctx.profile);
  const evIds = new Set(good.map((e: any) => e.id));
  const evLines = good.slice(0, 50).map((e: any) => `${e.id} | ${e.section} | ${LABEL[e.sources?.origin_class ?? "unknown"] ?? ""}${e.origin === "customer_verbatim" ? " (customer's own answer)" : ""} | ${String(e.claim).slice(0, 220)} | ${e.published_at?.slice(0, 10) ?? ""}`).join("\n");
  const failing = Object.entries(score.dimensions).flatMap(([d, v]) => v.checks.filter((c) => !c.passed || c.points < c.max).map((c) => `${d}: ${c.label} (${c.points}/${c.max}) - ${c.detail}. Fix: ${c.fix}`)).join("\n");
  // one_line is written before research (classifySubject); when it says nothing is known but findings exist, the editor
  // is not fed that line and it is rebuilt from the editor's summary below (one-line.ts, scan 22615bce, 2026-12-09).
  const oneLineBad = !!oneLineProblem(ctx.profile.one_line, good.length);
  const placeLines = places.slice(0, 25).map((p: any) => `${p.id} | ${p.category} | ${p.name} | ${String(p.fit_reason ?? "").slice(0, 160)} | fit ${p.fit_score ?? "?"}`).join("\n");
  let ed: any = null; let editorError: string | null = null;
  try {
    const ask = (alias: "smart" | "balanced" | "json") => llm.json<any>({ alias, schemaName: "brief_editor", maxTokens: 4000, timeoutMs: 150_000, schema: EDITOR_SCHEMA as unknown as Record<string, unknown>, messages: [
      { role: "system", content: withMission("You are the Brief Editor at the firm. Write the customer's diagnosis from the findings only. headline: the honest one-line verdict on their public profile (max 14 words, no hype). summary: two plain sentences on where they stand and the biggest lever. stories: 2-4 story angles an editor, host, panel or publication could actually run (an article, a listing, an award entry, a podcast episode, a data story, not only a news pitch), each grounded in evidence ids, with why_now and which place categories fit. holding_back: every real gap, weakest first, each with a concrete fix. first_move: ONE action they can do alone in under 30 minutes that raises the score most. Never invent facts, numbers, quotes, outlets or odds. Customer answers are their own claims; label them as such if used.") },
      { role: "user", content: `SUBJECT: ${ctx.subject} (${oneLineBad ? "describe it from the findings below" : ctx.profile.one_line}; segments ${ctx.profile.segments.join(", ")}; topics ${ctx.profile.topics.join(", ")})\n${ctx.identity ? `${ctx.identity} Treat this as settled: do not question or mention whether it is them.\n` : ""}SCORE ${score.total}/100\nWEAK CHECKS:\n${failing}\n\nFINDINGS (id | section | origin | claim | date):\n${evLines}\n\nPLACES PROPOSED BY THE TEAM:\n${placeLines}\n\nBOARD (objections and open questions):\n${board.map((m: any) => `${m.from_agent} [${m.kind}]: ${String(m.body).slice(0, 240)}`).join("\n")}` }] });
    // Every route must return a whole verdict: smart, then balanced, then the json route; a repaired answer missing its headline counts as a failure.
    const whole = (d: any) => d && typeof d.headline === "string" && d.headline.trim() && typeof d.summary === "string" && Array.isArray(d.holding_back);
    let r: any = null; let lastErr: unknown = null;
    for (const alias of ["smart", "balanced", "json"] as const) {
      try { const x = await ask(alias as any); if (whole(x.data)) { r = x; break; } lastErr = new Error(`editor_incomplete_${alias}`); }
      catch (e1) { if (e1 instanceof Error && e1.message.startsWith("llm_capped")) throw e1; lastErr = e1; console.error(`editor_${alias}_failed`, String(e1).slice(0, 300)); }
    }
    if (!r) throw lastErr ?? new Error("editor_failed");
    ed = r.data;
    ed.stories = (ed.stories ?? []).map((s: any) => ({ ...s, evidence_ids: (s.evidence_ids ?? []).filter((i: string) => evIds.has(i)) })).filter((s: any) => s.evidence_ids.length);
  } catch (e) { editorError = String(e).slice(0, 300); console.error("editor_failed", editorError); }

  const profile = oneLineBad ? { ...ctx.profile, one_line: settleOneLine(ctx.profile.one_line, { summary: ed?.summary ?? null, findings: good.length,
    identityClaims: good.filter((e: any) => SECTION_OF[e.section ?? ""] === "identity").map((e: any) => e.claim) }) } : ctx.profile;
  // Open questions' examples: unsupported specifics become blanks here too, so rows asked before the guard never show them.
  const support = scanSupport(ev, [ctx.subject], questions.filter((q: any) => q.state === "answered").map((q: any) => q.answer));
  const exampleOf = (q: any) => (q.example && q.state === "open" ? groundExample(q.example, support, q.answer_type).text : q.example ?? null);
  const pick = (sec: string) => good.filter((e: any) => SECTION_OF[e.section ?? ""] === sec).map((e: any) => ({ evidence_id: e.id, claim: e.claim, passage: e.supporting_passage, url: e.sources?.url ?? null,
    source_title: e.sources?.title ?? null, published_at: e.published_at, verification: e.verification, entity_match: e.entity_match, origin: e.sources?.origin_class ?? "unknown",
    label: e.origin === "customer_verbatim" ? "Your answer" : LABEL[e.sources?.origin_class ?? "unknown"] ?? "Unlabelled", found_by: e.found_by, type: e.section }));
  const sections = { identity: pick("identity"), presence: pick("presence"), coverage: pick("coverage"), work: pick("work"), comparables: pick("comparables"), route_evidence: [],
    routes: places.slice(0, 20).map((p: any) => ({ opportunity_id: p.id, name: p.name, url: p.url, readiness: "research_candidate", note: p.critic_note ?? "Checked by the team; rules to be rechecked before any action." })) };
  const shownPlaces = places.map((p: any) => ({ id: p.id, name: p.name, url: p.url, category: p.category, why: p.fit_reason, how_to: p.how_to, cost: p.fees, deadline: p.deadline_at,
    fit_score: p.fit_score, critic: p.critic_note, found_by: p.found_by, proof_url: p.contact_route }));
  const agentPlaceUrls = new Set(places.map((p: any) => p.url));
  const bankExtra = bank.places.filter((b) => !agentPlaceUrls.has(b.official_url));
  const firm = {
    version, editor_error: editorError, profile, headline: ed?.headline ?? null, summary: ed?.summary ?? null,
    hero: heroPick.hero, hero_candidates: heroPick.candidates, hero_needs_confirmation: heroPick.needs_confirmation,
    score: { total: score.total, method: score.method, checks_run: score.checks_run, dimensions: score.dimensions,
      note: `From ${score.checks_run} checks on public evidence${good.some((e: any) => e.origin === "customer_verbatim") ? " and your answers" : ""}. It measures what is verifiable today, not your odds of coverage.` },
    questions: questions.map((q: any) => ({ id: q.id, question: q.question, why: q.why, kind: q.kind, options: q.options, affects: q.affects, state: q.state, answer: q.answer, example: exampleOf(q), answer_type: q.answer_type ?? null, unit: q.unit ?? null, check_id: q.check_id ?? null })),
    stories: ed?.stories ?? [], holding_back: ed?.holding_back ?? [], first_move: ed?.first_move ?? null,
    places: { matched_total: shownPlaces.length + bankExtra.length + bank.locked.length, by_category: countBy([...shownPlaces.map((p: any) => p.category), ...bankExtra.map((b) => b.category ?? b.channel_type), ...bank.locked.map((b) => b.category ?? b.channel_type)]),
      team: shownPlaces, // Bank rows: `why` is written for THIS subject (place-fit); the stored how_to is another subject's agent's wording
      // (it named Josh Comeau's course and Samuel for Kate, 2026-12-05), so it never reaches this brief.
      bank: bankExtra.slice(0, 600).map((b) => ({ id: b.id, name: b.name, url: b.official_url, category: b.category ?? b.channel_type, submission: b.submission_kind, why: b.why, how_to: null, cost: b.cost_note, checked: b.freshness_state === "checked" })) },
    team: { agents: [...new Set(tasks.map((t: any) => t.agent))].length, tasks: tasks.length, steps: steps.length, rounds: Math.max(0, ...tasks.filter((t: any) => (t.round ?? 0) < 9).map((t: any) => t.round ?? 0)) },
    continuation: { plans: [PLANS.starter, PLANS.pro], terms: "Buying does not guarantee coverage. Editors and site owners decide what they publish. Nothing is sent without your approval. Cancel anytime.",
      unlocks: ["We prepare listings, applications, articles and guest requests for every place that fits you, in your words.", "On Pro, we also write to the reporters who cover your space, one by one, with your approval.", "We keep finding new places and recheck rules, fees and deadlines.", "You see every submission, every reply and every link where you were listed, featured or quoted."] },
  };
  // Legacy strategy keys so the existing pitch writer and /v3 keep working.
  const topPlaces = places.filter((p: any) => (p.fit_score ?? 0) >= 3 || p.fit_score == null).slice(0, 5);
  const strategy = { state: ed && (ed.stories ?? []).length ? "ready" : good.length ? "ready" : "not_enough_evidence", customer_type: ctx.profile.entity_kind === "person" ? "executive_professional" : "company_founder",
    directions: (ed?.stories ?? []).map((s: any) => ({ headline: s.title, why: s.angle, evidence_ids: s.evidence_ids, question: s.why_now })),
    destinations: topPlaces.map((p: any) => ({ name: p.name, url: p.url, channel_type: p.category, output_class: "unknown", fit_reason: p.fit_reason, evidence_ids: (ed?.stories?.[0]?.evidence_ids ?? []).slice(0, 2), missing_proof: p.critic_note ?? "", access: p.how_to ?? "", state: "candidate" })),
    next_move: ed?.first_move ? { action: ed.first_move.action, why: ed.first_move.why } : null, route: null, continuation: firm.continuation };
  const gotFindings = good.length;
  const state = ctx.ambiguous ? "ambiguous" : gotFindings === 0 ? "sparse" : "complete";
  const content = { schema_version: 3, subject: ctx.subject, sections, strategy, firm, checked: Object.fromEntries(tasks.map((t: any) => [t.agent, t.state === "done" ? "succeeded" : t.state])),
    gaps: [], dedupe: { duplicates_removed: 0 },
    disclaimers: ["Findings are what our team could verify from public sources, with links. Nothing here guarantees coverage or placement.", "An empty section means nothing was verified in this pass, not that nothing exists."] };
  const [brief] = await db.insert<{ id: string }>("briefs", { scan_id: scanId, version, state, content, evidence_ids: good.map((e: any) => e.id) });
  return { briefId: brief.id, version, state, score: score.total, places: firm.places.matched_total };
}
const countBy = (xs: (string | null)[]) => xs.reduce<Record<string, number>>((m, x) => { const k = x ?? "other"; m[k] = (m[k] ?? 0) + 1; return m; }, {});
