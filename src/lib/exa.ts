import { BudgetGuard, EXA_PRICES, ProviderRejected } from "./budget";

export interface ExaResult { image?: string | null; extras?: { imageLinks?: string[] }; id?: string; url: string; title?: string | null; publishedDate?: string | null; author?: string | null; text?: string; highlights?: string[] }
export interface ExaSearch { query: string; numResults?: number; /** results ceiling (default 10; Exa bills 1-25 results at one price) */ cap?: number; type?: "auto" | "fast" | "deep"; category?: string; includeDomains?: string[]; excludeDomains?: string[]; startPublishedDate?: string; text?: boolean; highlights?: boolean }

/** Exa Search/Contents. Every call passes through the budget guard with a stable operation key. */
export class Exa {
  constructor(private key: string, private guard: BudgetGuard, private base = "https://api.exa.ai") {}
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
      if (s.text || s.highlights) body.contents = { ...(s.text ? { text: { maxCharacters: 4000 } } : {}), ...(s.highlights ? { highlights: { numSentences: 3, highlightsPerUrl: 2 } } : {}) };
      const d = await this.post("/search", body);
      return { result: d.results ?? [], actualUsd: d.costDollars?.total, providerRequestId: d.requestId };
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
