/**
 * AI-citation tracking (Pro; docs/VISION.md §2 #19 and #20, docs/plans/37-ladder-features.md §3). Once a week the firm asks
 * AI answer engines the questions the customer's buyers ask, and records whether the answer names the customer and whether
 * it cites their site. Every run is kept (table ai_citation_checks, migration 35), so Results shows the trend and "what to
 * fix": the sites the engines cite instead of the customer become places to get listed (proposed matches in the plan, so
 * the desks prepare them like any other item), and a brand question with no mention becomes a profile fix.
 *
 * Engines, all through proven APIs, no scraping of human-only or ToS-restricted pages:
 * - exa_answer: Exa Answer, a web-grounded AI answer with citations (api.exa.ai/answer, budget guarded).
 * - model:<alias>: the StaRouter model answering from what it knows (the way ChatGPT, Claude or Gemini answer without
 *   browsing), asked to name the sites it would point to.
 * - page:<name>: optional, only for public AI answer pages whose terms allow automated reads, listed by the operator in
 *   AI_CITATIONS_PAGES ("name|https://.../?q={q}"), read through the VPS browser. Default: none. Google AI Overviews,
 *   ChatGPT, Perplexity and Copilot do not allow automated queries, so they are not checked this way.
 * Cited third-party pages are read live (VPS browser chain) to see whether they name the customer (an earned citation).
 * Citations are measured, never promised (VISION §2 #19). Flag AI_CITATIONS_ENABLED (default off).
 */
import { AI_CITATION_KEY, capsOf, weekStartUtc } from "./plan-caps";
import { findMention, hostOf, onDomain, type SubjectMark } from "./proof";
import type { Llm } from "./llm";
import { withMission } from "./mission";
import type { PageRead } from "../agents/firm/verify";

type Any = Record<string, any>;
export interface CiteDb {
  select<T = any>(table: string, query: string): Promise<T[]>;
  insert<T = any>(table: string, rows: unknown): Promise<T[]>;
  rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T>;
}
export interface Answer { answer: string; citations: { url: string; title?: string | null }[]; model?: string | null }
export interface CiteDeps {
  llm: Llm | null;
  exaAnswer?: ((opKey: string, q: string) => Promise<Answer>) | null;
  pages?: { name: string; read: (q: string) => Promise<Answer | null> }[];
  read?: ((url: string) => Promise<PageRead>) | null;
  modelAlias?: "fast" | "balanced" | "smart";
}
export interface CheckRow {
  subject_id: string; run_id: string; run_at: string; query: string; query_kind: "brand" | "category"; engine: string; model: string | null;
  mentioned: boolean; cited: boolean; misread: boolean; third_party_mentions: number; cited_urls: string[]; other_hosts: string[]; answer_excerpt: string | null; error: string | null;
}

const undash = (t: string) => t.replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s*[\u2013\u2014]\s*/g, ", ");
const clean = (q: string) => undash(String(q ?? "").replace(/\s+/g, " ").trim()).slice(0, 200);

/** The brand question for this subject. */
export const brandQuery = (name: string, kind: string | null | undefined) => (kind === "person" ? `Who is ${name}?` : `What is ${name}?`);
/** Category questions from the brief's profile when no model is available (or it fails): plain and honest. */
export function fallbackQueries(profile: Any, max: number): string[] {
  const topics: string[] = [...(profile?.topics ?? []), ...(profile?.segments ?? []).map((s: string) => String(s).replace(/_/g, " "))].filter(Boolean);
  const region = (profile?.regions ?? [])[0];
  return [...new Set(topics.map((t) => clean(`Who are the best ${t} ${region ? `options in ${region}` : "options"} right now?`)))].slice(0, max);
}
const Q_SCHEMA = { type: "object", additionalProperties: false, required: ["queries"],
  properties: { queries: { type: "array", maxItems: 12, items: { type: "string", minLength: 8, maxLength: 160 } } } };
/**
 * The run's questions: last run's set when there is one (so the trend compares like with like), else the brand question
 * plus category questions a buyer would ask an AI assistant (one StaRouter call; deterministic fallback).
 */
