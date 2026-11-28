#!/usr/bin/env python3
"""Brief + actions screen (step 4), three concepts. Sam 2026-11-25 12:56.
A Desk (brief left, first move right), B The letter (pitch is the hero), C The plan (moves in order).
All content from the real Aloya brief (scan bb1e279e, briefs.json). Lab routes brief-a/b/c."""
import os, json, re, html
D = os.path.dirname(os.path.abspath(__file__))
U = os.path.join(D, '..')
c = json.load(open(os.path.join(D, 'briefs.json')))[0]['content']
g, s = c['strategy'], c['sections']
E = {e['evidence_id']: e for k in ['identity', 'coverage', 'presence', 'work'] for e in s.get(k, [])}
UU = r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
def tidy(t): return re.sub(r'\s+', ' ', re.sub(r',?\s*as evidenced by[^.]*', '', re.sub(r'\s*\((?:' + UU + r'[ ,]*)+[^)]*\)', '', re.sub(r'\s*\[' + UU + r'\]', '', t or '')))).strip()
def host(u): return re.sub(r'^www\.', '', re.sub(r'^https?://', '', u or '').split('/')[0])
def srcs(ids):
    seen, out = set(), []
    for i in ids or []:
        e = E.get(i)
        if e and e.get('url') and host(e['url']) not in seen: seen.add(host(e['url'])); out.append((e['url'], host(e['url'])))
    return out[:3]
X = html.escape
SUBJ = c['subject']
OWN = ('Aloya joins the bus, the bike share, the shuttle and the walk into one plan, with one price and one map.', 'aloya.cy')
READY = 'All 5 things journalists look for are already public. You\u2019re ready to be pitched.'
ANG = [(tidy(a['headline']), tidy(a['why']), srcs(a.get('evidence_ids'))) for a in g['directions'][:3]]
DST = [dict(name=d['name'], url=d.get('url'), why=tidy(d.get('fit_reason')), needs=tidy(d.get('missing_proof')), src=srcs(d.get('evidence_ids'))) for d in g['destinations'][:3]]
MEN = [('lumo.to', 'Lists Aloya among the transport apps locals use.', 'https://lumo.to/guides/cyprus-local-apps-guide'),
       ('tourism.com.de', 'Cites aloya.cy for the \u20ac1.50 Route 425 airport fare.', 'https://tourism.com.de/es/como-llegar-desde-larnaca-a-limassol-en-5-maneras')]
NM = g['next_move']
P = c['pitch']
PSUBJ = P['subject']
CITES = {x['evidence_id']: x['url'] for x in P.get('cites', [])}
# Pitch body as sentences, each carrying the sources it cites.
def pitch_parts():
    paras = []
    for para in P['body'].split('\n\n'):
        sents = re.findall(r'(.+?[.:](?:\s*\[' + UU + r'\])*)(?=\s+[A-Z\u2014\[]|\s*$)', para.strip(), re.S) or [para]
        out = []
        for t in sents:
            ids = re.findall(UU, t)
            txt = re.sub(r'\s*\[' + UU + r'\]', '', t).strip()
            urls = []
            for i in ids:
                u = CITES.get(i) or (E.get(i) or {}).get('url')
                if u and host(u) not in [host(x) for x in urls]: urls.append(u)
            out.append((txt, urls))
        paras.append(out)
    return paras
PP = pitch_parts()
def fill(t):  # placeholders the founder fills in
    t = X(t)
    t = t.replace('[Founder name]', '<span class="fillin" contenteditable="true" data-ph="Your name"></span>')
    return re.sub(r'\[([^\]]{12,})\]', r'<span class="fillin wide" contenteditable="true">\1</span>', t)

def fav(d): return f'<span class="fav" aria-hidden="true"><img alt="" src="https://www.google.com/s2/favicons?sz=64&domain={d}"></span>'
def srcline(ss): return '<span class="srcs">' + ''.join(f'<a href="{X(u)}" target="_blank" rel="noopener">{fav(h)}{X(h)}</a>' for u, h in ss) + '</span>'
LOGO = '/a/prmonster-logo-transparent-onlight-1200.webp'
LAB_LOGO = 'https://prmonster.samueladu1970.workers.dev' + LOGO
STEPS = '<ol class="steps" aria-label="Progress">' + ''.join(f'<li class="ok"><i>{i+1}</i><span>{n}</span></li>' for i, n in enumerate(['Scan', 'Sign in', 'Confirm'])) + '<li class="on" aria-current="step"><i>4</i><span>Brief</span></li></ol>'

