/**
 * Today, the app home (blueprint 33 §2.1, plan 34 §3; design = lab Today v2, prmonster-lab /today, 2026-12-01).
 * Three jobs, in this order of attention: what needs you (one focal list and one button), what your team did, what is next.
 * The v2 "Your presence" panel keeps only what PRmonster already measures for every customer (outside mentions from the
 * brief's evidence, listings and coverage from placements). The AI-answer, search and entity checks of the lab were one-off
 * runs with no job behind them yet, so they are not shown (docs/plans/36-app-build.md, next steps).
 * loadToday reads rows (SELECT only); buildToday is pure, so tests feed it rows directly. Nothing here writes or sends.
 */
import { ITEM, itemLabel, itemOfRow, numberWord, readyLine, splitLabel, type ItemType } from "./item-types";
import { outSummary } from "./send-desk";
import { ASK, isAskKind } from "./needs-you";
type Any = Record<string, any>;
export interface TodayDb { select<T = unknown>(table: string, query: string): Promise<T[]> }

export interface TodayRows {
  subject: { id: string; display_name: string | null; primary_url: string | null; kind?: string | null };
  scans: { id: string; created_at: string; timezone?: string | null }[];   // the user's scans of this subject, oldest first
  activeScanId: string | null;
  briefs: { scan_id: string; version: number; created_at: string; content?: Any }[]; // versions of the active scan (content on the newest only)
  scores: { scan_id: string; brief_version: number; total: number; created_at: string }[];
  approvals: Any[];      // approvals of the subject: pending (Needs you) and decided (feed)
  outreach: Any[];       // outreach of the subject that is awaiting_approval or approved (gaps, places, card-less drafts)
  questions: { state: string }[];
  events: Any[];         // subject_events, customer_visible only
  matches: Any[];        // queued/proposed matches with destination/opportunity names
  matchCount: number;    // places in the plan (matches not skipped or stopped)
  placements: Any[];
  outside: { now: number; first: number | null };
  sends?: Any[];         // outreach with a send desk receipt (sent, replied, did not arrive, ready to send)
  asks?: Any[];          // open "needs you" asks (empty until migration 34 is applied)
  stopped?: boolean;     // the subject's stop switch is on (kill_switches scope tenant, active)
}

/** One item waiting for the customer. card/ref/hash let Today approve or skip it in place (2026-12-05, plan 39 A3). */
export interface TodayRow { place: string; dom: string; gaps: number; type: string; label: string;
  kind?: "outreach" | "submission"; card?: { id: string; hash: string } | null; ref?: string | null; hash?: string | null;
  field?: { label: string; text: string } | null;    // one line of the draft to show when the item opens inline
  gap?: { q: string; key: string; text: string; ph: string } | null; // the one line only the customer can write, and the part it sits in
  expires_at?: string | null }
/** kind "earned": a result (Placement Proof found the customer live, a link added); "did": what the team or the customer did. */
export interface FeedItem { at: string; text: string; kind?: "earned" | "did" }
export interface NextItem { title: string; line: string; dom: string | null }
export interface PresenceItem { id: string; title: string; status: string; tone: "ok" | "mid" | "bad"; key: string; body: string; note: string | null }
export interface TodayView {
  subject: { id: string; name: string; site: string; kind: string | null };
  scan_id: string | null; tz: string;
  headline: { name: string; outside: number };
  lead: string;
  base: { label: string; when: string | null; value: string; was: string | null }[];
  presence: PresenceItem[];
  needs: { drafts: number; questions: number; line: string; rows: TodayRow[]; more: number; review: boolean; brief_href: string | null;
    asks: { n: number; line: string | null; rows: { kicker: string; title: string; urgent: boolean }[] } };
  did: { sub: string | null; feed: FeedItem[] };
  next: NextItem[];
  /** For the native Today (plan 39 A3): the stop switch, what is live (Placement Proof rows), and what the customer approved. */
  stopped: boolean;
  live: { place: string; url: string; at: string }[];
  approved: { place: string; at: string | null }[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const dom = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** Customer copy never carries an em or en dash (Sam's rule; same as review-view nodash, kept local to stay pure). */
export const undash = (t: unknown) => String(t ?? "").replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s+[\u2013\u2014]\s+/g, ", ").replace(/[\u2013\u2014]/g, ", ");
const shortPlace = (n: string) => undash(n.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+-\s+.*$/, "").trim() || n);
const n0 = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** The feed line a desk writes for a new card (approvals.ts preparedLine), and the older desk line it replaced (2026-12-05). */
const PREPARED = /^Your team prepared (?:a|an) (.+?) for (.+?)\. It is ready for your approval\.$/;
const OLD_DESK = /^The (?:Pitch|Submission) Desk drafted (?:a|an) (.+?) for (.+?)\. It waits for you in Review\.$/;
const OLD_TYPE: Record<string, ItemType> = { "directory listing": "listing", "showcase listing": "showcase", "email to a newsroom": "journalist_email", "guest request": "podcast_guest",
  application: "application", submission: "listing" };
const BY_LINE = new Map(Object.entries(ITEM).map(([k, d]) => [d.line.replace(/^an? /, ""), k as ItemType]));
/** A desk's feed line as [item type, place] (old "The Pitch Desk drafted ..." lines read as the new ones). */
export function preparedOf(text: string): [ItemType, string] | null {
  const m = PREPARED.exec(text); if (m && BY_LINE.has(m[1])) return [BY_LINE.get(m[1])!, m[2]];
  const o = OLD_DESK.exec(text); if (o) return [OLD_TYPE[o[1]] ?? "listing", o[2]];
  return null;
}
/** "25 Nov" in the subject's zone (server side; the page re-renders times in the viewer's zone). */
export function dayOf(iso: string, tz: string) {
  try { return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: tz }); }
  catch { return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }); }
}

