/**
 * The workspace switcher in the app header (2026-12-04). The current workspace's name is a button; it opens a plain
 * list of the user's workspaces (a sheet on phones). Picking one goes through GET /app/w?k=<key>&next=<path>, which
 * remembers the choice in a cookie and opens the same screen for it. View only workspaces say so in a muted line.
 * Light only, no shadows, no badges or pills: a 1px border, type and spacing. No em/en dashes in the copy.
 */
import { TIER_NAME, WORKSPACE_LIMITS, type Workspace, type Workspaces } from "./workspaces";

const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const fav = (d: string) => `/api/fav?sz=64&amp;domain=${encodeURIComponent(d)}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
// No letter avatars (Sam, 2026-12-06): a workspace without a site gets one neutral single-colour glyph.
const GLYPH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V9.5M3.5 9.5l1.6-5h13.8l1.6 5zM10 20v-5h4v5"/></svg>';
const icon = (w: Workspace) => (w.site ? `<img class="fv" src="${fav(w.site)}" width="20" height="20" alt="">` : `<span class="fv ws-in" aria-hidden="true">${GLYPH}</span>`);
const TICK = '<svg class="ws-k" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.4 2.9 2.9 6.1-6.6"/></svg>';
const CHEV = '<svg class="ws-c" viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg>';

export const WS_CSS = `
.ws{position:relative;display:flex;align-items:center;min-width:0}
.ws~.apw,.ws~.who{display:none!important}
.ws-b{display:flex;align-items:center;gap:8px;min-width:0;max-width:min(62vw,360px);min-height:44px;padding:0 4px;background:none;border:0;font:inherit;font-size:var(--s,15px);color:var(--ink,#111);cursor:pointer;-webkit-tap-highlight-color:transparent}
.ws-b b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ws-b:focus-visible,.ws-m a:focus-visible{outline:2px solid #E8201B;outline-offset:2px;border-radius:8px}
.ws .fv{width:20px;height:20px;display:block;border-radius:4px;flex:none}
.ws-in{background:#F1F0EE;display:grid;place-items:center}.ws-in svg{width:14px;height:14px;fill:none;stroke:#5E5D63;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ws-c{width:16px;height:16px;flex:none;fill:none;stroke:#6b6b6b;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.ws-m{position:absolute;z-index:60;top:calc(100% + 6px);right:0;width:320px;max-width:calc(100vw - 32px);background:#fff;border:1px solid #e6e1d9;border-radius:14px;padding:8px;text-align:left}
.ws-m[hidden]{display:none}
.ws-m ul{list-style:none;margin:0;padding:0;display:grid;gap:2px;max-height:min(52vh,420px);overflow:auto}
.ws-m a.ws-i{display:grid;grid-template-columns:20px minmax(0,1fr) 16px;column-gap:12px;align-items:center;padding:10px 10px;border-radius:10px;color:#111;text-decoration:none;font-size:15px;line-height:1.35}
.ws-m a.ws-i:hover{background:#f7f6f3}
.ws-m a.ws-i[aria-current=true]{background:#F5F3EF}
.ws-m .ws-n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ws-m .ws-n b{font-weight:600}
.ws-m .ws-v{display:block;font-size:13px;color:#6b6b6b}
.ws-k{width:16px;height:16px;fill:none;stroke:#E8201B;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ws-f{margin:8px 10px 6px;padding-top:10px;border-top:1px solid #efebe4;font-size:13px;line-height:1.5;color:#6b6b6b}
.ws-f a{color:#111;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#E8201B}
@media (max-width:1023px){.ws-m{position:fixed;top:auto;left:0;right:0;bottom:var(--tabh,0px);width:auto;max-width:none;border-radius:16px 16px 0 0;border-bottom:0;padding:12px 12px calc(12px + env(safe-area-inset-bottom))}
 .ws-m a.ws-i{min-height:48px}}
@media (prefers-reduced-motion:no-preference){.ws-m:not([hidden]){animation:wsIn .18s cubic-bezier(.16,1,.3,1)}@keyframes wsIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}}
`;

export const WS_JS = `;(function(){var r=document.querySelectorAll('.ws');[].forEach.call(r,function(w){var b=w.querySelector('.ws-b'),m=w.querySelector('.ws-m');if(!b||!m)return;
function set(o){m.hidden=!o;b.setAttribute('aria-expanded',String(o));if(o){var c=m.querySelector('[aria-current=true]')||m.querySelector('a');c&&c.focus()}}
b.addEventListener('click',function(e){e.stopPropagation();set(m.hidden)});document.addEventListener('click',function(e){if(!m.hidden&&!w.contains(e.target))set(false)});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!m.hidden){set(false);b.focus()}})})})();`;

/** The switcher for `current`; `next` is the app path each item opens ("/app/today", "/app/review", "/app/brief"). */
export function switcherHtml(ws: Workspaces, current: Workspace | null, next: string): string {
  if (!current || !ws.items.length) return "";
  const items = ws.items.map((w) => {
    const on = w.key === current.key;
    return `<li><a class="ws-i" href="/app/w?k=${encodeURIComponent(w.key)}&amp;next=${encodeURIComponent(next)}"${on ? ' aria-current="true"' : ""}>${icon(w)}` +
      `<span class="ws-n"><b>${E(w.name)}</b>${w.readOnly ? '<span class="ws-v">View only</span>' : ""}</span>${on ? TICK : "<span></span>"}</a></li>`;
  }).join("");
  const plan = TIER_NAME[ws.tier];
  const count = `${plan}: ${Math.min(ws.used, ws.limit)} of ${ws.limit} ${ws.limit === 1 ? "workspace" : "workspaces"} in use.`;
  const over = ws.used > ws.limit ? ` ${ws.used - ws.limit} more ${ws.used - ws.limit === 1 ? "is" : "are"} view only.` : "";
  const ends = ws.cancels ? ` Cancels ${E(day(ws.cancels))}.` : "";
  const up = ws.tier === "pro"
    ? (ws.used < ws.limit ? ' <a href="/">Scan someone new</a>' : "")
    : ' <a href="/account">Pro lets you run up to 5.</a>';
  const extra = ws.tier !== "pro" && ws.used < ws.limit ? ' <a href="/">Scan someone new</a>' : "";
  return `<div class="ws"><style>${WS_CSS}</style><button type="button" class="ws-b" aria-haspopup="true" aria-expanded="false" aria-controls="ws-m" aria-label="Workspace: ${E(current.name)}. Switch workspace">` +
    `${icon(current)}<b>${E(current.name)}</b>${CHEV}</button>` +
    `<div class="ws-m" id="ws-m" hidden><ul aria-label="Your workspaces">${items}</ul><p class="ws-f">${count}${over}${ends}${extra}${up}</p></div>` +
    `<script>${WS_JS}</script></div>`;
}

/** The line a View only workspace shows at the top of Today and Review. */
export function viewOnlyLine(ws: Workspaces, current: Workspace | null): string {
  if (!current?.readOnly) return "";
  const plan = ws.tier === "free" ? "The free plan" : TIER_NAME[ws.tier];
  return `<p class="s m ws-ro" role="note" style="margin:0 0 16px">This workspace is view only. ${plan} runs ${ws.limit === 1 ? "one workspace" : `${ws.limit} workspaces`}. ` +
    (ws.tier === "pro" ? "" : `<a class="lnk" href="/account">Pro lets you run up to ${WORKSPACE_LIMITS.pro}.</a>`) + `</p>`;
}
