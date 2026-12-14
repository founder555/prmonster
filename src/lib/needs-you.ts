/**
 * "Needs you" (Sam, 2026-12-05 02:12): the agents tell the customer when only they can move something forward:
 *   question     a question only they can answer
 *   proof        something only they can send (ID, a screenshot, a logo, a bio, proof of eligibility)
 *   manual_step  a step only they can take on a platform (a sign-in, a verification, a CAPTCHA, a payment)
 *   deadline     a deadline about to pass (an item waiting for their yes, a program closing)
 *   reply        a reply that needs them
 * Each ask is one typed row in public.asks (migration 20261205000034, prepared, NOT applied). Until it is applied every
 * call here answers "migration_pending" and nothing breaks. The customer answers in the app (/app/needs-you: a text box,
 * a yes, "Done", or a file through the scan upload pipeline: sniffed, 25 MB, private bucket, never shared); the answer
 * sends prmonster/ask.answered and the team picks the work back up.
 * Notices are bundled so nobody is spammed: asks wait and go out together in one email at the digest hour, at most
 * needs_you_per_day a day (plan-caps.ts); an urgent ask (a deadline inside 48 hours, a step that blocks work) goes at
 * once, at most needs_you_urgent_per_day. Email through Novu workflow "needs-you" (Front Page layout, src/lib/email-layout.ts)
 * with Resend behind it. Off unless NEEDS_YOU_ENABLED="true" (default false).
 */
import type { Env } from "../env";
import { dateline, esc, renderEmail, type Story } from "./email-layout";
import { capsFor } from "./plan-caps";
import { localParts, DEFAULT_HOUR } from "./approval-notify";
import { sendMail } from "./mail";
import { NOVU_API, novuEnabled } from "./novu";
import { shortPlace } from "./item-types";
import { PUBLIC_ORIGIN } from "./site";

type Any = Record<string, any>;
export const ASK_KINDS = ["question", "proof", "manual_step", "deadline", "reply"] as const;
export type AskKind = (typeof ASK_KINDS)[number];
export type AnswerType = "text" | "file" | "done" | "yes_no";
export const isAskKind = (k: unknown): k is AskKind => typeof k === "string" && (ASK_KINDS as readonly string[]).includes(k);
export const NEEDS_YOU_WORKFLOW = "needs-you";
export const ASK_CREATED = "prmonster/ask.created";
export const ASK_ANSWERED = "prmonster/ask.answered";
export const needsYouEnabled = (env: { NEEDS_YOU_ENABLED?: string }) => env.NEEDS_YOU_ENABLED === "true";

/** Kicker (email and Today) and the button the answer form shows. VISION wording, no dashes. */
export const ASK: Record<AskKind, { kicker: string; line: string; answer: AnswerType; cta: string }> = {
  question: { kicker: "Question", line: "a question only you can answer", answer: "text", cta: "Send answer" },
  proof: { kicker: "Proof", line: "something only you can send", answer: "file", cta: "Send it" },
  manual_step: { kicker: "Your step", line: "a step only you can take", answer: "done", cta: "I did it" },
  deadline: { kicker: "Deadline", line: "a deadline that is close", answer: "done", cta: "Seen it" },
  reply: { kicker: "Reply", line: "a reply that needs you", answer: "text", cta: "Send answer" },
};

export interface Ask {
  id?: string; subject_id: string; kind: AskKind; title: string; why?: string | null; answer_type?: AnswerType; urgent?: boolean;
  due_at?: string | null; ref?: Any; action_url?: string | null; dedupe_key: string; state?: "open" | "answered" | "done" | "expired" | "cancelled";
  notified_at?: string | null; notice_id?: string | null; notice_urgent?: boolean | null; created_by?: string; created_at?: string;
}
export interface AskDb {
  select<T = any>(t: string, q: string): Promise<T[]>;
  insert<T = any>(t: string, rows: unknown, opts?: { upsertOn?: string; ignoreDuplicates?: boolean }): Promise<T[]>;
  update<T = any>(t: string, q: string, p: unknown): Promise<T[]>;
}
const undash = (t: unknown) => String(t ?? "").replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s+[\u2013\u2014]\s+/g, ", ").replace(/[\u2013\u2014]/g, ", ");

