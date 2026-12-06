/**
 * The native Today (plan 39 A3, 2026-12-05; impact redesign 2026-12-06 from lab/today-impact 89141da, Sam's yes 19:58).
 * Server-rendered from the same rows the old Today read (today-view.ts buildToday) plus what the team earned
 * (impact-view.ts buildImpact). Times are re-shown in the viewer's zone by web/app-today/today.js. Pure: tests feed it views.
 *
 * Two directions on one screen: what your team did, what it earned, what is next, what only you can do. Order on a phone:
 * top story, your impact, ready for your approval, only you can do this, since yesterday, the ladder, coming up. From 1024px
 * a left rail and two columns (left: story, approvals, asks, feed, coming up; right: impact, ladder).
 * Rules (Sam): light only, flat (no shadows, gradients, glows, blur, pulses, edge strips, letter avatars), system font, no
 * dashes in copy, every number with its source, a row only when its job has data, no feature that is not built (Results only
 * when PROOF_ENABLED). Nothing here writes or sends.
 */
import type { TodayRow, TodayView } from "./today-view";
import { todayCss, todayJs } from "../pages/today.gen";
import type { ImpactView, Tile } from "./impact-view";
import { cal, fav, gauge, heroChart, ic, num, pill, proofTrack, segRing, spark, stack, swarm } from "./today-kit";
import type { Tier } from "./workspaces";

export interface NativeCtx {
  now: Date;
  tier: Tier | null;          // null: not known (no workspace list), read as Starter for the run schedule
  readOnly: boolean;
  roLine?: string;            // the View only line (lib/workspace-html.ts viewOnlyLine), already HTML
  switcher?: string;          // the workspace switcher (lib/workspace-html.ts switcherHtml), already HTML
  autonomy?: "ask_first" | "send_on_my_behalf" | null;
  proof?: boolean;            // PROOF_ENABLED: the Results tab exists
  impact?: ImpactView | null; // what the team earned (lib/impact-view.ts); null hides Your impact and the ladder
}

const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const NIC = "Europe/Nicosia"; // the desks' schedule zone (src/inngest/desks.ts: desk-daily 06:00, desk-pro-afternoon 14:00)

function fmt(d: Date, tz: string, o: Intl.DateTimeFormatOptions) {
  try { return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: tz }).format(d); } catch { return new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d); }
}
const dayKey = (d: Date, tz: string) => { try { return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: tz }).format(d); } catch { return d.toISOString().slice(0, 10); } };
const hm = (d: Date, tz: string) => fmt(d, tz, { hour: "2-digit", minute: "2-digit", hour12: false });

/** The next desk run after `now`: 06:00 Nicosia for every plan, also 14:00 for Pro (lib/plan-caps.ts desk_runs_per_day). */
export function nextRun(now: Date, tier: Tier | null): Date {
  const hours = tier === "pro" ? [6, 14] : [6];
  const t0 = Math.floor(now.getTime() / 3600e3) * 3600e3 + 3600e3; // Nicosia is a whole-hour offset, so its hours start on UTC hours
  for (let h = 0; h < 50; h++) {
    const t = new Date(t0 + h * 3600e3);
    const H = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: NIC }).format(t)) % 24;
    if (hours.includes(H)) return t;
  }
  return new Date(t0);
}
/** "today 06:00", "tomorrow 06:00" or "9 Dec 06:00", in `tz` (the browser re-renders it in the viewer's zone). */
export function whenWord(d: Date, now: Date, tz: string) {
  const k = dayKey(d, tz);
  const w = k === dayKey(now, tz) ? "today" : k === dayKey(new Date(now.getTime() + 864e5), tz) ? "tomorrow" : fmt(d, tz, { day: "numeric", month: "short" });
  return `${w} ${hm(d, tz)}`;
}
/** Split a feed line into its first sentence (row title) and the rest (detail). */
export function splitLine(t: string): [string, string] {
  const m = /^(.+?[.!?])\s+(.+)$/.exec(t.trim()); return m ? [m[1], m[2]] : [t.trim(), ""];
}
const gapWord = (n: number) => (n === 1 ? "1 line to write." : `${n} lines to write.`);
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } };

