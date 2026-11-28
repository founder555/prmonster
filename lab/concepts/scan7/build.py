#!/usr/bin/env python3
"""Scan screen, 7-second 'Looking for' moment. Three concepts on the Lovable-style /v3 base (Sam 2026-11-25 01:42).
A Desk (five agent characters), B Pages (real pages read and marked), C Routes (sources -> you -> places).
Real Aloya data. Output: a.html b.html c.html, then pushed into the lab Worker."""
import os, base64, json
D = os.path.dirname(os.path.abspath(__file__))
U = os.path.join(D, '..')

def b64(p, mime):
    return f'data:{mime};base64,' + base64.b64encode(open(p, 'rb').read()).decode()

LOGO = b64(os.path.join(D, 'logo.webp'), 'image/webp')
FAVD = os.path.join(U, 'concepts-ink', 'fav')
FAV = {f[:-4]: b64(os.path.join(FAVD, f), 'image/png') for f in os.listdir(FAVD)}

PAGES = [
  {'d': 'aloya.cy', 'p': 'aloya.cy/vision', 'q': 'What it doesn\u2019t have is one trustworthy way to use all of it.'},
  {'d': 'aloya.cy', 'p': 'aloya.cy/about', 'q': 'AI mobility software for Cyprus, starting with the calmest way to ride the bus.'},
  {'d': 'aloya.cy', 'p': 'aloya.cy/cyprus-bus-app', 'q': 'Built for the rider standing at a limestone bench at 17:42.'},
  {'d': 'lumo.to', 'p': 'lumo.to', 'q': 'Lists Aloya among the transport apps locals use.'},
  {'d': 'tourism.com.de', 'p': 'tourism.com.de', 'q': 'Cites aloya.cy for the \u20ac1.50 Route 425 airport fare.'},
]
PLACES = [
  {'d': 'hackernoon.com', 'n': 'HackerNoon', 'fit': 1},
  {'d': 'sifted.eu', 'n': 'Sifted', 'fit': 0},
  {'d': 'mobility-as-a-service-conference.com', 'n': 'MaaS Europe 2027', 'fit': 1},
  {'d': 'navigatemobility.com', 'n': 'Navigate Mobility', 'fit': 0},
  {'d': '', 'n': 'Smart Mobility and GIS', 'fit': 0},
]

BASE = '''
:root{--ink:#111;--body:#3a3a3a;--muted:#6b6b6b;--line:#ececec;--cream:#F5F3EF;--paper:#fff;--red:#E8201B;--e:cubic-bezier(.2,.7,.1,1)}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{background:#fff;color:var(--ink);font:400 17px/1.55 'Plus Jakarta Sans',system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow:hidden}
.nav{height:72px;display:flex;align-items:center;justify-content:space-between;padding:0 64px}
.nav img{height:22px;width:auto;display:block}
.nav a{font-size:13px;color:var(--ink);text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(17,17,17,.25)}
main{padding:0 64px;max-width:1440px;margin:0 auto;transition:opacity .5s var(--e),transform .5s var(--e)}
body.out main{opacity:0;transform:translateY(-8px)}
.intro{display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:40px}
.radar{position:relative;width:88px;height:88px;margin-bottom:24px}
.radar::before,.radar::after{content:"";position:absolute;inset:0;border-radius:50%;border:1px solid #f0d5d3}
.radar::after{inset:18px;border-color:#f5c9c6}
.radar span{position:absolute;inset:36px;border-radius:50%;background:var(--red);animation:rdot 1.6s var(--e) infinite}
.radar em{position:absolute;inset:36px;border-radius:50%;border:1.5px solid var(--red);animation:rping 1.6s var(--e) infinite}
@keyframes rping{from{transform:scale(1);opacity:.7}to{transform:scale(4.4);opacity:0}}
@keyframes rdot{0%,100%{transform:scale(1)}50%{transform:scale(.82)}}
h1{font-size:clamp(34px,3.6vw,52px);line-height:1.08;letter-spacing:-.03em;font-weight:300}
h1 b{font-weight:600} .k{color:var(--red)}
.sub{margin-top:16px;height:28px;color:var(--muted);position:relative;width:100%;max-width:720px}
.scene{margin:48px auto 0;max-width:1100px;position:relative}
.meta{font-size:13px;line-height:1.45}
.fav{width:14px;height:14px;border-radius:3px;flex:none}
.tag{position:fixed;left:64px;bottom:24px;font-size:13px;color:var(--muted)}
.tag button{font:inherit;color:var(--ink);background:none;border:0;cursor:pointer;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(17,17,17,.25);margin-left:12px}
@media (max-width:700px){.nav{padding:0 20px;height:60px}.nav img{height:18px}main{padding:0 20px}.intro{padding-top:20px}.radar{width:72px;height:72px;margin-bottom:18px}.radar span,.radar em{inset:29px}.radar::after{inset:15px}h1{font-size:32px}.sub{height:48px}.scene{margin-top:32px}.tag{left:20px;bottom:16px}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
'''

