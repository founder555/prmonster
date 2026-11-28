#!/usr/bin/env python3
"""Sign in stop screen: three concepts on the Lovable/Pages base (Sam 2026-11-25 02:02).
A Sealed brief, B Envelope, C Pitch on the desk. Real Aloya data. Pushed into the lab Worker as signin-a/b/c."""
import os, json
D = os.path.dirname(os.path.abspath(__file__))
U = os.path.join(D, '..')
src = open(os.path.join(U, 'scan7', 'build.py')).read().split('# ---------------- A: The desk')[0]
g = {'__file__': os.path.join(U, 'scan7', 'build.py')}
exec(src, g)
BASE, LOGO, FAV = g['BASE'], g['LOGO'], g['FAV']

def fav(d):
    return f'<img class="fav" src="{FAV[d]}" alt="">' if d in FAV else '<span class="fav" style="background:#ececec"></span>'

SUBJ = 'aloya.cy'
OWN = 'Aloya CY builds AI mobility software for Cyprus. It starts with one app for every bus, bike, scooter and taxi.'
PITCH = 'We build AI mobility software for Cyprus, with one goal: a single, trustworthy mobility layer for the whole island. Our rider app brings every bus, bike and scooter into one bilingual map, free in the browser. For HackerNoon, we\u2019d propose a technical piece on how we join live data from every operator.'
MENTIONS = [('lumo.to', 'Lists Aloya among the transport apps locals use.'), ('tourism.com.de', 'Cites aloya.cy for the \u20ac1.50 Route 425 airport fare.')]
PLACES = [('hackernoon.com', 'HackerNoon', 'Good fit'), ('mobility-as-a-service-conference.com', 'MaaS Europe 2027', 'Good fit'), ('sifted.eu', 'Sifted', 'Stretch'), ('navigatemobility.com', 'Navigate Mobility', 'Stretch'), ('', 'Smart Mobility and GIS', 'Stretch')]

STEPS = '<ol class="st">' + ''.join(
    f'<li class="{c}"><i>{n+1}</i><span>{s}</span></li>' for n, (s, c) in enumerate([('Scan', 'ok'), ('Sign in', 'on'), ('Confirm', ''), ('Brief', '')])) + '</ol>'

COMMON = '''
.st{list-style:none;display:flex;justify-content:center;gap:28px;padding-top:8px;font-size:13px;color:var(--muted)}
.st li{display:flex;align-items:center;gap:9px;white-space:nowrap}
@media(max-width:700px){.st{gap:14px}}
.st i{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:11px;box-shadow:inset 0 0 0 1px #d9d6d1}
.st .on{color:var(--ink)} .st .on i{box-shadow:inset 0 0 0 1.5px var(--red);color:var(--red)}
.st .ok{color:var(--ink)} .st .ok i{background:var(--ink);box-shadow:none;font-size:0}
.st .ok i::before{content:"";width:9px;height:5px;border:solid #fff;border-width:0 0 1.6px 1.6px;transform:translateY(-1px) rotate(-45deg)}
.btn{display:inline-flex;align-items:center;justify-content:center;height:50px;padding:0 24px;border-radius:999px;border:0;background:var(--red);color:#fff;font:600 16px 'Plus Jakarta Sans',sans-serif;cursor:pointer;transition:background .2s}
.btn:hover{background:#c91913}
.in{height:50px;border:1px solid #e2dfda;border-radius:999px;background:#fff;padding:0 20px;font:400 16px 'Plus Jakarta Sans',sans-serif;outline:0;transition:border-color .2s;width:100%}
.in:focus{border-color:var(--ink)}
.fine{font-size:13px;color:var(--muted)}
.live{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
.live i{width:6px;height:6px;border-radius:50%;background:var(--red);animation:lp 1.4s ease-in-out infinite}
@keyframes lp{50%{opacity:.25}}
.blur{filter:blur(5px);user-select:none;transition:filter .6s var(--e)}
h1.lt{font-size:clamp(32px,3.4vw,48px);line-height:1.1;letter-spacing:-.03em;font-weight:300}
h1.lt b{font-weight:600}
main{padding-top:24px}
'''

