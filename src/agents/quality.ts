import type { Db } from "../lib/db";
import { ROLES, assertOwns } from "./roles";

interface EvRow { id: string; kind: string; claim: string; supporting_passage: string | null; entity_match: string; verification: string; source_id: string | null;
  published_at: string | null; sources: { url: string; family_key: string; domain: string; title: string | null; origin_class?: string } | null; desk_jobs: { desk_id: string } | null }

export type BriefState = "complete" | "partial" | "ambiguous" | "sparse" | "failed";

/**
 * Quality gate (blueprint §4 C.5–9), deterministic first: dedupe story families, require an exact passage for facts,
 * only matched-entity facts become 'supported', unknown stays unknown. Then writes the brief (Fact-checker owns briefs).
 * No scores, ranks, probabilities, or unverified stats are produced.
 */
const LABEL: Record<string, string> = { owned: "Owned", profile: "Owned profile", directory: "Directory listing", paid: "Paid (press wire)", syndicated: "Syndicated", earned_reported: "Earned", earned_contributed: "Earned (contributed)", partner: "Partner", self_supplied: "From your file (your own claim)", unknown: "Unlabelled" };

export async function qualityGateAndBrief(db: Db, scanId: string, ctx: { gaps: string[]; deskStates: Record<string, string>; ambiguous: boolean; subjectName: string | null }) {
  const role = ROLES.fact_checker; assertOwns(role, "evidence_items"); assertOwns(role, "briefs");
  const rows = await db.select<EvRow>("evidence_items", `scan_id=eq.${scanId}&select=id,kind,claim,supporting_passage,entity_match,verification,source_id,published_at,sources(url,family_key,domain,title,origin_class),desk_jobs(desk_id)&order=created_at.asc&limit=500`);
  const seenFamily = new Set<string>(); const supported: string[] = []; const keep: EvRow[] = []; let duplicates = 0;
  for (const r of rows) {
    const fam = r.sources?.family_key;
    const famKey = fam ? `${r.desk_jobs?.desk_id}:${fam}` : r.id;
    if (fam && seenFamily.has(famKey)) { duplicates++; continue; }
    if (fam) seenFamily.add(famKey);
    const ok = (r.kind === "fact" || r.kind === "quote") && !!r.supporting_passage && !!r.source_id && r.entity_match === "matched" && r.verification !== "contradicted";
    if (ok && r.verification !== "supported") supported.push(r.id);
    keep.push(ok ? { ...r, verification: "supported" } : r);
  }
  if (supported.length) await db.update("evidence_items", `id=in.(${supported.join(",")})`, { verification: "supported" });

  const pick = (desk: string, pred: (r: EvRow) => boolean = () => true) => keep.filter((r) => r.desk_jobs?.desk_id === desk && pred(r))
    .map((r) => ({ evidence_id: r.id, claim: r.claim, passage: r.supporting_passage, url: r.sources?.url ?? null, source_title: r.sources?.title ?? null,
      published_at: r.published_at, verification: r.verification, entity_match: r.entity_match, origin: r.sources?.origin_class ?? "unknown", label: LABEL[r.sources?.origin_class ?? "unknown"] ?? "Unlabelled" }));
  const identity = pick("identity");
  const OWNED = ["owned", "profile", "directory"];
  const coverage = pick("coverage", (r) => r.verification === "supported" && !OWNED.includes(r.sources?.origin_class ?? ""));
  const presence = pick("coverage", (r) => r.verification === "supported" && OWNED.includes(r.sources?.origin_class ?? ""));
  const work = pick("work_evidence", (r) => r.verification === "supported");
  const routes = pick("opportunity");
  const comparables = pick("comparable");
  const [scanRow] = await db.select<{ subject_id: string | null }>("scans", `id=eq.${scanId}&select=subject_id`);
  const ids = scanRow?.subject_id ? await db.select<{ kind: string; url: string | null; value: string | null; match_basis: string; state: string }>("identities",
    `subject_id=eq.${scanRow.subject_id}&state=in.(confirmed,candidate)&select=kind,url,value,match_basis,state&order=confidence.desc&limit=20`) : [];
  const opps = await db.select<{ id: string; name: string; url: string | null; readiness: string }>("opportunities", `scan_id=eq.${scanId}&select=id,name,url,readiness&limit=20`);

  const researched = Object.values(ctx.deskStates).some((s) => s === "succeeded" || s === "partial");
  const anyFailed = Object.values(ctx.deskStates).some((s) => s === "failed" || s === "skipped");
  const findings = identity.length + coverage.length + work.length + ids.filter((i) => i.state === "confirmed").length;
  const state: BriefState = !researched ? "failed" : ctx.ambiguous ? "ambiguous" : findings === 0 ? "sparse" : anyFailed ? "partial" : "complete";

  const content = {
    subject: ctx.subjectName,
    sections: {
      identity, identities: { confirmed: ids.filter((i) => i.state === "confirmed"), uncertain: ids.filter((i) => i.state === "candidate") }, coverage, presence, work,
      routes: opps.map((o) => ({ opportunity_id: o.id, name: o.name, url: o.url, readiness: o.readiness, note: "Candidate route: rules, fees and deadline not yet checked." })),
      route_evidence: routes, comparables,
    },
    checked: ctx.deskStates,
    gaps: [...new Set(ctx.gaps)],
    dedupe: { duplicates_removed: duplicates },
    disclaimers: ["Findings are what this pass could verify from public sources, with links. Nothing here is a guarantee of coverage or placement.",
      "An empty section means nothing was verified in this pass, not that nothing exists."],
  };
  const evidenceIds = [...identity, ...coverage, ...presence, ...work, ...routes, ...comparables].map((e) => e.evidence_id);
  const existing = await db.select<{ version: number }>("briefs", `scan_id=eq.${scanId}&select=version&order=version.desc&limit=1`);
  const [brief] = await db.insert<{ id: string }>("briefs", { scan_id: scanId, version: (existing[0]?.version ?? 0) + 1, state, content, evidence_ids: evidenceIds });
  return { briefId: brief.id, state, counts: { identity: identity.length, coverage: coverage.length, presence: presence.length, work: work.length, routes: opps.length, comparables: comparables.length, duplicates } };
}
