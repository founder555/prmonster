import type { Db } from "../lib/db";
import type { DecidedSearch, DecisionsRequest, Exa, ExaResult, ExaSearch } from "../lib/exa";
import type { Llm, JsonRequest } from "../lib/llm";
import { ROLES, assertOwns, assertTool, type Role, type RoleId } from "./roles";
import { canonicalize } from "./sources";
import { condenseEvidence } from "./condense";

export type DeskId = "identity" | "coverage" | "work_evidence" | "opportunity" | "comparable";
export interface Subject { scanId: string; subjectId: string | null; inputKind: "url" | "name" | "work"; input: string; host?: string; name?: string; aliases: string[]; themes: string[]; anchor?: string; anchors?: string[];
  /** File scans: what the customer's own file says (self-supplied, used to tell same-name results apart; never proof). */
  fileContext?: string }
export interface Limits { maxIterations: number; maxSources: number; maxProviderCalls: number }

export interface EvidenceDraft {
  kind: "fact" | "inference" | "gap" | "opportunity" | "quote";
  claim: string; passage?: string; url?: string; title?: string | null; publishedAt?: string | null;
  originClass?: string; entityMatch?: "matched" | "namesake" | "ambiguous" | "unknown";
  verification?: "unverified" | "supported" | "contradicted" | "unknown"; retrievedVia?: string;
}
export interface IdentityDraft { kind: "domain" | "profile" | "work" | "alias"; url?: string; value?: string; matchBasis: string; confidence: number; state: "candidate" | "confirmed" | "namesake" }
export interface OpportunityDraft { kind: string; name: string; url?: string; eligibility?: string; contactRoute?: string; evidenceUrl?: string }
export interface DeskOutput {
  state: "succeeded" | "partial" | "skipped" | "failed";
  summary: string; evidence: EvidenceDraft[]; identities?: IdentityDraft[]; opportunities?: OpportunityDraft[];
  subjectPatch?: { displayName?: string; kind?: string; aliases?: string[]; themes?: string[] }; gaps: string[];
  candidates?: IdentityCandidate[];
}
export interface IdentityCandidate { name: string; what: string; url: string; source: string; role?: string; org?: string; place?: string; born?: string; same_as?: number | null; type?: "person" | "organisation" | "product" | "work" | "other" }

/** Tool handle bound to one role: every call is checked against the role's allowlist and call budget. */
export class DeskTools {
  private calls = 0;
  constructor(private role: Role, private exa: Exa | null, private llm: Llm, private limits: Limits, private opPrefix: string) {}
  get research() { return this.exa !== null; }
  get reasoning() { return this.llm.configured; }
  private tick() { if (++this.calls > this.limits.maxProviderCalls) throw new Error("desk_call_limit"); return this.calls; }
  async search(s: ExaSearch): Promise<ExaResult[]> {
    assertTool(this.role, "exa.search"); if (!this.exa) return [];
    return this.exa.search(`${this.opPrefix}:s${this.tick()}`, { ...s, numResults: Math.min(s.numResults ?? 8, this.limits.maxSources) });
  }
  /** Exa Decisions is on for this run (EXA_DECISIONS); `threshold` is the probability an answer needs to settle. */
  get decisions() { return this.exa?.decisions.on ? { threshold: this.exa.decisions.threshold } : null; }
  /** One search that also answers typed questions about its results (same call budget as search). */
  async searchDecide(s: ExaSearch, d: DecisionsRequest): Promise<DecidedSearch> {
    assertTool(this.role, "exa.search"); if (!this.exa) return { results: [], answers: {} };
    return this.exa.searchDecide(`${this.opPrefix}:s${this.tick()}`, { ...s, numResults: Math.min(s.numResults ?? 8, this.limits.maxSources) }, d);
  }
  async contents(urls: string[]): Promise<ExaResult[]> {
    assertTool(this.role, "exa.contents"); if (!this.exa || urls.length === 0) return [];
    return this.exa.contents(`${this.opPrefix}:c${this.tick()}`, urls.slice(0, this.limits.maxSources));
  }
  async json<T>(req: JsonRequest) { assertTool(this.role, "llm.json"); this.tick(); return this.llm.json<T>(req); }
}

export interface Desk { id: DeskId; role: RoleId; limits: Limits; run(subject: Subject, tools: DeskTools): Promise<DeskOutput> }

export interface RunDeps { db: Db; exa: Exa | null; llm: Llm; attempt: number; traceId: string; /** a second run of the same desk on a scan (e.g. after the identity pick) */ runKey?: string }