export interface NativeModel {
  date: string; status: { title: string; line: string; off: boolean };
  top: { title: string; lines: string[]; href: string | null; dom: string | null } | null;
  sinceTitle: string; since: { at: string; t: string; d: string }[];
  coming: { t: string; d: string; dt: string; at: string | null; href: string | null; act: boolean; dom: string | null; day?: string | null; icon?: string | null }[];
}

/** Everything Today says, worked out from the view (pure). */
export function nativeModel(v: TodayView, c: NativeCtx): NativeModel {
  const tz = v.tz || "UTC";
  const run = nextRun(c.now, c.tier);
  const status = v.stopped ? { title: "Your team is paused", line: "Nothing runs until you resume it.", off: true }
    : c.readOnly ? { title: "Your team is paused here", line: "This workspace is view only.", off: true }
    : { title: "Your team is on", line: `Next run <b data-at="${run.toISOString()}" data-fmt="next">${E(whenWord(run, c.now, tz))}</b>`, off: false };

  let top: NativeModel["top"] = null;
  if (v.live.length) {
    const l = v.live[0];
    top = { title: `You are live on ${l.place}`, lines: [v.live.length > 1 ? `And ${v.live.length - 1} more ${v.live.length === 2 ? "place" : "places"}. Each one checked on the page itself.` : "Checked on the page itself."], href: l.url, dom: hostOf(l.url) };
  } else if (v.approved.length) {
    const a = v.approved; const names = a.slice(0, 3).map((x) => x.place);
    top = a.length === 1 ? { title: `You approved ${a[0].place}`, lines: ["It goes out when live submissions start."], href: null, dom: null }
      : { title: `You approved ${a.length} items`, lines: [`${names.join(", ")}${a.length > 3 ? " and more" : ""}.`, "They go out when live submissions start."], href: null, dom: null };
  }

  const day = c.now.getTime() - 864e5;
  const recent = v.did.feed.filter((f) => Date.parse(f.at) >= day);
  const pick = recent.length ? recent.slice(0, 5) : v.did.feed.slice(0, 3);
  const since = pick.map((f) => { const [t, d] = splitLine(f.text); return { at: f.at, t, d }; });

  const coming: NativeModel["coming"] = [];
  if (!status.off) coming.push({ t: "Next run", d: "Your team plans and drafts", dt: cap(whenWord(run, c.now, tz)), at: run.toISOString(), href: null, act: false, dom: null });
  for (const n of v.next) if (/^In your plan\./.test(n.line)) coming.push({ t: n.title, d: n.line.replace(/^In your plan\.\s*/, ""), dt: "", at: null, href: null, act: false, dom: n.dom, icon: "listing" });
  const soon = c.now.getTime() + 14 * 864e5;
  for (const r of v.needs.rows) if (r.expires_at && Date.parse(r.expires_at) > c.now.getTime() && Date.parse(r.expires_at) < soon)
    coming.push({ t: r.place, d: "Last day to approve it", dt: fmt(new Date(r.expires_at), tz, { day: "numeric", month: "short" }), at: null, href: "/app/review", act: false, dom: r.dom || null, day: r.expires_at });
  if (v.needs.questions) coming.push({ t: v.needs.questions === 1 ? "1 question open" : `${v.needs.questions} questions open`, d: "Your answers update your brief", dt: "Answer", at: null, href: v.needs.brief_href, act: true, dom: null, icon: "question" });

  return { date: fmt(c.now, tz, { weekday: "long", day: "numeric", month: "long" }).replace(",", ""), status, top, sinceTitle: recent.length ? "Since yesterday" : "Latest from your team", since, coming };
}

