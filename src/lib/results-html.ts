/**
 * Results (Placement Proof) markup, and the AI answers block for Pro (docs/plans/37-ladder-features.md). Server-rendered
 * inside the Today page shell (same tokens and classes), so it needs no new generated page. Light only, no dashes, no
 * badges or tiles: structure from type and spacing. Zero coverage stays visible (VISION §2 #24).
 */
import type { ProofView } from "./proof";
import type { CiteView } from "./ai-citations";

const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const fav = (d: string) => `/api/fav?sz=64&amp;domain=${encodeURIComponent(d)}`;
export const day = (iso: string) => { const d = new Date(iso); return isNaN(+d) ? E(iso) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };

export const RESULTS_CSS = `<style>
.rs-h{margin-top:24px;max-width:760px}.rs-h .bd{margin-top:16px}
.rs-l{margin-top:48px;display:grid;gap:40px;max-width:760px}
.rs-i{display:grid;grid-template-columns:20px 1fr;gap:4px 16px;align-items:start}.rs-i .fv{margin-top:4px}
.rs-i h3{font-size:var(--b);font-weight:600;line-height:1.4}
.rs-q{margin-top:8px;padding-left:12px;border-left:2px solid var(--red);color:var(--body)}
.rs-a{margin-top:8px;display:flex;flex-wrap:wrap;gap:4px 16px}
.rs-w{margin-top:64px;max-width:760px}.rs-w h2,.ai h2{font-size:var(--b);font-weight:600}.rs-w ul{margin-top:16px;display:grid;gap:12px}
.ai{margin-top:96px;max-width:760px}.ai .bd{margin-top:8px}.ai ol,.ai ul{margin-top:16px;display:grid;gap:12px}
.ai .fx{margin-top:40px}.ai .t{display:grid;grid-template-columns:112px 1fr;gap:16px}
@media (max-width:700px){.rs-l{margin-top:32px;gap:32px}.ai{margin-top:64px}.ai .t{grid-template-columns:96px 1fr}}
</style>`;

export function resultsMain(name: string, v: ProofView, cite: CiteView | null, share: Map<string, string>) {
  const n = v.live.length;
  const h1 = n ? `<b class="num">${n}</b> ${n === 1 ? "place shows" : "places show"} ${E(name)}<span class="k">.</span>` : `Nothing live for ${E(name)} <b>yet</b><span class="k">.</span>`;
  const head = `<section class="rs-h" aria-labelledby="h-rs"><h1 class="d" id="h-rs">${h1}</h1><p class="bd">${E(v.line)}</p></section>`;
  const items = v.live.map((c) => `<li class="rs-i"><img class="fv" src="${fav(c.host)}" width="20" height="20" alt=""><div><h3>${E(c.label)} \u00b7 ${E(c.place)}</h3>` +
    `<p class="s m">Found live on ${day(c.found_at)}${c.went_at ? `. Went out ${day(c.went_at)}` : ""}. ${c.match === "link" ? "Links to your site." : "Names you."}</p>` +
    (c.snippet ? `<p class="rs-q s">\u201c${E(c.snippet)}\u201d</p>` : "") +
    `<p class="rs-a s"><a class="lnk" href="${E(c.url)}" target="_blank" rel="noopener">Open the live page</a>` +
    (c.screenshot ? `<a class="lnk" href="/app/results/shot/${E(c.placement_id)}" target="_blank" rel="noopener">Screenshot</a>` : "") +
    (share.get(c.placement_id) ? `<a class="lnk" href="/proof/${E(share.get(c.placement_id))}" target="_blank" rel="noopener">Proof card to share</a>` : "") + `</p></div></li>`).join("");
  const live = items ? `<ol class="rs-l">${items}</ol>` : "";
  const watch = v.watching.length ? `<section class="rs-w" aria-labelledby="h-rw"><h2 id="h-rw">Still checking</h2><ul>${v.watching.map((w) =>
    `<li class="s"><span class="w">${E(w.label)} \u00b7 ${E(w.place)}</span> <span class="m">Went out ${day(w.since)}.${w.next ? ` Next check ${day(w.next)}.` : " Checks ended."}</span></li>`).join("")}</ul></section>` : "";
  let ai = "";
  if (cite) {
    const trend = cite.runs.length > 1 ? `<ol class="s">${cite.runs.slice().reverse().map((r) => `<li class="t"><span class="m num">${day(r.run_at)}</span><span>Named in ${r.named} of ${r.asked}, cited in ${r.cited}</span></li>`).join("")}</ol>` : "";
    const qs = cite.latest.length ? `<ul class="s">${cite.latest.map((q) => { const named = [...new Set(q.engines.filter((e) => e.mentioned).map((e) => e.engine))];
      return `<li><span class="w">${E(q.query)}</span> <span class="m">${named.length ? `Named by ${E(named.join(" and "))}.` : "Not named."}${q.engines.some((e) => e.cited) ? " Your site cited." : ""}</span></li>`; }).join("")}</ul>` : "";
    const fx = cite.fixes.length ? `<h2 class="fx">What to fix</h2><ul class="s">${cite.fixes.map((f) => `<li><span class="w">${E(f.title)}</span> <span class="bd">${E(f.why)}</span></li>`).join("")}</ul>` : "";
    ai = `<section class="ai" aria-labelledby="h-ai"><h2 id="h-ai">AI answers</h2><p class="bd s">${E(cite.line)} Measured each week, never promised.</p>${trend}${qs}${fx}</section>`;
  }
  return `\n${head}${live}${watch}${ai}`;
}

