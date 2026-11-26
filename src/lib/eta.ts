/**
 * How long a scan usually takes, measured (2026-11-27). The scan screen's estimate comes from the durations of recent
 * finished agent-firm scans in the database (created_at to completed_at, succeeded or partial), never from a guess.
 * With fewer than 5 measured scans there is no range: the screen only says it can take a while.
 */
import type { Db } from "./db";

export interface Eta { n: number; p25: number; p50: number; p75: number; p90: number; window_days: number }

const q = (xs: number[], p: number) => { if (!xs.length) return 0; const i = (xs.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return xs[lo] + (xs[hi] - xs[lo]) * (i - lo); };

/** Percentiles in whole minutes from durations in minutes. Null when there are too few to say anything honest. */
export function etaFrom(mins: number[], windowDays = 14, min = 5): Eta | null {
  const xs = mins.filter((m) => Number.isFinite(m) && m > 0 && m < 120).sort((a, b) => a - b);
  if (xs.length < min) return null;
  return { n: xs.length, p25: Math.floor(q(xs, 0.25)), p50: Math.round(q(xs, 0.5)), p75: Math.ceil(q(xs, 0.75)), p90: Math.ceil(q(xs, 0.9)), window_days: windowDays };
}

let cache: { at: number; v: Eta | null } | null = null;
/** Recent firm scans (last 14 days, at most 60), cached for 10 minutes per isolate. */
export async function scanEta(db: Db): Promise<Eta | null> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.v;
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const rows = await db.select<{ created_at: string; completed_at: string }>("scans", `engine=eq.firm&state=in.(succeeded,partial)&completed_at=not.is.null&created_at=gte.${since}&select=created_at,completed_at&order=created_at.desc&limit=60`).catch(() => []);
  const v = etaFrom(rows.map((r) => (Date.parse(r.completed_at) - Date.parse(r.created_at)) / 60_000));
  cache = { at: Date.now(), v };
  return v;
}