const FIELD_LABEL: Record<string, string> = { tagline: "Tagline", short_description: "Description", one_line: "One line", headline: "Headline" };
/** The one line of a draft shown when it opens on Today: an email's subject, else a listing's tagline or description. */
function fieldOf(o: Any, parts: Any[]): { label: string; text: string } | null {
  const sl = String(o.subject_line ?? "").trim();
  if (sl) return { label: "Subject", text: undash(sl) };
  for (const k of Object.keys(FIELD_LABEL)) { const p = parts.find((x) => x?.key === k && String(x.text ?? "").trim() && !/\[[^\]]+\]/.test(String(x.text)));
    if (p) return { label: FIELD_LABEL[k], text: undash(String(p.text).trim()).slice(0, 200) }; }
  return null;
}
/** "[Which category fits?]" as the question shown, plus the part it sits in (Today fills it through /api/pitches/:id/edit). */
function gapOf(ph: string, parts: Any[]): TodayRow["gap"] {
  const p = parts.find((x) => typeof x?.text === "string" && x.text.includes(ph)); if (!p?.key) return null;
  const q = undash(ph.replace(/^\[|\]$/g, "").trim()); if (!q) return null;
  return { q: q.charAt(0).toUpperCase() + q.slice(1), key: String(p.key), text: String(p.text), ph };
}

