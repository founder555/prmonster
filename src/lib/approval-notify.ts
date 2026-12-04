/**
 * Approval-needed digest (docs/plans/34-phase2-plan.md §4; S3/S4). One email a day at 09:00 in the owner's zone (the
 * subject's approval_prefs.tz, else its active scan's timezone, else Europe/Nicosia) while drafts wait, with one link into
 * /app/review. No one-tap approve in the email.
 * The sender sits behind ApprovalNotifier: Resend here, Novu in lib/novu.ts (NOVU_ENABLED, Resend as fallback). Off unless APPROVAL_DIGEST_ENABLED="true"; while autodrafts are
 * a canary it also only mails subjects in AUTODRAFT_SUBJECTS.
 */
import type { Env } from "../env";
import { sendMail } from "./mail";
import { dateline, esc, renderEmail, type Story } from "./email-layout";
import { PUBLIC_ORIGIN } from "./notify";
import { allowlisted } from "./autodraft";
import { ITEM, isItemType, itemLabel, itemOfRow, readyLine, splitLabel } from "./item-types";

type Any = Record<string, any>;
/**
 * One card in the digest. summary is the card's label ("Listing · Crunchbase", approvals.summary); item_type is filled by
 * labelItems for older cards without one. kicker/head/label are what the email shows (labelItems fills them so the Novu
 * body only prints them).
 */
export interface DigestItem { title: string | null; kind: string; route_kind: string | null; expires_at: string | null; ref_id?: string | null; summary?: string | null;
  item_type?: string | null; kicker?: string; head?: string; label?: string }
/** dateline: the send day in the owner's zone ("4 December 2026"), for the Novu body's masthead; optional, filled when missing. */
export interface DigestPayload { subjectName: string; items: DigestItem[]; link: string; dateline?: string }
export interface ApprovalNotifier {
  readonly provider: "resend" | "novu";
  digest(to: string, d: DigestPayload, idempotencyKey: string): Promise<{ ok: boolean; id?: string; error?: string }>;
}
export const DEFAULT_TZ = "Europe/Nicosia";
export const DEFAULT_HOUR = 9;
export const digestEnabled = (env: { APPROVAL_DIGEST_ENABLED?: string }) => env.APPROVAL_DIGEST_ENABLED === "true";

/** Kicker for a card whose type is unknown: by its queue kind, never "Pitch". */
const KIND_KICKER: Record<string, string> = { submission: "Listing", question: "Question", stop: "Check", follow_up: "Follow-up", reply_response: "Reply" };
/**
 * Kicker and head for one card, unescaped: the item type over the place ("Listing" over "Crunchbase"), from the card's
 * label, else its item type, else a legacy "Where: what" title, else the queue kind. label is the one-line form.
 */
export function rawStory(i: DigestItem): { kicker: string; head: string; label: string } {
  const t = String(i.title ?? "").trim();
  const sp = splitLabel(i.summary);
  if (sp) return { kicker: sp.kicker, head: sp.place || t, label: String(i.summary).trim() };
  if (isItemType(i.item_type)) { const label = itemLabel(i.item_type, t); return { kicker: ITEM[i.item_type].label, head: splitLabel(label)?.place ?? t, label }; }
  const k = t.indexOf(": ");
  if (k > 0) return { kicker: t.slice(0, k), head: t.slice(k + 2), label: t };
  const kicker = KIND_KICKER[i.kind] ?? "For your approval";
  return { kicker, head: t, label: t ? `${kicker} \u00b7 ${t}` : kicker };
}
/** Kicker and title for one card, escaped for the HTML email. */
export function storyOf(i: DigestItem): Story {
  const x = i.kicker && i.head != null ? { kicker: i.kicker, head: i.head } : rawStory(i);
  return { kicker: esc(x.kicker), head: esc(x.head) };
}
/** The digest's items with kicker, head and label filled (what the Novu body prints). Pure. */
export function storied(items: DigestItem[]): DigestItem[] {
  return items.map((i) => { const x = rawStory(i); return { ...i, kicker: x.kicker, head: x.head, label: x.label }; });
}
/**
 * Older cards carry no label: read the item type from their outreach row (place.item_type, channel, format); submissions
 * are listings. Best effort, one query; a failure leaves the queue-kind kicker.
 */
