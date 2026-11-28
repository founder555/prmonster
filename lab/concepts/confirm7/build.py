#!/usr/bin/env python3
"""Confirm screen (the page a sign-in link opens): three concepts. Sam 2026-11-25 02:20.
A Seal breaks, B Receipt, C In your words. Real Aloya data. Lab routes confirm-a/b/c."""
import os, json
D = os.path.dirname(os.path.abspath(__file__))
U = os.path.join(D, '..')
src = open(os.path.join(U, 'signin7', 'build.py')).read().split('# ---------------- A: Sealed brief')[0]
g = {'__file__': os.path.join(U, 'signin7', 'build.py')}
exec(src, g)
BASE, COMMON, LOGO, fav, OWN, MENTIONS = g['BASE'], g['COMMON'], g['LOGO'], g['fav'], g['OWN'], g['MENTIONS']
EMAIL = 'samuel@aloya.cy'
OPEN = [('aicyprusexpo.com', 'Share your voice on stage.'), ('mobility-as-a-service-conference.com', 'Mobility-as-a-Service Europe 2027, call for speakers.')]
READY = 'All 5 things journalists look for are already public. You\u2019re ready to be pitched.'
QUOTE = 'Aloya joins the bus, the bike share, the shuttle and the walk into one plan, with one price and one map.'

def steps(cur):
    out = []
    for n, s in enumerate(['Scan', 'Sign in', 'Confirm', 'Brief']):
        c = 'ok' if n < cur else ('on' if n == cur else '')
        out.append(f'<li class="{c}" data-i="{n}"><i>{n+1}</i><span>{s}</span></li>')
    return '<ol class="st" id="st">' + ''.join(out) + '</ol>'

EXTRA = '''
.st li{transition:color .3s}.st i{transition:background .3s,box-shadow .3s,color .3s}
.cta{margin-top:24px;display:flex;justify-content:center}
.cta .btn{text-decoration:none}
.fine{font-size:13px;color:var(--muted)}
'''
JSSTEP = '''function stepTo(n){$$('#st li').forEach(li=>{const i=+li.dataset.i;li.className=i<n?'ok':i===n?'on':''})}'''