export async function queriesFor(llm: Llm | null, s: { name: string; kind?: string | null; profile?: Any }, max: number, previous: string[]): Promise<{ q: string; kind: "brand" | "category" }[]> {
  const brand = brandQuery(s.name, s.kind);
  if (previous.length) return [...new Set(previous)].slice(0, max).map((q) => ({ q, kind: q === brand ? "brand" as const : "category" as const }));
  let cats: string[] = [];
  if (llm?.configured && max > 1) {
    try {
      const p = s.profile ?? {};
      const r = await llm.json<{ queries: string[] }>({ alias: "fast", schemaName: "ai_citation_queries", schema: Q_SCHEMA, maxTokens: 500, messages: [
        { role: "system", content: withMission("Write the questions a real buyer, editor or organiser would type into an AI assistant when looking for someone like this customer. Plain questions, no brand names, no customer name, one topic each, in the customer's market. No dashes.") },
        { role: "user", content: `Customer: ${s.name}. What they do: ${p.one_line ?? "unknown"}. Topics: ${(p.topics ?? []).join(", ") || "unknown"}. Segments: ${(p.segments ?? []).join(", ") || "unknown"}. Regions: ${(p.regions ?? []).join(", ") || "global"}. Write ${max - 1} questions.` }] });
      cats = (r.data?.queries ?? []).map(clean).filter((q) => q.length >= 8 && !q.toLowerCase().includes(s.name.toLowerCase()));
    } catch { cats = []; }
  }
  if (!cats.length) cats = fallbackQueries(s.profile ?? {}, max - 1);
  return [{ q: brand, kind: "brand" as const }, ...[...new Set(cats)].slice(0, max - 1).map((q) => ({ q, kind: "category" as const }))];
}

/** Words that say what the customer does (profile topics and one line), for telling a real answer from a name echo. */
export function keywordsOf(profile: Any, name: string): string[] {
  // Never the customer's own name, their regions (a misread answer often names the country) or words any answer could use.
  const nameW = new Set([...name.toLowerCase().split(/\s+/), ...(profile?.regions ?? []).flatMap((r: string) => String(r).toLowerCase().split(/\s+/)),
    "public", "planning", "mobile", "about", "their", "which", "based", "company", "people", "world", "services", "service", "platform", "online", "global"]);
  const words = [...(profile?.topics ?? []), ...(profile?.segments ?? []).map((x: string) => String(x).replace(/_/g, " ")), String(profile?.one_line ?? "")]
    .join(" ").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 5 && !nameW.has(w));
  return [...new Set(words)].slice(0, 20);
}
/**
 * Does this answer name the customer, cite their site, and which other sites does it cite? Pure. A brand question ("What is
 * X?") is echoed back in almost every answer, so there the customer counts as named only when the answer is about them:
 * it cites their site, gives their domain, or says what they do (a keyword). An answer that uses the name for someone else
 * is a misread (VISION §2 #20: a wrong AI answer to correct).
 */
export function analyze(a: Answer, s: SubjectMark, o: { kind?: "brand" | "category"; keywords?: string[] } = {}): { mentioned: boolean; cited: boolean; misread: boolean; cited_urls: string[]; other: string[] } {
  const text = [a.answer, ...a.citations.map((c) => c.title ?? "")].join("\n"); const low = text.toLowerCase();
  const named = !!findMention({ url: "about:answer", final_url: "about:answer", text, links: [] }, { ...s, domains: [] });
  const domain = s.domains.some((d) => low.includes(d));
  const cited_urls = a.citations.map((c) => c.url).filter((u) => onDomain(u, s.domains));
  const other = [...new Set(a.citations.map((c) => hostOf(c.url)).filter((h) => h && !onDomain(`https://${h}`, s.domains)))];
  let mentioned = named || domain; let misread = false;
  if (o.kind === "brand" && mentioned && !domain && !cited_urls.length) {
    const about = (o.keywords ?? []).some((k) => low.includes(k));
    if (!about) { mentioned = false; misread = named; }
  }
  return { mentioned, cited: cited_urls.length > 0, misread, cited_urls, other };
}

const M_SCHEMA = { type: "object", additionalProperties: false, required: ["answer", "sources"],
  properties: { answer: { type: "string", maxLength: 2400 }, sources: { type: "array", maxItems: 8, items: { type: "string", maxLength: 300 } } } };
