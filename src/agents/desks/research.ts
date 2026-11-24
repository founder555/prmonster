import type { Desk, DeskOutput, EvidenceDraft, OpportunityDraft } from "../desk";
import { highlightEvidence, hostOf, label, mentionsSubject, originOf } from "./common";

const notConnected = (what: string): DeskOutput => ({ state: "skipped", summary: "Research provider not connected.", evidence: [], gaps: [`${what} not checked: public research is not connected yet.`] });

/** Coverage/citation researcher: reporting, contributions, appearances. Only pages that actually mention the subject count. */
export const coverageDesk: Desk = {
  id: "coverage", role: "scout", limits: { maxIterations: 2, maxSources: 10, maxProviderCalls: 2 },
  async run(s, t) {
    if (!t.research) return notConnected("Coverage");
    const exclude = s.host ? [s.host] : undefined;
    // A visitor-picked anchor means namesakes exist: add what the chosen page says they do.
    const ctx = s.anchor && s.themes.length ? " " + s.themes.slice(0, 2).join(" ") : "";
    const hits = await t.search({ query: `"${label(s)}"${ctx}`, numResults: 10, type: "auto", highlights: true, excludeDomains: exclude });
    const matched = hits.filter((h) => mentionsSubject(h, s));
    const evidence: EvidenceDraft[] = matched.flatMap((h) => highlightEvidence(h, s, "fact", originOf(h.url, s), "exa.search"));
    const gaps = matched.length ? [] : [`No third-party pages mentioning ${label(s)} were found in this pass. That is not proof of zero coverage.`];
    return { state: "succeeded", summary: `${matched.length} pages mention the subject (of ${hits.length} checked)`, evidence, gaps };
  },
};

/** Work/evidence researcher: source-backed facts about the work from owned pages. */
export const workEvidenceDesk: Desk = {
  id: "work_evidence", role: "archivist", limits: { maxIterations: 2, maxSources: 6, maxProviderCalls: 2 },
  async run(s, t) {
    if (!t.research) return notConnected("Work evidence");
    if (!s.host) return { state: "partial", summary: "No owned site to read.", evidence: [], gaps: ["Without an owned site, work facts rely on third-party pages only."] };
    const hits = await t.search({ query: `${label(s)} projects work about`, numResults: 6, type: "auto", highlights: true, includeDomains: [s.host] });
    const evidence = hits.flatMap((h) => highlightEvidence(h, s, "fact", "owned", "exa.search"));
    return { state: "succeeded", summary: `${hits.length} owned pages read`, evidence, gaps: hits.length ? [] : ["Owned site pages were not indexed by the research provider."] };
  },
};

/** Opportunity scout: candidate routes. Always 'research_candidate' until current rules are fetched and checked. */
export const opportunityDesk: Desk = {
  id: "opportunity", role: "matcher", limits: { maxIterations: 2, maxSources: 8, maxProviderCalls: 2 },
  async run(s, t) {
    if (!t.research) return notConnected("Opportunities");
    const topic = s.themes[0] ?? label(s);
    const hits = await t.search({ query: `${topic} call for contributors OR podcast guests OR speaker applications`, numResults: 8, type: "auto", highlights: true });
    const opportunities: OpportunityDraft[] = hits.map((h) => ({ kind: "route", name: h.title ?? hostOf(h.url), url: h.url, evidenceUrl: h.url }));
    const evidence = hits.flatMap((h) => highlightEvidence(h, s, "opportunity", "unknown", "exa.search").slice(0, 1));
    return { state: "succeeded", summary: `${hits.length} candidate routes (unchecked)`, evidence, opportunities,
      gaps: ["Routes are candidates: eligibility, fees and deadlines are checked before any is called ready."] };
  },
};

/** Comparable-case researcher: genuinely similar work and the channels it used. */
export const comparableDesk: Desk = {
  id: "comparable", role: "beat_researcher", limits: { maxIterations: 1, maxSources: 5, maxProviderCalls: 1 },
  async run(s, t) {
    if (!t.research) return notConnected("Comparable cases");
    const topic = s.themes[0] ?? label(s);
    const hits = await t.search({ query: `interview OR profile OR feature ${topic}`, numResults: 5, type: "auto", highlights: true, excludeDomains: s.host ? [s.host] : undefined });
    const evidence = hits.flatMap((h) => highlightEvidence(h, s, "inference", "unknown", "exa.search").slice(0, 1))
      .map((e) => ({ ...e, claim: `Comparable visibility example: ${e.title ?? e.url}`, entityMatch: "unknown" as const }));
    return { state: "succeeded", summary: `${hits.length} comparable examples`, evidence, gaps: [] };
  },
};
