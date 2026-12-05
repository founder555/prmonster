/**
 * The native Today (plan 39 A3 and section 3a, 2026-12-05): the approved hi-fi (lab/today-hifi, Sam "Looks good") built from
 * the same rows the old Today read (today-view.ts buildToday). Server-rendered; times are re-shown in the viewer's zone by
 * web/app-today/today.js. Pure: tests feed it a TodayView and a context.
 *
 * Order of attention (plan 39 A3): the status (is my team on), the top story (a result went live, else what you approved),
 * Ready for you (the first item opens inline with its one line to write and one primary button), Only you can do this
 * (needs-you asks), Since yesterday (what the team did), Coming up (next run, plan places, deadlines, questions).
 * Rules: light only, flat, system font, no dashes in copy, no counts without a source, nothing illustrative, no feature
 * that is not built (Results only when PROOF_ENABLED). Nothing here writes or sends.
 */
import type { TodayRow, TodayView } from "./today-view";
import { todayCss, todayIcons, todayJs } from "../pages/today.gen";
import type { Tier } from "./workspaces";

export interface NativeCtx {
  now: Date;
  tier: Tier | null;          // null: not known (no workspace list), read as Starter for the run schedule
  readOnly: boolean;
  roLine?: string;            // the View only line (lib/workspace-html.ts viewOnlyLine), already HTML
  switcher?: string;          // the workspace switcher (lib/workspace-html.ts switcherHtml), already HTML
  autonomy?: "ask_first" | "send_on_my_behalf" | null;
  proof?: boolean;            // PROOF_ENABLED: the Results tab exists
}

const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const I = (n: string, cls = "ic") => `<span class="${cls}">${todayIcons[n] ?? ""}</span>`;
const fav = (d: string) => `/api/fav?sz=64&amp;domain=${encodeURIComponent(d)}`;
const logo = (d: string | null | undefined) => (d ? `<span class="logo"><img src="${fav(d)}" width="28" height="28" alt="" loading="lazy"></span>` : "");
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const CHEV = I("bold-caret-right", "ic chev");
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
  coming: { t: string; d: string; dt: string; at: string | null; href: string | null; act: boolean; dom: string | null }[];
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
  for (const n of v.next) if (/^In your plan\./.test(n.line)) coming.push({ t: n.title, d: n.line.replace(/^In your plan\.\s*/, ""), dt: "", at: null, href: null, act: false, dom: n.dom });
  const soon = c.now.getTime() + 14 * 864e5;
  for (const r of v.needs.rows) if (r.expires_at && Date.parse(r.expires_at) > c.now.getTime() && Date.parse(r.expires_at) < soon)
    coming.push({ t: r.place, d: "Last day to approve it", dt: fmt(new Date(r.expires_at), tz, { day: "numeric", month: "short" }), at: null, href: "/app/review", act: false, dom: r.dom || null });
  if (v.needs.questions) coming.push({ t: v.needs.questions === 1 ? "1 question open" : `${v.needs.questions} questions open`, d: "Your answers update your brief", dt: "Answer", at: null, href: v.needs.brief_href, act: true, dom: null });

  return { date: fmt(c.now, tz, { weekday: "long", day: "numeric", month: "long" }).replace(",", ""), status, top, sinceTitle: recent.length ? "Since yesterday" : "Latest from your team", since, coming };
}

const dataOf = (r: TodayRow) => `data-ref="${E(r.ref ?? "")}" data-hash="${E(r.hash ?? "")}"${r.card ? ` data-card="${E(r.card.id)}" data-chash="${E(r.card.hash)}"` : ""} data-place="${E(r.place)}"`;
function inline(r: TodayRow): string {
  const data = dataOf(r) + (r.gap ? ` data-key="${E(r.gap.key)}" data-text="${E(r.gap.text)}" data-ph="${E(r.gap.ph)}"` : "");
  const fld = r.field ? `<div class="fld"><p class="lbl">${E(r.field.label)}</p><p class="v">${E(r.field.text)}</p></div>` : "";
  let gap = "", primary = "";
  if (r.gaps === 1 && r.gap) {
    gap = `<div class="gap"><p class="lbl">${I("regular-pencil-simple")}Only you can write this</p><p class="q">${E(r.gap.q)}</p>` +
      `<textarea class="inp" rows="1" placeholder="A sentence or two" aria-label="${E(r.gap.q)}"></textarea></div>`;
    primary = `<button class="btn p" type="button" data-approve>Add it and approve</button>`;
  } else if (r.gaps > 0) {
    gap = `<div class="gap"><p class="lbl">${I("regular-pencil-simple")}Only you can write these</p><p class="q">${r.gaps} lines only you can give. They take a minute in Review.</p></div>`;
    primary = `<a class="btn p" href="/app/review">Open in Review</a>`;
  } else primary = `<button class="btn p" type="button" data-approve>Approve</button>`;
  return `<div class="open" ${data}><div class="hd">${logo(r.dom)}<span class="tx"><span class="t b">${E(r.place)}</span><span class="d">${E(cap(r.type))}</span></span></div>` +
    fld + gap + `<p class="msg" role="status" aria-live="polite"></p><div class="btns"><button class="btn s" type="button" data-skip>Skip</button>${primary}</div></div>`;
}
function swipeRow(r: TodayRow): string {
  return `<div class="sw" ${dataOf(r)} data-gaps="${r.gaps}"><div class="act-l"><span>${I(r.gaps ? "bold-caret-right" : "bold-check")}${r.gaps ? "Open" : "Approve"}</span></div><div class="act-r"><span>${I("bold-x")}Skip</span></div>` +
    `<a class="row" href="/app/review">${logo(r.dom)}<span class="tx"><span class="t">${E(r.place)}</span><span class="d">${E(cap(r.type))}. ${r.gaps ? gapWord(r.gaps) : "Ready to approve."}</span></span>${CHEV}</a></div>`;
}

