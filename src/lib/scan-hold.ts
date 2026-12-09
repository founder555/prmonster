/**
 * While the scan waits on the customer (a stop with a timeout) or works, its deadline and lease move with it, so the sweeper
 * (scan.ts: expires running scans 60 minutes past deadline_at) never expires a scan that is alive, and a scan that dies
 * without a word is expired within the hour (2026-12-09: c7fd1dd7 sat 30 minutes at a stop nobody could answer).
 */
export const holdFor = (minutes: number, now = Date.now()) => { const t = new Date(now + minutes * 60_000).toISOString(); return { deadline_at: t, lease_until: t }; };
