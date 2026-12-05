/**
 * Today markup: the lab Today v2 structure (lab/concepts/app1/today-v2.html) filled from TodayView. Server-rendered so the
 * page has its content on first paint; times are re-shown in the viewer's own zone by a small inline script.
 * Copy rules: no em/en dashes, light only, one focal point (the headline) and one primary button (Open Review).
 */
import type { TodayView } from "./today-view";

const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const fav = (d: string) => `/api/fav?sz=64&amp;domain=${encodeURIComponent(d)}`;
/** Names never break (non-breaking spaces between words of a short name, like the lab's "Aloya&nbsp;CY"). */
const nbName = (n: string) => (n.length <= 24 ? E(n).replace(/ /g, "&nbsp;") : E(n));
const when = (iso: string, tz: string) => {
  const o = (z: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: z });
  let s: string; try { s = o(tz); } catch { s = o("UTC"); } return s.replace(/^(\d+ \w+),? /, "$1, ");
};
const CK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5H14l4 4v13H6.5z"/><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5"/></svg>';

export function todayHeader(v: TodayView) {
  return `<a class="lg" href="/app/today" aria-label="PRmonster"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a>` +
    `<span class="who">${v.subject.site ? `<img class="fv" src="${fav(v.subject.site)}" width="20" height="20" alt="">` : ""}<b>${E(v.subject.name)}</b></span>`;
}

export function todayMain(v: TodayView) {
  const own = v.subject.kind === "person" ? "their own pages" : "its own pages";
  const h1 = v.headline.outside === 0
    ? `${nbName(v.headline.name)} is known only through <b>${own}</b><span class="k">.</span>`
    : `<b class="num">${v.headline.outside}</b> outside ${v.headline.outside === 1 ? "site names" : "sites name"} ${nbName(v.headline.name)}<span class="k">.</span>`;
  const base = v.base.map((b) => `<div><dt class="s m">${E(b.label)}${b.when ? ` <span class="nw">${E(b.when)}</span>` : ""}</dt><dd class="num">${E(b.value)}${b.was != null ? `<span class="s m was"> was ${E(b.was)}</span>` : ""}</dd></div>`).join("");
  const now = `<section class="now" aria-labelledby="h-now"><h1 class="d" id="h-now">${h1}</h1><p class="lead bd">${E(v.lead)}</p><dl class="base">${base}</dl></section>`;

  const pres = v.presence.map((p) => `<li class="pl" aria-labelledby="p-${p.id}"><div class="ph"><h3 id="p-${p.id}">${E(p.title)}</h3><span class="st s ${p.tone}">${E(p.status)}</span></div>` +
    `<p class="key">${E(p.key)}</p>${p.body ? `<p class="bd s">${E(p.body)}</p>` : ""}${p.note ? `<p class="sn s m">${E(p.note)}</p>` : ""}</li>`).join("");
  const pls = `<section class="pls" aria-labelledby="h-pl"><h2 id="h-pl">Your presence</h2><ul class="pil">${pres}</ul></section>`;

  const N = v.needs;
  const rows = N.rows.map((r) => `<li><a class="row" href="/app/review">${r.dom ? `<img class="fv" src="${fav(r.dom)}" width="20" height="20" alt="">` : `<span class="fv" aria-hidden="true"></span>`}` +
    `<span class="pn s w">${E(r.label)}</span><span class="g s${r.gaps ? " gp" : " m"}">${r.gaps ? (r.gaps === 1 ? "1 gap" : `${r.gaps} gaps`) : "Ready"}</span></a></li>`).join("");
  const more = N.more ? `<p class="s m mr">And ${N.more} more in Review.</p>` : "";
  const qa = N.questions ? `<p class="s bd qa"><a class="lnk" href="${E(N.brief_href)}">Answer ${N.questions === 1 ? "1 question" : `${N.questions} questions`} in your brief</a></p>` : "";
  const ny = N.asks?.n ? `<p class="s bd qa">${E(N.asks.line)}</p><ul class="rows">${N.asks.rows.map((a) => `<li><a class="row" href="/app/needs-you"><span class="fv" aria-hidden="true"></span>` +
    `<span class="pn s w">${E(a.kicker)} \u00b7 ${E(a.title)}</span><span class="g s${a.urgent ? " gp" : " m"}">${a.urgent ? "Soon" : "Open"}</span></a></li>`).join("")}</ul>` +
    `<p class="s bd qa"><a class="lnk" href="/app/needs-you">Answer ${N.asks.n === 1 ? "it" : "them"} now</a></p>` : "";
  const nd = `<section class="nd" aria-labelledby="h-nd"><h2 id="h-nd">What needs you</h2><p class="s bd sub">${E(N.line)}</p>` +
    (rows ? `<ul class="rows">${rows}</ul>${more}` : "") +
    (N.review ? `<a class="btn" href="/app/review">Open Review</a>` : "") + qa + ny + `</section>`;

  const feed = v.did.feed.map((f) => `<li><time class="s m num" datetime="${E(f.at)}">${E(when(f.at, v.tz))}</time><p class="s bd">${E(f.text)}</p></li>`).join("");
  const tm = `<section class="tm" aria-labelledby="h-tm"><h2 id="h-tm">What the team did</h2>${v.did.sub ? `<p class="s m sub">${E(v.did.sub)}</p>` : ""}` +
    (feed ? `<ol class="feed">${feed}</ol>` : `<p class="s bd sub">Your team starts on your brief once your plan is active.</p>`) + `</section>`;

  const nx = v.next.length ? `<section class="nx" aria-labelledby="h-nx"><h2 id="h-nx">Next</h2><ul class="next">${v.next.map((x) =>
    `<li>${x.dom ? `<img class="fv" src="${fav(x.dom)}" width="20" height="20" alt="">` : CK}<div><p class="s w">${E(x.title)}</p>${x.line ? `<p class="s m">${E(x.line)}</p>` : ""}</div></li>`).join("")}</ul></section>` : "";
  return `\n<div class="td">\n ${now}\n ${pls}\n <aside class="side">${nd}${tm}${nx}</aside>\n</div>`;
}

/** Times in the viewer's zone, same "1 Dec, 14:41" shape (the server's subject-zone text stays as the fallback). */
export const TODAY_LOCAL = `<script>(function(){try{var f=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false});` +
  `[].forEach.call(document.querySelectorAll("time[datetime]"),function(t){var d=new Date(t.getAttribute("datetime"));if(!isNaN(d))t.textContent=f.format(d).replace(/^(\\d+ \\w+),? /,"$1, ");});}catch(e){}})();</script>`;
