/**
 * What the team earned, for Today (lab/today-impact, approved 2026-12-06; README sections 1 and 2). Pure, like
 * results-view.ts: loadImpact reads rows (SELECT only, every table best effort), buildImpact turns them into the screen model.
 *
 * Honesty rules (Sam, VISION section 4):
 * - Every number carries its source (`Src.source`), shown on the screen and in data-source attributes.
 * - A row appears only when its job has data. A job that is on but has not run yet shows "Waiting for a first reading" with
 *   the date of its first run, never a zero that looks like a result. A job that is off shows nothing at all.
 * - No modelled reach, no audience numbers, no guesses. "Most visited" only from Chrome's CrUX buckets.
 * - Customer words: links, never the b-word. No dashes.
 */
import { ITEM, isItemType, itemOfRow, shortPlace, type ItemType } from "./item-types";
import { PROOF_OFFSETS, hostOf, liveLine } from "./proof";
import { capsFor } from "./plan-caps";
import { engineName } from "./ai-citations";

type Any = Record<string, any>;
export interface ImpactFlags { proof: boolean; authority: boolean; mentions: boolean; aiCitations: boolean }
export interface ImpactItem { item: ItemType; place: string; dom: string; state: "ready" | "approved" | "out" }
export interface ImpactRows {
  subject: { id: string; name: string; site: string; plan: "starter" | "pro" | null };
  firstScanAt: string | null;
  planStart: string | null;          // the baseline snapshot's day, else the first item the team prepared
  scores: { total: number; created_at: string }[];
  placements: Any[];                 // id, url, outlet, label, link_rel, observed_at, verification
  results: Any[];                    // subject_events kind=result: refs {item, url, snippet, place, placement_id, match}, created_at
  items: ImpactItem[];               // what is in flight, by item type
  planPlaces: number;                // places in the plan not yet prepared
  mentions: Any[];                   // web_mentions
  authority: Any[];                  // domain_authority (the subject's own site and the hosts that featured them)
  ai: Any[];                         // ai_citation_checks
  snapshots: Any[];                  // impact_snapshots
  outsideFirst: number | null;       // outside pages that named them at the first scan (today-view outsideMentions)
  now: Date; tz: string; flags: ImpactFlags;
}
export interface Src { value: number; source: string; as_of: string | null }
export interface Series { labels: string[]; values: number[]; base: number; marks: [number, string][] }
export interface Tile { key: string; label: string; icon: string; value: Src; dec?: number; from?: number | null; unit?: string; delta?: string | null; deltaKind?: "up" | "base" | "warn";
  spark?: number[] | null; detail: string; hosts?: string[]; total?: number; wide?: boolean; ring?: string[]; legend?: [string, string][]; gauge?: { max: number; base: number | null; ink?: boolean };
  swarm?: { rows: [string, number][]; top: string; med: number } }
export interface Pending { key: string; icon: string; title: string; detail: string; when: string; whenLabel: string }
export interface Rung { name: string; icon: string; live: number; flight: number; note: string; word: string; next: boolean }
export interface TopResult { outlet: string; dom: string; url: string; title: string; lede: string; snippet: string | null; found_at: string; earned: boolean }
export interface ComingExtra { t: string; d: string; at: string | null; icon: string | null; tm: string }
export interface ImpactView {
  state: "results" | "early";
  since: string | null;
  hero: { kind: "results"; value: Src; base: Src; delta: number; week: number; series: Series | null }
    | { kind: "early"; day: number | null; chips: { label: string; source: string }[]; proof: { offsets: number[]; watch: number } | null };
  top: TopResult | null;
  tiles: Tile[];
  pending: Pending[];
  ladder: Rung[];
  coming: ComingExtra[];
  sources: string[];
}

