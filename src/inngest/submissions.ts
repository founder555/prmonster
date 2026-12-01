import { Db } from "../lib/db";
import { makeLlm } from "../lib/llm";
import { LlmMeter } from "../lib/meter";
import { putUpload } from "../lib/files";
import { getRuntimeEnv, inngest } from "./client";
import { meterDay } from "../agents/firm/place-desk";
import { launchCf, runExecute, runPlan, type DeskDeps } from "../agents/firm/submission-desk";

/**
 * Submission Desk on Inngest. Both functions share one concurrency key, so only one Submission Desk browser runs at a
 * time across the account (Cloudflare Browser Rendering answers 429 past its concurrent-browser limit; launchCf also
 * waits and retries once). SUBMISSION_DESK_ENABLED gates both; SUBMISSIONS_LIVE separately gates pressing submit.
 */
export const SUBMISSION_EVENTS = { plan: "prmonster/submissions.plan", run: "prmonster/submissions.run" } as const;
const ONE_BROWSER: [{ limit: number; scope: "env"; key: string }] = [{ limit: 1, scope: "env", key: '"submission-desk-browser"' }];

export function deskDeps(env: any): DeskDeps {
  const db = new Db(env);
  return {
    db, env, llm: makeLlm(env, new LlmMeter(db, null, "other")),
    browser: () => { if (!env.BROWSER) throw new Error("no_browser_binding"); return launchCf(env.BROWSER); },
    store: (path, bytes, type) => putUpload(env, path, bytes, type),
    meter: async (ms) => { await meterDay(db, { browser_ms: ms }); },
    send: (e) => inngest.send(e),
  };
}

export const submissionPlan = inngest.createFunction(
  { id: "submission-plan", name: "Submission Desk: read the form and plan", retries: 1, concurrency: ONE_BROWSER, timeouts: { finish: "5m" }, triggers: [{ event: SUBMISSION_EVENTS.plan }] },
  async ({ event, step }) => {
    const env = getRuntimeEnv() as any; if (env.SUBMISSION_DESK_ENABLED !== "true") return { skipped: "SUBMISSION_DESK_ENABLED off" };
    const id = String((event.data as any)?.submission_id ?? "");
    return step.run("plan", async () => { const p = await runPlan(deskDeps(env), id); return { verdict: p.verdict, can_fill: p.can_fill, to_ask: p.to_ask, stops: p.stops.map((s) => s.code) }; });
  });

export const submissionRun = inngest.createFunction(
  { id: "submission-run", name: "Submission Desk: fill (and submit when allowed)", retries: 0, concurrency: ONE_BROWSER, timeouts: { finish: "5m" }, triggers: [{ event: SUBMISSION_EVENTS.run }] },
  async ({ event, step }) => {
    const env = getRuntimeEnv() as any; if (env.SUBMISSION_DESK_ENABLED !== "true") return { skipped: "SUBMISSION_DESK_ENABLED off" };
    const id = String((event.data as any)?.submission_id ?? "");
    return step.run("run", () => runExecute(deskDeps(env), id));
  });

export const submissionFunctions = [submissionPlan, submissionRun];
