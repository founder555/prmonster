/**
 * Last pass before the Brief Editor (2026-12-09): findings and image candidates that describe the social platform itself
 * (its help centre, how-to steps, its own account, its corporate pages) rather than the subject are set aside, whatever desk
 * wrote them. They stay in the table, marked namesake + contradicted (evidence) or rejected_reason 'platform' (images),
 * so nothing is lost and the score, brief and hero never use them. The customer's own words and files are never touched.
 */
import { platformNoise, type NoiseSubject } from "./social-input";

export interface SweepDb {
  select<T = any>(table: string, query: string): Promise<T[]>;
  update(table: string, query: string, patch: Record<string, unknown>): Promise<unknown>;
}
const inList = (ids: string[]) => `(${ids.map((i) => `"${i}"`).join(",")})`;

export async function sweepPlatformNoise(db: SweepDb, scanId: string, subj: NoiseSubject) {
  const ev = await db.select<any>("evidence_items", `scan_id=eq.${scanId}&entity_match=eq.matched&origin=eq.source&select=id,claim,supporting_passage,identity_basis,sources(url)&limit=1000`);
  const reasons: Record<string, number> = {}; const drop: string[] = [];
  for (const r of ev) {
    const url = String(r.sources?.url ?? "");
    if (r.identity_basis === "self_supplied" || url.startsWith("file:")) continue;
    const why = platformNoise({ claim: r.claim, passage: r.supporting_passage, url }, subj);
    if (why) { drop.push(r.id); reasons[why] = (reasons[why] ?? 0) + 1; }
  }
  for (let i = 0; i < drop.length; i += 50) await db.update("evidence_items", `id=in.${inList(drop.slice(i, i + 50))}`, { entity_match: "namesake", verification: "contradicted" });
  const hc = await db.select<any>("hero_candidates", `scan_id=eq.${scanId}&rejected_reason=is.null&select=id,source_url,match_basis,match_evidence&limit=200`);
  const heroes = hc.filter((h: any) => h.match_basis !== "user_uploaded" && h.source_url && ["platform_account", "platform_page", "help_page", "platform_brand"].includes(String(platformNoise({ url: h.source_url, claim: h.match_evidence }, subj)))).map((h: any) => h.id);
  if (heroes.length) await db.update("hero_candidates", `id=in.${inList(heroes)}`, { rejected_reason: "platform", chosen: false });
  return { evidence: drop.length, heroes: heroes.length, reasons };
}
