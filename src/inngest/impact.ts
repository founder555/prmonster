/**
 * Impact jobs for Today (2026-12-06; lab/today-impact README tasks 2 to 5; migration 37). Every function is a no-op unless its
 * flag is "true" (both "false" in wrangler.jsonc), and works only for the allowlisted paying subjects (ladderSubjects).
 *   impact-authority   cron day 2 of the month 04:00 Europe/Nicosia (AUTHORITY_ENABLED): Open PageRank for customer sites,
 *                      placement and mention hosts and the verified Place Bank (free plan 30,000 domains a month), through the
 *                      VPS relay (the key is IP locked to the VPS) or a direct key; no key and no relay = skipped.
 *   impact-crux        cron day 3 of the month 05:00 Nicosia (AUTHORITY_ENABLED): Chrome UX Report top-list buckets for the
 *                      domains we hold a reading for.
 *   impact-mentions    cron Monday 05:30 Nicosia (MENTIONS_ENABLED): GDELT, HN and one Exa search per subject (exa:ladder pool),
 *                      every candidate read live and matched by findMention()/relOf() before it is written to web_mentions.
 *                      With SOCIAL_MENTIONS_ENABLED also one free Monid search on Reddit, YouTube and TikTok per subject
 *                      (lib/monid.ts budget guard); the subject's own profiles and DNS lookup pages never count (lib/own-marks.ts).
 *   impact-daily       cron 04:30 Nicosia (either flag): a baseline snapshot the first day a subject is on a plan, new placement
 *                      hosts get their authority reading, and on Mondays the weekly snapshot.
 * Nothing here sends anything to anyone.
 */
import { inngest, getRuntimeEnv } from "./client";
import type { Env } from "../env";
import { Db } from "../lib/db";
import { BudgetGuard } from "../lib/budget";
import { Exa } from "../lib/exa";
import { htmlText, pickRenderer } from "../agents/firm/verify";
import { liveRead } from "../agents/firm/evidence";
import { subjectMarks, hostOf } from "../lib/proof";
import { missingDomains, runAuthority, runCrux } from "../lib/authority";
import { sweepSubject, poolStop, contextTerms } from "../lib/mentions";
import { loadOwnMarks } from "../lib/own-marks";
import { monidConfig, socialSearcher } from "../lib/monid";
import { buildImpact, loadImpact, snapshotMetrics } from "../lib/impact-view";
import { ladderSubjects, LADDER_POOL } from "./ladder";

const on = (v: string | undefined) => v === "true";
type Any = Record<string, any>;