ENGINE = '''
const PAGES=__PAGES__,PLACES=__PLACES__,FAV=__FAV__;
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches, MOB=()=>innerWidth<700;
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const fav=d=>d&&FAV[d]?`<img class="fav" src="${FAV[d]}" alt="">`:`<span class="fav" style="background:#ececec"></span>`;
let timers=[];const at=(ms,f)=>timers.push(setTimeout(f,ms));
function words(node,text,cls){node.innerHTML=text.split(' ').map((w,i)=>`<span class="w" style="animation-delay:${i*45}ms">${w}</span>`).join(' ');}
function loop(){timers.forEach(clearTimeout);timers=[];document.body.classList.remove('out');reset();if(RM){finalState();return}
  run();at(7000,()=>{done();});at(8200,()=>document.body.classList.add('out'));at(9000,loop);}
function steps(state){$$('.st li').forEach((li,i)=>{li.className=i<state?'ok':i===state?'on':''})}
document.addEventListener('DOMContentLoaded',()=>{$('#replay').onclick=loop;loop();});
'''

def page(title, css, steps_html, scene_html, js):
    eng = ENGINE.replace('__PAGES__', json.dumps(PAGES)).replace('__PLACES__', json.dumps(PLACES)).replace('__FAV__', json.dumps(FAV))
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>{title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{BASE}{css}</style></head><body>
<header class="nav"><img src="{LOGO}" alt="PRmonster"><a href="#">New scan</a></header>
<main>{steps_html}
<section class="intro"><div class="radar"><span></span><em></em></div><h1>Looking for <b>aloya.cy</b><span class="k">.</span></h1><div class="sub" id="sub" aria-live="polite"></div></section>
<section class="scene" id="scene">{scene_html}</section></main>
<p class="tag">{title} <button id="replay">Replay</button></p>
<script>{eng}{js}</script></body></html>'''

STEPS = ['Scan', 'Sign in', 'Confirm', 'Brief']

# ---------------- A: The desk ----------------
A_STEPS = '<ol class="st">' + ''.join(f'<li><i></i><span>{s}</span>{"<u><b></b></u>" if n < 3 else ""}</li>' for n, s in enumerate(STEPS)) + '</ol>'
A_CSS = '''
.st{list-style:none;display:flex;justify-content:center;gap:0;padding-top:8px;font-size:13px;color:var(--muted)}
.st li{display:flex;align-items:center;gap:10px}
.st i{width:8px;height:8px;border-radius:50%;background:#d9d6d1;position:relative;transition:background .3s}
.st .on{color:var(--ink)} .st .on i{background:var(--red)}
.st .on i::after{content:"";position:absolute;inset:-5px;border-radius:50%;border:1px solid var(--red);opacity:.4}
.st .ok{color:var(--ink)} .st .ok i{background:var(--ink)}
.st u{display:block;width:72px;height:1px;background:#e4e1dc;margin:0 14px;position:relative;overflow:hidden}
.st u b{position:absolute;inset:0;background:var(--red);transform-origin:left;transform:scaleX(0)}
.st .on u b{animation:fill 7s linear forwards} .st .ok u b{transform:scaleX(1);background:var(--ink)}
@keyframes fill{to{transform:scaleX(1)}}
.sub .ln{position:absolute;inset:0;transition:transform .5s var(--e),opacity .5s var(--e)}
.sub .ln.gone{transform:translateY(-14px);opacity:0}
.sub .w{display:inline-block;animation:win .5s var(--e) both}
.sub .ln .q{color:var(--ink)}
@keyframes win{from{opacity:0;filter:blur(6px);transform:translateY(6px)}}
.sub .caret{display:inline-block;width:1px;height:17px;background:var(--red);vertical-align:-3px;margin-left:4px;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.desk{display:grid;grid-template-columns:repeat(5,1fr);gap:24px;position:relative;border-top:1px solid var(--line);padding-top:8px}
.ag{text-align:center}
.ag svg{width:100%;max-width:150px;height:auto;display:block;margin:0 auto;overflow:visible}
.ag .nm{font-size:13px;font-weight:600;margin-top:8px;display:flex;justify-content:center;align-items:center;gap:6px}
.ag .nm s{display:inline-block;width:9px;height:5px;border:solid var(--ink);border-width:0 0 1.5px 1.5px;transform:rotate(-45deg) scale(0);transition:transform .35s var(--e);margin-top:-3px}
.ag.dn .nm s{transform:rotate(-45deg) scale(1)}
.ag .ds{font-size:13px;color:var(--muted);height:20px;transition:color .3s}
.ag.aw .ds{color:var(--ink)}
.ag .hd{transition:transform .5s var(--e)} .ag .ey{transition:transform .35s var(--e)}
.ag.aw .hd{transform:translateY(3px)} .ag.aw .ey{transform:translateY(2.5px)}
.ag .eye{transform-box:fill-box;transform-origin:center;animation:bl 4.2s infinite}
.ag:nth-child(2) .eye{animation-delay:1.3s}.ag:nth-child(3) .eye{animation-delay:2.6s}.ag:nth-child(4) .eye{animation-delay:.6s}.ag:nth-child(5) .eye{animation-delay:3.4s}
@keyframes bl{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
.ag .bd{transform-box:fill-box;transform-origin:bottom center;animation:br 3.6s ease-in-out infinite}
@keyframes br{50%{transform:scaleY(1.025)}}
.ag .pr{opacity:.0;transition:opacity .3s}
.ag.aw .pr,.ag.dn .pr{opacity:1}
.ag .pl line{stroke-dasharray:22;stroke-dashoffset:22;transition:stroke-dashoffset .5s var(--e)}
.ag.aw .pl line,.ag.dn .pl line{stroke-dashoffset:0}
.ag.aw .pl line:nth-child(2){transition-delay:.25s}.ag.aw .pl line:nth-child(3){transition-delay:.5s}
.mag{animation:sweep 1.2s ease-in-out infinite alternate}
@keyframes sweep{from{transform:translate(-8px,-2px)}to{transform:translate(8px,4px)}}
.tick{stroke-dasharray:20;stroke-dashoffset:20}
.ag.aw .tick,.ag.dn .tick{animation:draw .45s var(--e) forwards}
.ag.aw .tick:nth-of-type(2){animation-delay:.5s}.ag.aw .tick:nth-of-type(3){animation-delay:1s}
@keyframes draw{to{stroke-dashoffset:0}}
.pen{animation:scrib .35s ease-in-out infinite alternate}
@keyframes scrib{from{transform:translate(-6px,0)}to{transform:translate(6px,1px)}}
.baton{position:absolute;left:0;top:0;width:18px;height:22px;border:1.5px solid var(--ink);background:#fff;border-radius:2px;opacity:0;pointer-events:none}
.baton::before,.baton::after{content:"";position:absolute;left:3px;right:3px;height:1.5px;background:var(--red);top:6px}
.baton::after{top:11px;right:6px;background:var(--ink)}
@media (max-width:700px){.st u{width:20px;margin:0 8px}.st li span{display:none}.st li.on span{display:inline}.desk{gap:6px}.ag .ds{display:none}.ag .nm s{display:none}.mob{display:block;text-align:center;margin-top:16px;font-size:13px;color:var(--ink);height:20px}}
@media (min-width:701px){.mob{display:none}}
'''

def agent_svg(kind):
    # shared figure: desk line, body, head, eyes; page on desk; role prop in red
    page_ = '<g class="pl" stroke="#111" stroke-width="1.2" stroke-linecap="round"><line x1="50" y1="82" x2="72" y2="82"/><line x1="50" y1="88" x2="68" y2="88"/><line x1="50" y1="94" x2="70" y2="94"/></g>'
    paper = '<rect x="44" y="76" width="34" height="24" rx="2" fill="#fff" stroke="#111" stroke-width="1.5"/>'
    props = {
      'read': '<g class="pr"><g class="mag"><circle cx="72" cy="84" r="7" fill="none" stroke="#E8201B" stroke-width="1.8"/><line x1="77" y1="89" x2="83" y2="95" stroke="#E8201B" stroke-width="2.2" stroke-linecap="round"/></g></g>',
      'check': '<g class="pr" fill="none" stroke="#E8201B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path class="tick" d="M80 80l3 3 6-7"/><path class="tick" d="M80 88l3 3 6-7"/><path class="tick" d="M80 96l3 3 6-7"/></g>',
      'match': '<g class="pr"><rect x="84" y="80" width="18" height="16" rx="2" fill="#fff" stroke="#111" stroke-width="1.5"/><path class="tick" d="M78 88 C 80 82, 82 82, 84 86" fill="none" stroke="#E8201B" stroke-width="1.6" stroke-dasharray="20"/><circle cx="93" cy="88" r="3" fill="#E8201B"/></g>',
      'edit': '<g class="pr"><line class="tick" x1="50" y1="91" x2="72" y2="91" stroke="#E8201B" stroke-width="1.6" stroke-linecap="round"/><g class="pen"><line x1="66" y1="70" x2="76" y2="86" stroke="#E8201B" stroke-width="2.4" stroke-linecap="round"/></g></g>',
      'write': '<g class="pr"><g class="pen"><line x1="62" y1="72" x2="70" y2="94" stroke="#E8201B" stroke-width="2.4" stroke-linecap="round"/></g></g>',
    }
    return f'''<svg viewBox="0 0 120 112" aria-hidden="true">
<g class="bd"><path d="M30 100 C 30 74, 44 64, 60 64 C 76 64, 90 74, 90 100" fill="#F5F3EF" stroke="#111" stroke-width="1.5"/></g>
<g class="hd"><circle cx="60" cy="44" r="15" fill="#fff" stroke="#111" stroke-width="1.5"/><g class="ey"><ellipse class="eye" cx="54.5" cy="44" rx="1.8" ry="2.2" fill="#111"/><ellipse class="eye" cx="65.5" cy="44" rx="1.8" ry="2.2" fill="#111"/></g></g>
{paper}{page_}{props[kind]}
<line x1="10" y1="100" x2="110" y2="100" stroke="#111" stroke-width="1.5" stroke-linecap="round"/></svg>'''

AGENTS = [('read', 'Reader'), ('check', 'Checker'), ('match', 'Matcher'), ('edit', 'Editor'), ('write', 'Writer')]
A_SCENE = '<div class="desk" id="desk">' + ''.join(
    f'<div class="ag" data-i="{i}">{agent_svg(k)}<p class="nm">{n}<s></s></p><p class="ds"></p></div>' for i, (k, n) in enumerate(AGENTS)
) + '<div class="baton" id="baton"></div></div><p class="mob" id="mob"></p>'

A_JS = '''
const AW=[[300,2300,'Reading 7 pages','7 pages read'],[2000,3700,'Keeping your words','3 quotes kept'],[3400,5300,'Checking 57 places','5 places fit'],[5000,6400,'Picking your angle','2 angles'],[5900,7000,'Drafting a pitch','1 pitch drafted']];
const LINES=[[200,'Reading <b>aloya.cy/vision</b>'],[1900,'Keeping your words: <span class="q">\u201cone trustworthy way to use all of it\u201d</span>'],[3400,'Checking HackerNoon, Sifted and 3 more'],[5100,'Writing your first pitch, in your words'],[6600,'Ready.']];
function reset(){steps(0);$('#sub').innerHTML='';$$('.ag').forEach(a=>{a.className='ag';a.querySelector('.ds').textContent='Waiting'});$('#mob').textContent='';}
function say(html,caret){const s=$('#sub');s.querySelectorAll('.ln').forEach(l=>{l.classList.add('gone');setTimeout(()=>l.remove(),500)});
  const ln=document.createElement('div');ln.className='ln';
  const tmp=document.createElement('div');tmp.innerHTML=html;let i=0;
  const wrap=n=>{if(n.nodeType===3){const f=document.createDocumentFragment();n.textContent.split(/(\\s+)/).forEach(w=>{if(!w.trim()){f.append(w);return}const sp=document.createElement('span');sp.className='w';sp.style.animationDelay=(i++*45)+'ms';sp.textContent=w;f.append(sp)});n.replaceWith(f)}else[...n.childNodes].forEach(wrap)};
  [...tmp.childNodes].forEach(wrap);ln.append(...tmp.childNodes);if(caret){const c=document.createElement('span');c.className='caret';ln.append(c)}s.append(ln);}
function pass(i){const d=$('#desk'),a=$$('.ag')[i],b=$$('.ag')[i+1];if(!b)return;const r=d.getBoundingClientRect(),ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();
  const x0=ra.left-r.left+ra.width/2,x1=rb.left-r.left+rb.width/2,y=ra.height*0.62,el=$('#baton');
  el.animate([{opacity:0,transform:`translate(${x0}px,${y}px) rotate(0)`},{opacity:1,offset:.15,transform:`translate(${x0+(x1-x0)*.15}px,${y-30}px) rotate(-12deg)`},{opacity:1,offset:.85,transform:`translate(${x0+(x1-x0)*.85}px,${y-30}px) rotate(10deg)`},{opacity:0,transform:`translate(${x1}px,${y}px) rotate(0)`}],{duration:620,easing:'cubic-bezier(.2,.7,.1,1)'});}
function run(){LINES.forEach(([t,h],i)=>at(t,()=>say(h,i<LINES.length-1)));
  AW.forEach(([s,e,doing,res],i)=>{const a=$$('.ag')[i];at(s,()=>{a.classList.add('aw');a.querySelector('.ds').textContent=doing;$('#mob').textContent=a.querySelector('.nm').textContent+': '+doing});
    at(e-250,()=>pass(i));at(e,()=>{a.classList.remove('aw');a.classList.add('dn');a.querySelector('.ds').textContent=res});});}
function done(){steps(1)}
function finalState(){say(LINES[4][1]);$$('.ag').forEach((a,i)=>{a.classList.add('dn');a.querySelector('.ds').textContent=AW[i][3]})}
'''

# ---------------- B: Pages ----------------
B_STEPS = '<ol class="st">' + ''.join(f'<li><i><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/></svg><em>{n+1}</em></i><span>{s}</span></li>' for n, s in enumerate(STEPS)) + '</ol>'
B_CSS = '''
.st{list-style:none;display:flex;justify-content:center;gap:28px;padding-top:8px;font-size:13px;color:var(--muted)}
.st li{display:flex;align-items:center;gap:9px}
.st i{position:relative;width:24px;height:24px;display:grid;place-items:center;font-style:normal}
.st i svg{position:absolute;inset:0;transform:rotate(-90deg)}
.st i circle{fill:none;stroke:#d9d6d1;stroke-width:1}
.st i em{font-style:normal;font-size:11px}
.st .on{color:var(--ink)} .st .on circle{stroke:var(--red);stroke-width:1.5;stroke-dasharray:69.2;stroke-dashoffset:69.2;animation:ring 7s linear forwards} .st .on em{color:var(--red)}
@keyframes ring{to{stroke-dashoffset:0}}
.st .ok i{background:var(--ink);border-radius:50%} .st .ok circle{stroke:none} .st .ok em{font-size:0}
.st .ok em::before{content:"";display:block;width:9px;height:5px;border:solid #fff;border-width:0 0 1.6px 1.6px;transform:translateY(-1px) rotate(-45deg)}
.st .ok{color:var(--ink)}
.sub{font-size:17px}
.sub .c{transition:color .3s} .sub .c.now{color:var(--ink)}
.sub b{font-weight:600;font-variant-numeric:tabular-nums;display:inline-block;min-width:1ch}
.strip{position:relative;height:330px;overflow:hidden}
.rail{display:flex;gap:20px;position:absolute;left:0;top:8px;transition:transform .7s var(--e)}
.pg{width:200px;flex:none;border:1px solid var(--line);border-radius:12px;background:#fff;height:268px;overflow:hidden;position:relative;opacity:0;transform:translateY(16px);transition:opacity .5s var(--e),transform .5s var(--e),border-color .3s}
.pg.in{opacity:1;transform:none}
.pg.rd{border-color:#d9d6d1}
.pg .bar{height:32px;display:flex;align-items:center;gap:8px;padding:0 12px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden}
.pg .bd{padding:14px 14px 0}
.pg .gl{height:8px;border-radius:4px;background:#f1efeb;margin-bottom:9px}
.pg .gl.h{height:12px;width:70%;background:#e9e6e1;margin-bottom:14px}
.pg .qt{font-size:13px;line-height:1.5;color:var(--muted);margin:12px 0;transition:color .3s}
.pg .qt mark{background:linear-gradient(var(--red),var(--red)) no-repeat 0 100%/0 1.5px;color:inherit;transition:background-size .7s var(--e)}
.pg.kp .qt{color:var(--ink)} .pg.kp .qt mark{background-size:100% 1.5px}
.pg .scan{position:absolute;left:0;right:0;top:32px;height:1px;background:var(--red);opacity:0}
.pg.rdg .scan{animation:scanl .9s linear forwards}
@keyframes scanl{0%{opacity:1;transform:translateY(0)}90%{opacity:1}100%{opacity:0;transform:translateY(232px)}}
.pg .kept{position:absolute;right:12px;bottom:12px;font-size:13px;color:var(--red);opacity:0;transition:opacity .3s}
.pg.kp .kept{opacity:1}
.to{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:24px;font-size:13px;color:var(--muted);flex-wrap:wrap}
.to span{display:inline-flex;align-items:center;gap:8px;opacity:0;transform:translateY(6px);transition:all .45s var(--e)}
.to span.in{opacity:1;transform:none} .to span.fit{color:var(--ink)}
.to span.fit i{width:6px;height:6px;border-radius:50%;background:var(--red)}
@media (max-width:700px){.st{gap:12px}.st span{display:none}.st .on span{display:inline}.strip{height:330px}.pg{width:220px}.to{gap:10px 16px}}
'''
B_SCENE = '<div class="strip"><div class="rail" id="rail">' + ''.join(
    f'<article class="pg"><div class="bar">{{FAV:{p["d"]}}}{p["p"]}</div><div class="bd"><div class="gl h"></div><div class="gl"></div><div class="gl" style="width:86%"></div><p class="qt"><mark>{p["q"]}</mark></p><div class="gl" style="width:64%"></div></div><span class="scan"></span><span class="kept">Kept</span></article>'
    for p in PAGES) + '</div><div class="to" id="to">' + ''.join(
    f'<span class="{"fit" if pl["fit"] else ""}">{{FAV:{pl["d"]}}}{pl["n"]}{"<i></i>" if pl["fit"] else ""}</span>' for pl in PLACES) + '</div></div>'
for k, v in FAV.items():
    B_SCENE = B_SCENE.replace('{FAV:' + k + '}', f'<img class="fav" src="{v}" alt="">')
B_SCENE = B_SCENE.replace('{FAV:}', '<span class="fav" style="background:#ececec"></span>')
B_JS = '''
function reset(){steps(0);$('#sub').innerHTML='<span class="c" id="c1">Read <b id="n1">0</b> pages</span>, <span class="c" id="c2">kept <b id="n2">0</b> of your quotes</span>, <span class="c" id="c3">checked <b id="n3">0</b> places</span>.';
  $$('.pg').forEach(p=>p.className='pg');$$('.to span').forEach(s=>s.classList.remove('in'));$('#rail').style.transform='';}
function count(id,to,dur){const n=$(id),s=performance.now(),f0=+n.textContent;(function f(){const k=Math.min(1,(performance.now()-s)/dur);n.textContent=Math.round(f0+(to-f0)*k);if(k<1)requestAnimationFrame(f)})()}
function now(i){$$('.sub .c').forEach((c,j)=>c.classList.toggle('now',j===i))}
function center(i){const r=$('#rail'),p=$$('.pg')[i],w=r.parentElement.clientWidth,tot=r.scrollWidth;let x=0;
  if(tot>w){x=Math.min(0,Math.max(w-tot,w/2-(p.offsetLeft+p.offsetWidth/2)))}else{x=(w-tot)/2}r.style.transform=`translateX(${x}px)`}
function run(){center(0);now(0);const pg=$$('.pg');
  pg.forEach((p,i)=>{const t=200+i*900;at(t,()=>{p.classList.add('in','rdg');center(i);count('#n1',[1,3,5,6,7][i],600)});
    if([0,1,2].includes(i))at(t+700,()=>{p.classList.add('kp');now(1);count('#n2',i+1,300)});
    at(t+900,()=>p.classList.add('rd'));});
  at(4700,()=>{now(2);count('#n3',57,1800);center(Math.floor(pg.length/2))});
  $$('.to span').forEach((s,i)=>at(4900+i*300,()=>s.classList.add('in')));
  at(6700,()=>now(-1));}
function done(){steps(1)}
function finalState(){$$('.pg').forEach((p,i)=>p.classList.add('in','rd',...(i<3?['kp']:[])));$$('.to span').forEach(s=>s.classList.add('in'));$('#n1').textContent=7;$('#n2').textContent=3;$('#n3').textContent=57;center(2)}
'''

# ---------------- C: Routes ----------------
C_STEPS = '<div class="st"><div class="trk"><b id="trk"></b><i id="dot"></i></div><ol>' + ''.join(f'<li>{s}</li>' for s in STEPS) + '</ol></div>'
C_CSS = '''
.st{max-width:560px;margin:8px auto 0;font-size:13px;color:var(--muted)}
.trk{position:relative;height:9px;margin:0 28px}
.trk::before{content:"";position:absolute;left:0;right:0;top:4px;height:1px;background:#e4e1dc}
.trk b{position:absolute;left:0;top:4px;height:1px;background:var(--ink);width:0}
.trk i{position:absolute;top:0;left:0;width:9px;height:9px;border-radius:50%;background:var(--red);margin-left:-4.5px}
.st ol{list-style:none;display:flex;justify-content:space-between;margin-top:10px}
.st li{width:56px;text-align:center;position:relative}
.st li::before{content:"";position:absolute;left:50%;top:-17px;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;background:#fff;border:1px solid #cfccc6}
.st li.on{color:var(--ink)} .st li.ok{color:var(--ink)} .st li.ok::before{background:var(--ink);border-color:var(--ink)}
.sub{display:flex;justify-content:center;align-items:flex-start;gap:6px;overflow:hidden;line-height:28px}
.slot{display:inline-block;height:28px;overflow:hidden;vertical-align:top;color:var(--ink);font-weight:600;text-align:left}
.slot span{display:block;height:28px;line-height:28px;transition:transform .45s var(--e)}
#map{width:100%;height:340px;display:block;overflow:visible}
#map text{font:400 13px 'Plus Jakarta Sans',sans-serif;fill:#6b6b6b;transition:fill .3s}
#map .lit text{fill:#111}
#map .fit text.v{fill:#E8201B}
#map path.r{fill:none;stroke:#e4e1dc;stroke-width:1}
#map path.o{fill:none;stroke:#111;stroke-width:1}
#map path.o.fit{stroke:#E8201B;stroke-width:1.5}
#map .hub text{font-weight:600;fill:#111}
#map .nd{fill:#fff;stroke:#cfccc6} #map .lit .nd{stroke:#111} #map .fit .nd{fill:#E8201B;stroke:#E8201B}
@media (max-width:700px){#map{height:380px}}
'''
C_SCENE = '<svg id="map" role="img" aria-label="Pages we read flowing into you, and places you fit"></svg>'
C_JS = '''
const NS='http://www.w3.org/2000/svg',mk=(t,a,p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);if(p)p.append(e);return e};
let L={};
function layout(){const svg=$('#map'),W=svg.clientWidth,H=svg.clientHeight;svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML='';const m=MOB();
  const hub=m?{x:W/2,y:H/2}:{x:W/2,y:H/2};const S=PAGES,P=PLACES;
  const sp=S.map((s,i)=>m?{x:24+i*(W-48)/(S.length-1),y:28}:{x:220,y:30+i*(H-60)/(S.length-1)});
  const pp=P.map((p,i)=>m?{x:24+i*(W-48)/(P.length-1),y:H-40}:{x:W-220,y:30+i*(H-60)/(P.length-1)});
  const g=mk('g',{},svg);L={hub,sp,pp,ins:[],outs:[],sg:[],pg:[]};
  const curve=(a,b)=>m?`M${a.x},${a.y} C${a.x},${(a.y+b.y)/2} ${b.x},${(a.y+b.y)/2} ${b.x},${b.y}`:`M${a.x},${a.y} C${(a.x+b.x)/2},${a.y} ${(a.x+b.x)/2},${b.y} ${b.x},${b.y}`;
  sp.forEach((p,i)=>{mk('path',{class:'r',d:curve(p,hub)},g);const o=mk('path',{class:'o',d:curve(p,hub)},g);L.ins.push(o)});
  pp.forEach((p,i)=>{mk('path',{class:'r',d:curve(hub,p)},g);const o=mk('path',{class:'o'+(P[i].fit?' fit':''),d:curve(hub,p)},g);L.outs.push(o)});
  [...L.ins,...L.outs].forEach(o=>{const l=o.getTotalLength();o.style.strokeDasharray=l;o.style.strokeDashoffset=l;o._l=l});
  S.forEach((s,i)=>{const n=mk('g',{},svg);const p=sp[i];mk('circle',{class:'nd',cx:p.x,cy:p.y,r:4},n);
    if(!m){const t=mk('text',{x:p.x-14,y:p.y+4,'text-anchor':'end'},n);t.textContent=s.p;const im=mk('image',{href:FAV[s.d]||'',x:p.x-14-t.getComputedTextLength()-22,y:p.y-7,width:14,height:14},n)}
    else{mk('image',{href:FAV[s.d]||'',x:p.x-7,y:p.y-26,width:14,height:14},n)}L.sg.push(n)});
  P.forEach((s,i)=>{const n=mk('g',{class:s.fit?'pf':''},svg);const p=pp[i];mk('circle',{class:'nd',cx:p.x,cy:p.y,r:4},n);
    if(!m){const im=FAV[s.d]?mk('image',{href:FAV[s.d],x:p.x+14,y:p.y-7,width:14,height:14},n):null;const t=mk('text',{x:p.x+(im?36:14),y:p.y+4},n);t.textContent=s.n;
      const v=mk('text',{class:'v',x:p.x+(im?36:14)+t.getComputedTextLength()+10,y:p.y+4},n);v.textContent=s.fit?'Good fit':'';}
    else{if(FAV[s.d])mk('image',{href:FAV[s.d],x:p.x-7,y:p.y+12,width:14,height:14},n)}L.pg.push(n)});
  const h=mk('g',{class:'hub'},svg);mk('circle',{cx:hub.x,cy:hub.y,r:30,fill:'#fff',stroke:'#111','stroke-width':1.5},h);
  mk('image',{href:FAV['aloya.cy'],x:hub.x-9,y:hub.y-9,width:18,height:18},h);if(!m){const ht=mk('text',{x:hub.x,y:hub.y+52,'text-anchor':'middle'},h);ht.textContent='Aloya CY';}
  L.ring=mk('circle',{cx:hub.x,cy:hub.y,r:30,fill:'none',stroke:'#E8201B','stroke-width':1.5,opacity:0},h);}
function draw(o,ms){o.animate([{strokeDashoffset:o._l},{strokeDashoffset:0}],{duration:ms,easing:'cubic-bezier(.2,.7,.1,1)',fill:'forwards'})}
function packet(o,ms,red){const c=mk('circle',{r:2.5,fill:red?'#E8201B':'#111'},$('#map'));const s=performance.now();(function f(){const k=Math.min(1,(performance.now()-s)/ms),p=o.getPointAtLength(o._l*k);c.setAttribute('cx',p.x);c.setAttribute('cy',p.y);if(k<1)requestAnimationFrame(f);else c.remove()})()}
function slot(id,list,i){const s=$(id);s.querySelectorAll('span').forEach(x=>x.style.transform=`translateY(${-28*i}px)`)}
function setSub(verb,list){$('#sub').innerHTML=`<span>${verb}</span><span class="slot" id="sl">${list.map(x=>`<span>${x}</span>`).join('')}</span>`}
let trkA;
function reset(){steps(0);layout();setSub('Reading',PAGES.map(p=>p.p));if(trkA)trkA.cancel();$('#trk').style.width='0';$('#dot').style.left='0';}
function steps(s){$$('.st li').forEach((li,i)=>li.className=i<s?'ok':i===s?'on':'')}
function run(){const third=$('.trk').clientWidth/3;
  trkA=$('#dot').animate([{left:'0px'},{left:third+'px'}],{duration:7000,easing:'linear',fill:'forwards'});$('#trk').animate([{width:'0px'},{width:third+'px'}],{duration:7000,easing:'linear',fill:'forwards'});
  PAGES.forEach((p,i)=>at(300+i*520,()=>{slot('#sl',0,i);draw(L.ins[i],700);L.sg[i].classList.add('lit');at(400,()=>{});packet(L.ins[i],900,false)}));
  at(3000,()=>{L.ring.animate([{opacity:1,r:30},{opacity:0,r:52}],{duration:900,easing:'cubic-bezier(.2,.7,.1,1)'});setSub('Checking',[...PLACES.map(p=>p.n)]);});
  PLACES.forEach((p,i)=>at(3400+i*560,()=>{slot('#sl',0,i);draw(L.outs[i],700);packet(L.outs[i],800,p.fit);at(700,()=>{});setTimeout(()=>{L.pg[i].classList.add('lit');if(p.fit)L.pg[i].classList.add('fit')},650)}));
  at(6400,()=>setSub('Found',['2 good fits, 3 to stretch for']));}
function done(){steps(1);$('#trk').style.width='';}
function finalState(){[...L.ins,...L.outs].forEach(o=>o.style.strokeDashoffset=0);L.sg.forEach(g=>g.classList.add('lit'));L.pg.forEach((g,i)=>{g.classList.add('lit');if(PLACES[i].fit)g.classList.add('fit')});setSub('Found','2 good fits')}
addEventListener('resize',()=>{clearTimeout(window._rz);window._rz=setTimeout(loop,250)});
'''

OUT = {
  'scan-a': page('A \u00b7 The desk', A_CSS, A_STEPS, A_SCENE, A_JS),
  'scan-b': page('B \u00b7 Pages', B_CSS, B_STEPS, B_SCENE, B_JS),
  'scan-c': page('C \u00b7 Routes', C_CSS, C_STEPS, C_SCENE, C_JS),
}
for k, v in OUT.items():
    open(os.path.join(D, k + '.html'), 'w').write(v)
    print(k, len(v))

# push into lab worker
W = os.path.join(U, 'alive', 'lab', 'worker.js')
lines = open(W).read().split('\n')
i = next(n for n, l in enumerate(lines) if l.startswith('const PAGES='))
pages = json.loads(lines[i][len('const PAGES='):].rstrip(';'))
pages.update(OUT)
lines[i] = 'const PAGES=' + json.dumps(pages) + ';'
open(W, 'w').write('\n'.join(lines))
print('worker pages', list(pages))
