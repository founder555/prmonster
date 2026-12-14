/**
 * Send desk (Sam, 2026-12-05 02:09: "can agents draft and send emails on their own? Give them the capability.").
 *
 * The firm drafts email-type items (podcast guest requests, emails to editors, journalist emails, newsletter features,
 * talk proposals, article proposals, review requests, rapid reactions, follow-ups). This desk sends the ones that may go:
 *   - "Ask me first" (default): the customer approved the exact words (outreach.approved_hash == body_hash); then it goes
 *     out on its own, with no second question.
 *   - "Send on my behalf" (autopilot): an item that passes every check (fact check, fit, sending rules) goes without a
 *     question, inside the plan's daily cap. Journalist emails always wait for a yes (cold journalist email needs the
 *     lawyer's read first, HANDOFF rule 31).
 * Every email: one recipient, sent through Resend from the PRmonster sending address with the customer's name, Reply-To
 * set to the customer's own email (replies go straight to them), plain text first, a List-Unsubscribe header and an
 * opt-out line. Never to an address that opted out, bounced or complained (public.suppressions), never twice to the same
 * address inside the cooldown (from any workspace), never in the recipient's quiet hours when their zone is known.
 *
 * Safety: nothing leaves unless SUBMISSIONS_LIVE and EMAIL_SEND_LIVE are both "true" (both false now; turning them on needs
 * Sam's explicit yes). With either off the desk runs a dry run: it builds the exact email, logs it, and marks the item
 * "would send" in outreach.provider_receipt.send. The DB guard (app.guard_outreach) still refuses a live queue/send without
 * an exact-version approval and the customer's active consent.
 *
 * Storage, no migration: status lives in outreach.provider_receipt.send (jsonb); suppressions in public.suppressions;
 * the autonomy setting is the newest audit_log row with action "workspace.autonomy" for the subject (who set it, when,
 * the words they saw). Follow-ups are their own outreach rows (origin "follow_up", operation_key "followup:<first id>",
 * so there is never more than one) with an approvals card of kind follow_up.
 */
import { ITEM, itemLabel, itemOfRow, shortPlace, type ItemType } from "./item-types";
import { capsFor, type PlanCaps } from "./plan-caps";
import { sha256Hex } from "./crypto";
import { localParts } from "./approval-notify";
import { requestApproval } from "./approvals";
import { PUBLIC_ORIGIN } from "./site";

type Any = Record<string, any>;
export interface SendDb {
  select<T = any>(t: string, q: string): Promise<T[]>;
  insert<T = any>(t: string, rows: unknown, opts?: { upsertOn?: string; ignoreDuplicates?: boolean }): Promise<T[]>;
  update<T = any>(t: string, q: string, p: unknown): Promise<T[]>;
  rpc<T = any>(fn: string, a: Record<string, unknown>): Promise<T>;
}
export interface SendEnv { SUBMISSIONS_LIVE?: string; EMAIL_SEND_LIVE?: string; EMAIL_LINK_SECRET?: string; SUPABASE_SERVICE_ROLE_KEY?: string; RESEND_API_KEY?: string }

export const SENDER_ADDRESS = "scan@stauniverse.tech";
export const OPS_TO = "founder@stauniverse.tech";
export const ORIGIN = PUBLIC_ORIGIN;
/** Both switches, or nothing leaves the building. */
export const sendLive = (env: SendEnv) => env.SUBMISSIONS_LIVE === "true" && env.EMAIL_SEND_LIVE === "true";

// ---- what is an email item ---------------------------------------------------------------------------------------------
export const EMAIL_ITEMS: ReadonlySet<ItemType> = new Set((Object.keys(ITEM) as ItemType[]).filter((t) => ITEM[t].review[0] === "email"));
export const isEmailItem = (o: Any) => EMAIL_ITEMS.has(itemOfRow(o));

// ---- autonomy ------------------------------------------------------------------------------------------------------------
export type Autonomy = "ask_first" | "send_on_my_behalf";
export const AUTONOMY_ACTION = "workspace.autonomy";
export const AUTONOMY_COPY: Record<Autonomy, { label: string; line: string }> = {
  ask_first: { label: "Ask me first", line: "Your team writes each email and waits for your yes. Once you approve it, it goes out on its own." },
  send_on_my_behalf: { label: "Send on my behalf", line: "Your team sends the emails that pass every check: each fact against its source, the fit for that place, and the sending rules. Journalist emails still wait for your yes." },
};
export const isAutonomy = (m: unknown): m is Autonomy => m === "ask_first" || m === "send_on_my_behalf";
/** The workspace's setting: the newest workspace.autonomy audit row; "Ask me first" when there is none. */
export async function readAutonomy(db: Pick<SendDb, "select">, subjectId: string): Promise<Autonomy> {
  const [r] = await db.select<Any>("audit_log", `action=eq.${AUTONOMY_ACTION}&entity=eq.subject&entity_id=eq.${subjectId}&select=detail,at&order=at.desc&limit=1`).catch(() => [] as Any[]);
  return isAutonomy(r?.detail?.mode) ? r.detail.mode : "ask_first";
}
export async function setAutonomy(db: SendDb, subjectId: string, userId: string, mode: Autonomy) {
  await db.insert("audit_log", { actor: `user:${userId}`, action: AUTONOMY_ACTION, entity: "subject", entity_id: subjectId,
    detail: { mode, shown: AUTONOMY_COPY[mode].line } });
  await db.rpc("append_subject_event", { p_subject: subjectId, p_kind: "state", p_actor: `user:${userId}`, p_visible: true, p_refs: { autonomy: mode },
    p_message: mode === "send_on_my_behalf" ? "You asked your team to send emails on your behalf when they pass every check." : "You asked your team to ask you before each email goes out." }).catch(() => null);
  return mode;
}

