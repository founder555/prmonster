/**
 * Approval-needed digest (docs/plans/34-phase2-plan.md §4; S3/S4). One email a day at 09:00 in the owner's zone (the
 * subject's approval_prefs.tz, else its active scan's timezone, else Europe/Nicosia) while drafts wait, with one link into
 * /app/review. No one-tap approve in the email.
 * The sender sits behind ApprovalNotifier so Novu (Sam approved the tool; the account and key need his separate yes) can
 * replace Resend later without touching the digest logic. Off unless APPROVAL_DIGEST_ENABLED="true"; while autodrafts are
 * a canary it also only mails subjects in AUTODRAFT_SUBJECTS.
 */
import type { Env } from "../env";
import { sendMail } from "./mail";
import { PUBLIC_ORIGIN } from "./notify";
import { allowlisted } from "./autodraft";

type Any = Record<string, any>;
export interface DigestItem { title: string | null; kind: string; route_kind: string | null; expires_at: string | null }
export interface DigestPayload { subjectName: string; items: DigestItem[]; link: string }
export interface ApprovalNotifier {
  readonly provider: "resend" | "novu";
  digest(to: string, d: DigestPayload, idempotencyKey: string): Promise<{ ok: boolean; id?: string; error?: string }>;
}
export const DEFAULT_TZ = "Europe/Nicosia";
export const DEFAULT_HOUR = 9;
export const digestEnabled = (env: { APPROVAL_DIGEST_ENABLED?: string }) => env.APPROVAL_DIGEST_ENABLED === "true";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const NUM: Record<number, string> = { 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten" };
export function digestEmail(d: DigestPayload) {
  const n = d.items.length; const head = `${NUM[n] ?? n} ${n === 1 ? "draft waits" : "drafts wait"} for you`;
  const rows = d.items.slice(0, 8).map((i) => String(i.title ?? "").trim()).filter(Boolean);
  const more = n - rows.length;
  const html = `<!doctype html><html><body style="margin:0;background:#F5F3EF;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111111">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:48px 16px">
<table width="480" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:12px;padding:40px">
<tr><td style="font-family:Georgia,serif;font-size:24px;font-weight:600">PRmonster<span style="color:#E8201B">.</span></td></tr>
<tr><td style="padding-top:24px;font-size:20px;font-weight:600">${esc(head)}.</td></tr>
<tr><td style="padding-top:8px;font-size:15px;line-height:1.6;color:#444">${rows.map(esc).join("<br>")}${more > 0 ? `<br>+${more}` : ""}</td></tr>
<tr><td style="padding-top:28px"><a href="${esc(d.link)}" style="display:inline-block;background:#E8201B;color:#FFFFFF;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:999px">Review drafts</a></td></tr>
<tr><td style="padding-top:28px;font-size:12px;color:#888">${esc(d.subjectName)}. Nothing goes out without your approval.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${head}.\n\n${rows.join("\n")}${more > 0 ? `\n+${more}` : ""}\n\nReview drafts: ${d.link}\n\n${d.subjectName}. Nothing goes out without your approval.`;
  return { subject: `${head}`, html, text };
}

export function resendNotifier(env: Env): ApprovalNotifier {
  return { provider: "resend", digest: async (to, d, key) => {
    const m = await sendMail(env, { to, ...digestEmail(d), tag: "approval_digest", idempotencyKey: key });
    return m.ok ? { ok: true, id: m.id } : { ok: false, error: m.error };
  } };
}

/** Local calendar day and hour of `now` in an IANA zone (bad zone falls back to Europe/Nicosia). */
export function localParts(now: Date, tz: string | null | undefined): { day: string; hour: number; tz: string } {
  const f = (z: string) => { const p = new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
    return { day: `${g("year")}-${g("month")}-${g("day")}`, hour: Number(g("hour")) % 24, tz: z }; };
  try { return f(tz || DEFAULT_TZ); } catch { return f(DEFAULT_TZ); }
}

export interface DigestDb { select<T = any>(t: string, q: string): Promise<T[]>; insert<T = any>(t: string, r: unknown): Promise<T[]>; update<T = any>(t: string, q: string, p: unknown): Promise<T[]> }
/** Owner's email from Supabase Auth (service role). */
export async function ownerEmail(env: Env, userId: string): Promise<string | null> {
  const r = await fetch(`${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1/admin/users/${userId}`, { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } });
  if (!r.ok) return null; const j = await r.json<{ email?: string }>(); return j.email ?? null;
}

/** One hourly pass: every subject with pending cards whose local hour is its digest hour gets one email for that local day. */
export async function runDigest(db: DigestDb, env: { APPROVAL_DIGEST_ENABLED?: string; AUTODRAFT_SUBJECTS?: string }, notifier: ApprovalNotifier,
  emailOf: (userId: string) => Promise<string | null>, now = new Date()) {
  if (!digestEnabled(env)) return { skipped: "APPROVAL_DIGEST_ENABLED off" };
  const pending = await db.select<Any>("approvals", "state=eq.pending&select=subject_id,title,kind,route_kind,route_rank,expires_at,requested_at&order=route_rank.asc,requested_at.asc&limit=2000");
  const by = new Map<string, Any[]>(); for (const p of pending) { if (!by.has(p.subject_id)) by.set(p.subject_id, []); by.get(p.subject_id)!.push(p); }
  const out: Any[] = [];
  for (const [sid, items] of by) {
    if (!allowlisted(env, sid)) { out.push({ sid, skipped: "not_allowlisted" }); continue; }
    const [s] = await db.select<Any>("subjects", `id=eq.${sid}&select=id,display_name,owner_user_id,active_scan_id`); if (!s) continue;
    const [pref] = await db.select<Any>("approval_prefs", `subject_id=eq.${sid}&select=cadence,digest_hour,tz`).catch(() => [] as Any[]);
    if (pref?.cadence === "off") { out.push({ sid, skipped: "off" }); continue; }
    const [scan] = s.active_scan_id ? await db.select<Any>("scans", `id=eq.${s.active_scan_id}&select=owner_user_id,timezone`) : [];
    const lp = localParts(now, pref?.tz ?? scan?.timezone ?? DEFAULT_TZ);
    if (lp.hour !== (pref?.digest_hour ?? DEFAULT_HOUR)) continue;
    const owner = s.owner_user_id ?? scan?.owner_user_id; if (!owner) { out.push({ sid, skipped: "no_owner" }); continue; }
    // Claim the local day first: only one run mails this subject today.
    try { await db.insert("approval_digests", { subject_id: sid, local_day: lp.day, pending: items.length }); }
    catch (e: any) { if (e?.code === "23505") { out.push({ sid, skipped: "already_sent" }); continue; } throw e; }
    const to = await emailOf(owner); if (!to) { out.push({ sid, skipped: "no_email" }); continue; }
    const r = await notifier.digest(to, { subjectName: String(s.display_name ?? ""), items: items as DigestItem[], link: `${PUBLIC_ORIGIN}/app/review` }, `digest-${sid}-${lp.day}`);
    await db.update("approval_digests", `subject_id=eq.${sid}&local_day=eq.${lp.day}`, r.ok ? { sent_at: now.toISOString(), provider_id: r.id ?? null } : { provider_id: `error:${r.error}` });
    out.push({ sid, sent: r.ok, n: items.length, provider: notifier.provider });
  }
  return { subjects: by.size, results: out };
}