/** The model's own answer (no browsing), with the sites it would point to as citations. */
export async function modelAnswer(llm: Llm, q: string, alias: "fast" | "balanced" | "smart" = "balanced"): Promise<Answer> {
  const r = await llm.json<{ answer: string; sources: string[] }>({ alias, schemaName: "ai_answer", schema: M_SCHEMA, maxTokens: 1800, messages: [
    { role: "system", content: "Answer the question the way a general AI assistant would for a member of the public, from what you know. Name specific people, companies, products or sites where a good answer would. Then list the websites you would point the reader to, as full URLs." },
    { role: "user", content: q }] });
  const urls = (r.data?.sources ?? []).map((u) => String(u).trim()).map((u) => (/^https?:\/\//i.test(u) ? u : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(u) ? `https://${u}` : "")).filter(Boolean);
  return { answer: String(r.data?.answer ?? ""), citations: urls.map((url) => ({ url, title: null })), model: r.model };
}

/** Operator-listed public answer pages (AI_CITATIONS_PAGES). Empty by default. */
export function pageEngines(spec: string | undefined, read: ((url: string) => Promise<PageRead>) | null): NonNullable<CiteDeps["pages"]> {
  if (!spec || !read) return [];
  return spec.split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const [name, tpl] = x.split("|"); return { name: String(name).trim(), tpl: String(tpl ?? "").trim() }; })
    .filter((e) => e.name && /^https:\/\/\S+\{q\}/.test(e.tpl))
    .map((e) => ({ name: e.name, read: async (q: string) => { const p = await read(e.tpl.replace("{q}", encodeURIComponent(q))); return p.text ? { answer: p.text.slice(0, 6000), citations: p.links.map((l) => ({ url: l.href, title: l.text })) } : null; } }));
}