// ---------------------------------------------------------------- the page (lab/today-impact 89141da, flat pass)
const sh = (title: string, meta = "", count = "") => `<div class="sh"><h3>${E(title)}${count ? `<span class="cnt">${E(count)}</span>` : ""}</h3>${meta ? `<span class="meta">${E(meta)}</span>` : ""}</div>`;
const CHEV = ic("chev", "chev");
const dataOf = (r: TodayRow) => `data-ref="${E(r.ref ?? "")}" data-hash="${E(r.hash ?? "")}"${r.card ? ` data-card="${E(r.card.id)}" data-chash="${E(r.card.hash)}"` : ""} data-place="${E(r.place)}"`;
const lines = (n: number) => (n === 1 ? "1 line" : `${n} lines`);

/** The first item as a pass: its one line to write is a real field; Skip and one primary that approves bound to the hash. */
function passCard(r: TodayRow, inlineOk: boolean): string {
  const data = dataOf(r) + (r.gap ? ` data-key="${E(r.gap.key)}" data-text="${E(r.gap.text)}" data-ph="${E(r.gap.ph)}"` : "");
  const fld = r.field ? `<div class="pf"><span class="l">${E(r.field.label)}</span><span class="v">${E(r.field.text)}</span></div>` : "";
  let gap = "", primary = "";
  if (inlineOk && r.gaps === 1 && r.gap) {
    gap = `<div class="gap"><span class="l">${ic("key", "gk")}Only you can write this</span><p class="q">${E(r.gap.q)}</p>` +
      `<textarea class="inp" rows="1" placeholder="A sentence or two" aria-label="${E(r.gap.q)}"></textarea></div>`;
    primary = `<button class="btn p" type="button" data-approve>Add it and approve</button>`;
  } else if (r.gaps > 0) {
    gap = `<div class="gap"><span class="l">${ic("key", "gk")}Only you can write ${r.gaps === 1 ? "this" : "these"}</span><p class="q">${r.gaps === 1 ? "One line" : `${r.gaps} lines`} only you can give. ${r.gaps === 1 ? "It takes" : "They take"} a minute in Review.</p></div>`;
    primary = `<a class="btn p" href="/app/review">Open in Review</a>`;
  } else primary = inlineOk || r.card ? `<button class="btn p" type="button" data-approve>Approve</button>` : `<a class="btn p" href="/app/review">Open in Review</a>`;
  return `<div class="pass open" ${data} data-gaps="${r.gaps}"><div class="ph">${fav(r.dom, "fvb lg")}<span class="tx"><span class="kick">${E(cap(r.type))}</span><span class="pn">${E(r.place)}</span></span>` +
    `${r.gaps ? pill(lines(r.gaps), "red") : ""}</div><div class="perf" aria-hidden="true"></div>${fld}${gap}` +
    `<p class="msg" role="status" aria-live="polite"></p><div class="btns"><button class="btn s" type="button" data-skip>Skip</button>${primary}</div></div>`;
}
function strip(r: TodayRow, k: number): string {
  return `<a class="strip s${k} press" href="/app/review">${fav(r.dom)}<span class="tx"><b>${E(r.place)}</b><span>${E(cap(r.type))}. ${r.gaps ? gapWord(r.gaps) : "Ready to approve."}</span></span>${CHEV}</a>`;
}

