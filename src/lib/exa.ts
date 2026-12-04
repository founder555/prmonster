import { BudgetGuard, EXA_PRICES, ProviderRejected } from "./budget";

export interface ExaResult { image?: string | null; extras?: { imageLinks?: string[] }; id?: string; url: string; title?: string | null; publishedDate?: string | null; author?: string | null; text?: string; highlights?: string[] }
export interface ExaSearch { query: string; numResults?: number; /** results ceiling (default 10; Exa bills 1-25 results at one price) */ cap?: number; type?: "auto" | "fast" | "deep"; category?: string; includeDomains?: string[]; excludeDomains?: string[]; startPublishedDate?: string; text?: boolean; highlights?: boolean; /** highlight passages per result (default 2) */ highlightsPerUrl?: number }

// ---------- Exa Decisions (launched 2026-12-02, https://exa.ai/docs/search/decisions) ----------
// A search body may carry `decisions`: Exa answers each question from the highlights of its top results, at no extra
// cost beyond the search. We use it wherever the only thing StaRouter did with search results was a yes/no, a category
// or a score. Writing (pitches, briefs) and quote-backed claims stay on StaRouter.

/** noul = yes/no probability; choice = one of 2-255 options; score = 2-10 ordered levels, lowest first. */
export type DecisionQuestion =
  | { type: "noul"; instructions: string; criteria?: { true?: string; false?: string } }
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  | { type: "score"; instructions: string; criteria: string[] };
export interface DecisionsRequest { decisionPrompt?: string; questions: Record<string, DecisionQuestion> }
export type DecisionAnswer =
  | { type: "noul"; noul: number }
  | { type: "choice"; choice: string; probabilities?: Record<string, number>; confidence?: number }
  | { type: "score"; score: number; legend?: unknown; probabilities?: number[] | Record<string, number>; confidence?: number }
  | { type: "refusal"; reason?: string };
export interface DecisionsResponse { answers: Record<string, DecisionAnswer> }
export interface DecidedSearch { results: ExaResult[]; answers: Record<string, DecisionAnswer> }

/** Read answer: settled only when the top probability clears the threshold; refusal, missing and spread answers are not. */
export type Settled<V> = { settled: true; value: V; p: number } | { settled: false; why: "missing" | "refusal" | "low_confidence" | "malformed"; p: number | null; value?: V };

export const DECISIONS_DEFAULT_THRESHOLD = 0.85;
export interface DecisionsConfig { on: boolean; threshold: number; fitMax: number; matchMax: number }
export const DECISIONS_OFF: DecisionsConfig = { on: false, threshold: DECISIONS_DEFAULT_THRESHOLD, fitMax: 0, matchMax: 0 };
export interface DecisionsEnv { EXA_DECISIONS?: string; EXA_DECISIONS_THRESHOLD?: string; EXA_DECISIONS_FIT_MAX?: string; EXA_DECISIONS_MATCH_MAX?: string }
/** EXA_DECISIONS: anything but "off" = on. EXA_DECISIONS_THRESHOLD (0.5-0.99, default 0.85). EXA_DECISIONS_FIT_MAX: places per fit
 * sweep (default 40). EXA_DECISIONS_MATCH_MAX: new matches per match-plan run checked for an open way in (default 20). */
export function decisionsConfig(env: DecisionsEnv | null | undefined): DecisionsConfig {
  const on = String(env?.EXA_DECISIONS ?? "").trim().toLowerCase() !== "off";
  const t = Number(env?.EXA_DECISIONS_THRESHOLD);
  const n = (v: unknown, d: number) => { if (v === undefined || v === null || String(v).trim() === "") return d; const m = Number(v); return Number.isInteger(m) && m >= 0 ? Math.min(m, 200) : d; };
  return { on, threshold: Number.isFinite(t) && t >= 0.5 && t < 1 ? t : DECISIONS_DEFAULT_THRESHOLD, fitMax: n(env?.EXA_DECISIONS_FIT_MAX, 40), matchMax: n(env?.EXA_DECISIONS_MATCH_MAX, 20) };
}

