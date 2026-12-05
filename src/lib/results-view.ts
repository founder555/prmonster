/**
 * Rows for Results (Placement Proof, and AI answers on Pro). Read only. docs/plans/37-ladder-features.md.
 */
import { buildProof, hostOf, loadWatch, shareToken, type ProofView } from "./proof";
import { buildCitations, type CiteView } from "./ai-citations";

type Any = Record<string, any>;
export interface ResultsDb { select<T = any>(table: string, query: string): Promise<T[]>; rpc?<T = any>(fn: string, args: Record<string, unknown>): Promise<T> }
export interface ResultsData { name: string; site: string; plan: string | null; proof: ProofView; cite: CiteView | null; share: Map<string, string> }

export async function loadResults(db: ResultsDb, subjectId: string, o: { citations: boolean; shareSecret?: string | null; now?: Date }): Promise<ResultsData | null> {
  const [s] = await db.select<Any>("subjects", `id=eq.${subjectId}&select=id,display_name,primary_url`);
  if (!s) return null;
  const plan = db.rpc ? await db.rpc<string | null>("subject_plan", { p_subject: subjectId }).catch(() => null) : null;
  const [events, placements, watch] = await Promise.all([
    db.select<Any>("subject_events", `subject_id=eq.${subjectId}&kind=eq.result&customer_visible=eq.true&select=refs,created_at&order=seq.desc&limit=200`),
    db.select<Any>("placements", `subject_id=eq.${subjectId}&select=id,url,outlet,label,observed_at,verification&limit=500`),
    loadWatch(db as any, [subjectId]).catch(() => []),
  ]);
  const proof = buildProof(events, placements, watch, plan, o.now);
  const mark = { id: subjectId, name: String(s.display_name ?? ""), domains: [hostOf(s.primary_url)].filter(Boolean) };
  let cite: CiteView | null = null;
  if (o.citations && plan === "pro") {
    const rows = await db.select<Any>("ai_citation_checks", `subject_id=eq.${subjectId}&select=run_id,run_at,query,query_kind,engine,mentioned,cited,misread,other_hosts,error&order=run_at.desc&limit=400`).catch(() => [] as Any[]);
    cite = buildCitations(rows, mark);
  }
  const share = new Map<string, string>();
  if (o.shareSecret) for (const c of proof.live) share.set(c.placement_id, await shareToken(o.shareSecret, c.placement_id));
  return { name: mark.name, site: mark.domains[0] ?? "", plan, proof, cite, share };
}