function topStory(m: NativeModel, im: ImpactView | null | undefined, proof: boolean, tz: string): string {
  if (im?.top) {
    const t = im.top;
    return sh("Top story") + `<article class="clip"><div class="mast">${fav(t.dom, "fvb lg")}<span class="tx"><span class="outlet">${E(t.outlet)}</span>` +
      `<span class="when">Found ${E(fmt(new Date(t.found_at), tz, { day: "numeric", month: "short" }))}</span></span><span class="livechip">Live</span></div>` +
      `<h2>${E(t.title)}</h2><p class="lede">${E(t.lede)}</p>` +
      (t.snippet ? `<blockquote><svg class="qm" viewBox="0 0 32 24" aria-hidden="true"><path d="M1 24V14.5C1 6.6 5.4 1.7 12.6 0l1.6 3.2C10 4.7 8 7.6 7.8 11H13v13zM18.5 24V14.5C18.5 6.6 22.9 1.7 30.1 0l1.6 3.2c-4.2 1.5-6.2 4.4-6.4 7.8h5.2v13z"/></svg><p>${E(t.snippet)}</p></blockquote>` : "") +
      `<div class="cta"><a class="btn-live" href="${E(t.url)}" target="_blank" rel="noopener">Open the live page${ic("ext")}</a><span class="proofnote">${ic("check")}Checked on the page</span></div></article>`;
  }
  if (!m.top) return "";
  if (m.top.href) {
    return sh("Top story") + `<article class="clip"><div class="mast">${fav(m.top.dom, "fvb lg")}<span class="tx"><span class="outlet">${E(m.top.dom ?? "")}</span><span class="when">Checked on the page</span></span><span class="livechip">Live</span></div>` +
      `<h2>${E(m.top.title)}</h2>${m.top.lines.map((l) => `<p class="lede">${E(l)}</p>`).join("")}<div class="cta"><a class="btn-live" href="${E(m.top.href)}" target="_blank" rel="noopener">Open the live page${ic("ext")}</a></div></article>`;
  }
  const steps: [string, string][] = [["done", "Approved"], ["now", "Goes out when live submissions start"], ...(proof ? [["", "Checked on the page"] as [string, string]] : [])];
  return sh("Top story") + `<article class="clip win"><div class="mast">${fav(null, "fvb lg", "listing")}<span class="tx"><span class="outlet">Your approval</span><span class="when">Nothing goes out without it</span></span></div>` +
    `<h2>${E(m.top.title)}</h2>${m.top.lines.map((l) => `<p class="lede">${E(l)}</p>`).join("")}` +
    `<ol class="steps" aria-label="Where this item is">${steps.map(([k, t]) => `<li${k ? ` class="${k}"` : ""}><i>${k === "done" ? ic("check") : ""}</i>${E(t)}</li>`).join("")}</ol></article>`;
}

function tileHtml(t: Tile): string {
  const src = ` data-source="${E(t.value.source)}"`;
  const head = `<span class="mh"><span class="mi">${ic(t.icon)}</span><span class="ml">${E(t.label)}</span></span>`;
  const delta = t.delta ? pill(t.delta, t.deltaKind ?? "up") : "";
  if (t.ring || t.gauge) {
    const viz = t.ring ? segRing(t.ring) : gauge(t.value.value, t.gauge!.max, t.gauge!.base, !!t.gauge!.ink);
    const center = t.ring ? `${num(t.value.value)}<i>${E(t.unit ?? "")}</i>` : num(t.value.value, t.dec ?? 0);
    const unit = t.ring ? "answers" : (t.unit ?? "");
    const lg = (t.legend ?? []).map(([k, x]) => `<span><i class="${k}"></i>${E(x)}</span>`).join("");
    return `<div class="mt ringt"${src}>${head}<span class="rw"><span class="rg">${viz}<span class="rc"><b>${center}</b><small>${E(unit)}</small></span></span><span class="lgd">${lg}${delta}</span></span><span class="md">${E(t.detail)}</span></div>`;
  }
  const value = `<span class="mv">${num(t.value.value, t.dec ?? 0)}<small>${t.from != null ? `from ${t.from}` : E(t.unit ?? "")}</small></span>`;
  const row = delta || t.spark ? `<span class="mr">${delta}${t.spark ? spark(t.spark) : ""}</span>` : "";
  const foot = t.swarm ? swarm(t.swarm.rows, t.swarm.top, t.swarm.med) : t.hosts?.length ? stack(t.hosts, t.total ?? t.hosts.length, t.wide ? 5 : 4) : "";
  return `<div class="mt${t.wide ? " wide" : ""}"${src}>${head}${value}${row}<span class="md">${E(t.detail)}</span>${foot}</div>`;
}

