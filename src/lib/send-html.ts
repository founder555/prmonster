/**
 * Server markup for the send desk and "needs you" in the app (light only, no dashes, one primary button per block).
 *   sendPanel  on Review, above the queue: how your team sends emails (Ask me first / Send on my behalf) and Out the door
 *              (sent, replied, did not arrive, ready to send), each with a "They replied" link while a reply can come.
 *   asksMain   /app/needs-you: each open ask with its small answer form (text, a yes, Done, or a file up to 25 MB).
 */
import { AUTONOMY_COPY, outSummary, receiptOf, statusLine, type Autonomy } from "./send-desk";
import { ASK, type Ask } from "./needs-you";
import { ITEM, itemOfRow, shortPlace } from "./item-types";
import { PLAN_CAPS } from "./plan-caps";

type Any = Record<string, any>;
const E = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const CSS = `<style>.sd{max-width:720px;margin:24px auto 0;padding:0 20px}.sd h2{font-size:20px;line-height:1.3;font-weight:600;margin:0}.sd .opt{display:flex;gap:12px;align-items:flex-start;margin-top:12px;cursor:pointer}
.sd .opt input{margin-top:5px;accent-color:#E8201B}.sd .ol{list-style:none;margin:12px 0 0;padding:0}.sd .ol li{display:flex;gap:12px;justify-content:space-between;align-items:baseline;padding:10px 0;border-top:1px solid #ECE9E4}
.sd .ol li:first-child{border-top:0}.sd .st{white-space:nowrap}.sd form .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.sd textarea{width:100%;min-height:72px;font:inherit;padding:10px;border:1px solid #CFCAC2;border-radius:0}
.sd .ask{padding:16px 0;border-top:1px solid #ECE9E4}.sd .ask:first-of-type{border-top:0}.sd .kk{font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#E8201B;font-weight:600}.sd .msg{min-height:20px}
.sd button.lnk{background:none;border:0;padding:0;font:inherit;cursor:pointer}</style>`;

export function sendPanel(subjectId: string | null, mode: Autonomy, rows: Any[], plan: string | null, live: boolean): string {
  if (!subjectId) return "";
  const caps = plan === "pro" ? PLAN_CAPS.pro : PLAN_CAPS.starter;
  const opt = (m: Autonomy) => `<label class="opt"><input type="radio" name="autonomy" value="${m}"${mode === m ? " checked" : ""}><span><span class="s w">${E(AUTONOMY_COPY[m].label)}</span>` +
    `<span class="s bd" style="display:block;margin-top:2px">${E(AUTONOMY_COPY[m].line)}${m === "send_on_my_behalf" ? ` Up to ${caps.emails_per_day} a day.` : ""}</span></span></label>`;
  const sum = outSummary(rows);
  const items = rows.filter((o) => receiptOf(o)).slice(0, 12).map((o) => {
    const r = receiptOf(o)!; const place = shortPlace(String(o.place?.name ?? "")) || "An email";
    const what = o.origin === "follow_up" ? "Follow-up" : ITEM[itemOfRow(o)].label;
    const canReply = (r.status === "sent" || r.status === "delivered") && !r.replied_at;
    return `<li><span class="s"><span class="w">${E(what)} \u00b7 ${E(place)}</span><span class="m"> ${E(statusLine(r) ?? "")}</span></span>` +
      (canReply ? `<button type="button" class="lnk s" data-replied="${E(o.id)}">They replied</button>` : "") + `</li>`;
  }).join("");
  return `${CSS}<section class="sd" aria-labelledby="h-send"><h2 id="h-send">How your team sends emails</h2>` +
    `<form id="autonomy" data-subject="${E(subjectId)}">${opt("ask_first")}${opt("send_on_my_behalf")}<p class="s m msg" id="autonomy-m" aria-live="polite"></p></form>` +
    `<p class="s m">${live ? "Every email goes from PRmonster with your name on it, and replies come straight to your inbox." : "Sending is not switched on yet. Your team gets each email ready and shows it here first."}</p>` +
    `<h2 style="margin-top:24px" id="out-the-door">Out the door</h2><p class="s bd sub">${E(sum.line)}</p>${items ? `<ul class="ol">${items}</ul>` : ""}</section>` +
    `<script>(function(){var f=document.getElementById("autonomy");if(!f)return;var m=document.getElementById("autonomy-m");` +
    `f.addEventListener("change",function(e){var v=e.target&&e.target.value;if(!v)return;m.textContent="Saving";fetch("/api/app/subjects/"+encodeURIComponent(f.dataset.subject)+"/autonomy",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({mode:v})})` +
    `.then(function(r){m.textContent=r.ok?"Saved.":"Could not save. Try again.";}).catch(function(){m.textContent="Could not save. Try again.";});});` +
    `[].forEach.call(document.querySelectorAll("[data-replied]"),function(b){b.addEventListener("click",function(){b.disabled=true;fetch("/api/app/outreach/"+encodeURIComponent(b.dataset.replied)+"/replied",{method:"POST",credentials:"same-origin"})` +
    `.then(function(r){b.textContent=r.ok?"Marked. No follow-up will go.":"Could not save";});});});})();</script>`;
}

