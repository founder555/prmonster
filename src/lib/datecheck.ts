import * as chrono from "chrono-node";
import { countryZone } from "./locate";

/**
 * Dates in customer-facing questions (2026-11-26). Agents get the real date in the customer's time zone, and every
 * question is checked before it is asked: each date reference is parsed with chrono-node, widened to the period it names
 * ("March 2026" = 1 to 31 March 2026, a bare year = the whole year), and read with the words around it. A question that
 * treats a past period as upcoming, a future period as past, or writes a range whose start is after its end is refused.
 */
export interface Clock { tz: string; today: string; weekday: string; long: string }

/** The customer's time zone: the scan's own zone (from where they are based, see locate.ts), else the country's zone when the
 *  whole country keeps one offset, else UTC. Never a guess: a multi-zone country with no city stays UTC. */
export function tzFor(country?: string | null, tz?: string | null): string {
  if (tz) { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz; } catch { /* unknown zone */ } }
  return (country ? countryZone(String(country)) : null) ?? "UTC";
}
const ymd = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const longDate = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${iso}T12:00:00Z`));
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function clock(now: Date = new Date(), country?: string | null, zone?: string | null): Clock {
  const tz = tzFor(country, zone); const today = ymd(now, tz);
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long" }).format(now);
  return { tz, today, weekday, long: longDate(today) };
}

/** One line for every agent's system prompt. */
export function todayLine(c: Clock): string { return `Today is ${c.weekday} ${c.long} (${c.today}), time zone ${c.tz}.`; }

/** The date block for agents that write to the customer: today, the windows they tend to use, and the rules. */
export function dateBlock(c: Clock): string {
  const y = Number(c.today.slice(0, 4)); const m = Number(c.today.slice(5, 7));
  const qEndMonth = Math.ceil(m / 3) * 3; const qEnd = new Date(Date.UTC(y, qEndMonth, 0)).toISOString().slice(0, 10);
  return [`DATES: ${todayLine(c)}`,
    `Anything before ${c.long} is in the past; anything after it is upcoming.`,
    `The last 90 days run from ${longDate(addDays(c.today, -90))} to today. The next 90 days run to ${longDate(addDays(c.today, 90))}.`,
    `This quarter ends ${longDate(qEnd)}; this year ends 31 December ${y}; next year is ${y + 1}.`,
    "Write every month with its year and check it against today: ask about things that happened with dates before today, and about plans with dates after today. A range starts before it ends. If you are unsure, name no date (\"in the last three months\", \"in the next few months\")."].join("\n");
}

interface Ref { text: string; index: number; start: string; end: string; cue: "past" | "future" | null }

const PAST = /\b(since|happened|did|was|were|had|has been|have been|ago|last|launched|released|started|founded|earlier|previously|so far|already|in the past)\b/i;
const FUTURE = /\b(coming|upcoming|planned|planning|plan|plans|will|next|ahead|expected|expect|due|soon|scheduled|launching|going to)\b/i;
/** The clause before the date (back to , ; : ? ! . or a standalone "or"/"and"), plus a few words after it. */
function cueOf(text: string, index: number, len: number): "past" | "future" | null {
  const before = text.slice(Math.max(0, index - 80), index); const clause = before.split(/[,;:?!.]|\s(?:or|and)\s/i).pop() ?? "";
  const after = text.slice(index + len, index + len + 14);
  // "before March 2026 ends", "by the end of June 2027": a deadline ahead of the customer.
  if (/^\s*(ends|is over|closes|runs out)\b/i.test(after) || /\b(by|until)\s+(the\s+)?(end\s+of\s+)?$/i.test(clause)) return "future";
  // The nearest cue word wins.
  let best: { at: number; cue: "past" | "future" } | null = null;
  for (const [re, cue] of [[PAST, "past"], [FUTURE, "future"]] as const) {
    const g = new RegExp(re.source, "gi"); let mm: RegExpExecArray | null;
    while ((mm = g.exec(clause))) if (!best || mm.index > best.at) best = { at: mm.index, cue };
  }
  return best?.cue ?? null;
}
const pad = (n: number) => String(n).padStart(2, "0");
/** chrono's parsed component widened to the period it names. */
function periodOf(c: chrono.ParsedComponents): { start: string; end: string } {
  const y = c.get("year")!; const known = (k: chrono.Component) => c.isCertain(k);
  if (known("day")) { const d = `${y}-${pad(c.get("month")!)}-${pad(c.get("day")!)}`; return { start: d, end: d }; }
  if (known("month")) { const mo = c.get("month")!; return { start: `${y}-${pad(mo)}-01`, end: new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10) }; }
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

export function dateRefs(text: string, c: Clock): Ref[] {
  const ref = new Date(`${c.today}T12:00:00Z`);
  const out: Ref[] = [];
  for (const r of chrono.en.parse(text, { instant: ref, timezone: 0 }, { forwardDate: false })) {
    // A relative reference ("last 90 days", "next month") is computed from today by chrono: coherent by construction.
    if (!r.start.isCertain("year")) continue;
    const a = periodOf(r.start); const b = r.end ? periodOf(r.end) : null;
    out.push({ text: r.text, index: r.index, start: a.start, end: (b ?? a).end, cue: cueOf(text, r.index, r.text.length) });
    if (b && b.end < a.start) out.push({ text: `${r.text} (range)`, index: r.index, start: a.start, end: b.end, cue: null });
  }
  // chrono does not read bare years ("since 2024"); a year after a time word is a whole-year period.
  const yre = /\b(since|before|after|by|until|in|during|from|through|for)\s+(?:early\s+|mid\s+|late\s+)?((?:19|20)\d\d)\b(?!\s*[-/])/gi; let m: RegExpExecArray | null;
  while ((m = yre.exec(text))) {
    const at = m.index + m[0].length - 4;
    if (out.some((o) => at >= o.index && at < o.index + o.text.length)) continue;
    out.push({ text: m[2], index: at, start: `${m[2]}-01-01`, end: `${m[2]}-12-31`, cue: cueOf(text, at, 4) });
  }
  return out.sort((x, y) => x.index - y.index);
}

/** Problems with the dates in one customer-facing text; empty when every date reference is coherent with today. */
export function dateProblems(text: string, c: Clock): string[] {
  const refs = dateRefs(String(text ?? ""), c); const probs: string[] = [];
  for (const r of refs) {
    if (r.text.endsWith("(range)")) { probs.push(`"${r.text.replace(" (range)", "")}" ends before it starts`); continue; }
    if (r.cue === "future" && r.end < c.today) probs.push(`"${r.text}" is already past (today is ${c.long}) but is written as upcoming`);
    if (r.cue === "past" && r.start > c.today) probs.push(`"${r.text}" is in the future (today is ${c.long}) but is written as past`);
  }
  // "between X and Y" / "from X to Y" read as two references.
  const pair = /\b(between|from)\b([^.?!]{0,40}?)\b(and|to|until|through)\b/gi; let m: RegExpExecArray | null;
  while ((m = pair.exec(text))) {
    const s = m.index; const e = m.index + m[0].length + 30;
    const inside = refs.filter((r) => r.index >= s && r.index <= e);
    if (inside.length >= 2 && inside[1].end < inside[0].start) probs.push(`the range "${inside[0].text} ... ${inside[1].text}" ends before it starts`);
  }
  return [...new Set(probs)];
}