/** Is public.asks there yet (the migration is prepared, not applied)? Missing table answers 404 / PGRST205 / 42P01. */
let ready: boolean | null = null;
export async function asksReady(db: Pick<AskDb, "select">, fresh = false): Promise<boolean> {
  if (ready !== null && !fresh) return ready;
  try { await db.select("asks", "select=id&limit=1"); ready = true; } catch { ready = false; }
  return ready;
}
export const _resetAsksReady = () => { ready = null; };

/** An agent needs the customer. Deduped by (subject, dedupe_key) while open. Never throws. */
export async function createAsk(db: AskDb, send: ((e: { name: string; data: Record<string, unknown> }) => Promise<unknown>) | null, a: Ask) {
  if (!isAskKind(a.kind) || !/^[0-9a-f-]{36}$/i.test(a.subject_id) || !a.title?.trim() || !a.dedupe_key) return { ok: false as const, error: "bad_ask" };
  if (!(await asksReady(db))) return { ok: false as const, error: "migration_pending" };
  try {
    const row = { subject_id: a.subject_id, kind: a.kind, title: undash(a.title).slice(0, 200), why: a.why ? undash(a.why).slice(0, 600) : null,
      answer_type: a.answer_type ?? ASK[a.kind].answer, urgent: !!a.urgent, due_at: a.due_at ?? null, ref: a.ref ?? {}, action_url: a.action_url ?? null,
      dedupe_key: a.dedupe_key.slice(0, 200), created_by: a.created_by ?? "agent" };
    const [r] = await db.insert<Any>("asks", row);
    await send?.({ name: ASK_CREATED, data: { ask_id: r.id, subject_id: a.subject_id, urgent: isUrgent(r, new Date()) } }).catch(() => null);
    return { ok: true as const, id: r.id as string };
  } catch (e: any) {
    if (e?.code === "23505") return { ok: true as const, id: null, already: true };
    return { ok: false as const, error: String(e?.code ?? e?.message ?? e).slice(0, 120) };
  }
}

/** Urgent: marked so by the agent, or due inside 48 hours. */
export const URGENT_WITHIN_H = 48;
export function isUrgent(a: Pick<Ask, "urgent" | "due_at">, now: Date) {
  if (a.urgent) return true;
  const t = a.due_at ? Date.parse(a.due_at) : NaN;
  return Number.isFinite(t) && t - now.getTime() <= URGENT_WITHIN_H * 3600e3;
}
/**
 * Which open asks to mail now (pure). Everything not yet mailed goes in one bundle: at once when one of them is urgent and
 * the urgent allowance is left, else at the digest hour when today's allowance is left. Null: nothing to send now.
 */
export function pickNotify(open: Ask[], sentToday: { all: number; urgent: number }, caps: { needs_you_per_day: number; needs_you_urgent_per_day: number },
  hour: number, now: Date, digestHour = DEFAULT_HOUR): { asks: Ask[]; urgent: boolean } | null {
  const waiting = open.filter((a) => (a.state ?? "open") === "open" && !a.notified_at && !(a.due_at && Date.parse(a.due_at) < now.getTime()));
  if (!waiting.length) return null;
  const urgent = waiting.some((a) => isUrgent(a, now));
  if (urgent && sentToday.urgent < caps.needs_you_urgent_per_day) return { asks: sortAsks(waiting, now), urgent: true };
  if (hour === digestHour && sentToday.all < caps.needs_you_per_day) return { asks: sortAsks(waiting, now), urgent: false };
  return null;
}
export const sortAsks = (a: Ask[], now: Date) => [...a].sort((x, y) => Number(isUrgent(y, now)) - Number(isUrgent(x, now)) ||
  String(x.due_at ?? "9").localeCompare(String(y.due_at ?? "9")) || String(x.created_at ?? "").localeCompare(String(y.created_at ?? "")));