export function asksMain(asks: (Ask & Any)[], pending: boolean): string {
  const list = asks.map((a) => {
    const k = ASK[a.kind as keyof typeof ASK] ?? ASK.question; const t = a.answer_type ?? k.answer;
    const field = t === "file" ? `<input type="file" name="file" required>` : t === "yes_no" ? `<label class="s"><input type="radio" name="answer" value="yes" required> Yes</label> <label class="s"><input type="radio" name="answer" value="no"> No</label>`
      : t === "done" ? "" : `<textarea name="answer" required aria-label="Your answer"></textarea>`;
    const due = a.due_at ? ` By ${new Date(a.due_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.` : "";
    return `<div class="ask"><p class="kk">${E(k.kicker)}</p><p class="s w" style="margin-top:4px">${E(a.title)}</p>${a.why || due ? `<p class="s bd">${E(a.why ?? "")}${E(due)}</p>` : ""}` +
      (a.action_url ? `<p class="s"><a class="lnk" href="${E(a.action_url)}" target="_blank" rel="noopener">Open the page</a></p>` : "") +
      `<form data-ask="${E(a.id)}" enctype="multipart/form-data">${field}<div class="row"><button class="btn" type="submit">${E(k.cta)}</button></div><p class="s m msg" aria-live="polite"></p></form></div>`;
  }).join("");
  const body = pending ? `<p class="s bd sub">Nothing needs you right now.</p>` : list ? list : `<p class="s bd sub">Nothing needs you right now. Your team writes here when only you can help.</p>`;
  return `${CSS}<section class="sd" aria-labelledby="h-ny"><h1 class="d" id="h-ny">Only you can do these<span class="k">.</span></h1>` +
    `<p class="s bd sub">Files stay private to you and your team. They are never shared.</p>${body}</section>` +
    `<script>(function(){[].forEach.call(document.querySelectorAll("form[data-ask]"),function(f){f.addEventListener("submit",function(e){e.preventDefault();var m=f.querySelector(".msg"),b=f.querySelector("button");b.disabled=true;m.textContent="Sending";` +
    `fetch("/api/app/asks/"+encodeURIComponent(f.dataset.ask)+"/answer",{method:"POST",credentials:"same-origin",body:new FormData(f)}).then(function(r){return r.json().then(function(j){return [r.ok,j];});})` +
    `.then(function(x){if(x[0]){m.textContent="Thank you. Your team picks it back up now.";f.querySelector(".row").remove();}else{b.disabled=false;m.textContent=(x[1]&&x[1].detail)||"Could not send. Try again.";}}).catch(function(){b.disabled=false;m.textContent="Could not send. Try again.";});});});})();</script>`;
}