// ---- the recipient -------------------------------------------------------------------------------------------------------
const EMAIL_RE = /[A-Z0-9._%+'-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi;
const BAD_ADDR = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|abuse)@|@(example\.(com|org|net)|test\.com|localhost)$/i;
export const normEmail = (e: string) => String(e ?? "").trim().toLowerCase().replace(/^mailto:/, "");
export const recipientHash = (e: string) => sha256Hex(normEmail(e));
export const domainOf = (e: string) => normEmail(e).split("@")[1] ?? "";
/**
 * The one address this item goes to. An address given on purpose (place.contact_email / email / to) wins; otherwise the
 * single address found in the place's notes (access, contact) or the draft's contact part. Two or more found and none
 * given on purpose: no recipient (one recipient per email; the customer says which).
 */
export function recipientOf(o: Any): { to: string | null; reason?: "no_address" | "several_addresses" } {
  const pl = o?.place ?? {};
  for (const k of ["contact_email", "email", "to"]) { const v = normEmail(pl[k] ?? ""); if (v && new RegExp(`^${EMAIL_RE.source}$`, "i").test(v) && !BAD_ADDR.test(v)) return { to: v }; }
  const text = [pl.access, pl.contact, ...(Array.isArray(o?.draft?.parts) ? o.draft.parts.filter((p: Any) => p?.key === "contact").map((p: Any) => p.text) : [])].filter(Boolean).join(" ");
  const found = [...new Set((String(text).match(EMAIL_RE) ?? []).map(normEmail).filter((e) => !BAD_ADDR.test(e)))];
  if (found.length === 1) return { to: found[0] };
  return { to: null, reason: found.length > 1 ? "several_addresses" : "no_address" };
}

// ---- quiet hours ---------------------------------------------------------------------------------------------------------
export const QUIET = { from: 20, to: 8 }; // 20:00 to 08:00 in the recipient's zone, and weekends
const validTz = (tz: unknown): string | null => { if (typeof tz !== "string" || !tz) return null; try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz; } catch { return null; } };
export const recipientTz = (o: Any): string | null => validTz(o?.place?.tz ?? o?.place?.timezone ?? null);
function weekdayIn(now: Date, tz: string) { return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now); }
/** Null when now is fine to send in tz; else the next weekday 08:00 there (to the hour). Unknown zone: no quiet hours. */
export function quietUntil(now: Date, tz: string | null): Date | null {
  if (!tz) return null;
  const ok = (d: Date) => { const h = localParts(d, tz).hour; const wd = weekdayIn(d, tz); return h >= QUIET.to && h < QUIET.from && wd !== "Sat" && wd !== "Sun"; };
  if (ok(now)) return null;
  const t = new Date(now); t.setUTCMinutes(0, 0, 0);
  for (let i = 0; i < 24 * 4; i++) { t.setUTCHours(t.getUTCHours() + 1); if (ok(t)) return t; }
  return null;
}

// ---- receipts ------------------------------------------------------------------------------------------------------------
export type SendStatus = "would_send" | "held" | "queued" | "sent" | "delivered" | "bounced" | "complained" | "replied" | "opted_out" | "failed";
export interface SendReceipt {
  status: SendStatus; reason?: string | null; hash?: string; to_hash?: string; to_domain?: string; day?: string; at?: string; next_at?: string | null;
  provider_id?: string | null; dry_run?: boolean; via?: "ask_first" | "autopilot"; kind?: "first" | "follow_up";
  events?: { type: string; at: string }[]; replied_at?: string | null; reply_via?: "manual" | "inbound" | null; follow_up_id?: string | null; follow_up_of?: string | null;
  preview?: { from: string; reply_to: string; subject: string; text: string } | null;
}
export const receiptOf = (o: Any): SendReceipt | null => (o?.provider_receipt && typeof o.provider_receipt === "object" && o.provider_receipt.send ? o.provider_receipt.send : null);
/** Statuses that count as "this address was written to" (dedupe and daily cap). A dry run counts, so the dry run behaves like the real thing. */
export const CONTACTED = new Set<SendStatus>(["would_send", "queued", "sent", "delivered", "bounced", "complained", "replied"]);
export const OUT = new Set<SendStatus>(["sent", "delivered", "replied", "bounced", "complained"]);

