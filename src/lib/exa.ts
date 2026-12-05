import { BudgetGuard, EXA_PRICES, ProviderRejected } from "./budget";

export interface ExaResult { image?: string | null; extras?: { imageLinks?: string[] }; id?: string; url: string; title?: string | null; publishedDate?: string | null; author?: string | null; text?: string; highlights?: string[] }
export interface ExaSearch { query: string; numResults?: number; /** results ceiling (default 10; Exa bills 1-25 results at one price) */ cap?: number; type?: "auto" | "fast" | "deep"; category?: string; includeDomains?: string[]; excludeDomains?: string[]; startPublishedDate?: string; text?: boolean; highlights?: boolean; /** highlight passages per result (default 2) */ highlightsPerUrl?: number }

// ---------- Exa as evidence (EXA_DECISIONS flag; reworked 2026-12-04) ----------
// Exa Decisions (typed yes/no/score answers from search highlights) was wired in on 2026-12-04 and then retired the same
// day: in a live test of 27 checks it settled 1 to 3, leaned worse than the StaRouter judge on eligibility, and answered
// from a stale index (a for-sale domain called live). Exa is now an EVIDENCE provider only: dated highlights and URLs from a
// place's own site, read alongside a live fetch by the judge (agents/firm/evidence.ts). Exa never sets a status, skips a
// match or rates a fit. The flag keeps its name: EXA_DECISIONS="off" turns the evidence path off (old paths only).
export interface DecisionsConfig { on: boolean; fitMax: number; matchMax: number }
export const DECISIONS_OFF: DecisionsConfig = { on: false, fitMax: 0, matchMax: 0 };
export interface DecisionsEnv { EXA_DECISIONS?: string; EXA_DECISIONS_FIT_MAX?: string; EXA_DECISIONS_MATCH_MAX?: string }
/** EXA_DECISIONS: anything but "off" = on. EXA_DECISIONS_FIT_MAX: places per fit sweep read through the evidence path
 * (default 0 = the fit sweep stays on the old judge path: in the 2026-12-04 lab rerun with a stand-in judge the evidence
 * prompt scored 6 to 7 of 11 against 7 to 8 for the old prompt with the same judge, so it is opt-in until a StaRouter A/B
 * shows it is at least as good). EXA_DECISIONS_MATCH_MAX: new matches per match-plan run given an open check (default 20). */
export function decisionsConfig(env: DecisionsEnv | null | undefined): DecisionsConfig {
  const on = String(env?.EXA_DECISIONS ?? "").trim().toLowerCase() !== "off";
  const n = (v: unknown, d: number) => { if (v === undefined || v === null || String(v).trim() === "") return d; const m = Number(v); return Number.isInteger(m) && m >= 0 ? Math.min(m, 200) : d; };
  return { on, fitMax: n(env?.EXA_DECISIONS_FIT_MAX, 0), matchMax: n(env?.EXA_DECISIONS_MATCH_MAX, 20) };
}

/** Host without www, lowercased; "" when not a URL. */
export const hostOfUrl = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
/** Results from one site (the host or a subdomain of it). Evidence about a place counts only from its own site. */
export const onSite = (results: ExaResult[], host: string) => (host ? results.filter((r) => { const h = hostOfUrl(r.url); return h === host || h.endsWith(`.${host}`); }) : []);
/** No em or en dashes in customer-facing copy (same rule as copy.ts undash). */
export const undash = (s: string) => s.replace(/\s*[\u2014\u2015]\s*/g, ". ").replace(/(\d)\s*\u2013\s*(\d)/g, "$1 to $2").replace(/\s*[\u2012\u2013]\s*/g, ", ");

/** Exa Search/Contents. Every call passes through the budget guard with a stable operation key. */
export class Exa {
  constructor(private key: string, private guard: BudgetGuard, private base = "https://api.exa.ai", readonly decisions: DecisionsConfig = DECISIONS_OFF) {}
  private async post(path: string, body: unknown) {
    const r = await fetch(this.base + path, { method: "POST", headers: { "x-api-key": this.key, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.status >= 400 && r.status < 500) throw new ProviderRejected(r.status, `exa_${r.status}`);
    if (!r.ok) throw new Error(`exa_${r.status}`);
    return r.json() as Promise<{ results: ExaResult[]; requestId?: string; costDollars?: { total?: number } }>;
  }
  search(opKey: string, s: ExaSearch): Promise<ExaResult[]> {
    const n = Math.min(s.numResults ?? 8, Math.min(25, s.cap ?? 10));
    const per = s.type === "deep" ? EXA_PRICES["search.deep"] : s.type === "fast" ? EXA_PRICES["search.fast"] : EXA_PRICES["search.auto"];
    const est = per + (s.text || s.highlights ? n * EXA_PRICES["contents.text_per_page"] * (s.text && s.highlights ? 2 : 1) : 0);
    return this.guard.spend(opKey, `search.${s.type ?? "auto"}`, est, async () => {
      const body: Record<string, unknown> = { query: s.query, numResults: n, type: s.type ?? "auto" };
      if (s.category) body.category = s.category;
      if (s.includeDomains) body.includeDomains = s.includeDomains;
      if (s.excludeDomains) body.excludeDomains = s.excludeDomains;
      if (s.startPublishedDate) body.startPublishedDate = s.startPublishedDate;
      if (s.text || s.highlights) body.contents = { ...(s.text ? { text: { maxCharacters: 4000 } } : {}), ...(s.highlights ? { highlights: { numSentences: 3, highlightsPerUrl: Math.max(1, Math.min(5, s.highlightsPerUrl ?? 2)) } } : {}) };
      const d = await this.post("/search", body);
      return { result: d.results ?? [], actualUsd: d.costDollars?.total, providerRequestId: d.requestId };
    });
  }
  /** Exa Answer (an AI answer engine grounded in Exa search): the answer text and the pages it cites. Budget guarded. */
  answer(opKey: string, query: string): Promise<{ answer: string; citations: { url: string; title?: string | null }[] }> {
    return this.guard.spend(opKey, "answer", EXA_PRICES.answer, async () => {
      const r = await fetch(this.base + "/answer", { method: "POST", headers: { "x-api-key": this.key, "content-type": "application/json" }, body: JSON.stringify({ query, text: false }) });
      if (r.status >= 400 && r.status < 500) throw new ProviderRejected(r.status, `exa_${r.status}`);
      if (!r.ok) throw new Error(`exa_${r.status}`);
      const d = (await r.json()) as { answer?: unknown; citations?: { url: string; title?: string | null }[]; requestId?: string; costDollars?: { total?: number } };
      return { result: { answer: typeof d.answer === "string" ? d.answer : JSON.stringify(d.answer ?? ""), citations: (d.citations ?? []).filter((c) => c && typeof c.url === "string") },
        actualUsd: d.costDollars?.total, providerRequestId: d.requestId };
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
