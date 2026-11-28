#!/usr/bin/env python3
"""Brief screen (step 4), three concepts built from the firm brief. Sam 2026-11-25 ~15:00.
A Report card (score hero + four tiles, sections stacked), B Diagnosis desk (diagnosis left, action rail right),
C Path (score, then an ordered path). All copy from firm.json (fetch.py snapshot). Lab routes diag-a/b/c.
Chrome copied from /v3: nav 76px, logo 26px, left-aligned step bar with red stroke ticks + red underline on current."""
import os, json, re, html
from datetime import datetime, timezone
D = os.path.dirname(os.path.abspath(__file__))
U = os.path.join(D, '..')
SNAP = json.load(open(os.path.join(D, 'firm.json')))
F = SNAP['firm']
EV = SNAP.get('evidence') or {}
SCAN = SNAP['scan_id']
SUBJ = SNAP.get('subject') or ''
X = html.escape
NOW = datetime.now(timezone.utc)

SC = F['score']
DIMS = [('findability', 'Findability'), ('proof', 'Proof'), ('story', 'Story'), ('authority', 'Authority')]
DIM = {k: SC['dimensions'][k] for k, _ in DIMS if k in SC.get('dimensions', {})}
NCHK = SC.get('checks_run') or sum(len(d.get('checks', [])) for d in DIM.values())
NOTE = f'From {NCHK} checks on public evidence. It measures what is verifiable today, not your odds of coverage.'
T = F.get('team') or {}
TEAM = f'{T["agents"]} agents worked through {T["steps"]} steps on this brief.' if T.get('agents') and T.get('steps') else ''
QS = [q for q in F.get('questions', []) if q.get('state', 'open') == 'open'][:4]
HB = F.get('holding_back') or []
FM = F.get('first_move') or {}
ST = F.get('stories') or []
PL = F.get('places') or {}
CONT = F.get('continuation') or {}
PLANS = CONT.get('plans') or [{'name': 'Starter', 'price_usd_month': 25}, {'name': 'Pro', 'price_usd_month': 100}]
TERMS = CONT.get('terms') or 'Buying does not guarantee coverage. Nothing is sent without your approval. Cancel anytime.'
UNLOCKS = CONT.get('unlocks') or ['We prepare submissions to the places that fit you.', 'You approve before anything is sent.']
CAT = {'award': ('Award', 'awards'), 'podcast': ('Podcast', 'podcasts'), 'journalist': ('Journalist', 'journalists'), 'press_outlet': ('Press', 'press outlets'),
       'grant_program': ('Grant', 'grants'), 'speaking_event': ('Speaking', 'speaking slots'), 'launch_showcase': ('Launch showcase', 'launch showcases'),
       'listing_directory': ('Directory', 'directories'), 'contributed_article': ('Guest article', 'guest article slots')}
def cat(c, plural=False): return CAT.get(c, (c.replace('_', ' ').capitalize(), c.replace('_', ' ') + 's'))[1 if plural else 0]
def host(u): return re.sub(r'^www\.', '', re.sub(r'^https?://', '', u or '').split('/')[0])
def deadline_dt(p):
    m = re.search(r'(\d{4}-\d{2}-\d{2})', p.get('deadline') or '')
    return datetime.fromisoformat(m.group(1)).replace(tzinfo=timezone.utc) if m else None

# ---- places: dedupe by name+url, show 3 open (best fit first, skip past deadlines, stale-year URLs, the first-move target, one per category)
seen, TEAMP = set(), []
for p in (PL.get('team') or []) + (PL.get('bank') or []):
    k = (p.get('name', '').lower(), (p.get('url') or '').rstrip('/'))
    if k not in seen: seen.add(k); TEAMP.append(p)
FMA = (FM.get('action') or '').lower()
def ok(p):
    d = deadline_dt(p)
    if d and d < NOW: return False
    y = re.search(r'/(20\d\d)\.|//(20\d\d)\.|/(20\d\d)/', p.get('url') or '')
    if y and int([g for g in y.groups() if g][0]) < NOW.year: return False
    return p.get('name', '').split(' (')[0].lower() not in FMA