// ---- checks for "Send on my behalf" --------------------------------------------------------------------------------------
export function autopilotChecks(o: Any): { ok: boolean; failed: string[] } {
  const failed: string[] = []; const it = itemOfRow(o);
  if (o?.guard?.passed !== true) failed.push("fact_check");
  if (!(o?.place?.fit_reason || o?.place?.follow_up_of)) failed.push("fit");
  if (!EMAIL_ITEMS.has(it)) failed.push("not_email");
  if (it === "journalist_email") failed.push("journalist_needs_yes");
  if ((o?.draft?.placeholders ?? []).length) failed.push("gaps_open");
  if (!String(o?.subject_line ?? "").trim() || String(o?.body ?? "").trim().length < 40) failed.push("empty");
  if ((o?.guard?.warnings ?? []).some((w: unknown) => /spam|guarantee|pay.?to.?play|unsubscribe/i.test(String(w)))) failed.push("compliance");
  return { ok: !failed.length, failed };
}

// ---- the decision (pure) -------------------------------------------------------------------------------------------------
export interface DecideIn {
  o: Any; mode: Autonomy; plan: string | null; stopped: boolean; live: boolean; now: Date;
  to: string | null; toReason?: string; suppressed: boolean; recentToSame: boolean; usedToday: number; caps: PlanCaps;
  firstReplied?: boolean; // a follow-up whose first email got a reply
}
export type Act = "send" | "dry_run" | "hold" | "defer" | "skip";
export interface Decision { act: Act; reason: string; via?: "ask_first" | "autopilot"; next_at?: string | null }
export function decide(d: DecideIn): Decision {
  const o = d.o; const r = receiptOf(o);
  if (!isEmailItem(o)) return { act: "skip", reason: "not_email_item" };
  if (d.stopped) return { act: "skip", reason: "stopped" };
  if (!d.plan) return { act: "skip", reason: "no_plan" };
  if (d.firstReplied) return { act: "skip", reason: "they_replied" };
  if (r && r.hash === o.body_hash && (OUT.has(r.status) || r.status === "queued" || (r.status === "would_send" && !d.live))) return { act: "skip", reason: "already_done" };
  let via: "ask_first" | "autopilot";
  if (o.state === "approved" && o.approved_hash && o.approved_hash === o.body_hash) via = "ask_first";
  else if (d.mode === "send_on_my_behalf" && o.state === "awaiting_approval") {
    const c = autopilotChecks(o); if (!c.ok) return { act: "skip", reason: `waiting_for_you:${c.failed.join(",")}` };
    via = "autopilot";
  } else return { act: "skip", reason: "waiting_for_you" };
  if ((o.draft?.placeholders ?? []).length) return { act: "hold", reason: "gaps_open", via };
  if (!d.to) return { act: "hold", reason: d.toReason ?? "no_address", via };
  if (d.suppressed) return { act: "hold", reason: "opted_out", via };
  if (d.recentToSame) return { act: "hold", reason: "recently_contacted", via };
  if (d.usedToday >= d.caps.emails_per_day) return { act: "defer", reason: "daily_cap", via };
  const q = quietUntil(d.now, recipientTz(o));
  if (q) return { act: "defer", reason: "quiet_hours", via, next_at: q.toISOString() };
  return { act: d.live ? "send" : "dry_run", reason: d.live ? "ok" : "dry_run_flags_off", via };
}