// ---- the email -----------------------------------------------------------------------------------------------------------
const WORDS = ["no things", "one thing", "two things", "three things", "four things", "five things", "six things", "seven things", "eight things", "nine things", "ten things"];
export const needsHead = (n: number) => `Your team needs you for ${WORDS[n] ?? `${n} things`}`;
export interface NeedsYouPayload { subjectName: string; asks: Pick<Ask, "kind" | "title" | "due_at" | "urgent">[]; link: string; dateline?: string; urgent?: boolean; perDay?: number }
export function needsYouEmail(p: NeedsYouPayload, now = new Date(), tz = "Europe/Nicosia") {
  const n = p.asks.length; const head = needsHead(n); const name = esc(undash(p.subjectName));
  const due = (a: { due_at?: string | null }) => (a.due_at ? ` (by ${new Date(a.due_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: tz })})` : "");
  const stories: Story[] = p.asks.slice(0, 6).map((a) => ({ kicker: esc(ASK[a.kind].kicker), head: esc(undash(a.title) + due(a)) }));
  const html = renderEmail({
    title: esc(head), preheader: esc(`${undash(p.asks[0]?.title ?? "")}${n > 1 ? ` and ${n - 1} more` : ""}. Only you can do ${n === 1 ? "it" : "these"}.`),
    date: esc(p.dateline ?? dateline(now, tz)), edition: p.urgent ? "Stop press" : `${name} edition`,
    headline: esc(head),
    lede: `Only you can do ${n === 1 ? "this" : "these"} for ${name}. When you answer, your team picks the work back up.`,
    cta: { label: "Open Today", href: esc(p.link), width: 160 }, stories, more: n > 6 ? `And ${n - 6} more in your app.` : undefined,
    footer: `You get this when your team needs something only you can give, at most ${p.perDay ?? 1} a day unless a deadline is close.`,
  });
  const text = `${head}.\n\n${p.asks.map((a) => `${ASK[a.kind].kicker}: ${undash(a.title)}${due(a)}`).join("\n")}\n\nOpen Today: ${p.link}\n\nOnly you can do ${n === 1 ? "this" : "these"} for ${undash(p.subjectName)}. When you answer, your team picks the work back up.`;
  return { subject: head, html, text };
}

