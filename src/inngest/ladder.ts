/**
 * Ladder features on Inngest (docs/plans/37-ladder-features.md). Each function is off unless its flag is "true", and works
 * only for paying subjects in AUTODRAFT_SUBJECTS (the same allowlist as the desks: unset = nobody, "*" = every paying one).
 *   proof-check       cron 07:00 and 19:00 Europe/Nicosia (PROOF_ENABLED): re-checks every item that went out or was
 *                     submitted, on its schedule (lib/proof.ts; Starter once a day, Pro twice), saves the live link,
 *                     passage and screenshot; Today gets "Your listing on X is live."
 *   rapid-reaction    cron 08:00, 13:00, 18:00 Europe/Nicosia (RAPID_REACTION_ENABLED, needs PITCH_DESK_ENABLED): Pro only.
 *                     Fresh news in the customer's topics, the stories they can comment on, one Writer draft per pick with
 *                     the story's deadline (lib/rapid-reaction.ts). Nothing is sent.
 *   ai-citations      cron Monday 05:00 Europe/Nicosia (AI_CITATIONS_ENABLED, needs migration 35): Pro only. AI answer
 *                     engines asked the customer's key questions; results kept for the trend and fixes (lib/ai-citations.ts).
 * Exa spend goes through the budget guard on pool exa:ladder (migration 35 seeds it; until then every Exa call is refused
 * with unknown_pool, so nothing is spent before Sam applies it).
 */
import { inngest, getRuntimeEnv } from "./client";
import type { Env } from "../env";
import { Db } from "../lib/db";
import { BudgetGuard } from "../lib/budget";
import { Exa } from "../lib/exa";
import { makeLlm } from "../lib/llm";
import { LlmMeter } from "../lib/meter";
import { VpsBrowser, runnerOn } from "../lib/runner";
import { putUpload } from "../lib/files";
import { proSubjects } from "../lib/autodraft";
import { htmlText, pickRenderer } from "../agents/firm/verify";
import { liveRead } from "../agents/firm/evidence";
import { runProof, type ProofDeps, type ProofRun } from "../lib/proof";
import { runRapidReaction } from "../lib/rapid-reaction";
import { monidConfig, socialSearcher } from "../lib/monid";
import { pageEngines, runCitations } from "../lib/ai-citations";

export const LADDER_POOL = "exa:ladder";
const UUID = /^[0-9a-f-]{36}$/i;
const on = (v: string | undefined) => v === "true";

/** Allowlisted subjects with a live brief (same rule as desk-daily). */
export async function ladderSubjects(env: Env): Promise<string[]> {
  const v = String(env.AUTODRAFT_SUBJECTS ?? "").trim(); if (!v) return [];
  const db = new Db(env);
  const ids = v === "*" ? null : v.split(",").map((s) => s.trim()).filter((s) => UUID.test(s));
  if (ids && !ids.length) return [];
  const rows = await db.select<{ id: string }>("subjects", ids ? `id=in.(${ids.join(",")})&active_scan_id=not.is.null&select=id` : "active_scan_id=not.is.null&select=id&limit=1000");
  return rows.map((r) => r.id);
}
const exaOf = (env: Env, db: Db) => (env.EXA_API_KEY ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, LADDER_POOL), env.EXA_BASE_URL || undefined) : null);

/** Proof deps from the Worker env: live reads with the VPS browser first, Exa on the place's site, VPS screenshots to storage. */
export function proofDeps(env: Env, db: Db): ProofDeps {
  const renderer = pickRenderer(env as any, 60_000); const exa = exaOf(env, db); const vps = runnerOn(env) ? new VpsBrowser(env) : null;
  return {
    read: (url) => liveRead(url, { renderer }), render: (url) => renderer.render(url), htmlText,
    search: exa ? async (k, q, host) => (await exa.search(k, { query: q, includeDomains: [host], numResults: 5, cap: 5, type: "fast" })).map((r) => ({ url: r.url })) : null,
    shot: vps ? async (url) => { const s = await vps.screenshot(url, { type: "jpeg", quality: 70 }); return { bytes: s.bytes, type: s.type }; } : null,
    store: (path, bytes, type) => putUpload(env, path, bytes, type),
  };
}

export const proofCheck = inngest.createFunction(
  { id: "proof-check", name: "Placement Proof: re-check what went out", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 7,19 * * *" }] },
  async ({ step }) => {
    const env = getRuntimeEnv(); if (!on(env.PROOF_ENABLED)) return { skipped: "off" };
    const ids = await step.run("subjects", () => ladderSubjects(env));
    const hour = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Nicosia" }));
    const run: ProofRun = hour < 12 ? "am" : "pm"; const res: unknown[] = [];
    for (let i = 0; i < ids.length; i += 10) {
      const chunk = ids.slice(i, i + 10);
      res.push(await step.run(`check-${i}`, async () => { const db = new Db(env); return runProof(db, proofDeps(env, db), chunk, { run }); }));
    }
    return { subjects: ids.length, run, res };
  });

export const rapidReaction = inngest.createFunction(
  { id: "rapid-reaction", name: "Rapid Reaction: news to reaction drafts (Pro)", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 8,13,18 * * *" }] },
  async ({ step }) => {
    const env = getRuntimeEnv(); if (!on(env.RAPID_REACTION_ENABLED) || !on(env.PITCH_DESK_ENABLED)) return { skipped: "off" };
    const pro = await step.run("pro-subjects", async () => [...(await proSubjects(new Db(env), await ladderSubjects(env)))]);
    const res: unknown[] = [];
    for (const sid of pro) res.push(await step.run(`react-${sid}`, async () => { const db = new Db(env); const exa = exaOf(env, db);
      const mc = monidConfig(env); // Reddit, YouTube, TikTok signals (free Monid search, guarded in lib/monid.ts)
      return runRapidReaction(db, { search: exa ? (k, s) => exa.search(k, s) : null, llm: makeLlm(env, new LlmMeter(db, null, "other")), send: (e) => inngest.send(e),
        social: mc ? socialSearcher(mc, db as never, "reaction") : null }, [sid], { plans: new Map([[sid, "pro"]]) }); }));
    return { pro: pro.length, res };
  });

export const aiCitations = inngest.createFunction(
  { id: "ai-citations", name: "AI citations: weekly check (Pro)", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 5 * * 1" }] },
  async ({ step }) => {
    const env = getRuntimeEnv(); if (!on(env.AI_CITATIONS_ENABLED)) return { skipped: "off" };
    const pro = await step.run("pro-subjects", async () => [...(await proSubjects(new Db(env), await ladderSubjects(env)))]);
    const res: unknown[] = [];
    for (const sid of pro) res.push(await step.run(`cite-${sid}`, async () => { const db = new Db(env); const exa = exaOf(env, db); const renderer = pickRenderer(env as any, 30_000);
      const read = (u: string) => liveRead(u, { renderer });
      const r = await runCitations(db, { llm: makeLlm(env, new LlmMeter(db, null, "other")), exaAnswer: exa ? (k, q) => exa.answer(k, q) : null, read, pages: pageEngines(env.AI_CITATIONS_PAGES, read) }, [sid], { plans: new Map([[sid, "pro"]]) });
      return r.map((x) => ({ subject_id: x.subject_id, skipped: x.skipped, run_id: x.run_id, checks: x.rows?.length ?? 0, fixes: x.fixes?.length ?? 0, fed: x.fed ?? 0 })); }));
    return { pro: pro.length, res };
  });

export const ladderFunctions = [proofCheck, rapidReaction, aiCitations];