BASE = '''
:root{--ink:#111;--body:#3a3a3a;--muted:#6b6b6b;--line:#ececec;--cream:#F5F3EF;--red:#E8201B;--red-ink:#c91913;--b:18px;--s:14px;--gut:48px;--e:cubic-bezier(.16,1,.3,1);--font:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media(max-width:760px){:root{--b:17px;--gut:20px}}
*{box-sizing:border-box}body{margin:0;background:#fff;color:var(--ink);font:400 var(--b)/1.55 var(--font);-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
a{color:inherit}p{margin:0}h1,h2,h3{margin:0}
.wrap{max-width:calc(1120px + var(--gut)*2);margin:0 auto;padding:0 var(--gut)}
.nav{height:76px;display:flex;align-items:center;justify-content:space-between;gap:16px}.nav img{height:26px;width:auto;display:block}.nav .who{font-size:var(--s);color:var(--muted)}
.steps{list-style:none;margin:8px 0 0;padding:0;display:flex;justify-content:center;align-items:center;flex-wrap:wrap;row-gap:8px;font-size:var(--s);color:var(--muted)}
.steps li{display:flex;align-items:center;gap:8px}.steps li+li::before{content:"";width:24px;height:1px;background:#dcd9d4;margin:0 14px}
.steps i{font-style:normal;width:12px;height:14px;line-height:14px;display:inline-grid;place-items:center}
.steps .ok{color:var(--ink)}.steps .ok i{font-size:0}.steps .ok i::before{content:"";width:10px;height:5px;border:solid var(--red);border-width:0 0 1.5px 1.5px;transform:rotate(-45deg)}
.steps .on{color:var(--ink);font-weight:600}.steps .on i{color:var(--red)}.steps .on span{text-decoration:underline;text-decoration-color:var(--red);text-decoration-thickness:1.5px;text-underline-offset:7px}
.lt{font-size:clamp(32px,3.6vw,48px);line-height:1.08;letter-spacing:-.03em;font-weight:300;text-wrap:balance}.lt b,.lt .k{font-weight:600}.k{color:var(--red)}
.sub{margin-top:16px;color:var(--body);max-width:600px}
.m{color:var(--muted)}.sm{font-size:var(--s);line-height:1.5}
.q{background:linear-gradient(var(--red),var(--red)) no-repeat 0 100%/100% 1.5px}
.fav{flex:none;width:18px;height:18px;border-radius:50%;background:var(--cream);display:inline-grid;place-items:center;overflow:hidden;vertical-align:-4px}.fav img{width:14px;height:14px;display:block}
.srcs{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:8px;font-size:var(--s);color:var(--muted)}.srcs a{display:inline-flex;gap:8px;align-items:center;text-decoration:none}.srcs a:hover{color:var(--ink)}
.btn{display:inline-flex;align-items:center;justify-content:center;height:52px;padding:0 28px;border-radius:999px;border:0;background:var(--red);color:#fff;font:600 var(--b) var(--font);text-decoration:none;cursor:pointer;transition:background-color .2s}.btn:hover{background:var(--red-ink)}
.tl{font-size:var(--s);color:var(--ink);text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(17,17,17,.25)}
.card{border:1px solid var(--line);border-radius:16px;background:#fff}
.fillin{display:inline;border-bottom:1.5px dashed var(--red);color:var(--ink);outline:0;padding:0 2px;background:#fdf6f5}
.fillin:empty::before{content:attr(data-ph);color:var(--red)}
.lock{display:flex;align-items:center;gap:8px;color:var(--muted)}
.rise{animation:rise .6s var(--e) both}@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
:focus-visible{outline:2px solid var(--red);outline-offset:3px;border-radius:6px}
.tag{position:fixed;left:16px;bottom:12px;font-size:12px;color:var(--muted);background:#fff;padding:4px 8px;border:1px solid var(--line);border-radius:8px}
section.hd{text-align:center}section.hd .sub{margin-left:auto;margin-right:auto}
@media(max-width:760px){section.hd{text-align:left}section.hd .sub{margin-left:0}.steps{column-gap:16px;justify-content:flex-start}.steps li+li::before{display:none}.nav .who{display:none}.tag{display:none}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
'''
def page(title, css, body, js=''):
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>{title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{BASE}{css}</style></head><body><div class="wrap">
<header class="nav"><img src="{LAB_LOGO}" alt="PRmonster"><span class="who">samuel@aloya.cy</span></header>
{STEPS}{body}</div><p class="tag">{title}</p>
<script>{js}</script></body></html>'''

def pitch_html(mark=False):
    out = []
    for para in PP:
        ps = []
        for t, urls in para:
            t2 = fill(t)
            if mark and urls:
                n = ' '.join(f'<a class="cite" href="{X(u)}" target="_blank" rel="noopener">{X(host(u))}</a>' for u in urls)
                ps.append(f'<span class="cs"><span class="q">{t2}</span><span class="cn">{n}</span></span>')
            else: ps.append(t2)
        out.append('<p>' + ' '.join(ps) + '</p>')
    return ''.join(out)

d0, d1 = DST[0], DST[1]

# ---------------- A: Desk ----------------
A_CSS = '''
.hd{margin-top:40px}
.grid{margin-top:40px;display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:56px;align-items:start}
.doc .row{padding:24px 0;border-top:1px solid var(--line)}
.doc .row:first-child{border-top:0;padding-top:0}
.doc h2{font-size:var(--s);font-weight:600;color:var(--muted);margin-bottom:12px}
.ang+.ang{margin-top:20px}.ang h3{font-size:var(--b);font-weight:600;line-height:1.35}.ang p{margin-top:6px;color:var(--body)}
.men p{display:flex;gap:8px;align-items:center}.men p+p{margin-top:8px}.men a{text-decoration:none}
.side{position:sticky;top:24px}
.move{padding:24px}
.move .k2{font-size:var(--s);color:var(--muted)}
.move h2{font-size:22px;font-weight:600;letter-spacing:-.01em;line-height:1.3;margin-top:8px}
.move .to{display:flex;gap:8px;align-items:center;margin-top:16px;font-size:var(--s);color:var(--muted)}
.move .pv{margin-top:12px;font-size:var(--s);color:var(--body);line-height:1.6;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
.move .btn{width:100%;margin-top:24px}
.move .then{margin-top:24px;padding-top:16px;border-top:1px solid var(--line);font-size:var(--s);color:var(--muted)}
.move .then b{color:var(--ink);font-weight:600}
@media(max-width:900px){.grid{grid-template-columns:1fr;gap:32px}.side{position:static;order:-1}}
'''
def a_body():
    angs = ''.join(f'<div class="ang"><h3>{X(h)}</h3><p class="sm">{X(w)}</p>{srcline(ss)}</div>' for h, w, ss in ANG)
    men = ''.join(f'<p class="sm"><a href="{X(u)}" target="_blank" rel="noopener">{fav(d)}</a>{X(t)}</p>' for d, t, u in MEN)
    places = ''.join(f'<div class="ang"><h3>{X(d["name"])}</h3><p class="sm">{X(d["why"])}</p><p class="sm m" style="margin-top:6px">Needs: {X(d["needs"])}</p></div>' for d in DST[:2])
    places += '<p class="sm lock" style="margin-top:20px">1 more place matched for you, on Starter</p>'
    return f'''<section class="hd rise"><h1 class="lt">Your press brief, <b>{X(SUBJ)}</b><span class="k">.</span></h1>
<p class="sub">Everything below links to the page it came from. Your first move is already drafted.</p></section>
<div class="grid"><article class="doc rise" style="animation-delay:.08s">
<div class="row"><h2>In your words</h2><p><span class="q">\u201c{X(OWN[0])}\u201d</span></p>{srcline([("https://aloya.cy", "aloya.cy")])}</div>
<div class="row"><h2>Your strongest angles</h2>{angs}</div>
<div class="row men"><h2>Already mentions you</h2>{men}</div>
<div class="row"><h2>Where you could be featured</h2>{places}</div>
<div class="row"><h2>Ready to be pitched?</h2><p class="sm">{X(READY)}</p></div>
</article>
<aside class="side rise" style="animation-delay:.16s"><div class="card move"><p class="k2">Your first move</p><h2>Pitch {X(d0["name"])}: \u201c{X(PSUBJ)}\u201d</h2>
<p class="to">{fav(host(d0["url"]))}To {X(d0["name"])} \u00b7 draft ready</p>
<p class="pv">{X(tidy(P["body"]).split(" For HackerNoon")[0])}</p>
<a class="btn" href="/brief-b">Review the pitch</a>
<p class="then">Then: <b>{X(NM["action"])}</b></p></div></aside></div>'''

# ---------------- B: The letter ----------------
B_CSS = '''
.hd{margin:40px auto 0;max-width:760px}
.letter{margin:32px auto 0;max-width:760px;padding:40px 48px}
.meta{display:grid;grid-template-columns:72px 1fr;row-gap:8px;font-size:var(--s);padding-bottom:20px;border-bottom:1px solid var(--line)}
.meta dt{color:var(--muted)}.meta dd{margin:0;display:flex;gap:8px;align-items:center}
.meta dd b{font-weight:600}
.body{margin-top:24px;color:var(--ink)}
.body p+p{margin-top:16px}
.cs{position:relative}
.cn{font-size:12px;color:var(--muted);margin-left:4px;white-space:nowrap}
.cn a{text-decoration:none;color:var(--red)}.cn a+a::before{content:" \u00b7 ";color:var(--muted)}
.cn a:hover{text-decoration:underline}
.act{margin-top:32px;display:flex;align-items:center;gap:24px;flex-wrap:wrap}
.why{margin:48px auto 0;max-width:760px;display:grid;grid-template-columns:1fr 1fr;gap:32px;padding-top:24px;border-top:1px solid var(--line)}
.why h2{font-size:var(--s);font-weight:600;color:var(--muted);margin-bottom:8px}
.why .alt{display:flex;gap:8px;align-items:center;font-weight:600}
@media(max-width:760px){.letter{padding:24px 20px}.why{grid-template-columns:1fr}.act .btn{width:100%}}
'''
def b_body():
    return f'''<section class="hd rise"><h1 class="lt">Your first pitch is <b>written</b><span class="k">.</span></h1>
<p class="sub">Every claim in it is underlined and comes from a page about you. Fill in the two red parts, then send it.</p></section>
<article class="card letter rise" style="animation-delay:.08s"><dl class="meta"><dt>To</dt><dd>{fav(host(d0["url"]))}<b>{X(d0["name"])}</b></dd><dt>Subject</dt><dd>{X(PSUBJ)}</dd></dl>
<div class="body">{pitch_html(True)}</div>
<div class="act"><a class="btn" href="{X(d0["url"])}" target="_blank" rel="noopener">Use this pitch</a><a class="tl" href="javascript:history.back()">Back to your brief</a></div></article>
<section class="why rise" style="animation-delay:.16s"><div><h2>Why {X(d0["name"])}</h2><p class="sm">{X(d0["why"])}</p></div>
<div><h2>Also fits you</h2><p class="alt sm">{fav(host(d1["url"]))}{X(d1["name"])}</p><p class="sm" style="margin-top:4px;color:var(--body)">{X(d1["why"])}</p></div></section>'''

# ---------------- C: The plan ----------------
C_CSS = '''
.hd{margin-top:40px}
.grid{margin-top:40px;display:grid;grid-template-columns:320px minmax(0,1fr);gap:64px;align-items:start}
.brief{position:sticky;top:24px}
.brief h2{font-size:var(--s);font-weight:600;color:var(--muted)}
.brief .own{margin-top:8px;font-size:var(--b);line-height:1.5}
.brief .rd{margin-top:24px;padding-top:16px;border-top:1px solid var(--line)}
.brief .mn{margin-top:24px;padding-top:16px;border-top:1px solid var(--line)}
.brief .mn p{display:flex;gap:8px;align-items:flex-start;margin-top:8px}
.plan{list-style:none;margin:0;padding:0;counter-reset:n}
.mv{display:grid;grid-template-columns:40px 1fr;gap:0 16px;padding:24px 25px;border-top:1px solid var(--line)}
.mv:first-child{border-top:0}
.mv .n{font-size:var(--s);color:var(--muted);font-variant-numeric:tabular-nums;line-height:1.9}
.mv .st{font-size:var(--s);color:var(--muted)}
.mv h3{font-size:var(--b);font-weight:600;line-height:1.35;margin-top:4px}
.mv .w{margin-top:6px;color:var(--body)}
.mv.cur{border:1px solid var(--ink);border-radius:16px;padding:24px;margin:8px 0;grid-template-columns:40px 1fr}
.mv.cur .n,.mv.cur .st{color:var(--red)}
.mv.cur + .mv{border-top:0}
.mv .pv{margin-top:16px;padding:16px;border-radius:12px;background:#faf9f7;font-size:var(--s);color:var(--body);line-height:1.6}
.mv .pv b{color:var(--ink);font-weight:600}
.mv .btn{margin-top:16px}
.mv.lk h3,.mv.lk .w{color:var(--muted)}
@media(max-width:900px){.grid{grid-template-columns:1fr;gap:40px}.brief{position:static;order:2}.mv.cur{margin:8px 0;padding:20px}.mv{padding:24px 21px}.mv{grid-template-columns:28px 1fr}.mv.cur .btn{width:100%}}
'''
def c_body():
    men = ''.join(f'<p class="sm">{fav(d)}<span>{X(t)}</span></p>' for d, t, u in MEN)
    mv = []
    mv.append(f'''<li class="mv cur"><span class="n">01</span><div><p class="st">Now \u00b7 draft ready</p><h3>Pitch {X(d0["name"])}</h3><p class="w sm">{X(d0["why"])}</p>
<div class="pv"><b>{X(PSUBJ)}</b><br>{X(tidy(P["body"]).split(" Our rider app")[0])}</div>
<a class="btn" href="/brief-b">Review the pitch</a></div></li>''')
    mv.append(f'<li class="mv"><span class="n">02</span><div><p class="st">This week</p><h3>{X(NM["action"])}</h3><p class="w sm">{X(NM["why"])}</p></div></li>')
    mv.append(f'<li class="mv"><span class="n">03</span><div><p class="st">Next \u00b7 needs one thing</p><h3>Pitch {X(d1["name"])}</h3><p class="w sm">{X(d1["why"])}</p><p class="sm m" style="margin-top:6px">Needs: {X(d1["needs"])}</p>{srcline([(d1["url"], host(d1["url"]))])}</div></li>')
    mv.append(f'<li class="mv lk"><span class="n">04</span><div><p class="st lock">On Starter</p><h3>{X(g["route"]["after_approval"][1])}</h3><p class="w sm">One more place matched for you, with why it fits and what it needs.</p></div></li>')
    return f'''<section class="hd rise"><h1 class="lt">Your next <b>four moves</b><span class="k">.</span></h1>
<p class="sub">In order. The first is drafted and waiting for you.</p></section>
<div class="grid"><aside class="brief rise" style="animation-delay:.08s"><h2>Press brief \u00b7 {X(SUBJ)}</h2><p class="own"><span class="q">\u201c{X(OWN[0])}\u201d</span></p>{srcline([("https://aloya.cy", "aloya.cy")])}
<div class="mn"><h2>Already mentions you</h2>{men}</div>
<div class="rd"><h2>Ready to be pitched?</h2><p class="sm" style="margin-top:8px">{X(READY)}</p></div></aside>
<ol class="plan rise" style="animation-delay:.16s">{''.join(mv)}</ol></div>'''

OUT = {'brief-a': page('A \u00b7 Desk', A_CSS, a_body()), 'brief-b': page('B \u00b7 The letter', B_CSS, b_body()), 'brief-c': page('C \u00b7 The plan', C_CSS, c_body())}
for k, v in OUT.items():
    open(os.path.join(D, k + '.html'), 'w').write(v); print(k, len(v))
Wk = os.path.join(U, 'alive', 'lab', 'worker.js')
lines = open(Wk).read().split('\n')
i = next(n for n, l in enumerate(lines) if l.startswith('const PAGES='))
pages = json.loads(lines[i][len('const PAGES='):].rstrip(';')); pages.update(OUT)
lines[i] = 'const PAGES=' + json.dumps(pages) + ';'
open(Wk, 'w').write('\n'.join(lines)); print('worker pages', list(pages))
