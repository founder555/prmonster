import type { Profile } from "./brief";

/**
 * Hard eligibility gates (Exa Decisions rework, 2026-12-04). The judge (StaRouter) extracts the hard requirements a place
 * states (how many legal entities, which countries, co-funding, fees, founders, entity type), each with a quote copied
 * from the page. Our code, never a model, checks them against the subject:
 *   fail     the requirement rules the subject out, AND its quote is on a page we fetched live today
 *   unknown  we cannot tell (the subject fact is not known, the value does not parse, or the quote is only on an
 *            indexed copy): the place stays, its fit is capped and the reason names the condition
 *   pass     the subject meets it
 * A gate never fails on an indexed copy alone: stale evidence can make us careful, never make us drop a place.
 * Country names come from Intl.DisplayNames (built in); the EU member list is the only list kept here.
 */
export const REQ_KINDS = ["min_legal_entities", "countries", "co_funding", "fee", "min_founders", "entity_type", "stage", "other"] as const;
export type ReqKind = (typeof REQ_KINDS)[number];
export interface Requirement { kind: ReqKind; value: string; quote: string }
export type QuoteSource = "live" | "indexed" | null;
export interface GateResult { kind: ReqKind; status: "pass" | "fail" | "unknown"; why: string; quote: string; source: QuoteSource }

/** What we know about the subject for the gates. null = not known (the gate cannot fail on it). */
export interface SubjectFacts { entity_kind: string; countries: string[]; legal_entities: number | null; founders: number | null; cofund_ok: boolean | null; can_pay: boolean | null }

const EU = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
const ALIASES: Record<string, string> = { uk: "GB", "great britain": "GB", britain: "GB", england: "GB", usa: "US", "united states of america": "US", america: "US", greece: "GR", "czech republic": "CZ", holland: "NL", "the netherlands": "NL", "south korea": "KR", uae: "AE" };
let NAMES: Map<string, string> | null = null;
/** English country name (lowercase) to ISO code, built once from Intl.DisplayNames over every two-letter code. */
function names(): Map<string, string> {
  if (NAMES) return NAMES; NAMES = new Map(Object.entries(ALIASES));
  const dn = new Intl.DisplayNames(["en"], { type: "region" }); const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const a of A) for (const b of A) { const code = a + b; let n: string | undefined; try { n = dn.of(code); } catch { n = undefined; } if (n && n !== code && !/unknown/i.test(n)) NAMES.set(n.toLowerCase(), code); }
  return NAMES;
}
/** ISO codes named in free text ("EU member states", "Cyprus or Greece", "CY"). Empty when nothing parses. */
export function countriesIn(text: string): string[] {
  const t = ` ${String(text).toLowerCase().replace(/[^a-z\s'-]/g, " ").replace(/\s+/g, " ")} `; const out = new Set<string>();
  if (/\b(eu|european union|eu member states?|member states? of the (eu|european union)|eu countries|eu-27|eu27)\b/.test(t) || / member states? /.test(t)) EU.forEach((c) => out.add(c));
  for (const [n, c] of names()) if (n.length > 3 && t.includes(` ${n} `)) out.add(c);
  return [...out];
}
const num = (s: string) => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(s)); return m ? Number(m[1].replace(",", ".")) : null; };
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const count = (s: string) => num(s) ?? WORDS[(/\b(one|two|three|four|five|six)\b/i.exec(s)?.[1] ?? "").toLowerCase()] ?? null;

/** Facts the brief already holds: entity kind and regions. A single company, person or project is one legal entity. */
export function subjectFacts(profile: Pick<Profile, "entity_kind" | "regions"> | null | undefined, extra: Partial<SubjectFacts> = {}): SubjectFacts {
  const kind = String(profile?.entity_kind ?? "unknown");
  const countries = (profile?.regions ?? []).flatMap((r) => countriesIn(r)).filter((c, i, a) => a.indexOf(c) === i);
  return { entity_kind: kind, countries, legal_entities: ["company", "person", "project", "creative_work"].includes(kind) ? 1 : null, founders: null, cofund_ok: null, can_pay: null, ...extra };
}

/** Checks each requirement against the subject. `sourceOf` says where the requirement's quote was found (live page, indexed copy, nowhere). Pure. */
export function checkGates(reqs: Requirement[], f: SubjectFacts, sourceOf: (quote: string) => QuoteSource): GateResult[] {
  const out: GateResult[] = [];
  for (const r of reqs ?? []) {
    if (!r || !REQ_KINDS.includes(r.kind)) continue;
    const source = r.quote ? sourceOf(r.quote) : null; const quote = String(r.quote ?? "").slice(0, 240);
    const res = (status: GateResult["status"], why: string): GateResult => ({ kind: r.kind, status, why, quote, source });
    let g: GateResult;
    switch (r.kind) {
      case "min_legal_entities": { const n = count(r.value);
        g = n === null ? res("unknown", `needs ${r.value}`) : f.legal_entities === null ? res("unknown", `needs ${n} legal entities`) : n > f.legal_entities ? res("fail", `needs ${n} independent legal entities; the subject is ${f.legal_entities}`) : res("pass", "entity count met"); break; }
      case "min_founders": { const n = count(r.value);
        g = n === null || f.founders === null ? res("unknown", `needs at least ${n ?? r.value} founders`) : n > f.founders ? res("fail", `needs at least ${n} founders; the subject has ${f.founders}`) : res("pass", "founders met"); break; }
      case "countries": { const allowed = countriesIn(r.value);
        g = !allowed.length || !f.countries.length ? res("unknown", `open to ${r.value}`) : f.countries.some((c) => allowed.includes(c)) ? res("pass", "country eligible") : res("fail", `open to ${r.value} only; the subject is in ${f.countries.join(", ")}`); break; }
      case "co_funding": { const pct = num(r.value);
        g = pct === 0 ? res("pass", "no co-funding") : f.cofund_ok === false ? res("fail", `needs ${pct ?? r.value}% co-funding`) : f.cofund_ok ? res("pass", "co-funding possible") : res("unknown", `needs ${pct !== null ? `${pct}%` : r.value} co-funding`); break; }
      case "fee": { const amt = num(r.value);
        g = !amt ? res("pass", "free") : f.can_pay === false ? res("fail", `costs ${r.value}`) : res("pass", `costs ${r.value}`); break; } // a fee is shown, never a fit cap
      case "entity_type": g = /^(none|any|not required|no|n\/a|anyone|open to all)\b/i.test(r.value.trim()) ? res("pass", "no entity type required") : res("unknown", `open to ${r.value}`); break;
      default: g = res("pass", String(r.value).slice(0, 120)); // stage and other: shown in the reason, never gated
    }
    // A fail needs a quote on a page we fetched live today. Indexed only (or not found) = we are careful, not decisive.
    if (g.status === "fail" && source !== "live") g = { ...g, status: "unknown", why: `${g.why} (seen only on ${source === "indexed" ? "an indexed copy" : "no page we read"})` };
    out.push(g);
  }
  return out;
}
/** Gates that cap a fit at 3 ("plausible but unproven") when unknown. Fees, stage and other never cap. */
export const CAPPING: ReqKind[] = ["min_legal_entities", "min_founders", "countries", "co_funding", "entity_type"];
