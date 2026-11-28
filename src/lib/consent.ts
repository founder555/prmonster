/**
 * Mandate consent (blueprint 33 finding 2). consent_records.purpose only allows
 * service_request | report_delivery | alerts | marketing | outreach_on_behalf | publication. A mandate to act for the
 * customer is consent to outreach on their behalf, so onboarding writes purpose 'outreach_on_behalf' (30-onboarding-plan.md
 * said 'act_on_behalf', which the check refuses). The DB trigger app.guard_mandate refuses a mandate whose consent row is
 * not a granted outreach_on_behalf record for the same subject (PM004).
 */
export const MANDATE_CONSENT_PURPOSE = "outreach_on_behalf" as const;
export const MANDATE_SCOPES = ["list_submit", "apply_programs", "draft_pitches", "send_pitches"] as const;
export type MandateScope = (typeof MANDATE_SCOPES)[number];

export interface MandateInput {
  subjectId: string; userId: string; contactHash: string; scopes: string[]; ruleText: string; policyVersion: string;
  channel?: "email" | "web"; country?: string | null; requestId?: string;
}

export function validScopes(scopes: string[]): scopes is MandateScope[] {
  return scopes.length > 0 && scopes.every((s) => (MANDATE_SCOPES as readonly string[]).includes(s)) && new Set(scopes).size === scopes.length;
}

/** The consent_records row a mandate rests on: the exact rule text shown and the scopes are the evidence. */
export function mandateConsentRow(m: MandateInput) {
  return {
    subject_id: m.subjectId, user_id: m.userId, contact_hash: m.contactHash, purpose: MANDATE_CONSENT_PURPOSE,
    channel: m.channel ?? "web", action: "granted", source: "onboarding_mandate", policy_version: m.policyVersion,
    country: m.country ?? null, evidence: { rule_text: m.ruleText, scopes: m.scopes, request_id: m.requestId ?? null },
  };
}

export interface InsertDb { insert<T = unknown>(table: string, rows: unknown): Promise<T[]> }
/** Consent first, then the mandate pointing at it (the DB refuses a mandate without that consent). */
export async function grantMandate(db: InsertDb, m: MandateInput, ruleVersion: string): Promise<{ consentId: string; mandateId: string }> {
  if (!validScopes(m.scopes)) throw new Error("bad_scopes");
  const [c] = await db.insert<{ id: string }>("consent_records", mandateConsentRow(m));
  const [md] = await db.insert<{ id: string }>("mandates", { subject_id: m.subjectId, user_id: m.userId, scopes: m.scopes, rule_version: ruleVersion, consent_id: c.id });
  return { consentId: c.id, mandateId: md.id };
}