/** Host without www, lowercased; "" when not a URL. */
export const hostOfUrl = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
/** Results from one site (the host or a subdomain of it). Answers about a place count only when its own site is among them. */
export const onSite = (results: ExaResult[], host: string) => (host ? results.filter((r) => { const h = hostOfUrl(r.url); return h === host || h.endsWith(`.${host}`); }) : []);
/** No em or en dashes in customer-facing copy (same rule as copy.ts undash). */
export const undash = (s: string) => s.replace(/\s*[\u2014\u2015]\s*/g, ". ").replace(/(\d)\s*\u2013\s*(\d)/g, "$1 to $2").replace(/\s*[\u2012\u2013]\s*/g, ", ");
/** The first highlight of at least 20 characters from these results, whitespace collapsed, undashed, clipped at a word. */
export function quoteFrom(results: ExaResult[], max = 180): { text: string; url: string } | null {
  for (const r of results) for (const h of r.highlights ?? []) {
    const t = undash(String(h).replace(/\s+/g, " ").trim()); if (t.length < 20) continue;
    return { text: t.length > max ? `${t.slice(0, max - 3).replace(/\s+\S*$/, "")}...` : t, url: r.url };
  }
  return null;
}

const QNAME = /^[A-Za-z0-9_-]{1,64}$/;
/** Exa's documented limits, checked before we spend anything. Throws `decisions_invalid:<why>`. */
export function validateDecisions(d: DecisionsRequest): void {
  const bad = (why: string) => { throw new Error(`decisions_invalid:${why}`); };
  const names = Object.keys(d.questions ?? {}); if (!names.length) bad("no_questions"); if (names.length > 100) bad("too_many_questions");
  if (d.decisionPrompt && d.decisionPrompt.length > 5000) bad("prompt_too_long");
  let total = 0;
  for (const n of names) {
    if (!QNAME.test(n)) bad(`name:${n.slice(0, 70)}`);
    const q = d.questions[n]; const size = JSON.stringify(q).length; total += size;
    if (size > 5000) bad(`question_too_long:${n}`);
    if (!q.instructions?.trim()) bad(`no_instructions:${n}`);
    if (q.type === "choice") { const k = Object.keys(q.criteria ?? {}).length; if (k < 2 || k > 255) bad(`choice_options:${n}`); }
    else if (q.type === "score") { const k = Array.isArray(q.criteria) ? q.criteria.length : 0; if (k < 2 || k > 10) bad(`score_levels:${n}`); }
    else if (q.type !== "noul") bad(`type:${n}`);
  }
  if (total > 15000) bad("questions_too_long");
}

const prob = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : null);
/** Probabilities as a list in level order (score) or option map (choice); tolerates both shapes. */
function probList(p: unknown): number[] {
  if (Array.isArray(p)) return p.map((x) => prob(x) ?? 0);
  if (p && typeof p === "object") { const e = Object.entries(p as Record<string, unknown>);
    if (e.every(([k]) => /^\d+$/.test(k))) e.sort((a, b) => Number(a[0]) - Number(b[0])); // score: keyed "0".."n-1", lowest level first
    return e.map(([, x]) => prob(x) ?? 0); }
  return [];
}

/** noul: true when p(true) >= t, false when p(true) <= 1 - t, else unsettled. */
export function readNoul(a: DecisionAnswer | undefined, t = DECISIONS_DEFAULT_THRESHOLD): Settled<boolean> {
  if (!a) return { settled: false, why: "missing", p: null }; if (a.type === "refusal") return { settled: false, why: "refusal", p: null };
  if (a.type !== "noul") return { settled: false, why: "malformed", p: null };
  const p = prob(a.noul); if (p === null) return { settled: false, why: "malformed", p: null };
  if (p >= t) return { settled: true, value: true, p }; if (1 - p >= t) return { settled: true, value: false, p: 1 - p };
  return { settled: false, why: "low_confidence", p: Math.max(p, 1 - p), value: p >= 0.5 };
}
/** choice: the chosen option when its probability clears t (falls back to `confidence` when no probabilities came back). */
export function readChoice<K extends string>(a: DecisionAnswer | undefined, options: readonly K[], t = DECISIONS_DEFAULT_THRESHOLD): Settled<K> {
  if (!a) return { settled: false, why: "missing", p: null }; if (a.type === "refusal") return { settled: false, why: "refusal", p: null };
  if (a.type !== "choice" || !options.includes(a.choice as K)) return { settled: false, why: "malformed", p: null };
  const probs = a.probabilities && typeof a.probabilities === "object" ? a.probabilities : null;
  const p = probs ? prob(probs[a.choice]) ?? Math.max(0, ...probList(probs)) : prob(a.confidence);
  if (p === null) return { settled: false, why: "malformed", p: null };
  return p >= t ? { settled: true, value: a.choice as K, p } : { settled: false, why: "low_confidence", p, value: a.choice as K };
}
/** score: the most likely level (0-based) when its probability clears t; `weighted` is Exa's 0-based weighted score. */
export function readScore(a: DecisionAnswer | undefined, levels: number, t = DECISIONS_DEFAULT_THRESHOLD): Settled<{ level: number; weighted: number }> {
  if (!a) return { settled: false, why: "missing", p: null }; if (a.type === "refusal") return { settled: false, why: "refusal", p: null };
  if (a.type !== "score" || typeof a.score !== "number" || !Number.isFinite(a.score)) return { settled: false, why: "malformed", p: null };
  const ps = probList(a.probabilities).slice(0, levels); const weighted = Math.max(0, Math.min(levels - 1, a.score));
  let level = Math.round(weighted); let p: number | null = prob(a.confidence);
  if (ps.length === levels) { level = ps.indexOf(Math.max(...ps)); p = ps[level]; }
  if (p === null) return { settled: false, why: "malformed", p: null };
  return p >= t ? { settled: true, value: { level, weighted }, p } : { settled: false, why: "low_confidence", p, value: { level, weighted } };
}