export interface NeedsYouNotifier { provider: "novu" | "resend"; notify(to: string, p: NeedsYouPayload, key: string): Promise<{ ok: boolean; id?: string; error?: string }> }
export function resendNeedsYou(env: Env): NeedsYouNotifier {
  return { provider: "resend", notify: async (to, p, key) => { const m = await sendMail(env, { to, ...needsYouEmail(p), tag: "needs_you", idempotencyKey: key }); return m.ok ? { ok: true, id: m.id } : { ok: false, error: m.error }; } };
}
/** Novu workflow needs-you: its one email step prints payload.html and payload.subject (the app renders the Front Page body). */
export function novuNeedsYou(env: Pick<Env, "NOVU_SECRET_KEY" | "NOVU_API_URL">, f: (u: string, i: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): NeedsYouNotifier {
  return { provider: "novu", notify: async (to, p, key) => {
    if (!env.NOVU_SECRET_KEY) return { ok: false, error: "novu_not_configured" };
    const e = needsYouEmail(p);
    try {
      const r = await f(`${(env.NOVU_API_URL || NOVU_API).replace(/\/$/, "")}/v1/events/trigger`, { method: "POST", headers: { authorization: `ApiKey ${env.NOVU_SECRET_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ name: NEEDS_YOU_WORKFLOW, to: { subscriberId: to.toLowerCase(), email: to }, payload: { subject: e.subject, html: e.html, text: e.text, count: p.asks.length, urgent: !!p.urgent }, transactionId: key }) });
      if (r.status === 409) return { ok: true, id: `novu:${key}` };
      if (!r.ok) return { ok: false, error: `novu_${r.status}` };
      const j = await r.json().catch(() => ({})) as Any;
      if (j?.data?.acknowledged === false) return { ok: false, error: `novu_${j.data?.status ?? "not_acknowledged"}` };
      return { ok: true, id: `novu:${j?.data?.transactionId ?? key}` };
    } catch (x: any) { return { ok: false, error: `novu_${String(x?.message ?? x).slice(0, 60)}` }; }
  } };
}
export function needsYouNotifier(env: Env): NeedsYouNotifier {
  if (!novuEnabled(env)) return resendNeedsYou(env);
  const a = novuNeedsYou(env), b = resendNeedsYou(env);
  let last: "novu" | "resend" = "novu";
  return { get provider() { return last; }, notify: async (to, p, key) => { const x = await a.notify(to, p, key); if (x.ok) { last = "novu"; return x; } last = "resend"; const y = await b.notify(to, p, key); return y.ok ? y : { ok: false, error: `${x.error};${y.error}` }; } };
}

// ---- producers the sweep runs (deadlines, steps the Submission Desk cannot take) -----------------------------------------
export async function produceAsks(db: AskDb, now = new Date()) {
  let made = 0;
  const soon = new Date(now.getTime() + URGENT_WITHIN_H * 3600e3).toISOString();
  const cards = await db.select<Any>("approvals", `state=eq.pending&expires_at=lte.${encodeURIComponent(soon)}&expires_at=gt.${encodeURIComponent(now.toISOString())}&select=id,subject_id,title,summary,expires_at&limit=200`).catch(() => [] as Any[]);
  for (const c of cards) {
    const r = await createAsk(db, null, { subject_id: c.subject_id, kind: "deadline", title: `Approve or skip ${shortPlace(String(c.title ?? "an item"))} before it lapses`,
      why: "This item waits for your yes and its deadline is close.", due_at: c.expires_at, urgent: true, ref: { approval_id: c.id }, action_url: "/app/review", dedupe_key: `deadline:${c.id}`, created_by: "desk:needs-you" });
    if (r.ok && r.id) made++;
  }
  const subs = await db.select<Any>("submissions", `state=eq.needs_input&select=id,subject_id,questions,stops,destination_id,error&limit=200`).catch(() => [] as Any[]);
  for (const s of subs) {
    const stop = (Array.isArray(s.stops) ? s.stops : [])[0] ?? {};
    const isProof = /upload|logo|screenshot|document|proof|id\b|identity|bio/i.test(JSON.stringify(stop) + JSON.stringify(s.questions ?? ""));
    const r = await createAsk(db, null, { subject_id: s.subject_id, kind: isProof ? "proof" : "manual_step",
      title: undash(String(stop.label ?? stop.reason ?? (isProof ? "A file only you can send for a listing" : "A sign-in or check only you can do for a listing"))).slice(0, 180),
      why: "Your team filled in everything else. This part needs you.", ref: { submission_id: s.id }, action_url: "/app/needs-you", dedupe_key: `submission:${s.id}`, created_by: "desk:needs-you" });
    if (r.ok && r.id) made++;
  }
  return made;
}

/** One hourly pass: produce asks, then mail each subject its bundle when pickNotify says so. */
export async function runNeedsYou(db: AskDb & { rpc<T = any>(fn: string, a: Record<string, unknown>): Promise<T> }, env: Env, notifier: NeedsYouNotifier,
  emailOf: (userId: string) => Promise<string | null>, now = new Date()) {
  if (!needsYouEnabled(env)) return { skipped: "NEEDS_YOU_ENABLED off" };
  if (!(await asksReady(db, true))) return { skipped: "migration_pending" };
  const made = await produceAsks(db, now);
  const open = await db.select<Ask & Any>("asks", "state=eq.open&select=*&order=created_at.asc&limit=1000");
  const by = new Map<string, Ask[]>(); for (const a of open) { if (!by.has(a.subject_id)) by.set(a.subject_id, []); by.get(a.subject_id)!.push(a); }
  const out: Any[] = [];
  for (const [sid, asks] of by) {
    const [s] = await db.select<Any>("subjects", `id=eq.${sid}&select=display_name,owner_user_id,active_scan_id`); if (!s) continue;
    const [scan] = s.active_scan_id ? await db.select<Any>("scans", `id=eq.${s.active_scan_id}&select=owner_user_id,timezone`) : [];
    const [pref] = await db.select<Any>("approval_prefs", `subject_id=eq.${sid}&select=digest_hour,tz`).catch(() => [] as Any[]);
    const tz = pref?.tz ?? scan?.timezone ?? "Europe/Nicosia"; const lp = localParts(now, tz);
    const plan = await db.rpc<string | null>("subject_plan", { p_subject: sid }).catch(() => null);
    const caps = capsFor(plan);
    const todays = await db.select<Any>("asks", `subject_id=eq.${sid}&notified_at=not.is.null&select=notice_id,notice_urgent,notified_at&order=notified_at.desc&limit=100`);
    const day = todays.filter((a) => localParts(new Date(a.notified_at), tz).day === lp.day);
    const notices = new Map(day.map((a) => [a.notice_id, !!a.notice_urgent]));
    const pick = pickNotify(asks, { all: [...notices.values()].filter((u) => !u).length, urgent: [...notices.values()].filter(Boolean).length }, caps, lp.hour, now, pref?.digest_hour ?? DEFAULT_HOUR);
    if (!pick) continue;
    const owner = s.owner_user_id ?? scan?.owner_user_id; const to = owner ? await emailOf(owner) : null;
    if (!to) { out.push({ sid, skipped: "no_email" }); continue; }
    const notice = `needs-${sid}-${lp.day}-${pick.urgent ? "u" : "d"}-${pick.asks.length}-${String(pick.asks[0].id).slice(0, 8)}`;
    // Claim the asks first, so a second run never mails them again.
    const ids = pick.asks.map((a) => a.id).filter(Boolean);
    const claimed = await db.update<Any>("asks", `id=in.(${ids.join(",")})&notified_at=is.null`, { notified_at: now.toISOString(), notice_id: notice, notice_urgent: pick.urgent });
    if (!claimed.length) continue;
    const r = await notifier.notify(to, { subjectName: String(s.display_name ?? ""), asks: claimed as Ask[], link: `${PUBLIC_ORIGIN}/app/needs-you`, dateline: dateline(now, tz), urgent: pick.urgent, perDay: caps.needs_you_per_day }, notice);
    if (!r.ok) await db.update("asks", `notice_id=eq.${notice}`, { notified_at: null, notice_id: null, notice_urgent: null });
    out.push({ sid, sent: r.ok, n: claimed.length, urgent: pick.urgent, provider: notifier.provider, error: r.error });
  }
  return { made, subjects: by.size, results: out };
}

/** The customer answered (text, a yes, "Done", or a file already stored by the caller). The team resumes on ASK_ANSWERED. */
export async function answerAsk(db: AskDb, ask: Ask & Any, a: { answer?: string; file?: Any | null; userId: string }, now = new Date()) {
  const done = ask.answer_type === "done" || ask.kind === "deadline";
  const text = String(a.answer ?? "").trim().slice(0, 2000);
  if (!done && !text && !a.file) return { ok: false as const, error: "empty_answer" };
  const [u] = await db.update<Any>("asks", `id=eq.${ask.id}&state=eq.open`, { state: done && !text ? "done" : "answered", answer: text || (done ? "done" : null),
    answer_file: a.file ?? null, answered_at: now.toISOString(), answered_by: a.userId });
  if (!u) return { ok: false as const, error: "not_open" };
  return { ok: true as const, ask: u };
}