export interface CiteRunOpts { now?: Date; dryRun?: boolean; plans?: Map<string, string | null>; maxThirdParty?: number; maxQueries?: number }
/** One weekly pass over these subjects (Pro only). A dry run reads, asks and analyses, and writes nothing. */
export async function runCitations(db: CiteDb, deps: CiteDeps, subjectIds: string[], o: CiteRunOpts = {}) {
  const now = o.now ?? new Date(); const out: Any[] = [];
  for (const sid of subjectIds) {
    const plan = o.plans?.has(sid) ? o.plans.get(sid) : await db.rpc<string | null>("subject_plan", { p_subject: sid }).catch(() => null);
    const caps = capsOf(plan);
    if (!caps || caps.ai_citation_queries <= 0) { out.push({ subject_id: sid, skipped: "not_on_plan" }); continue; }
    const [subj] = await db.select<Any>("subjects", `id=eq.${sid}&select=id,display_name,primary_url,kind,active_scan_id`);
    if (!subj?.display_name) { out.push({ subject_id: sid, skipped: "no_subject" }); continue; }
    const s: SubjectMark = { id: sid, name: String(subj.display_name).trim(), domains: [hostOf(subj.primary_url)].filter(Boolean) };
    if (!o.dryRun) {
      const r = (await db.rpc<Any[]>("usage_consume", { p_subject: sid, p_key: AI_CITATION_KEY, p_n: 1, p_period_start: weekStartUtc(now) }).catch(() => null))?.[0];
      if (r && (!r.ok || Number(r.used ?? 0) > caps.ai_citation_runs_per_week)) { out.push({ subject_id: sid, skipped: "week_cap" }); continue; }
    }
    const [brief] = subj.active_scan_id ? await db.select<Any>("briefs", `scan_id=eq.${subj.active_scan_id}&select=content&order=version.desc&limit=1`) : [];
    const prev = await db.select<Any>("ai_citation_checks", `subject_id=eq.${sid}&select=run_id,query,run_at&order=run_at.desc&limit=60`).catch(() => [] as Any[]);
    const lastRun = prev[0]?.run_id; const previous = prev.filter((p) => p.run_id === lastRun).map((p) => p.query);
    const keywords = keywordsOf(brief?.content?.firm?.profile ?? {}, s.name);
    const qs = await queriesFor(deps.llm, { name: s.name, kind: subj.kind, profile: brief?.content?.firm?.profile ?? {} }, Math.min(caps.ai_citation_queries, o.maxQueries ?? 99), previous);
    const run_id = crypto.randomUUID(); const run_at = now.toISOString(); const rows: CheckRow[] = [];
    const engines: { engine: string; ask: (q: string, k: string) => Promise<Answer | null> }[] = [];
    if (deps.exaAnswer) engines.push({ engine: "exa_answer", ask: (q, k) => deps.exaAnswer!(k, q) });
    if (deps.llm?.configured) engines.push({ engine: `model:${deps.modelAlias ?? "balanced"}`, ask: (q) => modelAnswer(deps.llm!, q, deps.modelAlias ?? "balanced") });
    for (const p of deps.pages ?? []) engines.push({ engine: `page:${p.name}`, ask: (q) => p.read(q) });
    let thirdLeft = o.maxThirdParty ?? 3; const readSeen = new Map<string, boolean>();
    for (const { q, kind } of qs) for (const e of engines) {
      const base: CheckRow = { subject_id: sid, run_id, run_at, query: q, query_kind: kind, engine: e.engine, model: null, mentioned: false, cited: false, misread: false, third_party_mentions: 0, cited_urls: [], other_hosts: [], answer_excerpt: null, error: null };
      try {
        const a = await e.ask(q, `aicite:${sid}:${run_id}:${e.engine}:${rows.length}`);
        if (!a) { rows.push({ ...base, error: "no_answer" }); continue; }
        const r = analyze(a, s, { kind, keywords });
        if (deps.read) for (const c of a.citations) {
          if (thirdLeft <= 0 || !hostOf(c.url) || onDomain(c.url, s.domains) || readSeen.has(c.url)) continue;
          thirdLeft--; const p = await deps.read(c.url).catch(() => null); readSeen.set(c.url, !!(p && findMention(p, s)));
        }
        const third = a.citations.filter((c) => readSeen.get(c.url) === true).length;
        rows.push({ ...base, model: a.model ?? null, mentioned: r.mentioned, cited: r.cited, misread: r.misread, third_party_mentions: third, cited_urls: r.cited_urls.slice(0, 10), other_hosts: r.other.slice(0, 12),
          answer_excerpt: undash(a.answer).replace(/\s+/g, " ").slice(0, 600) });
      } catch (err) { rows.push({ ...base, error: String((err as any)?.message ?? err).slice(0, 120) }); }
    }
    const fixes = suggestFixes(rows, s);
    let fed = 0;
    if (!o.dryRun) {
      if (rows.length) await db.insert("ai_citation_checks", rows);
      fed = await feedPlan(db, sid, fixes);
      const m = rows.filter((r) => r.mentioned).length, n = rows.filter((r) => !r.error).length;
      await db.rpc("append_subject_event", { p_subject: sid, p_kind: "finding", p_actor: "desk:ai_citations", p_visible: true,
        p_message: n ? `Your team asked AI answer engines ${qs.length === 1 ? "one question" : `${qs.length} questions`} in your field. ${m ? `You were named in ${m} of ${n} answers.` : "None of the answers named you yet."}` : "Your team could not reach the AI answer engines this week.",
        p_refs: { run_id, checks: n, mentioned: m } }).catch(() => null);
    }
    out.push({ subject_id: sid, run_id, queries: qs.map((x) => x.q), rows, fixes, fed });
  }
  return out;
}

export interface Fix { kind: "profile_fix" | "listing"; title: string; why: string; host?: string }
/** What to fix, from one run's rows. Pure; every line points at real rows (no invented numbers). */
export function suggestFixes(rows: (Pick<CheckRow, "query" | "query_kind" | "engine" | "mentioned" | "cited" | "other_hosts" | "error"> & { misread?: boolean })[], s: SubjectMark): Fix[] {
  const ok = rows.filter((r) => !r.error); const fixes: Fix[] = [];
  const brand = ok.filter((r) => r.query_kind === "brand");
  const mis = brand.filter((r) => r.misread);
  if (mis.length) fixes.push({ kind: "profile_fix", title: "Correct how AI answers describe you", why: `Asked "${mis[0].query}", ${engineName(mis[0].engine)} used your name for someone else. The same name, site and facts on your own pages, profiles and listings help engines tell you apart.` });
  if (brand.length && brand.every((r) => !r.mentioned))
    fixes.push({ kind: "profile_fix", title: "Make your own facts easy for AI answers to find", why: `Asked "${brand[0].query}", no engine we checked named you. A clear About page, Organization or Person schema with links to your profiles, and the same facts on your listings help engines recognise you.` });
  else if (brand.length && s.domains.length && brand.every((r) => !r.cited))
    fixes.push({ kind: "profile_fix", title: "Give AI answers a page of yours to cite", why: `Engines named you for "${brand[0].query}" but did not cite ${s.domains[0]}. A plain page that states who you are and what you do, with your key facts, gives them one.` });
  const count = new Map<string, number>();
  for (const r of ok) if (r.query_kind === "category" && !r.mentioned && !r.cited) for (const h of r.other_hosts) count.set(h, (count.get(h) ?? 0) + 1);
  const SKIP = /(^|\.)(wikipedia\.org|youtube\.com|reddit\.com|google\.com|facebook\.com|x\.com|twitter\.com|linkedin\.com|instagram\.com|amazon\.[a-z.]+)$/;
  for (const [h, n] of [...count.entries()].filter(([h]) => !SKIP.test(h)).sort((a, b) => b[1] - a[1]).slice(0, 5))
    fixes.push({ kind: "listing", host: h, title: `Get listed or featured on ${h}`, why: `AI answers cited ${h} ${n === 1 ? "once" : `${n} times`} for questions in your field where you were not named.` });
  return fixes;
}