def page(title, css, body, js):
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>{title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{BASE}{COMMON}{css}</style></head><body>
<header class="nav"><img src="{LOGO}" alt="PRmonster"><span class="live"><i></i>Your team is still working</span></header>
<main>{STEPS}{body}</main>
<p class="tag">{title} <button id="replay">Replay</button></p>
<script>const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const okEmail=v=>/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{{2,}}$/.test(v);{js}
$('#replay').onclick=()=>location.reload();</script></body></html>'''

# ---------------- A: Sealed brief ----------------
A_CSS = '''
.wrapA{max-width:640px;margin:28px auto 0;text-align:center}
.doc{margin:28px auto 0;max-width:640px;border:1px solid var(--line);border-radius:16px;background:#fff;text-align:left;position:relative;overflow:hidden}
.doc .hd{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted)}
.doc .hd b{color:var(--ink);font-weight:600}
.row{display:grid;grid-template-columns:150px 1fr;gap:16px;padding:14px 24px;border-bottom:1px solid var(--line);font-size:13px;line-height:1.5;align-items:start}
.row:last-of-type{border-bottom:0}
.row .k{color:var(--muted);color:var(--muted)}
.row .k b{color:var(--ink);font-weight:600}
.row .v{color:var(--ink)}
.row .v p+p{margin-top:6px}
.row .v .m{display:flex;gap:8px;align-items:center}
.row.open .v mark{background:linear-gradient(var(--red),var(--red)) no-repeat 0 100%/100% 1.5px;color:inherit}
.row.lk .v{filter:blur(5px);transition:filter .7s var(--e)}
.row.lk.un .v{filter:none}
.lock{position:absolute;left:0;right:0;bottom:0;height:170px;background:linear-gradient(rgba(255,255,255,0),#fff 62%);display:flex;align-items:flex-end;justify-content:center;padding:0 24px 22px;transition:opacity .5s}
.lock form{display:flex;gap:8px;width:100%;max-width:470px}
.lock .btn{flex:none}
.doc.open .lock{opacity:0;pointer-events:none}
.sweep{position:absolute;left:0;right:0;height:1px;background:var(--red);opacity:0;top:56px}
.doc.scan .sweep{animation:sw 2.4s linear infinite}
@keyframes sw{0%{opacity:0;transform:translateY(0)}10%{opacity:.8}80%{opacity:.8}100%{opacity:0;transform:translateY(260px)}}
.note{margin-top:14px;font-size:13px;color:var(--muted);min-height:20px}
@media(max-width:700px){.row:nth-of-type(3),.row:nth-of-type(5){display:none}.wrapA h1{font-size:30px}.row{grid-template-columns:1fr;gap:4px;padding:12px 18px}.lock form{flex-direction:column}.lock{height:220px}.doc .hd{padding:14px 18px}}
'''
def rows_a():
    r = f'<div class="row open"><div class="k">In your words</div><div class="v"><mark>\u201c{OWN}\u201d</mark><p class="fine" style="margin-top:6px">{fav("aloya.cy")} aloya.cy</p></div></div>'
    r += '<div class="row lk"><div class="k"><b>2</b> mentions of you</div><div class="v">' + ''.join(f'<p class="m">{fav(d)}{t}</p>' for d, t in MENTIONS) + '</div></div>'
    r += '<div class="row lk"><div class="k"><b>5</b> places that fit</div><div class="v">' + ''.join(f'<p class="m">{fav(d)}{n} \u00b7 {f}</p>' for d, n, f in PLACES) + '</div></div>'
    r += f'<div class="row lk"><div class="k"><b>1</b> pitch drafted</div><div class="v"><p>{PITCH}</p></div></div>'
    return r
A_BODY = f'''<section class="wrapA"><h1 class="lt">Your brief on <b>{SUBJ}</b> is ready to open<span class="k">.</span></h1></section>
<article class="doc scan" id="doc"><div class="hd"><span><b>Press brief</b> \u00b7 Aloya CY</span><span>10 pages read</span></div>{rows_a()}
<span class="sweep"></span><div class="lock"><form id="f" novalidate><input class="in" id="em" type="email" placeholder="Your email" autocomplete="email"><button class="btn">Open my brief</button></form></div></article>
<p class="note" id="note" style="text-align:center">Free. We email you a link, no password.</p>'''
A_JS = '''
$('#em').addEventListener('input',e=>{$$('.row.lk .v').forEach(v=>v.style.filter=`blur(${okEmail(e.target.value)?2.5:5}px)`)});
$('#f').onsubmit=e=>{e.preventDefault();const v=$('#em').value.trim();if(!okEmail(v)){$('#note').textContent='That email doesn\\u2019t look right.';return}
 const d=$('#doc');d.classList.remove('scan');d.classList.add('open');$$('.row.lk').forEach((r,i)=>setTimeout(()=>{r.querySelector('.v').style.filter='';r.classList.add('un')},RM?0:200+i*350));
 $('#note').innerHTML='Sent to <b style="color:#111">'+v.replace(/</g,'')+'</b>. Open the link and your brief stays yours.';};
'''

# ---------------- B: Envelope ----------------
B_CSS = '''
.wrapB{max-width:720px;margin:28px auto 0;text-align:center}
.stage{position:relative;width:440px;max-width:100%;height:380px;margin:0 auto}
.env{position:absolute;left:0;right:0;bottom:0;height:200px;transition:transform .9s cubic-bezier(.6,-0.2,.4,1),opacity .9s}
.env .back{position:absolute;inset:0;background:#F5F3EF;border:1.5px solid #111;border-radius:6px}
.env .front{position:absolute;inset:0;border-radius:6px;overflow:hidden;pointer-events:none}
.env .front svg{width:100%;height:100%;display:block}
.env .flap{position:absolute;left:0;right:0;top:0;height:104px;transform-origin:top;transform:rotateX(180deg);transition:transform .6s var(--e) .35s;z-index:0}
.stage.seal .env .flap{z-index:3}
.env .flap svg{width:100%;height:100%;display:block}
.stage.seal .env .flap{transform:rotateX(0)}
.letter{position:absolute;left:28px;right:28px;bottom:110px;height:190px;background:#fff;border:1px solid #d9d6d1;border-radius:4px;padding:18px 20px;text-align:left;transition:transform .7s var(--e);z-index:1;animation:peek 3.2s ease-in-out infinite}
@keyframes peek{50%{transform:translateY(-6px)}}
.letter{transition:transform .7s var(--e),height .7s var(--e)}
.stage.seal .letter{animation:none;transform:translateY(106px);height:150px}
@media(max-width:700px){.stage.seal .letter{transform:translateY(92px);height:130px}}
.letter h3{font-size:13px;font-weight:600}
.letter p{font-size:13px;color:var(--muted);margin-top:6px;display:flex;justify-content:space-between}
.letter p b{color:var(--ink);font-weight:600}
.letter p.r b{color:var(--red)}
.to{position:absolute;left:0;right:0;bottom:26px;text-align:center;font-size:17px;z-index:4;color:var(--ink);pointer-events:none}
.to span{color:var(--muted)}
.to em{font-style:normal}
.to .car{display:inline-block;width:1px;height:18px;background:var(--red);vertical-align:-3px;margin-left:2px;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.sealdot{position:absolute;left:50%;top:266px;width:34px;height:34px;margin-left:-17px;border-radius:50%;background:var(--red);z-index:5;transform:scale(0);transition:transform .35s cubic-bezier(.3,1.6,.5,1) .7s;display:grid;place-items:center}
.sealdot::before{content:"";width:11px;height:6px;border:solid #fff;border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg)}
.stage.seal .sealdot{transform:scale(1)}
.stage.fly .env,.stage.fly .letter,.stage.fly .sealdot,.stage.fly .to{transform:translate(260px,-260px) rotate(12deg) scale(.6);opacity:0;transition:transform .9s cubic-bezier(.6,-0.2,.4,1),opacity .9s}
.formB{display:flex;gap:8px;max-width:470px;margin:28px auto 0}
.formB .btn{flex:none}
.note{margin-top:14px;font-size:13px;color:var(--muted);min-height:20px;text-align:center}
@media(max-width:700px){.stage{height:330px}.env{height:180px}.letter{height:170px;bottom:96px;left:18px;right:18px}.formB{flex-direction:column}.sealdot{top:236px}}
'''
B_BODY = f'''<section class="wrapB"><h1 class="lt" id="h">Where should we <b>send your brief</b><span class="k">?</span></h1>
<div class="stage" id="stage"><div class="env"><div class="back"></div><div class="flap"><svg viewBox="0 0 440 104" preserveAspectRatio="none"><path d="M1 1 L220 102 L439 1 Z" fill="#efece6" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg></div></div>
<div class="letter"><h3>Press brief \u00b7 Aloya CY</h3><p>Pages that mention you <b>10</b></p><p class="r">Places that fit you <b>5</b></p><p>First pitch, to HackerNoon <b>drafted</b></p></div>
<div class="env" style="pointer-events:none;z-index:2"><div class="front"><svg viewBox="0 0 440 200" preserveAspectRatio="none"><rect x="1" y="1" width="438" height="198" rx="5" fill="#F5F3EF"/><path d="M1 199 L220 104 L439 199" fill="#F5F3EF" stroke="#111" stroke-width="1.5"/><path d="M1 1 L1 199 L170 122 Z M439 1 L439 199 L270 122 Z" fill="#efece6" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg></div>
</div>
<span class="sealdot"></span><p class="to"><span>To </span><em id="to">your inbox</em><i class="car"></i></p></div>
<form class="formB" id="f" novalidate><input class="in" id="em" type="email" placeholder="Your email" autocomplete="email"><button class="btn">Send it to me</button></form>
<p class="note" id="note">Free. Your team keeps working while you check your inbox.</p></section>'''
B_JS = '''
$('#em').addEventListener('input',e=>{$('#to').textContent=e.target.value||'your inbox'});
$('#f').onsubmit=e=>{e.preventDefault();const v=$('#em').value.trim();if(!okEmail(v)){$('#note').textContent='That email doesn\\u2019t look right.';return}
 const s=$('#stage');s.classList.add('seal');$('.car').style.display='none';
 setTimeout(()=>{s.classList.add('fly')},RM?0:1500);
 setTimeout(()=>{$('#h').innerHTML='Sent. <b>Open the link</b> in your inbox<span class="k">.</span>';$('#f').style.visibility='hidden';$('#note').textContent='It went to '+v.replace(/</g,'')+'. Your brief opens right here.';},RM?0:2300);};
'''

# ---------------- C: Pitch on the desk ----------------
C_CSS = '''
.gridC{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:56px;max-width:1100px;margin:36px auto 0;align-items:start}
.sheet{border:1px solid var(--line);border-radius:16px;background:#fff;overflow:hidden}
.sheet .hd{padding:14px 24px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted);display:grid;gap:4px}
.sheet .hd b{color:var(--ink);font-weight:600}
.sheet .bd{padding:20px 24px 24px;font-size:17px;line-height:1.6;min-height:210px;position:relative}
.sheet .bd .w{opacity:0;transition:opacity .25s,filter .4s}
.sheet .bd .w.on{opacity:1}
.sheet .bd .w.lk{filter:blur(5px)}
.sheet .bd sup{color:var(--red);font-size:11px;margin-left:2px}
.sheet .ft{padding:12px 24px;border-top:1px solid var(--line);font-size:13px;color:var(--muted);display:flex;align-items:center;gap:8px}
.pen{display:inline-block;width:2px;height:18px;background:var(--red);vertical-align:-3px;margin-left:2px;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.side h2{font-size:28px;line-height:1.15;letter-spacing:-.02em;font-weight:300}
.side h2 b{font-weight:600}
.side p.b{margin-top:14px;color:var(--body);font-size:17px}
.side form{margin-top:24px;display:grid;gap:10px}
.side .btn{width:100%}
.note{margin-top:12px;font-size:13px;color:var(--muted);min-height:20px}
@media(max-width:900px){.gridC{grid-template-columns:1fr;gap:20px;margin-top:24px}.sheet .bd{font-size:15px;min-height:0;padding:16px 18px}.sheet .hd,.sheet .ft{padding:12px 18px}.side h2,.side p.b{display:none}.side form{margin-top:0}}
'''
C_BODY = f'''<section class="gridC"><div><h1 class="lt">Your first pitch is <b>being written</b><span class="k">.</span></h1>
<article class="sheet" style="margin-top:24px"><div class="hd"><span>To <b>HackerNoon editors</b></span><span>Subject <b>A technical story on unifying live transit data</b></span></div>
<div class="bd" id="bd"></div><div class="ft">{fav("aloya.cy")}Written only from your own words on aloya.cy</div></article></div>
<aside class="side"><h2>Read it, edit it, <b>send it</b><span class="k">.</span></h2><p class="b">Save your brief to see the full pitch and the 4 other places that fit you.</p>
<form id="f" novalidate><input class="in" id="em" type="email" placeholder="Your email" autocomplete="email"><button class="btn">Save my pitch</button></form><p class="note" id="note">Free. We email you a link, no password.</p></aside></section>'''
C_JS = '''
const P=__PITCH__, FREE=19;
const bd=$('#bd');const ws=P.split(' ');bd.innerHTML=ws.map((w,i)=>`<span class="w${i>=FREE?' lk':''}">${w}</span>`).join(' ')+(' <sup>1</sup>')+'<i class="pen" id="pen"></i>';
const spans=$$('#bd .w');let i=0;(function step(){if(i>=spans.length){$('#pen').remove();return}spans[i].classList.add('on');spans[i].after($('#pen'));i++;setTimeout(step,RM?0:(i<FREE?110:45))})();
$('#f').onsubmit=e=>{e.preventDefault();const v=$('#em').value.trim();if(!okEmail(v)){$('#note').textContent='That email doesn\\u2019t look right.';return}
 $$('#bd .w.lk').forEach((s,k)=>setTimeout(()=>s.classList.remove('lk'),RM?0:k*25));$('#note').innerHTML='Sent to <b style="color:#111">'+v.replace(/</g,'')+'</b>. Open the link to edit and send it.';};
'''.replace('__PITCH__', json.dumps(PITCH))

OUT = {
  'signin-a': page('A \u00b7 Sealed brief', A_CSS, A_BODY, A_JS),
  'signin-b': page('B \u00b7 Envelope', B_CSS, B_BODY, B_JS),
  'signin-c': page('C \u00b7 Pitch on the desk', C_CSS, C_BODY, C_JS),
}
for k, v in OUT.items():
    open(os.path.join(D, k + '.html'), 'w').write(v)
    print(k, len(v))
W = os.path.join(U, 'alive', 'lab', 'worker.js')
lines = open(W).read().split('\n')
i = next(n for n, l in enumerate(lines) if l.startswith('const PAGES='))
pages = json.loads(lines[i][len('const PAGES='):].rstrip(';'))
pages.update(OUT)
lines[i] = 'const PAGES=' + json.dumps(pages) + ';'
open(W, 'w').write('\n'.join(lines))
print('worker pages', list(pages))
