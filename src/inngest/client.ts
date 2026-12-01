import { Inngest } from "inngest";
import type { Env } from "../env";

export const inngest = new Inngest({ id: "prmonster" });

/** Workers have no process.env: the serve route stores the bindings here before any function runs. Values are identical across requests. */
let runtimeEnv: Env | null = null;
export function setRuntimeEnv(env: Env) { runtimeEnv = env; inngest.setEnvVars(env as unknown as Record<string, string>); }
export function getRuntimeEnv(): Env { if (!runtimeEnv) throw new Error("runtime env not initialised"); return runtimeEnv; }

export const EVENTS = {
  scanRequested: "prmonster/scan.requested",
  scanCancelled: "prmonster/scan.cancelled",
  identityProvided: "prmonster/scan.identity_provided",
  answersProvided: "prmonster/scan.answers_provided",
  agentRun: "prmonster/agent.run",
  harvestRequested: "prmonster/harvest.requested",
  pictureRequested: "prmonster/picture.requested",
  recomposeRequested: "prmonster/brief.recompose_requested",
  // App foundation (blueprint 33 §4): stop switch and the approval queue.
  subjectStopped: "prmonster/subject.stopped",
  subjectResumed: "prmonster/subject.resumed",
  approvalRequested: "prmonster/approval.requested",
  approvalDecided: "prmonster/approval.decided",
  // Phase 2 (docs/plans/34): a subject's live brief changed (scan, rescore, recompose, daily); start today's drafts.
  briefUpdated: "prmonster/brief.updated",
  desksDispatch: "prmonster/desks.dispatch",
} as const;

/** Every function that works for one subject lists this in cancelOn: a stop ends its running and sleeping runs. */
export const STOP_CANCEL = { event: EVENTS.subjectStopped, if: "async.data.subject_id == event.data.subject_id" } as const;
