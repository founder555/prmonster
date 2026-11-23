import { identityDesk } from "./identity";
import { comparableDesk, coverageDesk, opportunityDesk, workEvidenceDesk } from "./research";
export const FREE_SCAN_DESKS = { identity: identityDesk, coverage: coverageDesk, work_evidence: workEvidenceDesk, opportunity: opportunityDesk, comparable: comparableDesk } as const;
export const PARALLEL_DESKS = [coverageDesk, workEvidenceDesk, opportunityDesk, comparableDesk] as const;