export function buildToday(r: TodayRows): TodayView {
  const tz = r.scans.find((s) => s.id === r.activeScanId)?.timezone || r.scans[0]?.timezone || "UTC";
  const name = undash(r.subject.display_name || dom(r.subject.primary_url) || "Your brief");
  const site = dom(r.subject.primary_url);
  const latest = [...r.briefs].sort((a, b) => b.version - a.version)[0];
  const firm = latest?.content?.firm ?? {};

  // ---- score journey (v2 "base"): first scored brief of the subject, then the newest
  const sc = [...r.scores].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const first = sc[0], last = sc[sc.length - 1];
  const base: TodayView["base"] = [];
  if (first) base.push({ label: "First scan", when: dayOf(first.created_at, tz), value: String(first.total), was: null });
  if (last && last !== first) base.push({ label: "Last read", when: dayOf(last.created_at, tz), value: String(last.total), was: null });
  base.push({ label: "Outside mentions", when: null, value: String(r.outside.now), was: r.outside.first != null && r.scans.length > 1 ? String(r.outside.first) : null });
  let lead = "";
  if (first && last && last !== first) lead = last.total === first.total ? `Your score is ${last.total}, the same as at your first scan on ${dayOf(first.created_at, tz)}.`
    : `Since your first scan on ${dayOf(first.created_at, tz)}, your score went from ${first.total} to\u00a0${last.total}.`;
  else if (first) lead = `Your score is ${first.total}. Your team updates it as things happen.`;
  lead += r.outside.now === 0 ? `${lead ? " " : ""}No outside site we checked names you yet.` : `${lead ? " " : ""}${n0(r.outside.now, "outside site names", "outside sites name")} you.`;

  // ---- what needs you: pending cards first (one queue), then any older draft that has no card yet
  const byId = new Map(r.outreach.map((o) => [o.id, o]));
  const pending = r.approvals.filter((a) => a.state === "pending" && (a.kind === "outreach" || a.kind === "submission"))
    .sort((a, b) => (a.route_rank ?? 99) - (b.route_rank ?? 99) || String(a.expires_at ?? "9").localeCompare(String(b.expires_at ?? "9")) || String(a.requested_at).localeCompare(String(b.requested_at)));
  const carded = new Set(pending.map((a) => a.ref_id));
  // A skipped item stays gone (2026-12-05): an older draft whose card was rejected or voided is never shown as card-less,
  // even if its outreach row was not cancelled at the time (decideApproval now cancels it; this guards older rows).
  const closed = new Set(r.approvals.filter((a) => a.state === "rejected" || a.state === "voided").map((a) => a.ref_id));
  // Each row is named by its type and place ("Listing · Crunchbase"): from the item row, else the card's label.
  const rowOf = (o: Any, a: Any | null): TodayRow => {
    const pl = o.place ?? {}; const place = shortPlace(String(pl.name ?? a?.title ?? "An item"));
    const sp = splitLabel(a?.summary);
    const it: ItemType = o.id ? itemOfRow(o) : a?.kind === "submission" ? "listing" : itemOfRow({ kind: a?.kind });
    const ph: string[] = o.draft?.placeholders ?? [];
    const parts: Any[] = Array.isArray(o.draft?.parts) ? o.draft.parts : [];
    const kind: "outreach" | "submission" = a?.kind === "submission" ? "submission" : "outreach";
    return { place, dom: dom(pl.url), gaps: ph.length, type: ITEM[it].line.replace(/^an? /, ""), label: undash(sp && !o.id ? String(a?.summary) : itemLabel(it, place)),
      kind, card: a ? { id: String(a.id), hash: String(a.payload_hash ?? "") } : null, ref: o.id ?? a?.ref_id ?? null, hash: o.body_hash ?? null,
      field: fieldOf(o, parts), gap: ph.length === 1 && o.origin !== "follow_up" ? gapOf(ph[0], parts) : null, expires_at: a?.expires_at ?? null };
  };
  const rows: TodayRow[] = pending.map((a) => rowOf(byId.get(a.ref_id) ?? {}, a));
  for (const o of r.outreach) if (o.state === "awaiting_approval" && !carded.has(o.id) && !closed.has(o.id)) rows.push(rowOf(o, null));
  const qOpen = r.questions.filter((q) => q.state === "open").length;
  const drafts = rows.length;
  let line: string;
  const qWord = (n: number) => `${numberWord(n).toLowerCase()} ${n === 1 ? "question waits" : "questions wait"}`;
  if (drafts && qOpen) line = `${readyLine(drafts)}, and ${qWord(qOpen)} in your brief.`;
  else if (drafts) line = `${readyLine(drafts)}.`;
  else if (qOpen) line = `${qWord(qOpen).replace(/^./, (c) => c.toUpperCase())} for you in your brief.`;
  else line = "Nothing needs you right now.";
  if (drafts && r.outside.now === 0) line += ` Each one is a chance at your first outside listing or feature.`;
  const SHOW = 5;
  const askRows = (r.asks ?? []).filter((a) => a.state === "open" && isAskKind(a.kind))
    .map((a) => ({ kicker: ASK[a.kind as keyof typeof ASK].kicker, title: undash(String(a.title ?? "")), urgent: !!a.urgent || (!!a.due_at && Date.parse(a.due_at) - Date.now() < 48 * 3600e3) }));
  const asks = { n: askRows.length, rows: askRows.slice(0, 3),
    line: (askRows.length ? `${askRows.length === 1 ? "One thing only you can give waits" : `${numberWord(askRows.length)} things only you can give wait`} for you.` : null) as string | null };
  if (line === "Nothing needs you right now." && asks.line) { line = asks.line; asks.line = null; }
  const needs = { drafts, questions: qOpen, line, rows: rows.slice(0, SHOW), more: Math.max(0, drafts - SHOW), review: drafts > 0,
    brief_href: r.activeScanId ? `/app/brief/${r.activeScanId}` : "/app/brief", asks };

  // ---- what your team did: customer-safe events, decided cards, brief versions; newest first
  const feed: FeedItem[] = [];
  const decided = new Map(r.approvals.filter((a) => a.state === "approved" || a.state === "rejected").map((a) => [a.id, a]));
  for (const e of r.events) {
    if (e.customer_visible === false) continue;
    const a = e.refs?.approval_id ? decided.get(e.refs.approval_id) : null;
    if (a && /^You (approved|skipped) an item\.$/.test(e.message ?? "")) { // the generic line gets the place it was about
      feed.push({ at: e.created_at, text: `${a.state === "approved" ? "You approved" : "You skipped"} ${shortPlace(String(a.title ?? "an item"))}.${a.state === "approved" ? " It goes out when live submissions start." : ""}` });
      decided.delete(a.id); continue;
    }
    const msg = undash(String(e.message ?? "")).replace(/\s*\([^)]*\)(?=\.)/, "");
    const pr = preparedOf(msg); // older desk lines read in today's words
    feed.push({ at: e.created_at, text: pr ? `Your team prepared ${ITEM[pr[0]].line} for ${pr[1]}. It is ready for your approval.` : msg, kind: e.kind === "result" ? "earned" : "did" });
  }
  for (const a of decided.values()) if (a.decided_at)
    feed.push({ at: a.decided_at, text: `${a.state === "approved" ? "You approved" : "You skipped"} ${shortPlace(String(a.title ?? "an item"))}.` });
  const sv = new Map(r.scores.map((s) => [`${s.scan_id}:${s.brief_version}`, s.total]));
  const vs = [...r.briefs].sort((a, b) => a.version - b.version);
  const lastV = vs[vs.length - 1];
  if (lastV && lastV.version > 1) { const t = sv.get(`${lastV.scan_id}:${lastV.version}`); feed.push({ at: lastV.created_at, text: `Brief version ${lastV.version}.${t != null ? ` Score ${t}.` : ""}` }); }
  if (first) feed.push({ at: first.created_at, text: `First scan${site ? ` of ${site}` : ""}. Score ${first.total}.` });
  feed.sort((a, b) => b.at.localeCompare(a.at));
  // One line for the team's run of items of one type within two hours ("Your team prepared 3 listings: A, B and C.").
  for (let i = 0; i < feed.length; i++) {
    const m = preparedOf(feed[i].text); if (!m) continue;
    const names = [m[1]]; let j = i + 1;
    while (j < feed.length) { const n = preparedOf(feed[j].text); if (!n || n[0] !== m[0] || Date.parse(feed[i].at) - Date.parse(feed[j].at) > 2 * 3600e3) break; names.push(n[1]); j++; }
    if (names.length > 1) {
      const list = names.length === 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
      feed.splice(i, j - i, { at: feed[i].at, text: `Your team prepared ${names.length} ${ITEM[m[0]].plural}: ${list}. They are ready for your approval.` });
    }
  }
  const team = firm.team ?? null;
  const did = { sub: team?.agents && team?.tasks ? `${team.agents} agents, ${team.tasks} tasks since your first scan.` : null, feed: feed.slice(0, 8) };

  // ---- next: the top of the plan nothing has started on; else the first thing holding the brief back
  // A place that already has a draft (older rows carry no match) is not "next".
  const started = new Set(r.outreach.flatMap((o) => [dom(o.place?.url), shortPlace(String(o.place?.name ?? "")).toLowerCase()]).filter(Boolean));
  const next: NextItem[] = r.matches.filter((m) => m.state === "queued" || m.state === "proposed")
    .sort((a, b) => (a.route_rank ?? 99) - (b.route_rank ?? 99) || (a.rank ?? 999) - (b.rank ?? 999))
    .map((m) => { const nm = m.destinations?.name ?? m.opportunities?.name; const url = m.destinations?.official_url ?? m.opportunities?.url ?? (m.destinations?.domain ? `https://${m.destinations.domain}` : null);
      if (!nm || started.has(shortPlace(String(nm)).toLowerCase()) || (url && started.has(dom(url)))) return null;
      return nm ? { title: shortPlace(String(nm)), line: m.state === "queued" ? "In your plan. Your team drafts it next." : "In your plan. Not drafted yet.", dom: url ? dom(url) : null } : null; })
    .filter((x): x is NextItem => !!x).slice(0, 2);
  const hb: Any[] = Array.isArray(firm.holding_back) ? firm.holding_back : [];
  if (next.length < 2) for (const h of hb.slice(0, 2 - next.length)) if (h?.issue) next.push({ title: undash(h.issue), line: undash(h.fix ?? h.why ?? ""), dom: null });

  // ---- presence (v2), only what is measured for every customer
  const live = r.placements.filter((p) => p.verification === "supported" || p.verification === "verified" || p.verification === "live"); // Placement Proof writes supported
  const approved = r.outreach.filter((o) => o.state === "approved").length;
  const presence: PresenceItem[] = [
    { id: "links", title: "Earned links", status: r.outside.now ? n0(r.outside.now, "site", "sites") : "None yet", tone: r.outside.now ? "ok" : "bad",
      key: `${n0(r.outside.now, "outside site links to you or mentions", "outside sites link to you or mention")} you.`,
      body: "Each link we find is opened and checked before it counts.", note: null },
    { id: "listings", title: "Listings and coverage", status: `${live.length} live`, tone: live.length ? "ok" : "bad",
      key: live.length ? `${n0(live.length, "place shows", "places show")} you now.` : "Nothing live yet.",
      body: [approved ? `${approved === 1 ? "One item is" : `${approved} items are`} approved and ${approved === 1 ? "goes" : "go"} out when live submissions start.` : "",
        r.matchCount ? `${n0(r.matchCount, "place", "places")} in your plan fit you.` : ""].filter(Boolean).join(" "), note: null },
  ];
  // Out the door (send desk): only once something was sent or got ready to send.
  if ((r.sends ?? []).length) { const sm = outSummary(r.sends!);
    presence.push({ id: "out", title: "Out the door", status: sm.sent ? `${sm.sent} sent` : sm.ready ? `${sm.ready} ready` : "Waiting", tone: sm.replied ? "ok" : sm.sent ? "mid" : "bad",
      key: sm.replied ? `${sm.replied === 1 ? "One reply" : `${sm.replied} replies`} came back to your inbox.` : sm.sent ? "Sent for you. Replies go to your inbox." : "Nothing has gone out yet.", body: sm.line, note: sm.bounced ? "An address that bounces is never written to again." : null }); }
  const liveRows = live.filter((p) => p.url).map((p) => ({ place: undash(String(p.outlet || dom(p.url) || "A page")), url: String(p.url), at: String(p.observed_at ?? "") }))
    .sort((a, b) => b.at.localeCompare(a.at));
  const approvedRows = r.outreach.filter((o) => o.state === "approved").map((o) => ({ place: shortPlace(String(o.place?.name ?? "An item")), at: (o.approved_at as string | null) ?? null }))
    .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
  return { subject: { id: r.subject.id, name, site, kind: r.subject.kind ?? null }, scan_id: r.activeScanId, tz, headline: { name, outside: r.outside.now }, lead, base, presence, needs, did, next,
    stopped: !!r.stopped, live: liveRows, approved: approvedRows };
}