const DAY = 864e5;
const NIC = "Europe/Nicosia";
const undash = (t: unknown) => String(t ?? "").replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2").replace(/\s*[\u2013\u2014]\s*/g, ", ");
const t0 = (s: unknown) => { const t = Date.parse(String(s ?? "")); return Number.isFinite(t) ? t : NaN; };
const fmt = (d: Date, tz: string, o: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: tz }).format(d); } catch { return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d); } };
export const dayMonth = (iso: string, tz: string) => fmt(new Date(iso), tz, { day: "numeric", month: "short" });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const LIVE = new Set(["supported", "verified", "live"]);
const nofollow = (rel: unknown) => /\b(nofollow|ugc|sponsored)\b/i.test(String(rel ?? ""));
export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; if (!n) return 0; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const r1 = (x: number) => Math.round(x * 10) / 10;

/** The next time a weekly Nicosia cron fires (weekday 1 = Monday), after now. */
export function nextWeekly(now: Date, weekday: number, hour: number, minute = 0): Date {
  const start = Math.floor(now.getTime() / 60e3) * 60e3 + 60e3;
  for (let m = 0; m < 8 * 24 * 60; m += 15) {
    const t = new Date(start + m * 60e3);
    const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: NIC }).formatToParts(t);
    const g = (k: string) => parts.find((p) => p.type === k)?.value ?? "";
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday"));
    if (wd === weekday && Number(g("hour")) % 24 === hour && Number(g("minute")) >= minute && Number(g("minute")) < minute + 15) return new Date(t.getTime() - (Number(g("minute")) - minute) * 60e3);
  }
  return new Date(start + 7 * DAY);
}
/** The next monthly run (day 2, 04:00 Nicosia; the authority cron) after now. */
export function nextMonthly(now: Date): Date {
  const s0 = Math.floor(now.getTime() / 3600e3) * 3600e3 + 3600e3;
  for (let h = 0; h < 40 * 24; h++) {
    const t = new Date(s0 + h * 3600e3);
    if (Number(fmt(t, NIC, { day: "numeric" })) === 2 && Number(fmt(t, NIC, { hour: "2-digit", hour12: false })) % 24 === 4) return t;
  }
  return new Date(s0 + 30 * DAY);
}

// ---------- the ladder (route order: easy wins first, journalists last; HANDOFF rule 29) ----------
export const RUNGS: { name: string; icon: string; items: ItemType[]; frame?: boolean; word?: string }[] = [
  { name: "Listings and directories", icon: "listing", items: ["listing"], frame: true },
  { name: "Showcases and launches", icon: "showcase", items: ["showcase"] },
  { name: "Awards, grants and programs", icon: "award", items: ["application", "award_entry"] },
  { name: "Podcasts and talks", icon: "podcast", items: ["podcast_guest", "talk_proposal"] },
  { name: "Articles and posts", icon: "article", items: ["article", "newsletter_feature", "community_post", "review_request", "editor_email"], frame: true },
  { name: "Releases and data stories", icon: "data", items: ["release", "data_story"] },
  { name: "Expert Wire", icon: "wire", items: ["wire_piece"] },
  { name: "Rapid reaction", icon: "wire", items: ["rapid_reaction"] },
  { name: "Profile and AI answer fixes", icon: "profile", items: ["profile_fix"], word: "done" },
  { name: "Journalists", icon: "press", items: ["journalist_email"], frame: true },
];
const names = (xs: string[]) => { const u = [...new Set(xs.filter(Boolean))]; return u.length <= 2 ? u.join(", ") : `${u.slice(0, 2).join(", ")} and ${u.length - 2} more`; };