ranked = sorted([p for p in TEAMP if ok(p)], key=lambda p: -(p.get('fit_score') or 0))
OPEN, cats = [], set()
for p in ranked:
    if p.get('category') in cats: continue
    OPEN.append(p); cats.add(p.get('category'))
    if len(OPEN) == 3: break
OPEN_IDS = {id(p) for p in OPEN}
LOCKED = [p for p in TEAMP if id(p) not in OPEN_IDS]
MATCHED = PL.get('matched_total') or len(TEAMP)
NMORE = max(MATCHED - len(OPEN), 0)
BYCAT = PL.get('by_category') or {}
CATLINE = ', '.join(f'{n} {cat(c, n != 1) if n != 1 else cat(c).lower()}' for c, n in sorted(BYCAT.items(), key=lambda kv: -kv[1]))
FM_PLACE = next((p for p in TEAMP if p.get('name', '').split(' (')[0].lower() in FMA and p.get('url')), None)

def srcs(ids):
    out, hs = [], set()
    for i in ids or []:
        u = (EV.get(i) or {}).get('url')
        if u and u not in hs: hs.add(u); out.append(u)
    return out[:3]

# ---------------------------------------------------------------- shared pieces
LOGO = 'https://prmonster.samueladu1970.workers.dev/a/prmonster-logo-transparent-onlight-1200.webp'
STEPS = '<ol class="steps" aria-label="Progress">' + ''.join(f'<li class="ok"><i>{i+1}</i><span>{n}</span></li>' for i, n in enumerate(['Scan', 'Sign in', 'Confirm'])) + '<li class="on" aria-current="step"><i>4</i><span>Brief</span></li></ol>'
LOCK = '<svg class="lk" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'