/** Runs a desk under its role, then persists only the records that role owns. Idempotent per (scan, desk). */
export async function runDesk(desk: Desk, subject: Subject, deps: RunDeps): Promise<DeskOutput & { jobId: string }> {
  const role = ROLES[desk.role];
  const opKey = `${subject.scanId}:${desk.id}${deps.runKey ? `:${deps.runKey}` : ""}`;
  const [job] = await deps.db.insert<{ id: string; state: string; output: DeskOutput | null }>("desk_jobs", {
    scan_id: subject.scanId, desk_id: desk.id, operation_key: opKey, state: "running", attempts: deps.attempt + 1,
    max_iterations: desk.limits.maxIterations, max_sources: desk.limits.maxSources, trace_id: deps.traceId, started_at: new Date().toISOString(),
  }, { upsertOn: "operation_key" });
  const tools = new DeskTools(role, deps.exa, deps.llm, desk.limits, `${opKey}:a${deps.attempt}`);
  let out: DeskOutput;
  try { out = await desk.run(subject, tools); }
  catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.startsWith("budget_denied")) {
      out = { state: "partial", summary: "Stopped at the research budget limit.", evidence: [], gaps: [`Budget limit reached (${msg}).`] };
    } else {
      await deps.db.update("desk_jobs", `id=eq.${job.id}`, { state: "failed", error: msg.slice(0, 500), finished_at: new Date().toISOString() });
      throw e;
    }
  }
  out = { ...out, evidence: await condenseEvidence(out.evidence, subject, deps.llm) };
  await persist(desk, role, subject, job.id, out, deps.db);
  await deps.db.update("desk_jobs", `id=eq.${job.id}`, { state: out.state, output: { summary: out.summary, gaps: out.gaps, counts: { evidence: out.evidence.length } }, finished_at: new Date().toISOString() });
  return { ...out, jobId: job.id };
}

async function persist(desk: Desk, role: Role, subject: Subject, jobId: string, out: DeskOutput, db: Db) {
  if (out.identities?.length && subject.subjectId) {
    assertOwns(role, "identities");
    await db.insert("identities", out.identities.map((i) => ({ subject_id: subject.subjectId, kind: i.kind, url: i.url ?? null, value: i.value ?? null,
      match_basis: i.matchBasis, confidence: Math.max(0, Math.min(1, i.confidence)), state: i.state })), { upsertOn: "subject_id,kind,url", ignoreDuplicates: true });
  }
  assertOwns(role, "evidence_items");
  await db.delete("evidence_items", `desk_job_id=eq.${jobId}`); // retry-safe: replace this job's evidence
  if (out.evidence.length) {
    const urls = [...new Set(out.evidence.map((e) => e.url).filter((u): u is string => !!u))];
    const srcIds = new Map<string, string>();
    if (urls.length) {
      assertOwns(role, "sources");
      const byUrl = new Map(out.evidence.filter((e) => e.url).map((e) => [e.url!, e]));
      const rows = urls.map((u) => { const c = canonicalize(u); const e = byUrl.get(u)!;
        return { url: u, canonical_url: c.canonical, family_key: c.family, domain: c.domain, title: e.title ?? null, published_at: safeDate(e.publishedAt), origin_class: e.originClass ?? "unknown" }; });
      const saved = await db.insert<{ id: string; url: string }>("sources", rows, { upsertOn: "url" });
      for (const s of saved) srcIds.set(s.url, s.id);
    }
    const ev = out.evidence
      .filter((e) => !((e.kind === "fact" || e.kind === "quote") && (!e.passage || !e.url))) // DB enforces too
      .map((e) => ({ scan_id: subject.scanId, subject_id: subject.subjectId, desk_job_id: jobId, source_id: e.url ? srcIds.get(e.url) ?? null : null,
        kind: e.kind, origin: "source", claim: e.claim.slice(0, 1000), supporting_passage: e.passage?.slice(0, 2000) ?? null,
        entity_match: e.entityMatch ?? "unknown", verification: e.verification ?? "unverified", published_at: safeDate(e.publishedAt), retrieved_via: e.retrievedVia ?? null }));
    if (ev.length) await db.insert("evidence_items", ev);
  }
  if (out.opportunities?.length) {
    assertOwns(role, "opportunities");
    await db.insert("opportunities", out.opportunities.map((o) => ({ scan_id: subject.scanId, kind: o.kind, name: o.name.slice(0, 300), url: o.url ?? null,
      readiness: "research_candidate", eligibility: o.eligibility ?? null, contact_route: o.contactRoute ?? null, automation_status: "unknown" })));
  }
}
const safeDate = (d?: string | null) => { if (!d) return null; const t = Date.parse(d); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