/** Exa Search/Contents. Every call passes through the budget guard with a stable operation key. */
export class Exa {
  constructor(private key: string, private guard: BudgetGuard, private base = "https://api.exa.ai", readonly decisions: DecisionsConfig = DECISIONS_OFF) {}
  private async post(path: string, body: unknown) {
    const r = await fetch(this.base + path, { method: "POST", headers: { "x-api-key": this.key, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.status >= 400 && r.status < 500) throw new ProviderRejected(r.status, `exa_${r.status}`);
    if (!r.ok) throw new Error(`exa_${r.status}`);
    return r.json() as Promise<{ results: ExaResult[]; requestId?: string; costDollars?: { total?: number }; decisions?: Partial<DecisionsResponse> }>;
  }
  search(opKey: string, s: ExaSearch): Promise<ExaResult[]> { return this.run(opKey, s).then((r) => r.results); }
  /** A search that also asks Exa Decisions questions about its results. Highlights are always requested (answers come from them). */
  async searchDecide(opKey: string, s: ExaSearch, decisions: DecisionsRequest): Promise<DecidedSearch> {
    validateDecisions(decisions);
    return this.run(opKey, { ...s, highlights: true, highlightsPerUrl: s.highlightsPerUrl ?? 3 }, decisions);
  }
  private run(opKey: string, s: ExaSearch, decisions?: DecisionsRequest): Promise<DecidedSearch> {
    const n = Math.min(s.numResults ?? 8, Math.min(25, s.cap ?? 10));
    const per = s.type === "deep" ? EXA_PRICES["search.deep"] : s.type === "fast" ? EXA_PRICES["search.fast"] : EXA_PRICES["search.auto"];
    const est = per + (s.text || s.highlights ? n * EXA_PRICES["contents.text_per_page"] * (s.text && s.highlights ? 2 : 1) : 0);
    return this.guard.spend(opKey, `search.${s.type ?? "auto"}${decisions ? "+decisions" : ""}`, est, async () => {
      const body: Record<string, unknown> = { query: s.query, numResults: n, type: s.type ?? "auto" };
      if (s.category) body.category = s.category;
      if (s.includeDomains) body.includeDomains = s.includeDomains;
      if (s.excludeDomains) body.excludeDomains = s.excludeDomains;
      if (s.startPublishedDate) body.startPublishedDate = s.startPublishedDate;
      if (s.text || s.highlights) body.contents = { ...(s.text ? { text: { maxCharacters: 4000 } } : {}), ...(s.highlights ? { highlights: { numSentences: 3, highlightsPerUrl: Math.max(1, Math.min(5, s.highlightsPerUrl ?? 2)) } } : {}) };
      if (decisions) body.decisions = decisions;
      const d = await this.post("/search", body);
      return { result: { results: d.results ?? [], answers: (d.decisions?.answers ?? {}) as Record<string, DecisionAnswer> }, actualUsd: d.costDollars?.total, providerRequestId: d.requestId };
    });
  }
  contents(opKey: string, urls: string[], extras?: { imageLinks?: number; links?: number }): Promise<ExaResult[]> {
    const list = urls.slice(0, 10);
    return this.guard.spend(opKey, "contents.text", list.length * EXA_PRICES["contents.text_per_page"], async () => {
      const d = await this.post("/contents", { urls: list, text: { maxCharacters: 8000 }, ...(extras ? { extras } : {}) });
      return { result: d.results ?? [], actualUsd: d.costDollars?.total, providerRequestId: d.requestId };
    });
  }
}