// ---- the email -----------------------------------------------------------------------------------------------------------
const undash = (t: unknown) => String(t ?? "").replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s+[\u2013\u2014]\s+/g, ", ").replace(/[\u2013\u2014]/g, ", ");
const escH = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const cleanName = (n: string) => undash(n).replace(/["<>\r\n,;]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "A PRmonster customer";
export interface Customer { name: string; replyTo: string }
export interface BuiltEmail {
  from: string; to: string[]; reply_to: string[]; subject: string; text: string; html: string;
  headers: Record<string, string>; tags: { name: string; value: string }[];
}
export const optOutLine = (name: string, url: string) =>
  `Sent for ${name} by PRmonster. Replies go straight to ${name}. Rather not hear about this again? Open ${url} and nobody from PRmonster will write to you again.`;
/** The exact email: plain text first, a light HTML twin with no images and no tracking, one recipient. */
export function buildEmail(o: Any, c: Customer, to: string, optOutUrl: string): BuiltEmail {
  const name = cleanName(c.name);
  const subject = undash(o.subject_line ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const body = undash(o.body ?? "").replace(/\r\n/g, "\n").trim();
  const foot = optOutLine(name, optOutUrl);
  const text = `${body}\n\n${foot}\n`;
  const paras = body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px">${escH(p).replace(/\n/g, "<br>")}</p>`).join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light only"></head><body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#111111;background:#FFFFFF">` +
    `${paras}<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#5C5B58">${escH(foot.replace(optOutUrl, "OPTOUT")).replace("OPTOUT", `<a href="${escH(optOutUrl)}" style="color:#5C5B58">this link</a>`)}</p></body></html>`;
  return {
    from: `${name} via PRmonster <${SENDER_ADDRESS}>`, to: [normEmail(to)], reply_to: [normEmail(c.replyTo)], subject, text, html,
    headers: { "List-Unsubscribe": `<${optOutUrl}>, <mailto:${SENDER_ADDRESS}?subject=unsubscribe>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    tags: [{ name: "kind", value: "send_desk" }, { name: "outreach", value: String(o.id).replace(/[^A-Za-z0-9_-]/g, "") }],
  };
}

// ---- opt-out links -------------------------------------------------------------------------------------------------------
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(secret: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(`prmonster-opt-out:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg))).slice(0, 32);
}
const linkSecret = (env: SendEnv) => env.EMAIL_LINK_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "";
export async function optOutUrl(env: SendEnv, outreachId: string, toHash: string) {
  return `${ORIGIN}/api/email/opt-out?o=${encodeURIComponent(outreachId)}&t=${await hmac(linkSecret(env), `${outreachId}.${toHash}`)}`;
}
export async function optOutValid(env: SendEnv, outreachId: string, toHash: string, token: string) {
  if (!linkSecret(env) || !token) return false;
  const want = await hmac(linkSecret(env), `${outreachId}.${toHash}`);
  if (want.length !== token.length) return false; let x = 0; for (let i = 0; i < want.length; i++) x |= want.charCodeAt(i) ^ token.charCodeAt(i); return x === 0;
}
export async function suppress(db: SendDb, toHash: string, reason: "unsubscribe" | "bounce" | "complaint" | "manual") {
  await db.insert("suppressions", { contact_hash: toHash, channel: "email", reason }, { upsertOn: "contact_hash,channel", ignoreDuplicates: true }).catch(() => []);
}
/** The opt-out link was opened and confirmed: suppress the address, mark the item, never write again. */
export async function optOut(db: SendDb, env: SendEnv, outreachId: string, token: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(outreachId)) return false;
  const [o] = await db.select<Any>("outreach", `id=eq.${outreachId}&select=id,subject_id,provider_receipt`);
  const r = receiptOf(o); if (!o || !r?.to_hash || !(await optOutValid(env, o.id, r.to_hash, token))) return false;
  await suppress(db, r.to_hash, "unsubscribe");
  await writeReceipt(db, o, { events: [...(r.events ?? []), { type: "opted_out", at: new Date().toISOString() }], ...(OUT.has(r.status) ? {} : { status: "opted_out" }) });
  return true;
}

// ---- reading what is already out -----------------------------------------------------------------------------------------
export async function isSuppressed(db: Pick<SendDb, "select">, toHash: string) {
  return (await db.select<Any>("suppressions", `contact_hash=eq.${toHash}&channel=eq.email&select=reason&limit=1`)).length > 0;
}
/** Another email to this address inside the cooldown, from any workspace (the follow-up of this same thread excepted). */
export async function recentlyContacted(db: Pick<SendDb, "select">, toHash: string, o: Any, caps: PlanCaps, now: Date) {
  const rows = await db.select<Any>("outreach", `provider_receipt->send->>to_hash=eq.${toHash}&select=id,provider_receipt&limit=50`);
  const since = now.getTime() - caps.recipient_cooldown_days * 86400e3;
  const thread = new Set([o.id, o.place?.follow_up_of, receiptOf(o)?.follow_up_id].filter(Boolean));
  return rows.some((x) => { const r = receiptOf(x); return !thread.has(x.id) && !thread.has(r?.follow_up_of) && r && CONTACTED.has(r.status) && Date.parse(r.at ?? "") >= since; });
}
/** Emails this workspace sent (or would have sent) in its local day. */
export async function usedToday(db: Pick<SendDb, "select">, subjectId: string, day: string) {
  const rows = await db.select<Any>("outreach", `subject_id=eq.${subjectId}&provider_receipt->send->>day=eq.${day}&select=id,provider_receipt&limit=200`);
  return rows.filter((x) => CONTACTED.has(receiptOf(x)?.status as SendStatus)).length;
}
export async function writeReceipt(db: Pick<SendDb, "update">, o: Any, patch: Partial<SendReceipt>, extra: Any = {}) {
  const prev = o.provider_receipt && typeof o.provider_receipt === "object" ? o.provider_receipt : {};
  const send = { ...(prev.send ?? {}), ...patch };
  const [u] = await db.update<Any>("outreach", `id=eq.${o.id}`, { provider_receipt: { ...prev, send }, ...extra });
  o.provider_receipt = { ...prev, send }; return u ?? o;
}

// ---- follow-ups ----------------------------------------------------------------------------------------------------------
/** One follow-up, only after a real send, after N days, never after a reply, a bounce, a complaint or an opt-out. */
export function followUpDue(o: Any, caps: PlanCaps, now: Date): boolean {
  const r = receiptOf(o); if (!r || r.kind === "follow_up" || o.origin === "follow_up") return false;
  if (!(r.status === "sent" || r.status === "delivered")) return false;
  if (r.replied_at || r.follow_up_id || caps.follow_ups_max < 1) return false;
  return Date.parse(r.at ?? "") + caps.follow_up_after_days * 86400e3 <= now.getTime();
}
/** A short, polite nudge in the customer's voice. No new claims, so nothing new to fact check. */
export function followUpBody(o: Any, firstName: string) {
  const place = shortPlace(String(o.place?.name ?? "")) || "your readers";
  const subj = String(o.subject_line ?? "").replace(/^(re:\s*)+/i, "").trim();
  const sign = cleanName(firstName).split(/\s+/)[0] || "";
  return {
    subject_line: `Re: ${subj}`.slice(0, 200),
    body: `Hi again,\n\nI wanted to check you saw my note below${subj ? ` about "${subj}"` : ""}. I think it could be a good fit for ${place}, and I am happy to send anything that helps.\n\nIf it is not right for you, no problem at all, and I will not write again about it.\n\nThanks for your time,\n${sign}`,
  };
}
export function followUpRow(o: Any, firstName: string) {
  const f = followUpBody(o, firstName);
  return {
    subject_id: o.subject_id, scan_id: o.scan_id ?? null, brief_id: o.brief_id ?? null, match_id: o.match_id ?? null, origin: "follow_up",
    channel: o.channel ?? "email", destination: o.destination, recipient_hash: o.recipient_hash, subject_line: f.subject_line, body: f.body,
    state: "awaiting_approval", place: { ...(o.place ?? {}), follow_up_of: o.id }, place_type: o.place_type ?? "podcast_guest",
    draft: { parts: [{ key: "body", label: "Email", text: f.body, segments: [{ kind: "connective", text: f.body }] }], placeholders: [] },
    claims: [], guard: { passed: true, follow_up: true, warnings: [] }, operation_key: `followup:${o.id}`,
  };
}

// ---- status for Today and Review -----------------------------------------------------------------------------------------
export const STATUS_LINE: Record<SendStatus, string> = {
  would_send: "Ready to send. Sending starts when your team goes live.", held: "Waiting", queued: "Going out now", sent: "Sent",
  delivered: "Delivered", bounced: "Did not arrive", complained: "Marked as unwanted. Never written to again.", replied: "They replied",
  opted_out: "They asked not to hear more. Never written to again.", failed: "Could not be sent. Your team will look at it.",
};
export const HOLD_LINE: Record<string, string> = {
  gaps_open: "Waiting for your words in its gaps.", no_address: "Waiting for an address to write to.", several_addresses: "Waiting for you to pick one address.",
  opted_out: "Not sent: this address asked not to hear from us.", recently_contacted: "Not sent yet: this person heard from PRmonster recently.",
  daily_cap: "Goes out tomorrow: today's emails are used.", quiet_hours: "Goes out in their morning.", no_consent: "Waiting for your OK to send in your name.",
};
export function statusLine(r: SendReceipt | null): string | null {
  if (!r) return null;
  if (r.status === "held") return HOLD_LINE[r.reason ?? ""] ?? "Waiting";
  return STATUS_LINE[r.status] ?? null;
}
export interface OutSummary { sent: number; replied: number; bounced: number; ready: number; waiting: number; line: string }
export function outSummary(rows: Any[]): OutSummary {
  let sent = 0, replied = 0, bounced = 0, ready = 0, waiting = 0;
  for (const o of rows) { const r = receiptOf(o); if (!r) continue;
    if (r.status === "sent" || r.status === "delivered" || r.status === "replied") sent++;
    if (r.status === "replied" || r.replied_at) replied++;
    if (r.status === "bounced" || r.status === "complained") bounced++;
    if (r.status === "would_send") ready++;
    if (r.status === "held") waiting++; }
  const parts: string[] = [];
  if (sent) parts.push(`Your team sent ${sent === 1 ? "one email" : `${sent} emails`} for you.`);
  if (replied) parts.push(`${replied === 1 ? "One reply" : `${replied} replies`} came back to your inbox.`);
  if (bounced) parts.push(`${bounced === 1 ? "One email" : `${bounced} emails`} did not arrive.`);
  if (ready) parts.push(`${ready === 1 ? "One email is" : `${ready} emails are`} ready to send. Sending starts when your team goes live.`);
  if (waiting) parts.push(`${waiting === 1 ? "One email waits" : `${waiting} emails wait`} on something.`);
  return { sent, replied, bounced, ready, waiting, line: parts.join(" ") || "No emails have gone out yet." };
}

// ---- one pass of the desk ------------------------------------------------------------------------------------------------
export interface Mailer { send(e: BuiltEmail, idempotencyKey: string): Promise<{ ok: boolean; id?: string; error?: string }> }
export interface DeskDeps { emailOf(userId: string): Promise<string | null>; mailer: Mailer; now?: Date; log?: (x: unknown) => void }
const COLS = "id,subject_id,scan_id,brief_id,match_id,origin,channel,destination,recipient_hash,subject_line,body,body_hash,approved_hash,approved_at,state,place,place_type,draft,guard,provider_receipt,consent_id,created_at";
export async function subjectContext(db: SendDb, sid: string, deps: DeskDeps) {
  const [s] = await db.select<Any>("subjects", `id=eq.${sid}&select=id,display_name,kind,owner_user_id,active_scan_id`);
  if (!s) return null;
  const [scan] = s.active_scan_id ? await db.select<Any>("scans", `id=eq.${s.active_scan_id}&select=owner_user_id,timezone`) : [];
  const owner = s.owner_user_id ?? scan?.owner_user_id ?? null;
  const [plan, mode, ks] = await Promise.all([db.rpc<string | null>("subject_plan", { p_subject: sid }).catch(() => null), readAutonomy(db, sid),
    db.select<Any>("kill_switches", `scope=eq.tenant&key=eq.${sid}&active=is.true&select=key&limit=1`).catch(() => [] as Any[])]);
  return { s, owner, tz: scan?.timezone ?? "Europe/Nicosia", plan, mode, stopped: ks.length > 0, replyTo: owner ? await deps.emailOf(owner) : null };
}

/** One pass over email items that may go: send (flags on) or dry run (flags off). Idempotent per body hash. */
export async function runSendDesk(db: SendDb, env: SendEnv, deps: DeskDeps, only: { subjectId?: string; outreachId?: string } = {}) {
  const now = deps.now ?? new Date(); const live = sendLive(env); const log = deps.log ?? ((x) => console.log(JSON.stringify(x)));
  let q = `state=in.(approved,awaiting_approval)&origin=in.(pitch_desk,follow_up)&select=${COLS}&order=created_at.asc&limit=200`;
  if (only.outreachId && /^[0-9a-f-]{36}$/i.test(only.outreachId)) q = `id=eq.${only.outreachId}&${q}`;
  else if (only.subjectId && /^[0-9a-f-]{36}$/i.test(only.subjectId)) q = `subject_id=eq.${only.subjectId}&${q}`;
  const rows = (await db.select<Any>("outreach", q)).filter(isEmailItem);
  const ctx = new Map<string, Awaited<ReturnType<typeof subjectContext>>>();
  const out: Any[] = [];
  for (const o of rows) {
    if (!ctx.has(o.subject_id)) ctx.set(o.subject_id, await subjectContext(db, o.subject_id, deps));
    const c = ctx.get(o.subject_id); if (!c) continue;
    // Autopilot only looks at items waiting for a yes when the workspace chose it; approved items go either way.
    if (o.state === "awaiting_approval" && c.mode !== "send_on_my_behalf") continue;
    const caps = capsFor(c.plan); const lp = localParts(now, c.tz);
    const rc = recipientOf(o); const toHash = rc.to ? await recipientHash(rc.to) : null;
    let firstReplied = false;
    if (o.origin === "follow_up" && o.place?.follow_up_of) {
      const [f] = await db.select<Any>("outreach", `id=eq.${o.place.follow_up_of}&select=provider_receipt`);
      const fr = receiptOf(f); firstReplied = !!(fr?.replied_at || fr?.status === "replied" || fr?.status === "bounced" || fr?.status === "complained");
    }
    const d = decide({ o, mode: c.mode, plan: c.plan, stopped: c.stopped, live, now, to: rc.to, toReason: rc.reason,
      suppressed: toHash ? await isSuppressed(db, toHash) : false, recentToSame: toHash ? await recentlyContacted(db, toHash, o, caps, now) : false,
      usedToday: await usedToday(db, o.subject_id, lp.day), caps, firstReplied });
    if (d.act === "skip") { out.push({ id: o.id, ...d }); continue; }
    const base: Partial<SendReceipt> = { hash: o.body_hash, to_hash: toHash ?? undefined, to_domain: rc.to ? domainOf(rc.to) : undefined, via: d.via,
      kind: o.origin === "follow_up" ? "follow_up" : "first", follow_up_of: o.place?.follow_up_of ?? null };
    if (d.act === "hold" || d.act === "defer") {
      const r = receiptOf(o);
      if (!(r?.status === "held" && r.reason === d.reason && r.hash === o.body_hash)) await writeReceipt(db, o, { ...base, status: "held", reason: d.reason, next_at: d.next_at ?? null, at: now.toISOString() });
      out.push({ id: o.id, ...d }); continue;
    }
    if (!c.replyTo) { await writeReceipt(db, o, { ...base, status: "held", reason: "no_reply_to", at: now.toISOString() }); out.push({ id: o.id, act: "hold", reason: "no_reply_to" }); continue; }
    const email = buildEmail(o, { name: String(c.s.display_name ?? ""), replyTo: c.replyTo }, rc.to!, await optOutUrl(env, o.id, toHash!));
    const preview = { from: email.from, reply_to: email.reply_to[0] ? domainOf(email.reply_to[0]) : "", subject: email.subject, text: email.text };
    if (d.act === "dry_run") {
      log({ send_desk: "dry_run", outreach: o.id, subject_id: o.subject_id, via: d.via, to_domain: base.to_domain, subject: email.subject, chars: email.text.length });
      await writeReceipt(db, o, { ...base, status: "would_send", reason: "flags_off", dry_run: true, day: lp.day, at: now.toISOString(), preview });
      await db.insert("audit_log", { actor: "desk:send", action: "send.dry_run", entity: "outreach", entity_id: o.id, detail: { via: d.via, to_domain: base.to_domain, hash: o.body_hash } }).catch(() => null);
      const place = shortPlace(String(o.place?.name ?? ""));
      await db.rpc("append_subject_event", { p_subject: o.subject_id, p_kind: "outbound", p_actor: "desk:send", p_visible: true, p_refs: { outreach_id: o.id },
        p_message: `Your ${o.origin === "follow_up" ? "follow-up" : ITEM[itemOfRow(o)].label.toLowerCase()} for ${place || "this place"} is ready to send. Sending starts when your team goes live.` }).catch(() => null);
      out.push({ id: o.id, act: "dry_run", via: d.via }); continue;
    }
    // Live. Autopilot: the workspace's standing yes becomes this item's approval of these exact words (the DB guard needs it).
    if (d.via === "autopilot") {
      const [u] = await db.update<Any>("outreach", `id=eq.${o.id}&state=eq.awaiting_approval&body_hash=eq.${o.body_hash}`, { state: "approved", approved_hash: o.body_hash, approved_at: now.toISOString(), approved_by: c.owner });
      if (!u) { out.push({ id: o.id, act: "skip", reason: "changed_meanwhile" }); continue; }
      Object.assign(o, u);
      await db.update("approvals", `ref_id=eq.${o.id}&state=eq.pending&payload_hash=eq.${o.body_hash}`, { state: "approved", decided_at: now.toISOString(), via: "system", reason: "send on my behalf" }).catch(() => []);
      await db.insert("audit_log", { actor: "desk:send", action: "send.autopilot_approved", entity: "outreach", entity_id: o.id, detail: { hash: o.body_hash, mode: c.mode } }).catch(() => null);
    }
    try { await db.update("outreach", `id=eq.${o.id}&state=eq.approved&approved_hash=eq.${o.body_hash}`, { state: "queued" }); }
    catch (e: any) {
      const reason = e?.code === "PM004" ? "no_consent" : e?.code === "PM002" ? "stopped" : e?.code === "PM005" ? "country_rules" : "not_approved";
      await writeReceipt(db, o, { ...base, status: "held", reason, at: now.toISOString() }); out.push({ id: o.id, act: "hold", reason }); continue;
    }
    const m = await deps.mailer.send(email, `send-${o.id}-${String(o.body_hash).slice(0, 16)}`);
    if (m.ok) {
      await writeReceipt(db, o, { ...base, status: "sent", dry_run: false, provider_id: m.id ?? null, day: lp.day, at: now.toISOString(), preview: null }, { state: "sent" });
      const place = shortPlace(String(o.place?.name ?? ""));
      await db.rpc("append_subject_event", { p_subject: o.subject_id, p_kind: "outbound", p_actor: "desk:send", p_visible: true, p_refs: { outreach_id: o.id },
        p_message: `Your team sent your ${o.origin === "follow_up" ? "follow-up" : ITEM[itemOfRow(o)].label.toLowerCase()} to ${place || "this place"}. Replies go to your inbox.` }).catch(() => null);
      out.push({ id: o.id, act: "sent", id_provider: m.id });
    } else {
      await writeReceipt(db, o, { ...base, status: "failed", reason: m.error ?? "send_failed", at: now.toISOString() }, { state: "failed", last_error: m.error ?? "send_failed" });
      out.push({ id: o.id, act: "failed", error: m.error });
    }
  }
  return { live, items: rows.length, results: out };
}

/** Daily: draft the one follow-up for each real send that got no reply after N days (a card for "Ask me first"; autopilot sends it). */
export async function runFollowUps(db: SendDb, deps: DeskDeps, send: (e: { name: string; data: Record<string, unknown> }) => Promise<unknown>) {
  const now = deps.now ?? new Date();
  const rows = await db.select<Any>("outreach", `state=in.(sent)&origin=eq.pitch_desk&provider_receipt->send->>status=in.(sent,delivered)&select=${COLS}&limit=200`);
  const out: Any[] = [];
  for (const o of rows) {
    const c = await subjectContext(db, o.subject_id, deps); if (!c || c.stopped || !c.plan) continue;
    if (!followUpDue(o, capsFor(c.plan), now)) continue;
    let fu: Any;
    try { [fu] = await db.insert<Any>("outreach", followUpRow(o, String(c.s.display_name ?? ""))); }
    catch (e: any) { if (e?.code === "23505") { out.push({ id: o.id, skipped: "exists" }); continue; } throw e; }
    await writeReceipt(db, o, { follow_up_id: fu.id });
    const place = shortPlace(String(o.place?.name ?? ""));
    await requestApproval(db as any, send, { subjectId: o.subject_id, kind: "follow_up", refId: fu.id, payloadHash: fu.body_hash, matchId: o.match_id ?? null,
      routeKind: itemOfRow(o) === "journalist_email" ? "journalist" : "other", title: place || undefined, summary: `Follow-up \u00b7 ${place || itemLabel(itemOfRow(o))}`, requestedBy: "desk:send" }).catch(() => null);
    out.push({ id: o.id, follow_up: fu.id });
  }
  return { checked: rows.length, results: out };
}

/** A reply came (the customer told us, or inbound mail): the thread stops. Any follow-up not yet out is withdrawn. */
export async function markReplied(db: SendDb, o: Any, via: "manual" | "inbound", now = new Date()) {
  const r = receiptOf(o) ?? ({ status: "sent" } as SendReceipt);
  await writeReceipt(db, o, { status: "replied", replied_at: now.toISOString(), reply_via: via, events: [...(r.events ?? []), { type: "replied", at: now.toISOString() }] });
  const fus = await db.select<Any>("outreach", `operation_key=eq.followup:${o.id}&state=in.(draft,awaiting_approval,approved)&select=id`);
  for (const f of fus) {
    await db.update("outreach", `id=eq.${f.id}`, { state: "cancelled", reject_reason: "they replied", rejected_at: now.toISOString() });
    await db.update("approvals", `ref_id=eq.${f.id}&state=eq.pending`, { state: "voided", reason: "they replied" }).catch(() => []);
  }
  return { withdrawn: fus.length };
}

// ---- Resend webhooks -----------------------------------------------------------------------------------------------------
/** Svix signature check (Resend webhooks): v1,<base64 HMAC-SHA256 of "id.timestamp.body"> with the whsec_ secret; 5 minutes tolerance. */
export async function verifySvix(secret: string, h: { id?: string | null; ts?: string | null; sig?: string | null }, body: string, now = Date.now()) {
  if (!secret || !h.id || !h.ts || !h.sig) return false;
  const t = Number(h.ts); if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > 300) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (ch) => ch.charCodeAt(0));
  const k = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${h.id}.${h.ts}.${body}`)))));
  return h.sig.split(" ").some((p) => { const v = p.split(",")[1] ?? ""; if (v.length !== mac.length) return false; let x = 0; for (let i = 0; i < v.length; i++) x |= v.charCodeAt(i) ^ mac.charCodeAt(i); return x === 0; });
}
/** delivered, bounced (hard bounces suppress), complained (suppress), opened (recorded only: PRmonster never adds open tracking). */
export async function handleResendEvent(db: SendDb, ev: Any) {
  const type = String(ev?.type ?? ""); const id = String(ev?.data?.email_id ?? ""); const at = String(ev?.created_at ?? new Date().toISOString());
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return { ignored: "no_email_id" };
  const [o] = await db.select<Any>("outreach", `provider_receipt->send->>provider_id=eq.${id}&select=id,subject_id,provider_receipt,origin,place,match_id&limit=1`);
  if (!o) return { ignored: "not_ours" };
  const r = receiptOf(o)!; const events = [...(r.events ?? []), { type: type.replace(/^email\./, ""), at }].slice(-20);
  if (type === "email.delivered") return writeReceipt(db, o, { events, ...(r.status === "sent" ? { status: "delivered" } : {}) }).then(() => ({ ok: "delivered" }));
  if (type === "email.bounced") {
    const hard = String(ev?.data?.bounce?.type ?? "Permanent").toLowerCase() !== "transient";
    if (hard && r.to_hash) await suppress(db, r.to_hash, "bounce");
    await writeReceipt(db, o, { events, status: "bounced", reason: hard ? "hard_bounce" : "soft_bounce" });
    return { ok: "bounced", suppressed: hard };
  }
  if (type === "email.complained") { if (r.to_hash) await suppress(db, r.to_hash, "complaint"); await writeReceipt(db, o, { events, status: "complained" }); return { ok: "complained" }; }
  await writeReceipt(db, o, { events });
  return { ok: "recorded", type };
}