const OUTSIDE = new Set(["earned_reported", "earned_contributed", "directory"]);
/** Distinct outside domains among a scan's evidence (earned and directory sources; owned, profile and partner do not count). */
export async function outsideMentions(db: TodayDb, scanId: string): Promise<number> {
  const ev = await db.select<Any>("evidence_items", `scan_id=eq.${scanId}&select=sources(domain,origin_class)&limit=600`);
  return new Set(ev.map((e) => e.sources).filter((s) => s && OUTSIDE.has(s.origin_class) && s.domain).map((s) => s.domain)).size;
}

/** The subject's rows for Today. Read only. */
export async function loadToday(db: TodayDb, subjectId: string, userId: string): Promise<TodayRows | null> {
  if (!UUID.test(subjectId)) return null;
  const [subject] = await db.select<Any>("subjects", `id=eq.${subjectId}&select=id,display_name,primary_url,kind,active_scan_id`);
  if (!subject) return null;
  const scans = await db.select<Any>("scans", `subject_id=eq.${subjectId}&owner_user_id=eq.${userId}&select=id,created_at,timezone&order=created_at.asc&limit=50`);
  const activeScanId: string | null = subject.active_scan_id ?? scans[scans.length - 1]?.id ?? null;
  const scanIds = [...new Set([...scans.map((s) => s.id), ...(activeScanId ? [activeScanId] : [])])];
  const inScans = scanIds.length ? `in.(${scanIds.join(",")})` : "in.()";
  const [briefsMeta, latest, scores, approvals, outreach, questions, events, matches, placements] = await Promise.all([
    activeScanId ? db.select<Any>("briefs", `scan_id=eq.${activeScanId}&select=scan_id,version,created_at&order=version.asc&limit=100`) : Promise.resolve([]),
    activeScanId ? db.select<Any>("briefs", `scan_id=eq.${activeScanId}&select=scan_id,version,created_at,content&order=version.desc&limit=1`) : Promise.resolve([]),
    scanIds.length ? db.select<Any>("scores", `scan_id=${inScans}&select=scan_id,brief_version,total,created_at&order=created_at.asc&limit=200`) : Promise.resolve([]),
    db.select<Any>("approvals", `subject_id=eq.${subjectId}&state=in.(pending,approved,rejected,voided)&select=id,kind,ref_id,state,title,summary,route_kind,route_rank,expires_at,requested_at,decided_at,payload_hash&order=requested_at.desc&limit=200`),
    db.select<Any>("outreach", `subject_id=eq.${subjectId}&state=in.(awaiting_approval,approved)&select=id,state,origin,place,place_type,draft,subject_line,body_hash,created_at,approved_at&limit=200`),
    activeScanId ? db.select<Any>("customer_questions", `scan_id=eq.${activeScanId}&select=state&limit=100`) : Promise.resolve([]),
    db.select<Any>("subject_events", `subject_id=eq.${subjectId}&customer_visible=eq.true&select=seq,kind,message,refs,customer_visible,created_at&order=seq.desc&limit=20`),
    db.select<Any>("matches", `subject_id=eq.${subjectId}&state=in.(queued,proposed)&select=id,state,route_rank,rank,destinations(name,official_url,domain),opportunities(name,url)&order=route_rank.asc,rank.asc&limit=10`),
    db.select<Any>("placements", `subject_id=eq.${subjectId}&select=id,verification,label,earned_kind,url,outlet,observed_at&limit=200`),
  ]);
  const all = await db.select<Any>("matches", `subject_id=eq.${subjectId}&state=not.in.(skipped,stopped)&select=id&limit=1000`);
  // Send desk receipts and "needs you" asks: best effort (asks exist once migration 34 is applied).
  const [sends, asks, kill] = await Promise.all([
    db.select<Any>("outreach", `subject_id=eq.${subjectId}&provider_receipt=not.is.null&select=id,origin,place,place_type,provider_receipt&limit=200`).catch(() => [] as Any[]),
    db.select<Any>("asks", `subject_id=eq.${subjectId}&state=eq.open&select=id,kind,title,urgent,due_at,state&order=created_at.asc&limit=20`).catch(() => [] as Any[]),
    db.select<Any>("kill_switches", `scope=eq.tenant&key=eq.${subjectId}&active=eq.true&select=key&limit=1`).catch(() => [] as Any[]),
  ]);
  const briefs = briefsMeta.map((b) => (latest[0] && b.version === latest[0].version ? latest[0] : b));
  const now = activeScanId ? await outsideMentions(db, activeScanId) : 0;
  const firstScan = scans[0]?.id && scans[0].id !== activeScanId ? await outsideMentions(db, scans[0].id) : null;
  return { subject, scans, activeScanId, briefs, scores, approvals, outreach, questions, events, matches, matchCount: all.length, placements, outside: { now, first: firstScan }, sends: (sends ?? []).filter((o) => o?.provider_receipt?.send), asks: asks ?? [], stopped: (kill ?? []).length > 0 } as TodayRows;
}

/**
 * The subject Today opens on for a user: a subject they can act on (anchored on their paid scan, or their verified
 * claim, same rule as userOwnsSubject): ?s= when it is one of them, else the one anchored on their newest scan.
 * Null = no paid subject yet; the page then opens their newest brief instead.
 */
export async function pickSubject(db: TodayDb, userId: string, wanted?: string | null): Promise<string | null> {
  const scans = await db.select<Any>("scans", `owner_user_id=eq.${userId}&select=id&order=created_at.desc&limit=50`);
  const order = scans.map((s) => s.id);
  const anchored = order.length ? await db.select<Any>("subjects", `active_scan_id=in.(${order.join(",")})&select=id,active_scan_id`) : [];
  const claimed = await db.select<Any>("subjects", `owner_user_id=eq.${userId}&select=id&limit=20`);
  anchored.sort((a, b) => order.indexOf(a.active_scan_id) - order.indexOf(b.active_scan_id));
  const ids = [...new Set([...anchored.map((x) => x.id), ...claimed.map((x) => x.id)])];
  if (wanted && ids.includes(wanted)) return wanted;
  return ids[0] ?? null;
}