export const impactAuthority = inngest.createFunction(
  { id: "impact-authority", name: "Impact: site authority (Open PageRank, monthly)", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 4 2 * *" }] },
  async ({ step }) => {
    const env = getRuntimeEnv(); if (!on(env.AUTHORITY_ENABLED)) return { skipped: "off" };
    const ids = await step.run("subjects", () => ladderSubjects(env));
    return step.run("authority", () => runAuthority(new Db(env) as never, env, fetch, { subjectIds: ids, bank: true }));
  });

export const impactCrux = inngest.createFunction(
  { id: "impact-crux", name: "Impact: Chrome UX Report buckets (monthly)", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 0 5 3 * *" }] },
  async ({ step }) => {
    const env = getRuntimeEnv(); if (!on(env.AUTHORITY_ENABLED)) return { skipped: "off" };
    return step.run("crux", () => runCrux(new Db(env) as never, env, fetch));
  });

export const impactMentions = inngest.createFunction(
  { id: "impact-mentions", name: "Impact: weekly mentions sweep", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 30 5 * * 1" }] },
  async ({ step }) => {
    const env = getRuntimeEnv(); if (!on(env.MENTIONS_ENABLED)) return { skipped: "off" };
    const ids = await step.run("subjects", () => ladderSubjects(env));
    const res: Any[] = []; let exaStop: string | null = null; // the pool said no: the rest of the run goes on without Exa
    let socialStop: string | null = null; // a social cap, a 429 or a refusal: the rest of the run goes on without social sources
    for (const sid of ids) { const r0: Any = await step.run(`sweep-${sid}`, async () => {
      const db = new Db(env); const marks = await subjectMarks(db as never, [sid]); const s = marks.get(sid); if (!s) return { subject_id: sid, skipped: "no_subject" };
      s.own = await loadOwnMarks(db as never, sid, s.domains[0] ? `https://${s.domains[0]}` : null, s.name);
      const [sub] = await db.select<Any>("subjects", `id=eq.${sid}&select=active_scan_id,country`).catch(() => [] as Any[]);
      const [br] = sub?.active_scan_id ? await db.select<Any>("briefs", `scan_id=eq.${sub.active_scan_id}&select=content&order=version.desc&limit=1`).catch(() => [] as Any[]) : [];
      s.context = contextTerms(br?.content?.firm?.profile, sub?.country);
      const mc = socialStop ? null : monidConfig(env); const social = mc ? socialSearcher(mc, db as never, "mentions") : null;
      const exa = env.EXA_API_KEY && !exaStop ? new Exa(env.EXA_API_KEY, new BudgetGuard(db, LADDER_POOL), env.EXA_BASE_URL || undefined) : null;
      const renderer = pickRenderer(env as any, 30_000);
      const r = await sweepSubject(db as never, { fetch, read: (u) => liveRead(u, { renderer }), render: (u) => renderer.render(u), htmlText,
        exa: exa ? async (k, q) => (await exa.search(k, { query: q, numResults: 10, cap: 10, type: "fast" })).map((x) => ({ url: x.url, title: x.title ?? null })) : null, social }, s);
      return { subject_id: sid, candidates: r.candidates, read: r.read, found: r.found, exa: r.exa, ...(r.exa_denied ? { exa_denied: r.exa_denied } : {}), ...(r.social ? { social: r.social } : {}) };
    }); res.push(r0); if (!exaStop && poolStop(r0?.exa_denied)) exaStop = String(r0.exa_denied);
      if (!socialStop && r0?.social?.stopped) socialStop = String(r0.social.stopped); }
    return { subjects: ids.length, exa_stopped: exaStop, social_stopped: socialStop, res };
  });

/** Today's snapshot rows for the subjects (baseline once, weekly on Mondays). Pure apart from the reads. */
export async function snapshotRows(db: Db, env: Env, ids: string[], now = new Date(), weekly = false): Promise<Any[]> {
  const day = now.toISOString().slice(0, 10); const out: Any[] = [];
  const flags = { proof: on(env.PROOF_ENABLED), authority: on(env.AUTHORITY_ENABLED), mentions: on(env.MENTIONS_ENABLED), aiCitations: on(env.AI_CITATIONS_ENABLED) };
  for (const sid of ids) {
    const have = await db.select<Any>("impact_snapshots", `subject_id=eq.${sid}&kind=eq.baseline&select=taken_on&limit=1`).catch(() => null);
    if (have === null) break; // migration 37 not applied: nothing to write to
    const kinds = [...(have.length ? [] : ["baseline"]), ...(weekly ? ["weekly"] : [])]; if (!kinds.length) continue;
    const [s] = await db.select<Any>("subjects", `id=eq.${sid}&select=display_name,primary_url,active_scan_id`);
    const scans = await db.select<Any>("scans", `subject_id=eq.${sid}&select=id,created_at&order=created_at.asc&limit=50`);
    const scores = scans.length ? await db.select<Any>("scores", `scan_id=in.(${scans.map((x) => x.id).join(",")})&select=total,created_at&order=created_at.asc&limit=200`) : [];
    const v = buildImpact(await loadImpact(db as never, sid, { name: String(s?.display_name ?? ""), site: hostOf(s?.primary_url), tz: "Europe/Nicosia", firstScanAt: scans[0]?.created_at ?? null,
      scores: scores.map((x) => ({ total: Number(x.total), created_at: String(x.created_at) })), outsideFirst: null, placements: [], planPlaces: 0 }, flags, now));
    for (const k of kinds) out.push({ subject_id: sid, kind: k, taken_on: day, metrics: snapshotMetrics(v) });
  }
  return out;
}

export const impactDaily = inngest.createFunction(
  { id: "impact-daily", name: "Impact: baselines, new hosts, weekly snapshot", retries: 1, concurrency: [{ limit: 1 }], triggers: [{ cron: "TZ=Europe/Nicosia 30 4 * * *" }] },
  async ({ step }) => {
    const env = getRuntimeEnv(); if (!on(env.AUTHORITY_ENABLED) && !on(env.MENTIONS_ENABLED)) return { skipped: "off" };
    const ids = await step.run("subjects", () => ladderSubjects(env));
    const monday = new Date().toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/Nicosia" }) === "Mon";
    const hosts = on(env.AUTHORITY_ENABLED) ? await step.run("new-hosts", async () => {
      const db = new Db(env); if (!ids.length) return { skipped: "no_subjects" };
      const pl = await db.select<Any>("placements", `subject_id=in.(${ids.join(",")})&verification=eq.supported&select=url&limit=2000`);
      const miss = await missingDomains(db as never, pl.map((p) => p.url)); if (!miss.length) return { new: 0 };
      return runAuthority(db as never, env, fetch, { domains: miss });
    }) : { skipped: "off" };
    const snaps = await step.run("snapshots", async () => { const db = new Db(env); const rows = await snapshotRows(db, env, ids, new Date(), monday);
      if (rows.length) await db.insert("impact_snapshots", rows, { upsertOn: "subject_id,kind,taken_on", ignoreDuplicates: true }); return { written: rows.length }; });
    return { subjects: ids.length, hosts, snaps };
  });

export const impactFunctions = [impactAuthority, impactCrux, impactMentions, impactDaily];