BASE = '''
:root{--ink:#111;--body:#3a3a3a;--muted:#6b6b6b;--line:#ececec;--field:#ddd;--tint:#fbfaf8;--red:#E8201B;--red-ink:#c91913;
--d:clamp(30px,2.8vw,40px);--b:18px;--s:14px;--gut:48px;--gap:96px;--e:cubic-bezier(.16,1,.3,1);--font:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media(max-width:760px){:root{--b:17px;--gut:20px;--gap:56px}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:var(--ink);font:400 var(--b)/1.55 var(--font);-webkit-font-smoothing:antialiased;overflow-wrap:break-word}
a{color:inherit}p,h1,h2,h3,ul,ol{margin:0}ul,ol{padding:0;list-style:none}button,textarea{font:inherit;color:inherit}
.wrap{max-width:calc(1120px + var(--gut)*2);margin:0 auto;padding:0 var(--gut)}
.nav{height:76px;display:flex;align-items:center;justify-content:space-between;gap:16px}.nav img{height:26px;width:auto;display:block}
.nav a.r{font-size:var(--s);text-decoration:none;min-height:44px;display:inline-flex;align-items:center}
.steps{margin-top:24px;display:flex;align-items:center;flex-wrap:wrap;row-gap:8px;font-size:var(--s);color:var(--muted)}
.steps li{display:flex;align-items:center;gap:8px}.steps li+li::before{content:"";width:24px;height:1px;background:#dcd9d4;margin:0 14px}
.steps i{font-style:normal;font-variant-numeric:tabular-nums;width:12px;height:14px;line-height:14px;display:inline-grid;place-items:center;color:var(--muted)}
.steps .ok{color:var(--ink)}.steps .ok i{font-size:0}.steps .ok i::before{content:"";width:10px;height:5px;border:solid var(--red);border-width:0 0 1.5px 1.5px;transform:rotate(-45deg)}
.steps .on{color:var(--ink);font-weight:600}.steps .on i{color:var(--red)}.steps .on span{text-decoration:underline;text-decoration-color:var(--red);text-decoration-thickness:1.5px;text-underline-offset:7px}
.d{font-size:var(--d);line-height:1.12;letter-spacing:-.03em;font-weight:400;text-wrap:balance}.d b{font-weight:600}
.s{font-size:var(--s);line-height:1.5}.m{color:var(--muted)}.bd{color:var(--body)}.w{font-weight:600}
.lnk{color:var(--ink);text-decoration:underline;text-decoration-color:rgba(17,17,17,.3);text-underline-offset:4px}.lnk:hover{color:var(--red-ink);text-decoration-color:var(--red)}
.btn{display:inline-flex;align-items:center;justify-content:center;height:52px;padding:0 28px;border-radius:999px;border:1px solid var(--red);background:var(--red);color:#fff;font-weight:600;font-size:var(--b);text-decoration:none;cursor:pointer;transition:background-color .2s}
.btn:hover{background:var(--red-ink);border-color:var(--red-ink)}.btn:active{transform:scale(.98)}
.btn.o{background:#fff;color:var(--ink);border-color:var(--ink)}.btn.o:hover{background:var(--ink);color:#fff}
.card{border:1px solid var(--line);border-radius:16px;background:#fff;padding:24px}
.sec{margin-top:var(--gap)}.sec>.d{margin-bottom:24px}
.col{max-width:720px}
/* score bar: one segment per check, width = its max points, fill = points earned */
.bar{display:flex;gap:4px;height:8px;margin-top:8px}.bar span{display:block;height:100%;border-radius:4px;background:#e6e3de;overflow:hidden}.bar span i{display:block;height:100%;background:var(--ink)}
/* checks */
details>summary{list-style:none;cursor:pointer}details>summary::-webkit-details-marker{display:none}
.tg{font-size:var(--s);text-decoration:underline;text-decoration-color:rgba(17,17,17,.3);text-underline-offset:4px;display:inline-flex;min-height:44px;align-items:center}
.tg:hover{color:var(--red-ink);text-decoration-color:var(--red)}
details[open] .tg .c::after{content:"Hide checks"}details:not([open]) .tg .c::after{content:attr(data-c)}
.chk{margin-top:8px}.chk li{padding:16px 0;border-top:1px solid var(--line)}.chk li:first-child{border-top:0;padding-top:8px}
.chk .hd{display:flex;justify-content:space-between;gap:16px;align-items:baseline}.chk .pt{flex:none;font-variant-numeric:tabular-nums}
.chk .fx{margin-top:4px}
/* questions */
.qs li+li{margin-top:24px}.qs label{display:block}.qs .why{margin-top:4px}
.qs textarea{display:block;width:100%;margin-top:8px;min-height:80px;padding:12px 16px;border:1px solid var(--field);border-radius:12px;background:#fff;resize:vertical;font-size:var(--b);line-height:1.5}
.qs textarea:focus{outline:0;border-color:var(--ink)}
.rs{margin-top:24px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}.rs .st{min-height:21px}
/* lists */
.hb li{padding:16px 0;border-top:1px solid var(--line)}.hb li:first-child{border-top:0;padding-top:0}.hb .why,.hb .fx{margin-top:4px}
.pl{display:grid;gap:16px}.pl .card>*+*{margin-top:8px}.pl .card .nm{margin-top:0}
.lock{position:relative;border:1px solid var(--line);border-radius:16px;background:var(--tint);overflow:hidden}
.lock .blur{filter:blur(5px);user-select:none;pointer-events:none;padding:24px}.lock .blur li+li{margin-top:16px}
.lock .ov{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:24px;background:rgba(251,250,248,.86)}
.lock .ov .t{display:flex;gap:8px;align-items:center}.lock .ov .t svg{flex:none}
.lock .ov p+p{margin-top:4px;max-width:520px}
.story .src{margin-top:16px;display:flex;flex-wrap:wrap;gap:4px 16px}
.story>*+*{margin-top:8px}
.fm .act{margin-top:8px}.fm .meta{margin-top:8px}
.plans{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:24px}
.plans .card{display:flex;flex-direction:column;gap:16px}.plans .btn{width:100%}
.un li{position:relative;padding-left:24px}.un li+li{margin-top:8px}.un li::before{content:"";position:absolute;left:4px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--ink)}
.terms{margin-top:16px}
.foot{margin:var(--gap) 0 96px;padding-top:24px;border-top:1px solid var(--line);display:flex;gap:16px 32px;flex-wrap:wrap;justify-content:space-between}
.tag{position:fixed;left:16px;bottom:12px;font-size:12px;color:var(--muted);background:#fff;padding:4px 8px;border:1px solid var(--line);border-radius:8px}
:focus-visible{outline:2px solid var(--red);outline-offset:3px;border-radius:6px}
.rise{animation:rise .5s var(--e) both}@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media(max-width:760px){.nav{height:64px}.nav img{height:22px}.steps{column-gap:16px}.steps li+li::before{display:none}.plans{grid-template-columns:1fr}.tag{display:none}.rs .btn{width:100%}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
'''
JS = '''
document.querySelectorAll('[data-rescore]').forEach(function(b){b.addEventListener('click',function(){
var f=b.closest('form'),n=0;f.querySelectorAll('textarea').forEach(function(t){if(t.value.trim())n++});
var st=f.querySelector('.st');st.textContent=n?('Lab preview. In the product this sends '+n+(n>1?' answers':' answer')+' to POST /api/scans/SCAN/answers and the firm rescores your brief.'):'Answer at least one question first.';});});
document.querySelectorAll('.tile').forEach(function(t){t.addEventListener('click',function(){var on=t.getAttribute('aria-expanded')!=='true';
document.querySelectorAll('.tile').forEach(function(o){o.setAttribute('aria-expanded','false');document.getElementById(o.getAttribute('aria-controls')).hidden=true});
if(on){t.setAttribute('aria-expanded','true');var p=document.getElementById(t.getAttribute('aria-controls'));p.hidden=false;
if(matchMedia('(max-width:1000px)').matches){t.after(p)}}})});
document.querySelectorAll('form').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault()})});
'''.replace('SCAN', SCAN)

