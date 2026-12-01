# Today (LAB ONLY, 2026-12-01): the app home inside the six-tab shell, Today active. Real Aloya CY state from the live
# database (data/today.json, written by live/today_read.py, read only) plus the gap counts of the same Pitch Desk v5 drafts
# (data/review.json). One focal point (what waits for you) and one button (Review drafts). Static HTML, no JS.
import json, pathlib, re, html as H
from datetime import datetime
from zoneinfo import ZoneInfo
import appnav
R = pathlib.Path(__file__).parent
T = json.loads((R / 'data/today.json').read_text()); RV = json.loads((R / 'data/review.json').read_text())
Z = ZoneInfo('Europe/Bucharest')
def when(iso):
    d = datetime.fromisoformat(iso).astimezone(Z); return d.strftime('%a %-d %b, %H:%M')
def day(iso): return datetime.fromisoformat(iso).astimezone(Z).strftime('%a %-d %b')
def dom(u): return re.sub(r'^https?://(www\.)?', '', u or '').split('/')[0]
def fav(d): return 'https://www.google.com/s2/favicons?sz=64&domain=' + d
E = lambda s: H.escape(str(s), quote=True)
NAME = {'IDEA Innovation Center - 12th Cycle': 'IDEA Innovation Center', 'Made In Cyprus Podcast': 'Made in Cyprus Podcast',
        'Cyprus Tech Ecosystem Map (TechIsland & Dealroom)': 'Cyprus Tech Ecosystem Map', 'Cyprus Startup Directory (SFC CY)': 'Cyprus Startup Directory'}