function impactBlock(im: ImpactView): string {
  let h = sh("Your impact", im.since ? `Since ${im.since}` : "");
  if (im.hero.kind === "results") {
    const x = im.hero;
    h += `<section class="hero" aria-label="Your impact" data-source="${E(x.value.source)}"><div class="hh"><span class="hk">Places that feature you</span>${x.delta ? pill(`+${x.delta} since your first scan`, "glass") : ""}</div>` +
      `<p class="big">${num(x.value.value)}<span>${x.value.value === 1 ? "place features you now" : "places feature you now"}</span></p>` +
      `<p class="hs">${im.since ? `You started with ${x.base.value} on ${E(im.since)}. ` : ""}Week ${x.week} with your team.</p>` +
      (x.series ? heroChart(x.series, 340) + `<p class="hleg"><span><i></i>Live, checked on the page</span><span><i class="d"></i>Your first scan</span><span class="scrubhint">Drag to read a week</span></p>` : "") + `</section>`;
  } else {
    const x = im.hero;
    h += `<section class="hero d3" aria-label="Your impact"><img class="bounce" src="/a/today-monster-lookup.png" alt="" aria-hidden="true"><div class="hh"><span class="hk">Your starting line is saved</span></div>` +
      `<p class="big">Day ${num(x.day ?? 1)}</p><p class="hs">Nothing is live yet, and that is normal. From here every number shows its change.</p>` +
      `<div class="chips">${x.chips.map((c) => `<span class="pill glass" data-source="${E(c.source)}">${E(c.label)}</span>`).join("")}${pill("0 live", "glass")}</div>` +
      (x.proof ? `<div class="ptw"><p class="pth">${x.proof.offsets.length} checks on the live page</p>${proofTrack(312, x.proof.offsets, x.proof.watch)}<p class="hleg"><span>After an item goes out, your team checks the place on these days. A find is kept with the live link.</span></p></div>` : "") + `</section>`;
  }
  if (im.tiles.length) h += `<div class="bento">${im.tiles.map(tileHtml).join("")}</div>`;
  if (im.pending.length) h += `<div class="card pending"><p class="ph2">${ic("clock")}Waiting for a first reading</p>` + im.pending.map((p) =>
    `<div class="prow"><span class="mi">${ic(p.icon)}</span><span class="tx"><b>${E(p.title)}</b><span>${E(p.detail)}</span></span><span class="when"><b>${E(p.when)}</b><span>${E(p.whenLabel)}</span></span></div>`).join("") + `</div>`;
  h += `<p class="sf">${im.state === "results" ? "Every number comes from a page your team read live." : "No number here is a guess. A row waits until its first real reading."}${im.sources.includes("Chrome UX Report top lists") ? " Popularity: Chrome UX Report (CC BY 4.0)." : ""}</p>`;
  return h;
}
function ladderBlock(im: ImpactView): string {
  if (!im.ladder.length) return "";
  return sh("The ladder", "Easy wins first") + `<div class="card"><div class="ladder">` + im.ladder.map((r, i) => {
    const st = r.live ? "live" : r.flight ? "fly" : "zero";
    return `<div class="rung ${st}${i > 0 && r.live ? " climbed" : ""}${r.next ? " next" : ""}" style="--i:${i}"><span class="rail-l" aria-hidden="true"></span><span class="nd">${ic(r.icon)}</span>` +
      `<span class="tx"><span class="t">${E(r.name)}${r.next ? `<span class="nx">Next up</span>` : ""}</span><span class="d">${E(r.note)}</span></span>` +
      `<span class="ct">${r.live ? `<b>${r.live}</b><span>${E(r.word)}</span>` : ""}${r.flight ? `<span class="fl">${r.flight} on its way</span>` : ""}</span></div>`;
  }).join("") + `</div></div><p class="sf">Filled: live and checked on the page. Ring: on its way.</p>`;
}
function feedBlock(m: NativeModel, kinds: Map<string, string>, tz: string, now: Date): string {
  if (!m.since.length) return "";
  const won = m.since.filter((s) => kinds.get(s.at + s.t) === "earned").length; const did = m.since.length - won;
  const sum = won ? `<b>${won} ${won === 1 ? "win" : "wins"} ${m.sinceTitle === "Since yesterday" ? "since yesterday" : "lately"}</b><span>And ${did} ${did === 1 ? "thing" : "things"} your team did</span>`
    : `<b class="ink">${did} ${did === 1 ? "thing" : "things"} your team did</b><span>New results show here the day they are found</span>`;
  return sh(m.sinceTitle) + `<div class="feedsum"><img class="mlook" src="/a/today-monster-lookup.png" alt=""><span class="tx">${sum}</span></div><div class="feed">` + m.since.map((s) => {
    const k = kinds.get(s.at + s.t) === "earned" ? "won" : "did"; const d = new Date(s.at);
    const t = Date.parse(s.at) >= now.getTime() - 864e5 ? hm(d, tz) : fmt(d, tz, { weekday: "short" });
    return `<div class="ev ${k}"><span class="tm" data-at="${E(s.at)}" data-fmt="when">${E(t)}</span>${k === "won" ? `<span class="node won">${ic("check")}</span>` : `<span class="node did"></span>`}` +
      `<div class="evc">${k === "won" ? `<span class="earned">Earned</span>` : ""}<p class="t">${E(s.t)}</p>${s.d ? `<p class="d">${E(s.d)}</p>` : ""}</div></div>`;
  }).join("") + `</div>`;
}
function comingBlock(m: NativeModel, im: ImpactView | null | undefined, tz: string): string {
  const rows: string[] = [];
  const wd = (iso: string) => fmt(new Date(iso), tz, { weekday: "short" }); const dd = (iso: string) => fmt(new Date(iso), tz, { day: "numeric" });
  for (const x of m.coming) {
    const c = x.at ? cal(wd(x.at), dd(x.at)) : x.day ? cal(fmt(new Date(x.day), tz, { month: "short" }), dd(x.day)) : cal(x.icon === "question" ? "Open" : "Plan", null, x.icon ?? "listing");
    const tm = x.at ? `<span class="tm" data-at="${x.at}" data-fmt="hm">${E(hm(new Date(x.at), tz))}</span>` : x.act ? `<span class="tm act">${E(x.dt)}</span>` : "";
    const inner = `${c}<span class="tx"><b>${E(x.t)}</b><span>${E(x.d)}</span></span>${tm}`;
    rows.push(x.href ? `<a class="crow press" href="${E(x.href)}">${inner}</a>` : `<div class="crow">${inner}</div>`);
  }
  for (const x of im?.coming ?? []) {
    const c = x.at ? cal(wd(x.at), dd(x.at)) : cal(x.icon === "repeat" ? "Month" : "Soon", null, x.icon ?? "clock");
    rows.push(`<div class="crow">${c}<span class="tx"><b>${E(x.t)}</b><span>${E(x.d)}</span></span><span class="tm">${E(x.tm)}</span></div>`);
  }
  return rows.length ? sh("Coming up") + `<div class="card list">${rows.join("")}</div>` : "";
}