/** The whole Today page. */
export function todayNativePage(v: TodayView, c: NativeCtx): string {
  const m = nativeModel(v, c);
  const tz = v.tz || "UTC";
  const right = c.switcher || `<span class="who">${v.subject.site ? `<img src="${fav(v.subject.site)}" width="24" height="24" alt="">` : ""}${E(v.subject.name)}</span>`;
  const nav = `<header class="nav" id="nav"><a class="wm" href="/app/today" aria-label="PRmonster, Today"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="97" height="16" alt="PRmonster"></a>` +
    `<span class="it" aria-hidden="true">Today</span><span class="r">${right}</span></header>`;
  const spinner = `<svg class="spinner" viewBox="0 0 24 24" aria-hidden="true">${[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => `<rect x="11" y="2" width="2" height="6" rx="1" fill="currentColor" opacity="${(0.25 + i * 0.107).toFixed(2)}" transform="rotate(${a} 12 12)"/>`).join("")}</svg>`;
  const mon = `<span class="mon" aria-hidden="true"><img class="body" src="/a/today-monster-body.png" alt=""><span class="eye"><img class="sclera" src="/a/today-monster-sclera.png" alt=""><img class="iris" src="/a/today-monster-iris.png" alt=""><span class="lid"></span></span></span>`;
  const updated = c.now.toISOString();
  let h = `<div class="ptr" id="ptr">${spinner}</div>` +
    `<div class="lt"><h1 id="lt">Today</h1><p class="sub" data-at="${updated}" data-fmt="date">${E(m.date)}</p></div>` + (c.roLine ? `<div class="ro">${c.roLine}</div>` : "") +
    `<div class="stat${m.status.off ? " off" : ""}" role="status">${mon}<span class="tx"><span class="on">${E(m.status.title)}</span><span class="nx">${m.status.line}</span></span>` +
    `<button class="rf" type="button" data-refresh aria-label="Refresh">${I("regular-arrow-clockwise")}</button></div>` +
    `<p class="hint">${I("regular-arrow-down")}<span>Pull down to refresh. Updated <span data-at="${updated}" data-fmt="hm">${E(hm(c.now, tz))}</span>.</span></p>`;

  if (m.top) {
    const inner = `${logo(m.top.dom)}<span class="tx"><span class="t b">${E(m.top.title)}</span>${m.top.lines.map((l) => `<span class="d wr">${E(l)}</span>`).join("")}</span>`;
    h += `<div class="sh"><span>Top story</span></div><div class="grp"${m.top.dom ? "" : ' style="--inset:16px"'}>` +
      (m.top.href ? `<a class="row" href="${E(m.top.href)}" target="_blank" rel="noopener">${inner}${I("regular-arrow-square-out", "ic chev")}</a>` : `<div class="row">${inner}</div>`) + `</div>`;
  }

  const N = v.needs;
  if (N.drafts) {
    const [first, ...rest] = N.rows;
    const canInline = first.kind === "outreach" && !!first.hash;
    h += `<div class="sh"><span>Ready for you</span><span class="meta">${N.drafts}</span></div><div class="grp">` +
      (canInline ? inline(first) : swipeRow(first)) + rest.map(swipeRow).join("") +
      (N.drafts > 1 ? `<a class="row one lnk" href="/app/review" style="--inset:16px"><span class="tx"><span class="t">See all ${N.drafts} in Review</span></span>${CHEV}</a>` : "") + `</div>`;
    const tail = c.autonomy === "send_on_my_behalf" ? "Emails that pass every check go out on their own. You chose this in Review." : "Nothing goes out until you say yes.";
    h += `<p class="sf"><span class="swipe">Swipe left to skip. </span>${tail}</p>`;
  } else {
    h += `<div class="sh"><span>Ready for you</span></div><div class="grp" style="--inset:16px"><div class="row"><span class="tx"><span class="t">Nothing needs your yes right now</span>` +
      `<span class="d wr">New drafts from your team show up here.</span></span></div></div>`;
  }

  if (N.asks?.n) {
    h += `<div class="sh"><span>Only you can do this</span></div><div class="grp" style="--inset:16px">` +
      N.asks.rows.map((a) => `<a class="row" href="/app/needs-you"><span class="tx"><span class="t">${E(a.title)}</span><span class="d">${E(a.kicker)}</span></span>${a.urgent ? `<span class="dt act">Soon</span>` : ""}${CHEV}</a>`).join("") +
      (N.asks.n > N.asks.rows.length ? `<a class="row one lnk" href="/app/needs-you"><span class="tx"><span class="t">See all ${N.asks.n}</span></span>${CHEV}</a>` : "") + `</div>`;
  }

  if (m.since.length) {
    h += `<div class="sh"><span>${E(m.sinceTitle)}</span></div><div class="grp" style="--inset:72px">` +
      m.since.map((s) => { const d = new Date(s.at); const t = Date.parse(s.at) >= c.now.getTime() - 864e5 ? hm(d, tz) : fmt(d, tz, { day: "numeric", month: "short" });
        return `<div class="row"><span class="tm" data-at="${E(s.at)}" data-fmt="when">${E(t)}</span><span class="tx"><span class="t wr">${E(s.t)}</span>${s.d ? `<span class="d wr">${E(s.d)}</span>` : ""}</span></div>`; }).join("") + `</div>`;
  }

  if (m.coming.length) {
    h += `<div class="sh"><span>Coming up</span></div><div class="grp" style="--inset:16px">` + m.coming.map((x) => {
      const dt = x.dt ? `<span class="dt${x.act ? " act" : ""}"${x.at ? ` data-at="${x.at}" data-fmt="next" data-cap="1"` : ""}>${E(x.dt)}</span>` : "";
      const inner = `${x.dom ? logo(x.dom) : ""}<span class="tx"><span class="t">${E(x.t)}</span><span class="d">${E(x.d)}</span></span>${dt}`;
      const st = x.dom ? ' style="--inset:68px"' : "";
      return x.href ? `<a class="row" href="${E(x.href)}"${st}>${inner}${CHEV}</a>` : `<div class="row"${st}>${inner}</div>`;
    }).join("") + `</div>`;
  }

  const tab = (href: string, label: string, ic: string, on = false) => `<a href="${href}"${on ? ' class="on" aria-current="page"' : ""}>${I(ic)}${label}</a>`;
  const tabs = `<nav class="tabs" aria-label="App">${tab("/app/today", "Today", "fill-sun", true)}${tab("/app/review", "Review", "regular-check-circle")}` +
    `${tab("/app/brief", "Brief", "regular-file-text")}${c.proof ? tab("/app/results", "Results", "regular-chart-bar") : ""}` +
    `<button type="button" data-sheet="more" aria-haspopup="dialog">${I("regular-dots-three")}More</button></nav>`;
  const close = `<button class="x" type="button" data-close aria-label="Close"><i>${I("bold-x")}</i></button>`;
  const more = `<section class="sheet" id="more" role="dialog" aria-modal="true" aria-label="More"><div class="grab"></div><div class="shd"><p class="h">More</p>${close}</div>` +
    `<div class="grp" style="--inset:16px"><a class="row one" href="/app/review#out-the-door"><span class="tx"><span class="t">Out the door</span><span class="d">What your team sent or got ready to send</span></span>${CHEV}</a>` +
    `<a class="row one" href="/app/needs-you"><span class="tx"><span class="t">Needs you</span><span class="d">Steps only you can do</span></span>${CHEV}</a>` +
    `<a class="row one" href="/account"><span class="tx"><span class="t">Plan and billing</span><span class="d">Your plan, invoices and card</span></span>${CHEV}</a></div></section>`;
  const skip = `<section class="sheet" id="skip" role="dialog" aria-modal="true" aria-labelledby="skip-h"><div class="grab"></div>` +
    `<div class="shd"><p class="h" id="skip-h">Skip <span id="skip-name"></span>?</p>${close}</div>` +
    `<p class="k">Your reason stays with the item. It will not come back.</p><div class="grp" style="--inset:16px">` +
    ["Not a fit", "Not now", "Already there", "Other"].map((r) => `<button class="row one" type="button" data-reason="${r}"><span class="tx"><span class="t">${r}</span></span></button>`).join("") + `</div></section>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#F6F6F7">` +
    `<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="PRmonster">` +
    `<meta name="robots" content="noindex,nofollow"><title>Today \u00b7 PRmonster</title><link rel="icon" href="/a/favicon-32.png"><link rel="apple-touch-icon" href="/a/apple-touch-icon.png">` +
    `<style>${todayCss}</style></head><body data-subject="${E(v.subject.id)}">${nav}<main class="scroll" id="scroll">${h}</main>${tabs}` +
    `<div class="dim"></div>${more}${skip}<div class="toast" id="toast" role="status" aria-live="polite"></div><script>${todayJs}</script></body></html>`;
}
