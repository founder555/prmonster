#!/usr/bin/env python3
"""Alive prototypes: Galley, Orbit, Tuning. Real data from aloya.cy scan bb1e279e + aloya.cy pages (fetched 2026-11-25).
Each page inlines fonts + favicons so it works standalone. Output: <name>.html"""
import os, re, base64, json
D = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(D, '..', 'concepts-ink')

def b64(p, mime):
    return f'data:{mime};base64,' + base64.b64encode(open(p, 'rb').read()).decode()

css = open(os.path.join(SRC, 'fonts/fonts.css')).read()
keep = ('Newsreader', 'Instrument Sans', 'IBM Plex Mono', 'Instrument Serif')
blocks = re.findall(r'@font-face\s*{[^}]*}', css)
FONTS = ''
for b in blocks:
    fam = re.search(r"font-family: '([^']+)'", b).group(1)
    if fam not in keep: continue
    u = re.search(r'url\(([^)]+)\)', b).group(1)
    FONTS += b.replace(u, b64(os.path.join(SRC, u), 'font/woff2')) + '\n'
FAV = {f[:-4]: b64(os.path.join(SRC, 'fav', f), 'image/png') for f in os.listdir(os.path.join(SRC, 'fav'))}

DATA = {
  'subject': 'Aloya CY', 'site': 'aloya.cy',
  'sources': [
    {'id': 1, 'd': 'aloya.cy', 'path': 'aloya.cy', 'kind': 'own', 'q': 'Pick a route. Aloya reads the operator\u2019s timetable, works out the next departure and shows what you\u2019ll actually pay.'},
    {'id': 2, 'd': 'aloya.cy', 'path': 'aloya.cy/vision', 'kind': 'own', 'q': 'Cyprus has buses, coaches, scooters, bikes, shuttles, EV chargers and a national traffic feed. What it doesn\u2019t have is one trustworthy way to use all of it.'},
    {'id': 3, 'd': 'aloya.cy', 'path': 'aloya.cy/cyprus-bus-app', 'kind': 'own', 'q': 'Built for the rider standing at a limestone bench at 17:42, not the analyst at a desk.'},
    {'id': 4, 'd': 'aloya.cy', 'path': 'aloya.cy/about', 'kind': 'own', 'q': 'AI mobility software for Cyprus, starting with the calmest way to ride the bus.'},
    {'id': 5, 'd': 'aloya.cy', 'path': 'aloya.cy/download', 'kind': 'own', 'q': 'Free, bilingual, and ready the first time you open it, with no account to set up.'},
    {'id': 6, 'd': 'lumo.to', 'path': 'lumo.to', 'kind': 'mention', 'q': 'Lumo\u2019s October 2026 Cyprus guide lists Aloya among the transport apps locals use.'},
    {'id': 7, 'd': 'tourism.com.de', 'path': 'tourism.com.de', 'kind': 'mention', 'q': 'A Spanish travel site cites aloya.cy for the \u20ac1.50 Route 425 airport fare.'},
  ],
  'places': [
    {'d': 'hackernoon.com', 'name': 'HackerNoon', 'fit': 'Good fit', 'why': 'A technical story on unifying live transit data'},
    {'d': 'sifted.eu', 'name': 'Sifted', 'fit': 'Stretch', 'why': 'European startups building infrastructure'},
    {'d': '', 'name': 'MaaS Europe 2027', 'fit': 'Good fit', 'why': 'Speaker slot', 'locked': True},
    {'d': '', 'name': 'Navigate Mobility', 'fit': 'Stretch', 'why': 'Speaker slot', 'locked': True},
    {'d': '', 'name': 'Smart Mobility and GIS', 'fit': 'Stretch', 'why': 'Conference talk', 'locked': True},
  ],
  'pitch': 'We build AI mobility software for Cyprus, with one goal: a single, trustworthy mobility layer for the whole island. Our rider app brings every bus, bike and scooter into one bilingual map, free in the browser. For HackerNoon, we\u2019d propose a technical piece on how we join live data from every operator.',
}

BASE_CSS = FONTS + '''
*{box-sizing:border-box;margin:0;padding:0} a{color:inherit;text-decoration:none} button{font:inherit;border:0;background:none;color:inherit;cursor:pointer}
html,body{height:100%;overflow:hidden}
body{font-family:'Instrument Sans',sans-serif;-webkit-font-smoothing:antialiased}
.serif{font-family:'Newsreader',serif} .mono{font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
.fav{width:14px;height:14px;border-radius:2px;vertical-align:-2px;margin-right:7px}
.bar{height:56px;display:flex;align-items:center;justify-content:space-between;padding:0 32px}
.wm{font-family:'Newsreader',serif;font-weight:600;font-size:20px}
.cta{background:#E8201B;color:#fff;font-weight:600;font-size:15px;padding:12px 18px;border-radius:3px}
.cta:focus-visible,.lnk:focus-visible{outline:2px solid #E8201B;outline-offset:3px}
.lnk{font-size:15px;text-decoration:underline;text-underline-offset:3px}
.replay{font-size:13px;text-decoration:underline;text-underline-offset:3px;opacity:.7}
'''
ENGINE = '''
const DATA=__DATA__, FAV=__FAV__;
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=s=>document.querySelector(s), el=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e};
const fav=d=>d&&FAV[d]?`<img class="fav" src="${FAV[d]}" alt="">`:'';
const sleep=ms=>new Promise(r=>setTimeout(r,RM?0:ms));
async function type(node,text,speed=16){ if(RM){node.textContent=text;return} node.textContent='';
  for(const w of text.split(/(\\s+)/)){node.textContent+=w; await sleep(speed*Math.max(1,w.length/2));}}
let T0=performance.now(), clockOn=true;
function clock(){ if(!clockOn)return; const s=Math.floor((performance.now()-T0)/1000); const c=$('#clock'); if(c)c.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); requestAnimationFrame(clock)}
'''

def page(title, css, body, js):
    eng = ENGINE.replace('__DATA__', json.dumps(DATA)).replace('__FAV__', json.dumps(FAV))
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title><style>{BASE_CSS}{css}</style></head><body>{body}<script>{eng}{js}</script></body></html>'

import galley, orbit, tuning
for mod in (galley, orbit, tuning):
    t, c, b, j = mod.parts()
    open(os.path.join(D, mod.__name__ + '.html'), 'w').write(page(t, c, b, j))
    print(mod.__name__, 'ok')
