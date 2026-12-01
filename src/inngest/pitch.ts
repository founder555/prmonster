import { Db } from "../lib/db";
import { getRuntimeEnv, inngest } from "./client";
import { PITCH_EVENT, draftPitch } from "../agents/firm/pitch-service";

/**
 * Pitch Desk (2026-11-27): one run drafts one outreach row (state draft -> awaiting_approval, or failed). It never sends.
 * Gated by PITCH_DESK_ENABLED (wrangler var, default off) in the route that emits the event.
 */
export const pitchDraft = inngest.createFunction(
  { id: "pitch-draft", name: "Pitch Desk draft", retries: 1, concurrency: [{ limit: 3 }], timeouts: { finish: "10m" }, triggers: [{ event: PITCH_EVENT }],
    onFailure: async ({ event, error }) => { const id = (event.data as any)?.event?.data?.outreach_id; if (!id) return;
      await new Db(getRuntimeEnv()).update("outreach", `id=eq.${id}&state=eq.draft`, { state: "failed", last_error: String(error?.message ?? error).slice(0, 300) }); } },
  async ({ event, step }) => {
    const env = getRuntimeEnv(); const db = new Db(env);
    return draftPitch(db, env, step, String((event.data as any)?.outreach_id ?? ""), (e) => inngest.send(e));
  },
);
export const pitchFunctions = [pitchDraft];