export async function labelItems(db: { select<T = any>(t: string, q: string): Promise<T[]> }, items: DigestItem[]): Promise<DigestItem[]> {
  const need = items.filter((i) => !splitLabel(i.summary) && !isItemType(i.item_type) && i.kind === "outreach" && i.ref_id);
  const rows = need.length ? await db.select<Record<string, any>>("outreach", `id=in.(${[...new Set(need.map((i) => i.ref_id))].join(",")})&select=id,place,place_type`).catch(() => []) : [];
  const by = new Map(rows.map((o) => [o.id, itemOfRow(o)]));
  return storied(items.map((i) => (splitLabel(i.summary) || isItemType(i.item_type) ? i
    : i.kind === "submission" ? { ...i, item_type: "listing" } : by.has(i.ref_id) ? { ...i, item_type: by.get(i.ref_id) } : i)));
}
/** The card fields the digest carries (route_rank, requested_at and subject_id stay out of the email payload). */
export const digestItem = (a: Any): DigestItem => ({ title: a.title ?? null, kind: a.kind, route_kind: a.route_kind ?? null, expires_at: a.expires_at ?? null, ref_id: a.ref_id ?? null, summary: a.summary ?? null });
export const DIGEST_SHOWN = 5;
/** The daily digest: the customer's "<name> edition". Subject and plain text unchanged. */
export function digestEmail(d: DigestPayload, now = new Date(), tz = DEFAULT_TZ) {
  const n = d.items.length; const head = readyLine(n);
  const titled = d.items.filter((i) => String(i.title ?? "").trim() || i.summary || i.label);
  const rows = titled.slice(0, 8).map((i) => (i.label ?? rawStory(i).label).trim());
  const shown = titled.slice(0, DIGEST_SHOWN).map(storyOf);
  const more = n - shown.length; const textMore = n - rows.length;
  const name = esc(d.subjectName);
  const html = renderEmail({
    title: `${esc(head)}`, preheader: `${rows[0] ? `${esc(rows[0])}${n > 1 ? ` and ${n - 1} more` : ""}. ` : ""}Nothing goes out without your approval.`,
    date: esc(d.dateline ?? dateline(now, tz)), edition: `${name} edition`,
    headline: esc(head),
    lede: `Your PR team prepared ${n === 1 ? "it" : "them"} for ${name}. Nothing goes out until you say yes.`,
    cta: { label: "Open Review", href: esc(d.link), width: 168 },
    stories: shown, more: more > 0 ? `And ${more} more on your Review page.` : undefined,
    footer: "You get this once a day while something waits for you.",
  });
  const text = `${head}.\n\n${rows.join("\n")}${textMore > 0 ? `\n+${textMore}` : ""}\n\nOpen Review: ${d.link}\n\n${d.subjectName}. Nothing goes out without your approval.`;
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
  const pending = await db.select<Any>("approvals", "state=eq.pending&select=subject_id,ref_id,title,summary,kind,route_kind,route_rank,expires_at,requested_at&order=route_rank.asc,requested_at.asc&limit=2000");
  const by = new Map<string, Any[]>(); for (const p of pending) { if (!by.has(p.subject_id)) by.set(p.subject_id, []); by.get(p.subject_id)!.push(p); }
  const out: Any[] = [];
  for (const [sid, items] of by) {
    if (!allowlisted(env, sid)) { out.push({ sid, skipped: "not_allowlisted" }); continue; }
    const [s] = await db.select<Any>("subjects", `id=eq.${sid}&select=id,display_name,owner_user_id,active_scan_id`); if (!s) continue;
    const [pref] = await db.select<Any>("approval_prefs", `subject_id=eq.${sid}&select=cadence,digest_hour,tz`).catch(() => [] as Any[]);
    if (pref?.cadence === "off") { out.push({ sid, skipped: "off" }); continue; }
    const [scan] = s.active_scan_id ? await db.select<Any>("scans", `id=eq.${s.active_scan_id}&select=owner_user_id,timezone`) : [];
    const tz = pref?.tz ?? scan?.timezone ?? DEFAULT_TZ; const lp = localParts(now, tz);
    if (lp.hour !== (pref?.digest_hour ?? DEFAULT_HOUR)) continue;
    const owner = s.owner_user_id ?? scan?.owner_user_id; if (!owner) { out.push({ sid, skipped: "no_owner" }); continue; }
    // Claim the local day first: only one run mails this subject today.
    try { await db.insert("approval_digests", { subject_id: sid, local_day: lp.day, pending: items.length }); }
    catch (e: any) { if (e?.code === "23505") { out.push({ sid, skipped: "already_sent" }); continue; } throw e; }
    const to = await emailOf(owner); if (!to) { out.push({ sid, skipped: "no_email" }); continue; }
    const r = await notifier.digest(to, { subjectName: String(s.display_name ?? ""), items: await labelItems(db, items.map(digestItem)), link: `${PUBLIC_ORIGIN}/app/review`, dateline: dateline(now, tz) }, `digest-${sid}-${lp.day}`);
    await db.update("approval_digests", `subject_id=eq.${sid}&local_day=eq.${lp.day}`, r.ok ? { sent_at: now.toISOString(), provider_id: r.id ?? null } : { provider_id: `error:${r.error}` });
    out.push({ sid, sent: r.ok, n: items.length, provider: notifier.provider });
  }
  return { subjects: by.size, results: out };
}