/** Listing fixes whose site is a verified place in the Place Bank become proposed matches in the plan (the desks take it from there). */
export async function feedPlan(db: CiteDb, subjectId: string, fixes: Fix[]): Promise<number> {
  const hosts = fixes.filter((f) => f.kind === "listing" && f.host).map((f) => f.host!);
  if (!hosts.length) return 0;
  const dests = await db.select<Any>("destinations", `domain=in.(${hosts.map((h) => `"${h}"`).join(",")})&verify_status=eq.verified&select=id,domain&limit=20`).catch(() => [] as Any[]);
  let n = 0;
  for (const d of dests) {
    // One insert per place: matches_subject_destination_uq is a partial index, so a duplicate (23505) is simply skipped.
    try { await db.insert("matches", { subject_id: subjectId, destination_id: d.id, state: "proposed", created_by: "desk:ai_citations",
      reason: undash(fixes.find((f) => f.host === d.domain)?.why ?? "AI answers cite this site in your field.").slice(0, 300) }); n++; }
    catch (e: any) { if (e?.code !== "23505") break; }
  }
  return n;
}

// ---------- the view (pure) ----------------------------------------------------------------------------------------
export interface CiteView { runs: { run_at: string; asked: number; named: number; cited: number }[]; latest: { query: string; engines: { engine: string; mentioned: boolean; cited: boolean }[] }[]; fixes: Fix[]; line: string }
export const engineName = (e: string) => (e === "exa_answer" ? "Exa answer" : e.startsWith("model:") ? "AI model" : e.startsWith("page:") ? e.slice(5) : e);
export function buildCitations(rows: Any[], s: SubjectMark): CiteView {
  const ok = rows.filter((r) => !r.error);
  const byRun = new Map<string, Any[]>(); for (const r of ok) { const k = String(r.run_id); if (!byRun.has(k)) byRun.set(k, []); byRun.get(k)!.push(r); }
  const all = [...byRun.values()].map((rs) => ({ rs, run_at: String(rs[0].run_at) })).sort((a, b) => a.run_at.localeCompare(b.run_at)).slice(-12);
  const runs = all.map(({ rs, run_at }) => ({ run_at, asked: rs.length, named: rs.filter((r) => r.mentioned).length, cited: rs.filter((r) => r.cited).length }));
  const last = all.length ? all[all.length - 1].rs : [];
  const qs = [...new Set(last.map((r) => String(r.query)))];
  const latest = qs.map((q) => ({ query: q, engines: last.filter((r) => r.query === q).map((r) => ({ engine: engineName(String(r.engine)), mentioned: !!r.mentioned, cited: !!r.cited })) }));
  const fixes = suggestFixes(last as any, s);
  const L = runs[runs.length - 1]; const P = runs[runs.length - 2];
  const line = !L ? "Your team has not checked AI answers yet. The first check runs this week."
    : `In the last check, AI answers named you in ${L.named} of ${L.asked} and cited your site in ${L.cited}.` + (P ? (L.named === P.named ? " The same as the week before." : L.named > P.named ? ` Up from ${P.named} the week before.` : ` Down from ${P.named} the week before.`) : "");
  return { runs, latest, fixes, line };
}