def page(title, css, body):
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>{X(SUBJ)} brief \u00b7 {title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>{BASE}{css}</style></head><body>
<header class="wrap nav"><a href="#" aria-label="PRmonster home"><img src="{LOGO}" width="1200" height="198" alt="PRmonster"></a><a class="r" href="#">Your scans</a></header>
<main class="wrap">{STEPS}{body}
<footer class="foot s m"><span>{X(TEAM)}</span><a class="lnk" href="/brief-b">Review the pitch</a></footer></main>
<p class="tag">{title}</p><script>{JS}</script></body></html>'''

def h(txt, bold):  # section heading: regular text + one bold word
    return f'<h2 class="d">{X(txt)} <b>{X(bold)}</b></h2>'

def bar(dm):
    return '<span class="bar" aria-hidden="true">' + ''.join(f'<span style="flex:{c["max"]}"><i style="width:{100*c["points"]/c["max"]:.0f}%"></i></span>' for c in dm['checks']) + '</span>'

def checks(dm):
    li = []
    for c in sorted(dm['checks'], key=lambda c: c['points'] >= c['max']):
        fx = '' if c['points'] >= c['max'] else f'<p class="s fx">Fix: {X(c["fix"])}</p>'
        li.append(f'<li><p class="hd"><span>{X(c["label"])}</span><span class="s pt m">{c["points"]} of {c["max"]}</span></p><p class="s m">Found: {X(c["detail"])}</p>{fx}</li>')
    return '<ul class="chk">' + ''.join(li) + '</ul>'

def dim_details(k, name, dm, open_=False, head=None):
    n = len(dm['checks'])
    head = head or f'<p class="hd2"><span class="w">{name}</span><span class="m"> {dm["score"]} of {dm["max"]}</span></p>{bar(dm)}'
    return f'<div id="dim-{k}">{head}<details{" open" if open_ else ""}><summary class="tg"><span class="c" data-c="See the {n} checks"></span></summary>{checks(dm)}</details></div>'

def score_h1():
    return f'<h1 class="d">{X(SUBJ)} scores <b>{SC["total"]}</b> out of 100</h1>'

def questions(primary):
    if not QS: return ''
    li = ''.join(f'<li><label for="q{i}">{X(q["question"])}</label><p class="s m why">{X(q["why"])}</p><textarea id="q{i}" name="{X(q["id"])}" rows="2" placeholder="Your answer"></textarea></li>' for i, q in enumerate(QS))
    return f'<form class="qs" novalidate><ol>{li}</ol><div class="rs"><button class="btn{"" if primary else " o"}" type="button" data-rescore>Rescore</button><p class="s m st" aria-live="polite"></p></div></form>'

def holding():
    dn = dict(DIMS)
    return '<ul class="hb">' + ''.join(f'<li><p class="w">{X(x["issue"])}</p><p class="s bd why">{X(x["why"])}</p><p class="s fx">Fix: {X(x["fix"])} <span class="m">\u00b7 {dn.get(x.get("dimension"), "")}</span></p></li>' for x in HB) + '</ul>'

def first_move(card=True):
    if not FM: return ''
    lk = f' <a class="lnk" href="{X(FM_PLACE["url"])}" target="_blank" rel="noopener">Open {X(host(FM_PLACE["url"]))}</a>' if FM_PLACE else ''
    mins = f'About {FM["minutes"]} minutes' if FM.get('minutes') else ''
    return f'<div class="fm{" card" if card else ""}"><p class="act w">{X(FM["action"])}</p><p class="s m meta">{mins}{" \u00b7 " if mins and lk else ""}{lk}</p><p class="s bd" style="margin-top:8px">{X(FM.get("why", ""))}</p></div>'

def story_open(s):
    src = srcs(s.get('evidence_ids'))
    sl = ''.join(f'<a class="s lnk" href="{X(u)}" target="_blank" rel="noopener">{X(host(u) + "/" + u.split("/", 3)[3] if u.count("/") > 2 and u.split("/", 3)[3] else host(u))}</a>' for u in src)
    fits = ', '.join(cat(f).lower() for f in s.get('fits', []))
    return f'''<article class="card story"><h3 class="w">{X(s["title"])}</h3><p class="bd">{X(s["angle"])}</p><p class="s"><span class="w">Why now.</span> {X(s.get("why_now", ""))}</p>
<p class="s m">Fits {X(fits)}</p>{f'<p class="src">{sl}</p>' if sl else ''}<p class="s"><a class="lnk" href="/brief-b">Review the pitch</a></p></article>'''

def stories_locked():
    rest = ST[1:]
    if not rest: return ''
    n = len(rest)
    bl = ''.join(f'<li><p class="w">{X(s["title"])}</p><p class="s">{X(s["angle"])}</p></li>' for s in rest)
    return f'''<div class="lock"><ul class="blur" aria-hidden="true">{bl}</ul><div class="ov"><p class="t w">{LOCK}{n} more {"story is" if n == 1 else "stories are"} ready for you</p><p class="s bd">Subscribe and the firm writes {"it" if n == 1 else "them"} up with you.</p></div></div>'''

def agent_note(t):  # drop the agent's first-person asides that leaked into place copy (flagged in the report)
    return re.sub(r'\s*[:;,]?\s*I (?:did not|didn\'t|could not|couldn\'t|have not|haven\'t)[^.]*\.?', '.', t or '').replace('..', '.')
def place_card(p):
    dl = deadline_dt(p)
    meta = [cat(p.get('category'))]
    if dl: meta.append('Deadline ' + dl.strftime('%-d %b %Y'))
    if p.get('cost'): meta.append(p['cost'])
    return f'''<article class="card"><p class="nm w"><a class="lnk" href="{X(p.get("url") or "#")}" target="_blank" rel="noopener">{X(p["name"])}</a></p><p class="s m">{X(" \u00b7 ".join(meta))}</p>
<p class="s bd"><span class="w" style="color:var(--ink)">Why it fits.</span> {X(p.get("why", ""))}</p><p class="s bd"><span class="w" style="color:var(--ink)">How to submit.</span> {X(agent_note(p.get("how_to", "")))}</p></article>'''

def places_locked():
    if NMORE <= 0: return ''
    bl = ''.join(f'<li><p class="w">{X(p["name"])}</p><p class="s">{X(cat(p.get("category")))} \u00b7 {X((p.get("why") or "")[:110])}</p></li>' for p in LOCKED[:4])
    return f'''<div class="lock"><ul class="blur" aria-hidden="true">{bl}</ul><div class="ov"><p class="t w">{LOCK}{NMORE} more places fit you</p><p class="s bd">{NMORE} places take submissions like yours. Subscribe and we prepare and submit to them.</p></div></div>'''

def plans(primary):
    un = '<ul class="un s bd">' + ''.join(f'<li>{X(u)}</li>' for u in UNLOCKS) + '</ul>'
    cards = ''.join(f'<div class="card"><p><span class="w">{X(p["name"])}</span> <span class="m">${p["price_usd_month"]}/mo</span></p><a class="btn{"" if (primary and i == 0) else " o"}" href="#">Start {X(p["name"])}</a></div>' for i, p in enumerate(PLANS))
    return f'{un}<div class="plans">{cards}</div><p class="s m terms">{X(TERMS)}</p>'

CATS_P = f'<p class="s m" style="margin-bottom:24px">{MATCHED} places matched: {X(CATLINE)}.</p>' if CATLINE else ''

# ================================================================ A: Report card
A_CSS = '''
.hero{margin-top:48px}.hero .hl{margin-top:16px;max-width:720px}.hero .nt{margin-top:8px}
.tiles{margin-top:48px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;align-items:start}
.tile{display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:inherit}.tile:hover{border-color:#cfcbc4}.tile[aria-expanded=true]{border-color:var(--ink)}
.tile .hd2{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.tile .tg{margin-top:8px}
.tile[aria-expanded=true] .tg .c::after{content:"Hide checks"}.tile[aria-expanded=false] .tg .c::after{content:attr(data-c)}
.pan{grid-column:1/-1}.pan .chk{display:grid;grid-template-columns:1fr 1fr;column-gap:48px}.pan .chk li:nth-child(2){border-top:0;padding-top:8px}
@media(max-width:760px){.pan .chk{grid-template-columns:1fr}.pan .chk li:nth-child(2){border-top:1px solid var(--line);padding-top:16px}}
@media(max-width:1000px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.tiles{gap:8px;margin-top:32px}.tile.card{padding:16px}.tile .hd2{flex-direction:column;gap:0}.hero{margin-top:40px}}
.two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px;align-items:start}
@media(max-width:900px){.two{grid-template-columns:1fr;gap:var(--gap)}.two>.sec{margin-top:0}}
.st2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}.st2 .lock{display:flex}.st2 .lock .ov{position:absolute}
@media(max-width:760px){.st2{grid-template-columns:1fr}}
.pl3{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:1000px){.pl3{grid-template-columns:1fr}}
'''
def a_body():
    tiles = ''.join(f'<button class="card tile" type="button" aria-expanded="false" aria-controls="p-{k}"><span class="hd2"><span class="w">{n}</span><span class="m">{DIM[k]["score"]} of {DIM[k]["max"]}</span></span>{bar(DIM[k])}<span class="tg"><span class="c" data-c="See the {len(DIM[k]["checks"])} checks"></span></span></button>' for k, n in DIMS if k in DIM)
    tiles += ''.join(f'<div class="card pan" id="p-{k}" hidden><p class="w">{n} · {DIM[k]["score"]} of {DIM[k]["max"]}</p>{checks(DIM[k])}</div>' for k, n in DIMS if k in DIM)
    return f'''<section class="hero rise">{score_h1()}<p class="hl bd">{X(F.get("headline", ""))}</p><p class="s m nt">{X(NOTE)}</p>
<div class="tiles">{tiles}</div></section>
<section class="sec col">{h("Answer these and we", "rescore")}{questions(True)}</section>
<div class="two"><section class="sec">{h("What\u2019s holding you", "back")}{holding()}</section>
<section class="sec">{h("Your first", "move")}{first_move()}</section></div>
<section class="sec">{h("Stories you can", "tell")}<div class="st2">{story_open(ST[0]) if ST else ""}{stories_locked()}</div></section>
<section class="sec">{h("Where you", "belong")}{CATS_P}<div class="pl pl3">{"".join(place_card(p) for p in OPEN)}</div><div style="margin-top:16px">{places_locked()}</div></section>
<section class="sec col">{h("Let the firm run this", "for you")}{plans(False)}</section>'''

# ================================================================ B: Diagnosis desk
B_CSS = '''
.desk{margin-top:48px;display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:64px;align-items:start}
.rail{display:flex;flex-direction:column;gap:16px}
.rail .card>h2{font-size:var(--b);font-weight:600;margin-bottom:16px}
.diag .hl{margin-top:16px}.diag .sum{margin-top:16px}.diag .nt{margin-top:8px}
.dims{margin-top:48px}.dims details{padding:16px 0;border-top:1px solid var(--line)}.dims details:last-child{border-bottom:1px solid var(--line)}
.dims .hd2{display:flex;justify-content:space-between;gap:16px}
.diag .hbx{margin-top:64px}.diag .hbx>.d{margin-bottom:24px}
.below{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:64px;align-items:start}
.rail .plans{grid-template-columns:1fr;gap:8px}.rail .plans .card{flex-direction:row;align-items:center;justify-content:space-between;padding:16px}.rail .plans .btn{width:auto;height:44px;padding:0 20px;font-size:var(--s)}
.below .pl{grid-template-columns:1fr}
.rail .qs textarea{min-height:64px}.rail .qs li+li{margin-top:16px}
@media(max-width:1000px){.desk{display:flex;flex-direction:column;gap:0}.rail{display:contents}.diag{order:1}.r1{order:2;margin-top:var(--gap)}.r2{order:3;margin-top:16px}.below{order:4}.r3{order:5;margin-top:var(--gap)}
.below{display:flex;flex-direction:column;gap:0}}
'''
def b_body():
    worst = min(DIM, key=lambda k: DIM[k]['score'] / DIM[k]['max']) if DIM else None
    dims = ''.join(dim_details(k, n, DIM[k], open_=(k == worst)) for k, n in DIMS if k in DIM)
    return f'''<div class="desk">
<div class="diag rise">{score_h1()}<p class="hl bd">{X(F.get("headline", ""))}</p><p class="s bd sum">{X(F.get("summary", ""))}</p><p class="s m nt">{X(NOTE)}</p>
<div class="dims">{dims}</div>
<section class="hbx">{h("What\u2019s holding you", "back")}{holding()}</section></div>
<aside class="rail rise" style="animation-delay:.08s">
<div class="card r1"><h2>Your first move</h2>{first_move(False)}</div>
<div class="card r2"><h2>Answer and we rescore</h2>{questions(False)}</div>
<div class="card r3"><h2>Let the firm run this for you</h2>{plans(True)}</div></aside>
<div class="below"><section class="sec">{h("Stories you can", "tell")}<div class="pl">{story_open(ST[0]) if ST else ""}{stories_locked()}</div></section>
<section class="sec">{h("Where you", "belong")}{CATS_P}<div class="pl">{"".join(place_card(p) for p in OPEN)}{places_locked()}</div></section></div>
</div>'''

# ================================================================ C: Path
C_CSS = '''
.top{margin-top:48px;max-width:760px}.top .hl{margin-top:16px}.top .nt{margin-top:8px}
.subs{margin-top:24px;display:flex;flex-wrap:wrap;gap:8px}
.subs a{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 16px;border:1px solid var(--line);border-radius:999px;text-decoration:none;font-size:var(--s)}
.subs a:hover{border-color:var(--ink)}
.path{margin-top:var(--gap);counter-reset:p}
.path>li{position:relative;display:grid;grid-template-columns:48px minmax(0,1fr);gap:0 24px;padding-bottom:var(--gap)}
.path>li::before{counter-increment:p;content:counter(p);width:48px;height:48px;border:1px solid var(--ink);border-radius:50%;display:grid;place-items:center;font-size:var(--s);font-weight:600;background:#fff;position:relative;z-index:1}
.path>li::after{content:"";position:absolute;left:24px;top:48px;bottom:0;width:1px;background:var(--line)}
.path>li:last-child::after{display:none}.path>li:last-child{padding-bottom:0}
.path .bd0{min-width:0}.path .bd0>.d{margin:4px 0 24px}
.grp{max-width:760px}.grp+.grp{margin-top:32px}.grp .gh{display:flex;justify-content:space-between;gap:16px}
.grp .hb{margin-top:16px}
.pl2{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:1000px){.pl2{grid-template-columns:1fr}}
.stc{display:grid;gap:16px;max-width:760px}.path .qs,.path .fm{max-width:720px}
@media(max-width:760px){.path>li{grid-template-columns:32px minmax(0,1fr);gap:0 16px}.path>li::before{width:32px;height:32px}.path>li::after{left:16px;top:32px}.path .bd0>.d{margin-top:0}}
'''
def c_body():
    subs = ''.join(f'<a href="#dim-{k}"><span class="w">{n}</span><span class="m">{DIM[k]["score"]} of {DIM[k]["max"]}</span></a>' for k, n in DIMS if k in DIM)
    dn = dict(DIMS)
    grps = []
    for k, n in DIMS:
        if k not in DIM: continue
        dm = DIM[k]
        hbk = [x for x in HB if x.get('dimension') == k]
        hbh = ('<ul class="hb">' + ''.join(f'<li><p class="w">{X(x["issue"])}</p><p class="s bd why">{X(x["why"])}</p><p class="s fx">Fix: {X(x["fix"])}</p></li>' for x in hbk) + '</ul>') if hbk else ''
        head = f'<p class="gh"><span class="w">{n}</span><span class="m">{dm["score"]} of {dm["max"]}</span></p>{bar(dm)}{hbh}'
        grps.append(f'<div class="grp">{dim_details(k, n, dm, open_=not hbk, head=head)}</div>')
    steps = [
        (h("Answer and we", "rescore"), questions(True)),
        (h("Fix what\u2019s holding you", "back"), ''.join(grps)),
        (h("Your first", "move"), first_move()),
        (h("Where you", "belong"), CATS_P + f'<div class="pl pl2">{"".join(place_card(p) for p in OPEN)}</div><div style="margin-top:16px">{places_locked()}</div>'),
        (h("Stories you can", "tell"), f'<div class="stc">{story_open(ST[0]) if ST else ""}{stories_locked()}</div>'),
        (h("Let the firm run this", "for you"), f'<div style="max-width:720px">{plans(False)}</div>'),
    ]
    li = ''.join(f'<li><div class="bd0">{hh}{body}</div></li>' for hh, body in steps)
    return f'''<section class="top rise">{score_h1()}<p class="hl bd">{X(F.get("headline", ""))}</p><p class="s m nt">{X(NOTE)}</p><nav class="subs" aria-label="Sub-scores">{subs}</nav></section>
<ol class="path rise" style="animation-delay:.08s">{li}</ol>'''

OUT = {'diag-a': page('A \u00b7 Report card', A_CSS, a_body()), 'diag-b': page('B \u00b7 Diagnosis desk', B_CSS, b_body()), 'diag-c': page('C \u00b7 Path', C_CSS, c_body())}
for k, v in OUT.items():
    open(os.path.join(D, k + '.html'), 'w').write(v); print(k, len(v))
print('scan', SCAN, 'open places', [p['name'] for p in OPEN], 'more', NMORE)
Wk = os.path.join(U, 'alive', 'lab', 'worker.js')
lines = open(Wk).read().split('\n')
i = next(n for n, l in enumerate(lines) if l.startswith('const PAGES='))
pages = json.loads(lines[i][len('const PAGES='):].rstrip(';')); pages.update(OUT)
lines[i] = 'const PAGES=' + json.dumps(pages) + ';'
open(Wk, 'w').write('\n'.join(lines)); print('worker pages', list(pages))