/** The whole Today page. */
export function todayNativePage(v: TodayView, c: NativeCtx): string {
  const m = nativeModel(v, c);
  const tz = v.tz || "UTC"; const im = c.impact ?? null;
  const kinds = new Map(v.did.feed.map((f) => { const [t] = splitLine(f.text); return [f.at + t, f.kind ?? "did"] as [string, string]; }));
  const who = c.switcher || `<span class="who">${fav(v.subject.site, "wsf", "store")}<span>${E(v.subject.name)}</span></span>`;
  const nav = `<header class="nav" id="nav"><a class="wm" href="/app/today" aria-label="PRmonster, Today"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="97" height="16" alt="PRmonster"></a>` +
    `<span class="it" aria-hidden="true">Today</span><span class="r">${who}</span></header>`;
  const spinner = `<svg class="spinner" viewBox="0 0 24 24" aria-hidden="true">${[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => `<rect x="11" y="2" width="2" height="6" rx="1" fill="currentColor" stroke="none" opacity="${(0.25 + i * 0.107).toFixed(2)}" transform="rotate(${a} 12 12)"/>`).join("")}</svg>`;
  const mon = `<span class="mon" aria-hidden="true"><img class="body" src="/a/today-monster-body.png" alt=""><span class="eye"><img class="sclera" src="/a/today-monster-sclera.png" alt=""><img class="iris" src="/a/today-monster-iris.png" alt=""></span></span>`;
  const updated = c.now.toISOString();
  const plan = c.tier === "pro" ? "Pro" : c.tier === "starter" ? "Starter" : "";
  const stat = `<div class="stat${m.status.off ? " off" : ""}" role="status">${mon}<span class="tt"><b class="on">${E(m.status.title)}</b><span class="nr">${m.status.line}</span></span>` +
    `${plan ? `<span class="planchip">${plan}</span>` : ""}<button class="rf" type="button" data-refresh aria-label="Refresh">${ic("refresh")}</button></div>`;
  const top = `<div class="top"><div class="lt"><p class="ov" data-at="${updated}" data-fmt="date">${E(m.date)}</p><h1 id="lt">Today</h1></div>${stat}</div>` +
    `<p class="hint">${ic("pull")}<span>Pull down to refresh. Updated <span data-at="${updated}" data-fmt="hm">${E(hm(c.now, tz))}</span>.</span></p>` + (c.roLine ? `<div class="ro">${c.roLine}</div>` : "");

  const N = v.needs;
  let ready = "";
  if (N.drafts) {
    const [first, ...rest] = N.rows;
    const inlineOk = first.kind === "outreach" && !!first.hash;
    const tail = c.autonomy === "send_on_my_behalf" ? "Emails that pass every check go out on their own. You chose this in Review." : "Nothing goes out until you say yes.";
    ready = sh("Ready for your approval", "", String(N.drafts)) + `<div class="wallet">${rest.slice(0, 2).reverse().map((r, k) => strip(r, k)).join("")}${passCard(first, inlineOk)}</div>` +
      `<div class="swipe" aria-hidden="true"><span>${ic("skip")}Skip</span><span class="trk"><i></i></span><span>Approve${ic("chev")}</span></div>` +
      (N.drafts > 1 ? `<a class="seeall press" href="/app/review">See all ${N.drafts} in Review${CHEV}</a>` : "") +
      `<p class="sf"><span class="swipe-t">Swipe left to skip. Swipe right approves once nothing is missing. </span>${tail}</p>`;
  } else {
    ready = sh("Ready for your approval") + `<div class="card empty"><p class="et">Nothing needs your yes right now</p><p class="ed">New drafts from your team show up here.</p></div>`;
  }
  const only = N.asks?.n ? sh("Only you can do this") + N.asks.rows.map((a) => `<a class="only press" href="/app/needs-you"><span class="oi">${ic("key")}</span><span class="tx"><b>${E(a.title)}</b><span>${E(a.kicker)}</span>${a.urgent ? pill("Soon", "red soft") : ""}</span>${CHEV}</a>`).join("") +
    (N.asks.n > N.asks.rows.length ? `<a class="seeall press" href="/app/needs-you">See all ${N.asks.n}${CHEV}</a>` : "") : "";
  const blk = (o: number, html: string) => (html ? `<div class="blk" style="--o:${o}">${html}</div>` : "");
  const left = blk(1, topStory(m, im, !!c.proof, tz)) + blk(3, ready) + blk(4, only) + blk(5, feedBlock(m, kinds, tz, c.now)) + blk(7, comingBlock(m, im, tz));
  const right = im ? blk(2, impactBlock(im)) + blk(6, ladderBlock(im)) : "";
  const body = `<div class="cols${right ? "" : " one"}"><div class="col">${left}</div>${right ? `<div class="col">${right}</div>` : ""}</div>`;

  const tab = (href: string, label: string, icon: string, on = false) => `<a href="${href}"${on ? ' class="on" aria-current="page"' : ""}>${ic(icon)}${label}</a>`;
  const tabs = `<nav class="tabs" aria-label="App">${tab("/app/today", "Today", "today", true)}${tab("/app/review", "Review", "review")}` +
    `${tab("/app/brief", "Brief", "brief")}${c.proof ? tab("/app/results", "Results", "results") : ""}<button type="button" data-sheet="more" aria-haspopup="dialog">${ic("more")}More</button></nav>`;
  const ri = (href: string, label: string, icon: string, on = false, n = 0) => `<a class="it${on ? " on" : ""}" href="${href}"${on ? ' aria-current="page"' : ""}>${ic(icon)}${label}${n ? `<span class="n">${n}</span>` : ""}</a>`;
  const rail = `<aside class="rail" aria-label="App"><a class="wm" href="/app/today"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="103" height="17" alt="PRmonster"></a>` +
    `<nav>${ri("/app/today", "Today", "today", true)}${ri("/app/review", "Review", "review", false, N.drafts)}${ri("/app/review#out-the-door", "Out the door", "out")}` +
    `${c.proof ? ri("/app/results", "Results", "results") : ""}${ri("/app/brief", "Brief", "brief")}${ri("/app/needs-you", "Needs you", "needs", false, N.asks?.n ?? 0)}</nav><span class="sp"></span>${ri("/account", "Plan and billing", "account")}</aside>`;
  const close = `<button class="x" type="button" data-close aria-label="Close"><i>${ic("x")}</i></button>`;
  const srow = (href: string, t: string, d: string) => `<a class="srow" href="${href}"><span class="tx"><b>${t}</b><span>${d}</span></span>${CHEV}</a>`;
  const more = `<section class="sheet" id="more" role="dialog" aria-modal="true" aria-label="More"><div class="grab"></div><div class="shd"><p class="h">More</p>${close}</div>` +
    `<div class="card list">${srow("/app/review#out-the-door", "Out the door", "What your team sent or got ready to send")}${srow("/app/needs-you", "Needs you", "Steps only you can do")}${srow("/account", "Plan and billing", "Your plan, invoices and card")}</div></section>`;
  const skip = `<section class="sheet" id="skip" role="dialog" aria-modal="true" aria-labelledby="skip-h"><div class="grab"></div>` +
    `<div class="shd"><p class="h" id="skip-h">Skip <span id="skip-name"></span>?</p>${close}</div><p class="k">Your reason stays with the item. It will not come back.</p><div class="card list">` +
    ["Not a fit", "Not now", "Already there", "Other"].map((r) => `<button class="srow" type="button" data-reason="${r}"><span class="tx"><b>${r}</b></span></button>`).join("") + `</div></section>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#F4F3F0">` +
    `<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="PRmonster">` +
    `<meta name="robots" content="noindex,nofollow"><title>Today \u00b7 PRmonster</title><link rel="icon" href="/a/favicon-32.png"><link rel="apple-touch-icon" href="/a/apple-touch-icon.png">` +
    `<style>${todayCss}</style></head><body data-subject="${E(v.subject.id)}">${rail}${nav}<main class="scroll" id="scroll"><div class="ptr" id="ptr">${spinner}</div>${top}${body}</main>${tabs}` +
    `<div class="dim"></div>${more}${skip}<div class="toast" id="toast" role="status" aria-live="polite"></div><script>${todayJs}</script></body></html>`;
}