export function buildLadder(items: ImpactItem[], live: { item: ItemType | null; place: string }[], plan: string | null): Rung[] {
  const out: Rung[] = [];
  for (const r of RUNGS) {
    const L = live.filter((x) => x.item && r.items.includes(x.item)); const F = items.filter((x) => r.items.includes(x.item) && x.state !== "out");
    const out2 = items.filter((x) => r.items.includes(x.item) && x.state === "out");
    const flight = F.length + out2.length;
    if (!L.length && !flight && !r.frame) continue;
    let note = names([...L.map((x) => x.place), ...F.map((x) => x.place), ...out2.map((x) => x.place)]);
    if (!note) note = r.items.includes("journalist_email") ? (plan === "pro" ? "Last on the ladder" : "Last on the ladder, on Pro") : r.items.includes("listing") ? "Easy wins come first" : "After your first listings";
    out.push({ name: r.name, icon: r.icon, live: L.length, flight, note, word: r.word ?? "live", next: false });
  }
  const nx = out.findIndex((x) => x.live === 0 && x.flight > 0); if (nx >= 0) out[nx].next = true;
  return out;
}

/** Hosts that show the customer, by day first seen: placements found live plus web mentions read live. */
function hostRows(r: ImpactRows) {
  const rows: { at: number; host: string; link: boolean; follow: boolean; via: string }[] = [];
  const byPl = new Map(r.results.map((e) => [String(e.refs?.placement_id ?? ""), e]));
  for (const p of r.placements) if (LIVE.has(p.verification) && p.url) {
    const ev = byPl.get(String(p.id)); const link = (ev?.refs?.match ?? "link") === "link";
    rows.push({ at: t0(p.observed_at), host: hostOf(p.url), link, follow: link && !nofollow(p.link_rel), via: "proof" });
  }
  for (const m of r.mentions) if (m.live !== false && m.host) rows.push({ at: t0(m.first_seen_at), host: String(m.host).replace(/^www\./, ""), link: m.match === "link", follow: m.match === "link" && !nofollow(m.link_rel), via: String(m.found_via) });
  return rows.filter((x) => x.host && Number.isFinite(x.at));
}
const distinct = (rows: { host: string }[]) => new Set(rows.map((x) => x.host)).size;

/** Week ends from the first scan to now (at most 26), for trends. */
function weekEnds(firstIso: string | null, now: Date): number[] {
  const f = t0(firstIso); if (!Number.isFinite(f)) return [];
  const out: number[] = []; for (let t = f; t < now.getTime() && out.length < 26; t += 7 * DAY) out.push(t);
  out.push(now.getTime()); return out.length >= 2 ? out : [];
}