def page(title, css, body, js):
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>{title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{BASE}{COMMON}{EXTRA}{css}</style></head><body>
<header class="nav"><img src="{LOGO}" alt="PRmonster"><span class="fine">{EMAIL}</span></header>
<main>{steps(2)}{body}</main>
<p class="tag">{title} <button id="replay">Replay</button></p>
<script>const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];const W=ms=>new Promise(r=>setTimeout(r,RM?0:ms));
{JSSTEP}
{js}
$('#replay').onclick=()=>location.reload();</script></body></html>'''

# ---------------- A: Seal breaks ----------------
A_CSS = '''
.wrapA{max-width:640px;margin:28px auto 0;text-align:center}
.doc{margin:28px auto 0;max-width:640px;border:1px solid var(--line);border-radius:16px;background:#fff;text-align:left;overflow:hidden}
.doc .hd{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted)}
.doc .hd b{color:var(--ink);font-weight:600}
.ok2{display:inline-flex;align-items:center;gap:8px;color:var(--ink)}
.ok2 i{width:18px;height:18px;border-radius:50%;background:var(--red);display:grid;place-items:center;transform:scale(0);transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
.ok2 i::before{content:"";width:7px;height:4px;border:solid #fff;border-width:0 0 1.5px 1.5px;transform:translateY(-1px) rotate(-45deg)}
.ok2.on i{transform:scale(1)}
.row{display:grid;grid-template-columns:170px 1fr;gap:16px;padding:14px 24px;border-bottom:1px solid var(--line);font-size:13px;line-height:1.5}
.row:last-child{border-bottom:0}
.row .k{color:var(--muted)} .row .k b{color:var(--ink);font-weight:600}
.row .v p{display:flex;gap:8px;align-items:center}.row .v p+p{margin-top:4px}
.row .v .fav{width:16px;height:16px}
.q{background:linear-gradient(var(--red),var(--red)) no-repeat 0 100%/100% 1.5px}
.lk .v{filter:blur(5px);transition:filter .8s var(--e)}
.lk.un .v{filter:none}
.lk.un{animation:flash 1.2s var(--e)}
@keyframes flash{0%{background:#fbf3f2}100%{background:#fff}}
@media(max-width:700px){.row{grid-template-columns:1fr;gap:4px;padding:12px 18px}.doc .hd{padding:14px 18px}.wrapA h1{font-size:30px}}
'''
def a_rows():
    r = f'<div class="row"><div class="k">In your words</div><div class="v"><span class="q">\u201c{QUOTE}\u201d</span></div></div>'
    r += '<div class="row lk"><div class="k"><b>3</b> places mention you</div><div class="v">' + ''.join(f'<p>{fav(d)}{t}</p>' for d, t in MENTIONS + [('stauniverse.tech', 'Describes Aloya as an app for every bus, bike and scooter in Cyprus.')]) + '</div></div>'
    r += '<div class="row lk"><div class="k"><b>2</b> openings found for you</div><div class="v">' + ''.join(f'<p>{fav(d)}{t}</p>' for d, t in OPEN) + '</div></div>'
    r += f'<div class="row lk"><div class="k">Ready to be pitched?</div><div class="v">{READY}</div></div>'
    return r
A_BODY = f'''<section class="wrapA"><h1 class="lt" id="h">Confirming <b>{EMAIL}</b><span class="k">.</span></h1></section>
<article class="doc"><div class="hd"><span><b>Press brief</b> \u00b7 Aloya CY</span><span class="ok2" id="ok"><i></i><span id="okt">Checking your link</span></span></div>{a_rows()}</article>
<div class="cta"><a class="btn" id="go" href="#" style="visibility:hidden">Open my brief</a></div>'''
A_JS = '''(async()=>{await W(900);$('#ok').classList.add('on');$('#okt').textContent='Confirmed';$('#h').innerHTML='It\\u2019s <b>yours</b> now<span class="k">.</span>';stepTo(3);
for(const r of $$('.lk')){await W(450);r.classList.add('un')}
await W(400);$('#go').style.visibility='visible'})();'''

# ---------------- B: Receipt ----------------
B_CSS = '''
.wrapB{max-width:560px;margin:40px auto 0}
.wrapB h1{text-align:left}
.rc{margin-top:32px;border-top:1px solid var(--ink)}
.rc li{list-style:none;display:grid;grid-template-columns:28px 1fr auto;gap:12px;align-items:center;padding:16px 0;border-bottom:1px solid var(--line);font-size:17px;color:var(--muted);transition:color .3s}
.rc li b{font-weight:600}
.rc li .t{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.rc li i{width:20px;height:20px;border-radius:50%;box-shadow:inset 0 0 0 1px #d9d6d1;display:grid;place-items:center;transition:background .3s,box-shadow .3s}
.rc li.run i{box-shadow:inset 0 0 0 1.5px var(--red);animation:rcp 1s ease-in-out infinite}
@keyframes rcp{50%{box-shadow:inset 0 0 0 1.5px rgba(229,30,21,.25)}}
.rc li.ok{color:var(--ink)}
.rc li.ok i{background:var(--ink);box-shadow:none;animation:none}
.rc li.ok i::before{content:"";width:8px;height:4px;border:solid #fff;border-width:0 0 1.5px 1.5px;transform:translateY(-1px) rotate(-45deg)}
.sig{margin-top:28px;font-size:13px;color:var(--muted)}
.sig svg{display:block;width:220px;height:46px;margin-bottom:6px}
.sig path{stroke:var(--red);stroke-width:2;fill:none;stroke-linecap:round;stroke-dasharray:600;stroke-dashoffset:600;transition:stroke-dashoffset 1.4s var(--e)}
.sig.on path{stroke-dashoffset:0}
.wrapB .cta{justify-content:flex-start}
@media(max-width:700px){.wrapB{margin-top:28px}.rc li{font-size:15px}}
'''
B_BODY = f'''<section class="wrapB"><h1 class="lt" id="h">Signing for <b>your brief</b><span class="k">.</span></h1>
<ol class="rc">
<li id="r1"><i></i><span>Link checked for <b>{EMAIL}</b></span><span class="t"></span></li>
<li id="r2"><i></i><span>Brief on <b>Aloya CY</b> saved to your account</span><span class="t"></span></li>
<li id="r3"><i></i><span><b>3</b> mentions and <b>2</b> openings unlocked</span><span class="t"></span></li>
<li id="r4"><i></i><span>Your team keeps <b>matching places</b></span><span class="t"></span></li></ol>
<div class="sig" id="sig"><svg viewBox="0 0 220 46"><path d="M4 34 C 20 6, 34 6, 30 30 S 52 40, 62 22 S 78 8, 84 28 S 104 38, 116 20 C 124 10, 132 14, 128 30 C 126 38, 140 36, 150 26 S 170 14, 176 28 S 196 34, 216 18"/></svg>Signed for by {EMAIL} \u00b7 <span id="now"></span></div>
<div class="cta"><a class="btn" id="go" href="#" style="visibility:hidden">Open my brief</a></div></section>'''
B_JS = '''const t0=Date.now();const now=new Date();$('#now').textContent=now.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
(async()=>{for(const [id,ms] of [['r1',700],['r2',650],['r3',600],['r4',500]]){const li=$('#'+id);li.classList.add('run');await W(ms);li.classList.remove('run');li.classList.add('ok');li.querySelector('.t').textContent=((Date.now()-t0)/1000).toFixed(1)+'s';if(id==='r1')stepTo(3)}
$('#sig').classList.add('on');$('#h').innerHTML='Signed for<span class="k">.</span> It\\u2019s <b>yours</b>.';await W(900);$('#go').style.visibility='visible'})();'''

# ---------------- C: In your words ----------------
C_CSS = '''
.wrapC{max-width:900px;margin:56px auto 0;text-align:center}
.qt{font-size:clamp(30px,4.2vw,56px);line-height:1.15;letter-spacing:-.03em;font-weight:300;color:var(--ink)}
.qt .w{opacity:.14;transition:opacity .35s}
.qt .w.on{opacity:1}
.qt .w.mk{background:linear-gradient(var(--red),var(--red)) no-repeat 0 100%/0 2px;transition:opacity .35s,background-size .6s var(--e)}
.qt .w.mk.on{background-size:100% 2px}
.src{margin-top:24px;font-size:13px;color:var(--muted);display:flex;gap:8px;justify-content:center;align-items:center}
.src .fav{width:16px;height:16px}
.cf{margin-top:40px;font-size:17px;color:var(--body);opacity:0;transition:opacity .5s}
.cf b{color:var(--ink);font-weight:600}
.cf.on{opacity:1}
.wrapC .cta{opacity:0;transition:opacity .5s}.wrapC .cta.on{opacity:1}
@media(max-width:700px){.wrapC{margin-top:36px;text-align:left}.src{justify-content:flex-start}}
'''
C_BODY = f'''<section class="wrapC"><p class="qt" id="qt"></p><p class="src">{fav("aloya.cy")}In your words, on aloya.cy</p>
<p class="cf" id="cf">Confirmed, <b>{EMAIL}</b>. This brief is yours, and it starts here.</p>
<div class="cta" id="cta"><a class="btn" href="#">Open my brief</a></div></section>'''
C_JS = '''const Q=__Q__, MK=['one','plan,','one','price','one','map.'];const qt=$('#qt');const ws=Q.split(' ');
qt.innerHTML=ws.map((w,i)=>`<span class="w${i>=ws.length-9?' mk':''}">${w}</span>`).join(' ');
(async()=>{await W(300);for(const s of $$('#qt .w')){s.classList.add('on');await W(120)}stepTo(3);await W(300);$('#cf').classList.add('on');await W(500);$('#cta').classList.add('on')})();'''.replace('__Q__', json.dumps(QUOTE))

OUT = {'confirm-a': page('A \u00b7 Seal breaks', A_CSS, A_BODY, A_JS),
       'confirm-b': page('B \u00b7 Receipt', B_CSS, B_BODY, B_JS),
       'confirm-c': page('C \u00b7 In your words', C_CSS, C_BODY, C_JS)}
for k, v in OUT.items():
    open(os.path.join(D, k + '.html'), 'w').write(v); print(k, len(v))
Wk = os.path.join(U, 'alive', 'lab', 'worker.js')
lines = open(Wk).read().split('\n')
i = next(n for n, l in enumerate(lines) if l.startswith('const PAGES='))
pages = json.loads(lines[i][len('const PAGES='):].rstrip(';')); pages.update(OUT)
lines[i] = 'const PAGES=' + json.dumps(pages) + ';'
open(Wk, 'w').write('\n'.join(lines)); print('worker pages', list(pages))