TYPE = {'program_application': 'Application', 'podcast_guest': 'Guest request', 'saas_showcase': 'Showcase listing', 'directory_listing': 'Directory listing', 'journalist_email': 'Email to a newsroom'}
GAPS = {i['place']: i['gaps'] for i in RV['items']}
ORDER = ['program_application', 'podcast_guest', 'saas_showcase']  # the dated one first
wait = sorted([d for d in T['drafts'] if d['state'] == 'awaiting_approval'], key=lambda d: ORDER.index(d['type']) if d['type'] in ORDER else 9)
done = [d for d in T['drafts'] if d['state'] == 'approved']
n = len(wait); NUM = {1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five'}
assert n == 3, 'copy below is written for three waiting drafts; check data/today.json'
gaps_all = all(GAPS.get(NAME.get(d['place'], d['place']), 0) > 0 for d in wait)

def row(d):
    p = NAME.get(d['place'], d['place']); g = GAPS.get(p, 0)
    st = ('1 gap' if g == 1 else f'{g} gaps') if g else 'Ready'
    return (f'<li><a class="row" href="/review"><img class="fv" src="{fav(dom(d["url"]))}" width="20" height="20" alt="">'
            f'<span class="pl">{E(p)}</span><span class="ty s m">{E(TYPE.get(d["type"], ""))}</span>'
            f'<span class="st s{" gp2" if g else " m"}">{st}</span></a></li>')

b = T['brief']; tm = b['team'] or {}
feed = []
for d in done:
    feed.append((d['approved_at'], f'Your {E(NAME.get(d["place"], d["place"]))} listing was approved. It goes out when live submissions start.'))
made = [d for d in T['drafts']]
if made:
    feed.append((min(d['created_at'] for d in made), f'The Pitch Desk drafted {len(made)} items for you: a directory listing, an application, a guest request and a showcase listing.'))
feed.append((b['at'], f'Your brief moved to version {b["version"]}. Your score stayed at&nbsp;{b["score"]}.'))
feed.sort(key=lambda x: x[0], reverse=True)
feed_html = ''.join(f'<li><time class="s m num" datetime="{E(t)}">{when(t)}</time><p class="bd">{msg}</p></li>' for t, msg in feed)

# Next: real items from the brief that nothing has started on yet (no draft row exists for them)
drafted = {d['place'] for d in T['drafts']}
nxt = []
sfc = next((p for p in T['plan_places'] if 'SFC' in p['name'] and p['name'] not in drafted), None)
if sfc: nxt.append(f'<li><img class="fv" src="{fav(dom(sfc["url"]))}" width="20" height="20" alt=""><div><p class="w">{E(NAME.get(sfc["name"], sfc["name"]))}</p><p class="s m">In your plan. Not drafted yet.</p></div></li>')
uq = next((q for q in T['open_questions'] if 'usage number' in q['question']), None)
if uq: nxt.append(f'<li><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5H14l4 4v13H6.5z"/><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5"/></svg><div><p class="w">A dated usage number</p><p class="s m">{E(uq["why"])}</p></div></li>')

oq = T['questions']['open']
page_main = f'''
<div class="td">
 <section class="now" aria-labelledby="h-now">
  <h1 class="d" id="h-now"><b class="num">{NUM[n]}</b> drafts wait for you<span class="k">.</span></h1>
  <p class="lead bd">{'Each one has a line only you can write. ' if gaps_all else ''}The IDEA Innovation Center application closes on 12 Feb 2027.</p>
  <ul class="rows">{''.join(row(d) for d in wait)}</ul>
  <div class="cta"><a class="btn" href="/review">Review drafts</a></div>
  <p class="qs s bd">Your brief also has {oq} open questions. <a class="lnk" href="/app-brief">Answer them in your brief</a></p>
 </section>
 <aside class="side">
  <section aria-labelledby="h-did"><h2 id="h-did">What your team did</h2>
   <p class="s m sub">{tm.get('agents')} agents have run {tm.get('tasks')} tasks for you so far.</p>
   <ol class="feed">{feed_html}</ol></section>
  <section aria-labelledby="h-next"><h2 id="h-next">Next</h2><ul class="next">{''.join(nxt)}</ul></section>
 </aside>
</div>'''

CSS = (R / 'review/core.css').read_text() + """
/* Today (lab 2026-12-01) */
main{padding:8px 0 0}
.td{display:grid;grid-template-columns:minmax(0,600px) 360px;justify-content:space-between;column-gap:64px;align-items:start;padding-top:24px}
.now{min-width:0}.now .d{font-size:clamp(34px,3.6vw,48px)}
.lead{margin-top:16px;max-width:520px}
.rows{margin-top:32px;border-top:1px solid var(--line)}
.rows li{border-bottom:1px solid var(--line)}
.row{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:2px 14px;align-items:center;min-height:68px;padding:12px 4px;text-decoration:none;color:inherit;transition:background-color .2s}
.row:hover{background:#faf8f5}.row .pl{font-weight:600;line-height:1.35;min-width:0}.row .ty{grid-column:2}
.row .st{grid-row:1/3;grid-column:3;white-space:nowrap}.row .st.gp2{color:var(--red-ink)}
.cta{margin-top:32px}
.qs{margin-top:24px}
.side{min-width:0;display:grid;gap:48px}
.side h2{font-size:var(--b);font-weight:600;line-height:1.4}
.sub{margin-top:4px}
.feed{margin-top:16px}
.feed li{position:relative;padding:0 0 20px 20px}
.feed li:before{content:"";position:absolute;left:3px;top:8px;width:7px;height:7px;border-radius:50%;background:#cfc9c0}
.feed li:first-child:before{background:var(--ink)}
.feed li:after{content:"";position:absolute;left:6px;top:20px;bottom:0;width:1px;background:var(--line)}
.feed li:last-child{padding-bottom:0}.feed li:last-child:after{display:none}
.feed p{margin-top:2px;font-size:var(--s);line-height:1.5}
.next{margin-top:16px;display:grid;gap:16px}
.next li{display:grid;grid-template-columns:20px minmax(0,1fr);column-gap:14px;align-items:start}
.next .fv{margin-top:2px}.next .ic{width:20px;height:20px;margin-top:1px;fill:none;stroke:var(--muted);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.next p.w{font-size:var(--s);line-height:1.5}
@media (max-width:1180px) and (min-width:1024px){.td{grid-template-columns:minmax(0,1fr) 320px;column-gap:48px}}
@media (max-width:1023px){.td{display:block;padding-top:8px}.side{margin-top:56px}}
@media (max-width:760px){.now .d{font-size:34px}.rows{margin-top:28px}.cta .btn{width:100%}.foot{margin-top:56px}}
""" + appnav.CSS

LABNOTE = (f'<span class="sim">Lab</span><span>Real Aloya CY data from the live database, read {E(T["read_at"])}. '
           'The Review lab still shows its six lab drafts. Nothing here sends anything.</span>')
LOGO = '<a class="lg" href="/today" aria-label="PRmonster"><img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster"></a>'
WHO = f'<span class="who"><img class="fv" src="{fav(T["subject"]["site"])}" width="20" height="20" alt=""><b>{E(T["subject"]["name"])}</b></span>'
out = f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#FFFFFF">
<title>Today \u00b7 PRmonster lab</title><link rel="icon" href="/a/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/a/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;600&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>{appnav.html('today', '/review')}<div class="wrap"><header class="nav">{LOGO}{WHO}</header><main id="app">{page_main}</main><footer class="foot s m">{LABNOTE}</footer></div></body></html>'''
for bad in ('\u2014', '\u2013', 'prefers-color-scheme', 'invert(', 'box-shadow', 'gradient(', '**', '##'):
    assert bad not in out.replace('linear-gradient(var(--red),var(--red))', ''), bad
(R / 'today.html').write_text(out); print('today.html', len(out), 'waiting', n, 'feed', len(feed), 'next', len(nxt))