export function buildImpact(r: ImpactRows): ImpactView {
  const tz = r.tz || "UTC"; const now = r.now; const plan = r.subject.plan;
  const first = r.firstScanAt ?? [...r.scores].sort((a, b) => a.created_at.localeCompare(b.created_at))[0]?.created_at ?? null;
  const since = first ? dayMonth(first, tz) : null;
  const sources = new Set<string>();
  const itemOf = new Map<string, ItemType>();
  for (const e of r.results) { const it = e.refs?.item; if (isItemType(it)) { if (e.refs?.placement_id) itemOf.set(String(e.refs.placement_id), it); if (e.refs?.url) itemOf.set(String(e.refs.url), it); } }
  const live = r.placements.filter((p) => LIVE.has(p.verification) && p.url).sort((a, b) => t0(a.observed_at) - t0(b.observed_at));
  const liveHosts = [...new Set(live.map((p) => hostOf(p.url)))];
  const liveItems = live.map((p) => ({ item: itemOf.get(String(p.id)) ?? itemOf.get(String(p.url)) ?? null, place: shortPlace(undash(p.outlet || hostOf(p.url))), at: t0(p.observed_at) }));
  const tiles: Tile[] = []; const pending: Pending[] = []; const coming: ComingExtra[] = [];

  // ---- hero
  let hero: ImpactView["hero"];
  if (live.length) {
    const base = r.outsideFirst ?? 0;
    const val = base + liveHosts.length;
    const src = "Places found live by your team, checked on the page, plus outside pages that named you at your first scan";
    sources.add("Placement Proof");
    const ends = weekEnds(first, now);
    let series: Series | null = null;
    if (ends.length >= 3) {
      const values = ends.map((e) => base + new Set(live.filter((p) => t0(p.observed_at) <= e).map((p) => hostOf(p.url))).size);
      const marks: [number, string][] = [];
      const near = (t: number) => ends.reduce((k, e, i) => (Math.abs(e - t) < Math.abs(ends[k] - t) ? i : k), 0);
      const fl = liveItems.find((x) => x.item === "listing" || x.item === "showcase"); if (fl) marks.push([near(fl.at), "First listing"]);
      const fa = liveItems.find((x) => x.item && !["listing", "showcase", "profile_fix", "application", "award_entry"].includes(x.item)); if (fa) marks.push([near(fa.at), "First article"]);
      const labels = ends.map((e, i) => (i === 0 ? `First scan, ${dayMonth(new Date(e).toISOString(), tz)}` : i === ends.length - 1 ? "Today" : `Week of ${dayMonth(new Date(e).toISOString(), tz)}`));
      series = { labels, values, base, marks: marks.filter((m, i, a) => a.findIndex((x) => x[0] === m[0]) === i).slice(0, 2) };
    }
    hero = { kind: "results", value: { value: val, source: src, as_of: live[live.length - 1].observed_at ?? null }, base: { value: base, source: "Outside pages that named you at your first scan", as_of: first },
      delta: liveHosts.length, week: first ? Math.floor((now.getTime() - t0(first)) / (7 * DAY)) + 1 : 1, series };
  } else {
    const chips: { label: string; source: string }[] = [];
    const sc = [...r.scores].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (sc) chips.push({ label: `Brief score ${sc.total}`, source: "Your brief" });
    const ps = t0(r.planStart);
    hero = { kind: "early", day: Number.isFinite(ps) ? Math.max(1, Math.floor((now.getTime() - ps) / DAY) + 1) : null, chips, proof: r.flags.proof ? { offsets: PROOF_OFFSETS.filter((d) => d <= capsFor(plan).proof_watch_days), watch: capsFor(plan).proof_watch_days } : null };
  }

  // ---- links and mentions (the sweep and Placement Proof)
  const hr = hostRows(r);
  const swept = r.mentions.length > 0;
  const ends = weekEnds(first, now);
  const firstT = t0(first);
  const atFirst = (rows: typeof hr) => (Number.isFinite(firstT) ? distinct(rows.filter((x) => x.at <= firstT + DAY)) : 0);
  const trend = (rows: typeof hr) => (ends.length >= 3 ? ends.map((e) => distinct(rows.filter((x) => x.at <= e))) : null);
  const viaSrc = (rows: typeof hr) => { const v = new Set(rows.map((x) => x.via)); const s: string[] = [];
    if (v.has("proof")) s.push("Placement Proof"); if (v.has("gdelt")) s.push("GDELT news search"); if (v.has("hn")) s.push("Hacker News search"); if (v.has("exa")) s.push("Exa search");
    if (v.has("reddit")) s.push("Reddit search"); if (v.has("youtube")) s.push("YouTube search"); if (v.has("tiktok")) s.push("TikTok search"); if (v.has("scan")) s.push("your first scan");
    const social = v.has("reddit") || v.has("youtube") || v.has("tiktok");
    return `${s.join(", ")}${s.length ? ". " : ""}${social ? "Every page read live or checked in the post itself." : "Every page read live."}`; };
  const linkRows = hr.filter((x) => x.link);
  if (linkRows.length || swept) {
    const n = distinct(linkRows); const from = atFirst(linkRows); const follow = distinct(linkRows.filter((x) => x.follow));
    tiles.push({ key: "links", label: "Links to your site", icon: "link", value: { value: n, source: viaSrc(linkRows), as_of: now.toISOString() }, from, delta: n - from > 0 ? `+${n - from}` : null, deltaKind: "up",
      spark: trend(linkRows), detail: n ? `${follow} pass authority. ${n - follow} ${n - follow === 1 ? "is" : "are"} nofollow, ugc or sponsored, counted apart.` : "No outside page links to your site yet.",
      hosts: [...new Set(linkRows.map((x) => x.host))], total: n });
  }
  if (swept) {
    const n = distinct(hr); const from = atFirst(hr); const wk = n - distinct(hr.filter((x) => x.at <= now.getTime() - 7 * DAY));
    sources.add("GDELT"); sources.add("Hacker News");
    tiles.push({ key: "mentions", label: "Sites that mention you", icon: "mention", value: { value: n, source: viaSrc(hr), as_of: now.toISOString() }, from, delta: n - from > 0 ? `+${n - from}` : null, deltaKind: "up",
      spark: trend(hr), detail: `Your name, read on each page.${wk > 0 ? ` ${wk} new this week.` : ""}`, hosts: [...new Set(hr.map((x) => x.host))], total: n });
  } else if (r.flags.mentions) {
    const w = nextWeekly(now, 1, 5, 30);
    pending.push({ key: "links", icon: "link", title: "Links to your site", detail: `Every outside page that links to ${r.subject.site || "your site"}, read live. Nofollow counted apart.`, when: dayLabel(w, tz), whenLabel: "First count" });
    pending.push({ key: "mentions", icon: "mention", title: "Sites that mention you", detail: `News, blogs and directories that name ${r.subject.name}.`, when: dayLabel(w, tz), whenLabel: "First sweep" });
  }

  // ---- AI answers (ai_citation_checks; Pro weekly job, behind AI_CITATIONS_ENABLED)
  if (r.ai.length) {
    const runs = [...new Set(r.ai.map((x) => String(x.run_id)))].sort((a, b) => {
      const ta = Math.max(...r.ai.filter((x) => String(x.run_id) === a).map((x) => t0(x.run_at))); const tb = Math.max(...r.ai.filter((x) => String(x.run_id) === b).map((x) => t0(x.run_at))); return ta - tb; });
    const of = (id: string) => r.ai.filter((x) => String(x.run_id) === id && !x.error);
    const last = of(runs[runs.length - 1]); const firstRun = of(runs[0]);
    const named = last.filter((x) => x.mentioned).length; const cited = last.filter((x) => x.cited).length; const mis = last.filter((x) => !x.mentioned && x.misread).length;
    const segs = last.map((x) => (x.cited ? "cit" : x.mentioned ? "nam" : x.misread ? "mis" : "non")).sort((a, b) => ["cit", "nam", "mis", "non"].indexOf(a) - ["cit", "nam", "mis", "non"].indexOf(b));
    const engines = [...new Set(last.map((x) => (x.model ? `${engineName(x.engine)} (${String(x.model).split("/").pop()})` : engineName(x.engine))))];
    const d0 = firstRun.filter((x) => x.mentioned).length;
    sources.add("AI answer checks");
    tiles.push({ key: "ai", label: "AI answers that name you", icon: "ai", value: { value: named, source: `AI answer checks: ${engines.join(", ")}`, as_of: last[0]?.run_at ?? null }, unit: `of ${last.length}`,
      ring: segs, legend: [["cit", `${cited} cite your site`], ["nam", `${named - cited} name you`], ...(mis ? [["mis", `${mis} misread`] as [string, string]] : []), ["non", `${segs.filter((s) => s === "non").length} not yet`]],
      delta: mis ? `${mis} to fix` : runs.length > 1 && named - d0 > 0 ? `+${named - d0}` : runs.length > 1 ? null : "Baseline", deltaKind: mis ? "warn" : runs.length > 1 ? "up" : "base",
      detail: `${engines.join(" and ")}. The same questions every run, so runs compare.` });
  } else if (r.flags.aiCitations && plan === "pro") {
    pending.push({ key: "ai", icon: "ai", title: "AI answers that name you", detail: "The same questions every week, so weeks compare.", when: dayLabel(nextWeekly(now, 1, 5), tz), whenLabel: "First check" });
  }

  // ---- site authority (Open PageRank)
  const site = r.subject.site.replace(/^www\./, "");
  const own = r.authority.find((a) => a.domain === site && a.source === "openpagerank" && a.score != null);
  if (own) {
    const hist: { date: string; open_page_rank: number }[] = Array.isArray(own.history) ? own.history : [];
    const firstMonth = first ? String(first).slice(0, 7) : null;
    const atScan = firstMonth ? [...hist].filter((h) => h.date.slice(0, 7) <= firstMonth).pop() : null;
    const base = atScan ? Number(atScan.open_page_rank) : null; const v = Number(own.score);
    sources.add("Open PageRank");
    tiles.push({ key: "authority", label: "Your site authority", icon: "authority", value: { value: v, source: `Open PageRank, built from Common Crawl links, release ${own.as_of}`, as_of: own.as_of }, dec: 1, unit: "of 10",
      gauge: { max: 10, base }, legend: base != null ? [["gb", `${r1(base)} at your first scan`]] : [], delta: base != null && v - base >= 0.05 ? `+${r1(v - base).toFixed(1)}` : base != null ? null : "Baseline", deltaKind: base != null ? "up" : "base",
      detail: "Open PageRank, from Common Crawl links. Updated monthly." });
  } else if (r.flags.authority && site) {
    pending.push({ key: "authority", icon: "authority", title: "Your site authority", detail: "Open PageRank, 0 to 10, with monthly history back to 2018, so you start with a trend.", when: dayLabel(nextMonthly(now), tz), whenLabel: "First reading" });
  }

  // ---- where you were featured: the authority of the places that show you
  const featRows = liveHosts.map((h) => [h, r.authority.find((a) => a.domain === h && a.source === "openpagerank" && a.score != null)] as const).filter(([, a]) => a).map(([h, a]) => [h, Number(a!.score)] as [string, number]);
  if (featRows.length >= 2) {
    const med = r1(median(featRows.map((x) => x[1]))); const top = [...featRows].sort((a, b) => b[1] - a[1])[0];
    const crux = liveHosts.map((h) => r.authority.find((a) => a.domain === h && a.crux_bucket)).filter(Boolean);
    const top100k = crux.filter((a) => Number(a!.crux_bucket) <= 100000).length;
    if (crux.length) sources.add("Chrome UX Report top lists");
    tiles.push({ key: "featured", label: "Where you were featured", icon: "featured", value: { value: med, source: "Open PageRank of each place that featured you" + (crux.length ? "; Chrome UX Report popularity buckets (CC BY 4.0)" : ""), as_of: now.toISOString() }, dec: 1, unit: "median authority",
      detail: `Highest: ${top[0]} at ${top[1]}.${crux.length ? ` ${top100k} ${top100k === 1 ? "is" : "are"} among the 100,000 most visited sites in Chrome.` : ""}`, wide: true, swarm: { rows: featRows, top: top[0], med } });
  }

  // ---- early state tiles: places (in flight) and the brief score
  if (!live.length) {
    const approved = r.items.filter((x) => x.state === "approved" || x.state === "out").length; const ready = r.items.filter((x) => x.state === "ready").length;
    const bits = [approved ? `${approved} approved` : "", ready ? `${ready} ready for your yes` : ""].filter(Boolean).join(" and ");
    tiles.unshift({ key: "places", label: "Places that feature you", icon: "featured", value: { value: 0, source: "Placement Proof: nothing found live yet", as_of: now.toISOString() }, unit: "live", delta: "Baseline", deltaKind: "base",
      detail: `${bits ? `${cap(bits)}.` : "Your team is preparing the first items."}${r.planPlaces ? ` ${plural(r.planPlaces, "more place", "more places")} in your plan.` : ""}`, hosts: r.items.map((x) => x.dom).filter(Boolean), total: r.items.length, wide: true });
  }
  const scs = [...r.scores].sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (scs.length && (!live.length || tiles.filter((t) => !t.wide).length % 2 === 1)) {
    const a = scs[0], b = scs[scs.length - 1];
    tiles.push({ key: "score", label: "Your brief score", icon: "score", value: { value: b.total, source: "Your brief, counted from what we can source", as_of: b.created_at }, unit: "of 100", gauge: { max: 100, base: scs.length > 1 ? a.total : null, ink: true },
      legend: scs.length > 1 ? [["gb", `${a.total} at your first scan`]] : [], delta: b.total - a.total > 0 ? `+${b.total - a.total}` : scs.length > 1 ? null : "Baseline", deltaKind: b.total - a.total > 0 ? "up" : "base", detail: "Counted from what we can source." });
  }

  // ---- top story: the newest live result with its passage
  let top: TopResult | null = null;
  const ev = [...r.results].filter((e) => e.refs?.url).sort((a, b) => t0(b.created_at) - t0(a.created_at))[0];
  if (ev && live.length) {
    const url = String(ev.refs.url); const pl = live.find((p) => String(p.id) === String(ev.refs.placement_id)) ?? live.find((p) => p.url === url) ?? live[live.length - 1];
    const it: ItemType = isItemType(ev.refs.item) ? ev.refs.item : "listing";
    const place = shortPlace(undash(ev.refs.place || pl.outlet || hostOf(url)));
    top = { outlet: place, dom: hostOf(url), url, title: liveLine(it, place).replace(/\.$/, ""), lede: `${pl.label === "earned" ? "Earned coverage" : `Your ${ITEM[it].label.toLowerCase()}`}. Found on the page on ${dayMonth(String(ev.refs.found_at ?? ev.created_at), tz)}.`,
      snippet: ev.refs.snippet ? undash(String(ev.refs.snippet)).slice(0, 220) : null, found_at: String(ev.refs.found_at ?? ev.created_at), earned: pl.label === "earned" };
  }

  // ---- coming up extras
  if (r.flags.aiCitations && plan === "pro") coming.push({ t: "AI answer check", d: "The same questions, so weeks compare", at: nextWeekly(now, 1, 5).toISOString(), icon: null, tm: "05:00" });
  if (pending.length) { const W: Record<string, string> = { links: "links", mentions: "mentions", ai: "AI answers", authority: "authority" };
    const ws = pending.map((x) => W[x.key] ?? x.key); const d = ws.length === 1 ? ws[0] : `${ws.slice(0, -1).join(", ")} and ${ws[ws.length - 1]}`;
    coming.push({ t: "First impact readings", d: cap(d), at: null, icon: "clock", tm: pending[0].when }); }
  if (own) coming.push({ t: "Authority update", d: "Common Crawl's next link graph", at: null, icon: "repeat", tm: "Monthly" });

  // an odd tile out spans the row, so the grid never leaves a hole
  const half = tiles.filter((t) => !t.wide); if (half.length % 2 === 1) half[half.length - 1].wide = true;
  return { state: live.length ? "results" : "early", since, hero, top, tiles, pending, ladder: buildLadder(r.items, liveItems, plan), coming, sources: [...sources] };
}
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const dayLabel = (d: Date, tz: string) => fmt(d, tz, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");

// ---------- rows ----------
export interface ImpactDb { select<T = any>(table: string, query: string): Promise<T[]>; rpc?<T = any>(fn: string, args: Record<string, unknown>): Promise<T> }
/** Reads the rows (SELECT only). Missing tables (migration 37 not applied yet) read as empty: the rows simply do not show. */
export async function loadImpact(db: ImpactDb, subjectId: string, base: { name: string; site: string; tz: string; firstScanAt: string | null; scores: { total: number; created_at: string }[];
  outsideFirst: number | null; placements: Any[]; planPlaces: number }, flags: ImpactFlags, now = new Date()): Promise<ImpactRows> {
  const safe = <T>(p: Promise<T[]>) => p.catch(() => [] as T[]);
  const plan = db.rpc ? await db.rpc<string | null>("subject_plan", { p_subject: subjectId }).catch(() => null) : null;
  const site = base.site.replace(/^www\./, "");
  const [results, placements, outreach, subs, mentions, snapshots, ai, firstAsk] = await Promise.all([
    safe(db.select<Any>("subject_events", `subject_id=eq.${subjectId}&kind=eq.result&customer_visible=eq.true&select=refs,created_at&order=seq.desc&limit=200`)),
    safe(db.select<Any>("placements", `subject_id=eq.${subjectId}&select=id,url,outlet,label,link_rel,observed_at,verification&limit=500`)),
    safe(db.select<Any>("outreach", `subject_id=eq.${subjectId}&state=in.(awaiting_approval,approved,queued,sending,sent,submitted)&select=id,state,place,place_type&limit=300`)),
    safe(db.select<Any>("submissions", `subject_id=eq.${subjectId}&state=in.(awaiting_approval,approved,submitted)&select=id,state,destination_id&limit=200`)),
    safe(db.select<Any>("web_mentions", `subject_id=eq.${subjectId}&select=url,host,found_via,match,link_rel,first_seen_at,live&limit=2000`)),
    safe(db.select<Any>("impact_snapshots", `subject_id=eq.${subjectId}&select=kind,taken_on,metrics&order=taken_on.asc&limit=60`)),
    plan === "pro" || flags.aiCitations ? safe(db.select<Any>("ai_citation_checks", `subject_id=eq.${subjectId}&select=run_id,run_at,query,query_kind,engine,model,mentioned,cited,misread,error&order=run_at.desc&limit=400`)) : Promise.resolve([] as Any[]),
    safe(db.select<Any>("approvals", `subject_id=eq.${subjectId}&select=requested_at&order=requested_at.asc&limit=1`)),
  ]);
  const pl = placements.length ? placements : base.placements;
  const hosts = [...new Set([site, ...pl.filter((p) => LIVE.has(p.verification)).map((p) => hostOf(p.url))].filter(Boolean))];
  const authority = hosts.length ? await safe(db.select<Any>("domain_authority", `domain=in.(${hosts.map((h) => `"${h}"`).join(",")})&select=domain,source,score,rank,crux_bucket,history,as_of`)) : [];
  const items: ImpactItem[] = [];
  const stateOf = (s: string): ImpactItem["state"] => (s === "awaiting_approval" ? "ready" : s === "approved" ? "approved" : "out");
  for (const o of outreach) { const pl2 = o.place ?? {}; items.push({ item: itemOfRow(o), place: shortPlace(undash(pl2.name ?? "")), dom: hostOf(pl2.url), state: stateOf(String(o.state)) }); }
  for (const s of subs) if (!outreach.some((o) => o.id === s.id)) items.push({ item: "listing", place: "", dom: "", state: stateOf(String(s.state)) });
  const baseline = snapshots.find((s) => s.kind === "baseline");
  return { subject: { id: subjectId, name: base.name, site, plan: plan === "pro" || plan === "starter" ? plan : null }, firstScanAt: base.firstScanAt, planStart: baseline?.taken_on ?? firstAsk[0]?.requested_at ?? null,
    scores: base.scores, placements: pl, results, items, planPlaces: base.planPlaces, mentions, authority, ai, snapshots, outsideFirst: base.outsideFirst, now, tz: base.tz, flags };
}

/** The metrics a snapshot keeps, each with its source (impact_snapshots.metrics). Pure. */
export function snapshotMetrics(v: ImpactView): Record<string, { value: number; source: string; as_of: string | null }> {
  const m: Record<string, Src> = {};
  if (v.hero.kind === "results") m.places_live = v.hero.value; else m.places_live = { value: 0, source: "Placement Proof: nothing found live yet", as_of: null };
  for (const t of v.tiles) if (t.key !== "places") m[t.key] = t.value;
  return m;
}