/** The Today shell with Results as the current tab (the generated nav keeps Results disabled until this route exists). */
export function asResultsPage(todayPage: string) {
  return todayPage
    .replace('<a class="an-i" href="/app/today" aria-current="page">', '<a class="an-i" href="/app/today">')
    .replace(/<span class="an-i" aria-disabled="true">(<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20\.5h16[^]*?<\/svg>)<span>Results<\/span><\/span>/, '<a class="an-i" href="/app/results" aria-current="page">$1<span>Results</span></a>')
    .replace(/<title>[^<]*<\/title>/, "<title>Results \u00b7 PRmonster</title>");
}

/** The public proof card (/proof/:token): one placement, its live link and the passage. Light only, no tracking. */
export function proofCardPage(c: { name: string; label: string; place: string; url: string; host: string; found_at: string; snippet: string }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">` +
    `<title>${E(c.name)} on ${E(c.place)} \u00b7 PRmonster</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32">` +
    `<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600&display=swap" rel="stylesheet">` +
    `<style>body{margin:0;background:#fff;color:#111;font:400 18px/1.55 "Plus Jakarta Sans",system-ui,sans-serif}main{max-width:640px;margin:0 auto;padding:64px 24px}` +
    `h1{font-size:clamp(30px,6vw,44px);line-height:1.08;letter-spacing:-.03em;font-weight:400;margin:24px 0 0}h1 b{font-weight:600}h1 i{font-style:normal;color:#E8201B}` +
    `p{margin:16px 0 0}.m{color:#6b6b6b;font-size:14px}.q{padding-left:12px;border-left:2px solid #E8201B;color:#3a3a3a}a{color:#111;text-underline-offset:4px}img{display:block}</style></head>` +
    `<body><main><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster" style="height:24px;width:auto">` +
    `<h1>${E(c.name)} on <b>${E(c.place)}</b><i>.</i></h1><p class="m">${E(c.label)}. Found live on ${day(c.found_at)} and kept with its link.</p>` +
    (c.snippet ? `<p class="q">\u201c${E(c.snippet)}\u201d</p>` : "") + `<p><a href="${E(c.url)}" rel="noopener nofollow">${E(c.host)}</a></p>` +
    `<p class="m">Placement Proof by PRmonster. Press coverage for everyone.</p></main></body></html>`;
}
