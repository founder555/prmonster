/**
 * Firm roles (blueprint §5) with ownership boundaries (§3). A role may only WRITE the records it owns and
 * only call the tools it is allowed. External side effects are limited to roles with `external` set, and even
 * then only through the outreach outbox, whose DB trigger enforces consent + exact approval + kill switches.
 */
export type Department = "management" | "intelligence" | "evidence" | "editorial" | "distribution" | "trust" | "outcomes" | "finance";
export type RecordKind = "scans" | "scan_events" | "subjects" | "identities" | "sources" | "evidence_items" | "opportunities" | "briefs" |
  "consent_records" | "suppressions" | "outreach" | "placements" | "budget_reservations" | "kill_switches" | "audit_log";
export type Tool = "exa.search" | "exa.contents" | "llm.json" | "browser.read" | "docling.extract" | "email.send" | "cms.draft";

export interface Role { id: string; department: Department; title: string; owns: RecordKind[]; tools: Tool[]; external: boolean }

const r = (id: string, department: Department, title: string, owns: RecordKind[], tools: Tool[], external = false): Role =>
  ({ id, department, title, owns, tools, external });

export const ROLES = {
  chief_of_staff: r("chief_of_staff", "management", "Chief of Staff", ["scans", "scan_events"], ["llm.json"]),
  portfolio_allocator: r("portfolio_allocator", "management", "Portfolio Allocator", ["scan_events"], ["llm.json"]),
  arbiter: r("arbiter", "management", "Arbiter", ["scan_events"], ["llm.json"]),
  scout: r("scout", "intelligence", "Scout", ["sources", "evidence_items"], ["exa.search", "exa.contents", "llm.json"]),
  calendar_policy_analyst: r("calendar_policy_analyst", "intelligence", "Calendar/Policy Analyst", ["sources", "evidence_items", "opportunities"], ["exa.search", "exa.contents", "llm.json"]),
  beat_researcher: r("beat_researcher", "intelligence", "Beat Researcher", ["sources", "evidence_items"], ["exa.search", "exa.contents", "llm.json"]),
  matcher: r("matcher", "intelligence", "Matcher", ["sources", "evidence_items", "opportunities"], ["exa.search", "exa.contents", "llm.json"]),
  archivist: r("archivist", "evidence", "Archivist/Rights Clerk", ["sources", "evidence_items"], ["exa.search", "exa.contents", "docling.extract", "llm.json"]),
  identity_verifier: r("identity_verifier", "evidence", "Identity Verifier", ["subjects", "identities", "sources", "evidence_items"], ["exa.search", "exa.contents", "llm.json"]),
  interviewer: r("interviewer", "evidence", "Interviewer/Liaison", ["evidence_items"], ["llm.json"]),
  data_analyst: r("data_analyst", "evidence", "Data Analyst", ["evidence_items"], ["llm.json"]),
  verbatim_editor: r("verbatim_editor", "editorial", "Verbatim Editor", ["evidence_items"], ["llm.json"]),
  fact_checker: r("fact_checker", "editorial", "Fact-checker", ["evidence_items", "briefs"], ["exa.contents", "llm.json"]),
  outlet_fit_critic: r("outlet_fit_critic", "editorial", "Outlet-fit Critic", ["opportunities"], ["llm.json"]),
  publisher: r("publisher", "distribution", "Publisher", ["outreach"], ["cms.draft", "email.send"], true),
  submission_clerk: r("submission_clerk", "distribution", "Submission Clerk", ["outreach"], ["browser.read", "email.send"], true),
  compliance_officer: r("compliance_officer", "trust", "Compliance Officer", ["consent_records", "suppressions", "kill_switches"], []),
  placement_verifier: r("placement_verifier", "outcomes", "Placement Verifier", ["placements", "sources"], ["exa.search", "exa.contents", "browser.read"]),
  search_presence_steward: r("search_presence_steward", "outcomes", "Search Presence Steward", ["placements", "evidence_items"], ["exa.search", "llm.json"]),
  budget_controller: r("budget_controller", "finance", "Budget Controller", ["budget_reservations", "kill_switches"], []),
  duty_operator: r("duty_operator", "finance", "Duty Operator", ["scans", "scan_events", "kill_switches"], []),
} as const satisfies Record<string, Role>;
export type RoleId = keyof typeof ROLES;

export class OwnershipViolation extends Error {}
export function assertOwns(role: Role, rec: RecordKind) {
  if (!role.owns.includes(rec)) throw new OwnershipViolation(`${role.id} does not own ${rec}`);
}
export function assertTool(role: Role, tool: Tool) {
  if (!role.tools.includes(tool)) throw new OwnershipViolation(`${role.id} may not use ${tool}`);
}
