# Onboarding concepts A/B/C (LAB ONLY, 2026-11-27). Builds /onboard-a, /onboard-b, /onboard-c from data.json
# (real Aloya brief, scan b3e674b2) and patches them into ../alive/lab/worker.js (prmonster-lab) between ONB markers.
import base64, json, pathlib
ROOT = pathlib.Path(__file__).parent
D = json.loads((ROOT / "data.json").read_text())
MASCOT = "data:image/webp;base64," + base64.b64encode((ROOT / "mascot.webp").read_bytes()).decode()

HEAD = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow">
<title>__T__ · PRmonster</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>
:root{--ink:#111;--body:#3a3a3a;--muted:#6b6b6b;--line:#ececec;--cream:#F5F3EF;--red:#E8201B;--red-ink:#c91913;--b:18px;--s:14px;--gut:48px;--e:cubic-bezier(.16,1,.3,1);--font:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media (max-width:760px){:root{--b:17px;--gut:20px}}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--ink);font:400 var(--b)/1.55 var(--font);-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
a{color:inherit}
.wrap{max-width:calc(1120px + var(--gut)*2);margin:0 auto;padding:0 var(--gut)}
.nav{height:76px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.nav img{height:26px;width:auto;display:block}
.nav .who{font-size:var(--s);color:var(--muted)}
.steps{list-style:none;margin:8px 0 0;padding:0;display:flex;justify-content:center;align-items:center;flex-wrap:wrap;row-gap:8px;font-size:var(--s);color:var(--muted)}
.steps li{display:flex;align-items:center;gap:8px}
.steps li+li::before{content:"";width:24px;height:1px;background:#dcd9d4;margin:0 14px}
.steps i{font-style:normal;font-variant-numeric:tabular-nums;width:12px;height:14px;line-height:14px;display:inline-grid;place-items:center;color:var(--muted)}
.steps .ok{color:var(--ink)}.steps .ok i{font-size:0}
.steps .ok i::before,.tick::before{content:"";width:10px;height:5px;border:solid var(--red);border-width:0 0 1.5px 1.5px;transform:translateY(-1px) rotate(-45deg)}
.steps .on{color:var(--ink);font-weight:600}
.steps .on span{text-decoration:underline;text-decoration-color:var(--red);text-decoration-thickness:1.5px;text-underline-offset:7px}
.steps .on i{color:var(--red)}
@media (max-width:760px){.steps{column-gap:14px}.steps li+li::before{display:none}.steps li:not(.on) span{display:none}}
main{padding:24px 0 96px}
.hd1{margin:48px auto 0;max-width:640px}
.lt{font-size:clamp(30px,3.4vw,44px);line-height:1.1;letter-spacing:-.03em;font-weight:300;margin:0;text-wrap:balance}
.lt b{font-weight:600}.k{color:var(--red)}
.sub{margin:14px 0 0;color:var(--body);max-width:560px}
.doc{margin:32px auto 0;max-width:640px;border:1px solid var(--line);border-radius:16px;background:#fff;overflow:hidden}
.row{padding:18px 24px;border-bottom:1px solid var(--line);font-size:var(--s);line-height:1.5}
.row:last-child{border-bottom:0}
.row h3{margin:0;font-size:var(--b);font-weight:600;line-height:1.4}
.row p{margin:4px 0 0;color:var(--body)}
.mut{color:var(--muted)}
label.f{display:block;font-size:var(--s);color:var(--muted);margin:0 0 6px}
input[type=text],input[type=email],textarea{width:100%;font:inherit;font-size:var(--b);color:var(--ink);border:1px solid #dcd9d4;border-radius:12px;padding:12px 14px;background:#fff}
textarea{resize:none;min-height:56px;line-height:1.5;overflow:hidden}
input:focus,textarea:focus{outline:2px solid var(--red);outline-offset:1px;border-color:transparent}
.ck{display:grid;grid-template-columns:22px 1fr;gap:14px;align-items:start;cursor:pointer}
.ck input{appearance:none;margin:3px 0 0;width:22px;height:22px;border:1.5px solid #bdb8b1;border-radius:6px;display:grid;place-items:center;cursor:pointer;background:#fff}
.ck input:checked{border-color:var(--red)}
.ck input:checked::before{content:"";width:10px;height:5px;border:solid var(--red);border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg)}
.ck input[type=radio]{border-radius:50%}
.ck input[type=radio]:checked::before{width:10px;height:10px;border:0;border-radius:50%;background:var(--red);transform:none}
.rule{margin:24px auto 0;max-width:640px;display:grid;grid-template-columns:22px 1fr;gap:14px;font-size:var(--s);color:var(--body)}
.rule b{color:var(--ink);font-weight:600}
.quote{font-size:var(--b);color:var(--ink);line-height:1.45}
.quote span{background:linear-gradient(var(--red),var(--red)) no-repeat 0 100%/100% 1.5px}
.src{display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:var(--s);color:var(--muted);text-decoration:none}
.src:hover{color:var(--ink);text-decoration:underline}
.row p .src{margin-top:0;vertical-align:-4px}
[data-edit]{margin-left:12px}.nw{white-space:nowrap}
.fav{flex:none;width:18px;height:18px;border-radius:50%;background:var(--cream);display:inline-grid;place-items:center;overflow:hidden}
.fav img{width:14px;height:14px;display:block}
.mv{display:grid;grid-template-columns:28px 1fr;gap:14px}
.mv .n{font-variant-numeric:tabular-nums;color:var(--red);font-weight:600;font-size:var(--b);line-height:1.4}
.cta{margin:32px auto 0;max-width:640px;display:flex;align-items:center;gap:24px;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 28px;border-radius:999px;background:var(--red);color:#fff;font:600 var(--b) var(--font);text-decoration:none;border:0;cursor:pointer;transition:background-color .2s ease}
.btn:hover{background:var(--red-ink)}
.btn[aria-disabled=true]{background:#e7e4df;color:#595959;cursor:not-allowed}
.lnk{background:none;border:0;padding:8px 0;font:inherit;font-size:var(--s);color:var(--muted);text-decoration:underline;text-underline-offset:4px;cursor:pointer}
.lnk:hover{color:var(--ink)}
:focus-visible{outline:2px solid var(--red);outline-offset:3px;border-radius:6px}
.tick{width:12px;height:14px;display:inline-grid;place-items:center;flex:none}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:700px){.row{padding:16px 18px}.hd1{margin-top:28px}.doc{margin-top:24px}.cta .btn{width:100%}.nav .who{display:none}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
__CSS__
</style></head><body>
<div class="wrap"><header class="nav"><a href="/v3" aria-label="PRmonster home"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a><span class="who">__EMAIL__</span></header>
"""
COMMON_JS = r"""
var D=__D__,M="__M__";
var RM=matchMedia("(prefers-reduced-motion: reduce)").matches;
function $(s,r){return (r||document).querySelector(s)}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function fav(d){return '<span class="fav" aria-hidden="true"><img alt="" src="https://www.google.com/s2/favicons?sz=64&domain='+encodeURIComponent(d)+'"></span>'}
function src(u,d){return '<a class="src" href="'+esc(u)+'" target="_blank" rel="noopener">'+fav(d)+esc(d)+'</a>'}
// What a finished onboarding posts (see 30-onboarding-plan.md). Lab: logged only, nothing is sent.
var S={who:JSON.parse(JSON.stringify(D.who)),mandate:D.mandate.map(function(m){return m.id}),consent:false,voice:D.voice.map(function(v){return{q:v.q,src:v.src,ok:true}}),email:D.email,cadence:"each"};
function submit(){console.log("[lab] POST /api/onboarding",JSON.stringify(S))}
function whoForm(){return '<div class="row"><label class="f" for="w-name">Name</label><input id="w-name" type="text" value="'+esc(S.who.name)+'"></div>'+
 '<div class="row"><label class="f" for="w-site">Website</label><input id="w-site" type="text" value="'+esc(S.who.site)+'"></div>'+
 '<div class="row"><label class="f" for="w-line">What you do, in one line</label><textarea id="w-line" rows="3">'+esc(S.who.line)+'</textarea><p class="mut">From '+src(D.who.src,"aloya.cy")+'. Led by <span class="nw">'+esc(D.who.lead)+'</span>, '+esc(D.who.city)+'.</p></div>'}
function readWho(){S.who.name=$("#w-name").value.trim();S.who.site=$("#w-site").value.trim();S.who.line=$("#w-line").value.trim()}
function mandateForm(){return D.mandate.map(function(m){return '<div class="row"><label class="ck"><input type="checkbox" name="md" value="'+m.id+'"'+(S.mandate.indexOf(m.id)>=0?" checked":"")+'><span><h3>'+esc(m.t)+'</h3><p>'+esc(m.d)+'</p></span></label></div>'}).join("")}
function readMandate(){S.mandate=[].map.call(document.querySelectorAll('input[name=md]:checked'),function(x){return x.value})}
function consentBox(){return '<label class="ck rule"><input type="checkbox" id="consent"'+(S.consent?" checked":"")+'><span><b>Nothing goes out in your name until you approve it.</b> We use only your own words and never promise coverage; editors decide what they publish. I let PRmonster act for '+esc(S.who.name||"me")+' on these terms.</span></label>'}
function voiceRow(v,i){return '<div class="row" data-v="'+i+'"><div class="quote" id="vq'+i+'"><span>\u201c'+esc(v.q)+'\u201d</span></div>'+src(v.src,D.voice[i].dom)+' <button class="lnk" type="button" data-edit="'+i+'" aria-controls="vq'+i+'">Edit</button></div>'}
function voiceForm(){return S.voice.map(voiceRow).join("")}
function bindVoice(root){root.addEventListener("click",function(e){var b=e.target.closest("[data-edit]");if(!b)return;var i=+b.dataset.edit,q=$("#vq"+i);
 if(b.textContent==="Edit"){q.innerHTML='<label class="sr" for="vt'+i+'">Line '+(i+1)+'</label><textarea id="vt'+i+'" rows="2">'+esc(S.voice[i].q)+'</textarea>';b.textContent="Save";$("#vt"+i).focus()}
 else{var t=$("#vt"+i).value.trim();if(t){S.voice[i].q=t;S.voice[i].edited=t!==D.voice[i].q}q.innerHTML='<span>\u201c'+esc(S.voice[i].q)+'\u201d</span>';b.textContent="Edit";b.focus()}})}
function contactForm(){return '<div class="row"><label class="f" for="c-em">Send approvals to</label><input id="c-em" type="email" autocomplete="email" value="'+esc(S.email)+'"></div>'+
 '<div class="row" role="radiogroup" aria-label="How often"><label class="ck"><input type="radio" name="cad" value="each"'+(S.cadence==="each"?" checked":"")+'><span><h3>Each item, as it is ready</h3><p>One email per submission or pitch. Fastest.</p></span></label></div>'+
 '<div class="row"><label class="ck"><input type="radio" name="cad" value="daily"'+(S.cadence==="daily"?" checked":"")+'><span><h3>One digest a day</h3><p>Everything waiting for you, in one email each morning.</p></span></label></div>'}
function readContact(){S.email=$("#c-em").value.trim();var r=$('input[name=cad]:checked');S.cadence=r?r.value:"each"}
function emailOk(){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(S.email)}
function movesList(){return D.moves.map(function(m,i){return '<div class="row mv"><span class="n">'+(i+1)+'</span><div><h3>'+esc(m.name)+'</h3><p>'+esc(m.do)+'</p>'+src(m.url,m.dom)+'</div></div>'}).join("")}
function fitTA(t){t.style.height="auto";t.style.height=(t.scrollHeight+2)+"px"}
document.addEventListener("input",function(e){if(e.target.tagName==="TEXTAREA")fitTA(e.target)});
new MutationObserver(function(){[].forEach.call(document.querySelectorAll("textarea:not([data-fit])"),function(t){t.dataset.fit=1;fitTA(t)})}).observe(document.body,{childList:true,subtree:true});
addEventListener("resize",function(){[].forEach.call(document.querySelectorAll("textarea"),fitTA)});
function command(el){el.innerHTML='<section class="hd1"><h1 class="lt" tabindex="-1" id="cc">Command Center<span class="k">.</span></h1><p class="sub">Placeholder. Your first three items will wait here for approval, with every submission and reply after them.</p></section>';$("#cc").focus();submit()}
"""

def page(title, css, body, js):
    h = HEAD.replace("__T__", title).replace("__CSS__", css).replace("__EMAIL__", D["email"])
    return h + body + "</div><script>(function(){\"use strict\";" + COMMON_JS.replace("__D__", json.dumps(D)).replace("__M__", MASCOT) + js + "})();</script></body></html>"

# A: one question per screen, step bar, one primary button, Back as a text link.
A_JS = r"""
var STEPS=["Who","Permission","Voice","Approvals","First moves"],n=0,el=$("#scr");
var SC=[
 {h:'Who do we <b>represent</b><span class="k">?</span>',s:"We took this from your brief. Change anything that is off.",body:whoForm,go:"This is us",read:readWho,ok:function(){return S.who.name&&S.who.site}},
 {h:'What may we <b>do for you</b><span class="k">?</span>',s:"Untick anything you want to keep for yourself.",body:function(){return mandateForm()},after:consentBox,go:"I agree",read:function(){readMandate();S.consent=$("#consent").checked},ok:function(){return S.consent&&S.mandate.length}},
 {h:'Is this <b>how you sound</b><span class="k">?</span>',s:"We drafted these from your own pages. We only ever use your words, and your edits win.",body:voiceForm,go:"Yes, use these",bind:bindVoice},
 {h:'Where do <b>approvals</b> go<span class="k">?</span>',s:"Every draft comes to you first. Approve by email in one tap.",body:contactForm,go:"Save",read:readContact,ok:emailOk},
 {h:'Here is <b>where we start</b><span class="k">.</span>',s:"Three moves from your brief. Each one comes to you for approval before it goes out.",body:movesList,go:"Go to your Command Center",last:true}
];
function steps(){$("#st").innerHTML=STEPS.map(function(s,i){return '<li class="'+(i<n?"ok":i===n?"on":"")+'"'+(i===n?' aria-current="step"':"")+"><i>"+(i+1)+"</i><span>"+s+"</span></li>"}).join("")}
function show(focus){var c=SC[n];steps();
 el.innerHTML='<section class="hd1"><h1 class="lt" tabindex="-1" id="h">'+c.h+'</h1><p class="sub">'+c.s+'</p></section><form id="fm" novalidate><div class="doc">'+c.body()+'</div>'+(c.after?c.after():"")+
 '<div class="cta"><button class="btn" id="go" type="submit">'+c.go+'</button>'+(n?'<button class="lnk" type="button" id="bk">Back</button>':"")+'<span class="mut" id="er" role="alert"></span></div></form>';
 if(c.bind)c.bind(el);if(focus)$("#h").focus();if(!RM)el.animate&&el.animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"none"}],{duration:320,easing:"cubic-bezier(.16,1,.3,1)"});
 $("#fm").onsubmit=function(e){e.preventDefault();if(c.read)c.read();if(c.ok&&!c.ok()){$("#er").textContent=n===1?"Tick the agreement to continue.":n===3?"Add an email we can reach.":"Fill in the name and website.";return}
  if(c.last){$("#st").innerHTML="";return command(el)}n++;show(true);scrollTo(0,0)};
 var bk=$("#bk");if(bk)bk.onclick=function(){n--;show(true)}}
show(false);
"""
A = page("Set up your firm", "@media (max-width:700px){.cta{position:sticky;bottom:0;background:#fff;padding:12px 0 calc(12px + env(safe-area-inset-bottom));margin-top:20px;gap:4px 24px}}", '<main><ol class="steps" id="st" aria-label="Setup progress"></ol><div id="scr" aria-live="polite"></div></main>', A_JS)

# B: one scrolling checklist. Each section is confirmed with its tick; one primary button at the end.
B_CSS = """
.sec{max-width:640px;margin:56px auto 0;scroll-margin-top:24px}
.sec>header{display:grid;grid-template-columns:26px 1fr auto;gap:12px;align-items:baseline}
.sec h2{margin:0;font-size:22px;font-weight:600;letter-spacing:-.01em;line-height:1.3}
.sec .num{font-variant-numeric:tabular-nums;color:var(--muted);font-size:var(--s)}
.sec.done .num{font-size:0}.sec.done .num::before{content:"";display:inline-block;width:10px;height:5px;border:solid var(--red);border-width:0 0 1.5px 1.5px;transform:translateY(-3px) rotate(-45deg)}
.sec .hint{margin:4px 0 0 38px;font-size:var(--s);color:var(--muted)}
.sec .doc{margin-top:16px}
.sec .rule{margin-top:16px}
.cfm{font-size:var(--s);background:none;border:0;padding:6px 0;cursor:pointer;color:var(--ink);text-decoration:underline;text-decoration-color:var(--red);text-underline-offset:5px;font-family:inherit}
.sec.done .cfm{color:var(--muted);text-decoration-color:#dcd9d4}
.bar{position:sticky;bottom:0;background:#fff;border-top:1px solid var(--line);margin-top:72px;padding:16px 0 calc(16px + env(safe-area-inset-bottom))}
.bar .in{max-width:640px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px}
@media (max-width:700px){.sec{margin-top:44px}.sec .hint{margin-left:0}.bar .in{flex-direction:column;align-items:stretch;gap:8px}.bar .mut{text-align:center}}
"""
B_JS = r"""
var SECS=[
 {id:"who",t:"Who we represent",hint:"From your brief. Edit anything that is off.",body:whoForm,read:readWho,ok:function(){return S.who.name&&S.who.site}},
 {id:"md",t:"What we may do for you",hint:"Untick anything you want to keep for yourself.",body:mandateForm,after:consentBox,read:function(){readMandate();S.consent=$("#consent").checked},ok:function(){return S.consent&&S.mandate.length}},
 {id:"vo",t:"How you sound",hint:"Drafted from your own pages. We only use your words.",body:voiceForm,bind:bindVoice},
 {id:"ct",t:"Where approvals go",hint:"Every draft comes to you first.",body:contactForm,read:readContact,ok:emailOk},
 {id:"mv",t:"Where we start",hint:"Three moves from your brief, each sent to you first.",body:movesList}
],done={};
var el=$("#scr");
el.innerHTML='<section class="hd1"><h1 class="lt" id="h">Set up your firm for <b>'+esc(S.who.name)+'</b><span class="k">.</span></h1><p class="sub">Confirm each part. It takes about two minutes, and you can change all of it later.</p></section>'+
 SECS.map(function(s,i){return '<section class="sec" id="s-'+s.id+'" aria-labelledby="t-'+s.id+'"><header><span class="num" aria-hidden="true">'+(i+1)+'</span><h2 id="t-'+s.id+'">'+s.t+'</h2><button class="cfm" type="button" data-c="'+i+'" aria-pressed="false">Confirm</button></header><p class="hint">'+s.hint+'</p><div class="doc">'+s.body()+'</div>'+(s.after?s.after():"")+'</section>'}).join("")+
 '<div class="bar"><div class="in"><span class="mut" id="cnt" aria-live="polite"></span><button class="btn" id="go" type="button" aria-disabled="true">Start my firm</button></div></div>';
bindVoice(el);
function count(){var k=Object.keys(done).length;$("#cnt").textContent=k===5?"All set.":(5-k)+" of 5 left to confirm";$("#go").setAttribute("aria-disabled",k===5?"false":"true")}
el.addEventListener("click",function(e){var b=e.target.closest("[data-c]");if(!b)return;var i=+b.dataset.c,s=SECS[i],sec=$("#s-"+s.id);
 if(done[i]){delete done[i];sec.classList.remove("done");b.textContent="Confirm";b.setAttribute("aria-pressed","false");return count()}
 if(s.read)s.read();if(s.ok&&!s.ok()){b.textContent=i===1?"Tick the agreement first":"Fill this in first";setTimeout(function(){if(!done[i])b.textContent="Confirm"},2200);return}
 done[i]=1;sec.classList.add("done");b.textContent="Confirmed";b.setAttribute("aria-pressed","true");count();
 var nx=$("#s-"+(SECS[i+1]||{}).id);if(nx&&!done[i+1])nx.scrollIntoView({behavior:RM?"auto":"smooth",block:"start"})});
el.addEventListener("input",function(e){var sec=e.target.closest(".sec");if(!sec||!sec.classList.contains("done"))return;var i=[].indexOf.call(document.querySelectorAll(".sec"),sec);delete done[i];sec.classList.remove("done");var b=$("[data-c='"+i+"']");b.textContent="Confirm";b.setAttribute("aria-pressed","false");count()});
$("#go").onclick=function(){if(this.getAttribute("aria-disabled")==="true"){var f=SECS.findIndex(function(_,i){return !done[i]});$("#s-"+SECS[f].id).scrollIntoView({behavior:RM?"auto":"smooth",block:"start"});return}command(el);scrollTo(0,0)};
count();
"""
B = page("Set up your firm", B_CSS, '<main><div id="scr"></div></main>', B_JS)

# C: conversational. The monster speaks one message at a time; one primary reply button per turn, Change as a text link.
C_CSS = """
.chat{max-width:640px;margin:32px auto 0;display:flex;flex-direction:column;gap:20px}
.msg{display:grid;grid-template-columns:40px 1fr;gap:14px;align-items:start}
.av{width:40px;height:40px;border-radius:50%;background:var(--cream);display:grid;place-items:center;overflow:hidden}
.av img{width:40px;height:40px;display:block}
.msg .doc{margin:12px 0 0;max-width:none}
.msg .rule{margin:12px 0 0;max-width:none}
.say{margin:6px 0 0;color:var(--ink)}
.say+.say{margin-top:8px}
.me{align-self:flex-end;max-width:80%;background:var(--cream);border-radius:18px;padding:10px 16px;font-size:var(--b)}
.turn{margin-left:54px;display:flex;align-items:center;gap:24px;flex-wrap:wrap}
.turn .mut{font-size:var(--s)}
.old .doc,.old .rule{display:none}
.dots{display:inline-flex;gap:5px;padding:12px 0}.dots i{width:6px;height:6px;border-radius:50%;background:#c9c5bf;animation:dt 1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
@keyframes dt{0%,80%,100%{opacity:.35}40%{opacity:1}}
.in{animation:up .35s var(--e)}@keyframes up{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (max-width:700px){.msg{grid-template-columns:32px 1fr;gap:12px}.av,.av img{width:32px;height:32px}.turn{margin-left:0}.turn .btn{width:100%}.me{max-width:88%}}
"""
C_JS = r"""
var chat=$("#chat"),k=0;
var T=[
 {say:["Thanks for joining. I run your PR firm.","First, check that we have you right. This is from your brief."],body:whoForm,go:"That is us",me:function(){return S.who.name+", "+S.who.site},read:readWho,ok:function(){return S.who.name&&S.who.site}},
 {say:["Here is what I would do for you. Untick anything you want to keep."],body:mandateForm,after:consentBox,go:"Agreed",me:function(){return (S.mandate.length===3?"Go ahead.":"Go ahead, with the changes I made.")+" I approve everything first."},read:function(){readMandate();S.consent=$("#consent").checked},ok:function(){return S.consent&&S.mandate.length},err:"Tick the agreement so I can start."},
 {say:["I wrote these from your own pages. I only use your words, so edit anything that is not quite you."],body:voiceForm,bind:1,go:"Sounds like us",me:function(){return S.voice.some(function(v){return v.edited})?"Use these, with my edits.":"Use these."}},
 {say:["Where should drafts go for approval, and how often?"],body:contactForm,go:"Save",me:function(){return S.email+", "+(S.cadence==="daily"?"one digest a day":"each item")},read:readContact,ok:emailOk,err:"I need an email to send drafts to."},
 {say:["Done. Here is where I start this week.","Each one comes to you before it goes out."],body:movesList,go:"Go to your Command Center",last:1}
];
function av(){return '<span class="av" aria-hidden="true"><img alt="" src="'+M+'"></span>'}
function add(h,cls){var d=document.createElement("div");d.className=(cls||"")+(RM?"":" in");d.innerHTML=h;chat.appendChild(d);return d}
function turn(){var t=T[k],typing=add('<div class="msg">'+av()+'<div class="dots" aria-label="Writing"><i></i><i></i><i></i></div></div>');
 setTimeout(function(){typing.remove();
  var m=add('<div class="msg">'+av()+'<div><p class="say">'+t.say.join('</p><p class="say">')+'</p><form id="f'+k+'" novalidate><div class="doc">'+t.body()+'</div>'+(t.after?t.after():"")+'</form></div></div>');
  if(t.bind)bindVoice(m);
  var r=add('<button class="btn" type="submit" form="f'+k+'">'+t.go+'</button><span class="mut" role="alert"></span>',"turn");
  $("#f"+k).onsubmit=function(e){e.preventDefault();if(t.read)t.read();if(t.ok&&!t.ok()){$(".mut",r).textContent=t.err||"Fill in the name and website.";return}
   if(t.last){chat.innerHTML="";return command(chat)}
   r.remove();m.classList.add("old");add(esc(t.me()),"me");k++;turn()};
  var y=m.getBoundingClientRect().top+scrollY-24;if(k)scrollTo({top:y,behavior:RM?"auto":"smooth"})},RM||!k?0:650)}
turn();
"""
C = page("Set up your firm", C_CSS, '<main><section class="hd1"><h1 class="lt">Let\u2019s set up <b>your firm</b><span class="k">.</span></h1></section><div class="chat" id="chat" aria-live="polite"></div></main>', C_JS)

PAGES = {"onboard-a": A, "onboard-b": B, "onboard-c": C}
for k, v in PAGES.items():
    assert "\u2014" not in v and "\u2013" not in v, k
    (ROOT / (k + ".html")).write_text(v)
W = ROOT / "../alive/lab/worker.js"; w = W.read_text()
START, END = "/*ONB-START*/", "/*ONB-END*/"
if START in w: w = w[:w.index(START)] + w[w.index(END) + len(END) + 1:]
inject = START + "Object.assign(PAGES," + json.dumps(PAGES) + ");" + END + "\n"
i = w.index("export default{"); w = w[:i] + inject + w[i:]
W.write_text(w)
print({k: len(v) for k, v in PAGES.items()})
