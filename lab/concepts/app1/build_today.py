# Today v2 (LAB ONLY, 2026-12-01 per Sam 14:35): Today is a presence dashboard since the first scan, not a drafts page.
# Focal point: where the business stands now vs its first scan. Five pillars (AI answers, Search, Earned links, Entity,
# Listings and coverage), each real or honestly "not tracked yet". Drafts and questions are one compact block with the
# only button. Data: data/today.json (live DB, read only), data/scores.json (scores table, read only), data/presence.json
# (free site/Wikidata checks + the 6-answer StaRouter check, live/presence_check.py), data/review.json (gap counts).
# v1 (drafts-first, lab fe7bb562) kept as build_today_v1.py. Static HTML, no JS.
import json, pathlib, re, html as H
from datetime import datetime
from zoneinfo import ZoneInfo
import appnav
R = pathlib.Path(__file__).parent
T = json.loads((R / 'data/today.json').read_text()); RV = json.loads((R / 'data/review.json').read_text())
SC = json.loads((R / 'data/scores.json').read_text()); P = json.loads((R / 'data/presence.json').read_text())
Z = ZoneInfo('Europe/Bucharest')
def dt(s):  # DB/presence times come as 'Tue 2026-12-01 2:41 PM EET (UTC+02:00)' or ISO
    try: return datetime.fromisoformat(s).astimezone(Z)
    except ValueError: return datetime.strptime(re.sub(r' EET.*', '', s), '%a %Y-%m-%d %I:%M %p').replace(tzinfo=Z)
def when(s): return dt(s).strftime('%-d %b, %H:%M')
def day(s): return dt(s).strftime('%-d %b')
def dom(u): return re.sub(r'^https?://(www\.)?', '', u or '').split('/')[0]
def fav(d): return 'https://www.google.com/s2/favicons?sz=64&domain=' + d
E = lambda s: H.escape(str(s), quote=True)
NAME = {'IDEA Innovation Center - 12th Cycle': 'IDEA Innovation Center', 'Made In Cyprus Podcast': 'Made in Cyprus Podcast',
        'Cyprus Tech Ecosystem Map (TechIsland & Dealroom)': 'Cyprus Tech Ecosystem Map'}
GAPS = {i['place']: i['gaps'] for i in RV['items']}
ORDER = ['program_application', 'podcast_guest', 'saas_showcase']
wait = sorted([d for d in T['drafts'] if d['state'] == 'awaiting_approval'], key=lambda d: ORDER.index(d['type']) if d['type'] in ORDER else 9)
done = [d for d in T['drafts'] if d['state'] == 'approved']
NUM = {0: 'No', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six'}
F, L = SC['first'], SC['latest']; fc, lc = F['checks'], L['checks']
def n_of(d): m = re.match(r'(\d+)', d or ''); return int(m.group(1)) if m else 0
outside_then = n_of(fc['third_party']['detail']) + n_of(fc['earned']['detail']) + n_of(fc['listings']['detail'])
outside_now = n_of(lc['third_party']['detail']) + n_of(lc['earned']['detail']) + n_of(lc['listings']['detail'])
first_at, last_read = T['scan_at'], L['at']
ai, se, en = P['ai'], P['search'], P['entity']; checked = dt(P['checked_at'])
MODEL = {'google/gemini-3.8-flash': 'Gemini 3.8 Flash', 'anthropic/claude-opus-5-5': 'Claude Opus 5.5'}
models = ' and '.join(MODEL.get(m, m) for m in ai['models'])

# ---------- focal: now vs first scan ----------
gain = L['total'] - F['total']
head = ('Aloya&nbsp;CY is known only through <b>its own pages</b><span class="k">.</span>' if outside_now == 0
        else f'<b>{outside_now}</b> outside places name Aloya&nbsp;CY<span class="k">.</span>')
lead = (f'Since your first scan on {day(first_at)}, your score went from {F["total"]} to {L["total"]}, all from your own site, your LinkedIn '
        'and your answers. No outside site and no AI answer we checked names you yet.')
base = (f'<dl class="base">'
        f'<div><dt class="s m">First scan <span class="nw">{day(first_at)}</span></dt><dd class="num">{F["total"]}</dd></div>'
        f'<div><dt class="s m">Last read <span class="nw">{day(last_read)}</span></dt><dd class="num">{L["total"]}</dd></div>'
        f'<div><dt class="s m">Outside mentions</dt><dd class="num">{outside_now}<span class="s m was"> was {outside_then}</span></dd></div></dl>')

# ---------- pillars ----------
OK = '<svg class="ck" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.4 2.9 2.9 6.1-6.6"/></svg>'
NO = '<svg class="cx" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/></svg>'
def pend(t): return f'<p class="pd s m"><span class="pdot" aria-hidden="true"></span>{t}</p>'
def seen(t): return f'<p class="sn s m">{t}</p>'
def pillar(pid, name, status, tone, key, body, foot):
    return (f'<li class="pl" aria-labelledby="p-{pid}"><div class="ph"><h3 id="p-{pid}">{name}</h3><span class="st s {tone}">{status}</span></div>'
            f'<p class="key">{key}</p>{body}{foot}</li>')
CHK = f'Checked {checked.strftime("%-d %b, %H:%M")}'
pillars = []
q_short = ['What is Aloya CY?', 'Best app for bus journeys in Cyprus?', 'Cyprus startups building transport apps?']
pillars.append(pillar('ai', 'AI answers', 'Not named', 'bad',
    f'{ai["named"]} of {ai["answers"]} answers named Aloya&nbsp;CY.',
    f'<p class="bd s">We asked {models} three questions. '
    + ('One answer took Aloya for a US credit union. ' if ai['confused_with_other'] else '')
    + 'The bus app question went to Moovit and Google Maps.</p>'
    + '<ul class="qs2 s m">' + ''.join(f'<li>{E(q)}</li>' for q in q_short) + '</ul>',
    seen(f'{CHK}, models answering without web search.') + pend('ChatGPT, Gemini and Perplexity as people see them: first check pending.')))
pillars.append(pillar('search', 'Search', 'Readable', 'ok',
    f'{se["sitemap_pages"]} pages in your sitemap, {se["greek_pages"]} of them in Greek.',
    '<p class="bd s">Search engines may crawl every page, and none is set to noindex.</p>',
    seen(CHK + '.') + pend('Which pages Google and Bing index: not tracked yet. It needs Search Console.')))
pillars.append(pillar('links', 'Earned links', 'None yet', 'bad',
    f'{n_of(lc["third_party"]["detail"])} sites link to you or mention you.',
    f'<p class="bd s">{n_of(fc["third_party"]["detail"])} at your first scan, {n_of(lc["third_party"]["detail"])} at the last read on {day(last_read)}. '
    'Each link we find is opened and checked before it counts.</p>',
    pend('Backlink index: first check pending.')))
ent = [(en['org_schema'], 'Business facts on aloya.cy', f'Name {E(en["schema_name"])}, also {E(en["schema_alt"])}, with founder and LinkedIn'),
       (en['ai_crawlers_allowed'], 'Open to AI crawlers', 'GPTBot, ClaudeBot and PerplexityBot may read your site'),
       (lc['profiles']['passed'], 'A profile that links to you', 'LinkedIn'),
       (en['llms_txt'], 'llms.txt', 'Not on aloya.cy yet'),
       (en['wikidata_item'], 'Wikidata entry', 'None for Aloya CY or StaUniverse'),
       (lc['listings']['passed'], 'Directory profiles', 'None yet')]
n_ok = sum(1 for e in ent if e[0])
ent_html = '<ul class="ent">' + ''.join(f'<li class="{"y" if ok else "n"}">{OK if ok else NO}<div><p class="s w">{t}</p><p class="s m">{d}</p></div>'
                                        f'<span class="vh">{"in place" if ok else "missing"}</span></li>' for ok, t, d in ent) + '</ul>'
pillars.append(pillar('entity', 'Entity', f'{n_ok} of {len(ent)}', 'mid',
    'The facts crawlers and AI models use to recognise you.', ent_html, seen(CHK + '.')))
pillars.append(pillar('listings', 'Listings and coverage', '0 live', 'bad',
    f'{n_of(lc["listings"]["detail"])} directories, {n_of(lc["earned"]["detail"])} articles.',
    f'<p class="bd s">{NUM[len(done)]} listing is approved and goes out when live submissions start. '
    f'{n_of(lc["places"]["detail"])} places in your plan fit you.</p>',
    seen(f'From your brief, last read {day(last_read)}.')))

# ---------- needs you (compact, the only button) ----------
oq = T['questions']['open']
def row(d):
    p = NAME.get(d['place'], d['place']); g = GAPS.get(p, 0)
    st = ('1 gap' if g == 1 else f'{g} gaps') if g else 'Ready'
    return (f'<li><a class="row" href="/review"><img class="fv" src="{fav(dom(d["url"]))}" width="20" height="20" alt="">'
            f'<span class="pn s w">{E(p)}</span><span class="g s{" gp" if g else " m"}">{st}</span></a></li>')
needs = (f'<section class="nd" aria-labelledby="h-nd"><h2 id="h-nd">What needs you</h2>'
         f'<p class="s bd sub">{len(wait)} drafts and {oq} questions wait for you. Each one is a chance at your first outside link.</p>'
         f'<ul class="rows">{"".join(row(d) for d in wait)}</ul>'
         f'<a class="btn" href="/review">Review drafts</a>'
         f'<p class="s bd qa"><a class="lnk" href="/app-brief">Answer {oq} questions in your brief</a></p></section>')

# ---------- what the team did ----------
tm = T['brief']['team'] or {}
feed = [(P['checked_at'], f'Asked {models} three questions about you, and checked your site and Wikidata.')]
for d in done: feed.append((d['approved_at'], f'The {E(NAME.get(d["place"], d["place"]))} listing was approved.'))
if T['drafts']: feed.append((min(d['created_at'] for d in T['drafts']), f'Drafted {len(T["drafts"])} items for places in your plan.'))
feed.append((last_read, f'Brief version {L["version"]}. Score {L["total"]}.'))
feed.append((F['at'], f'First scan of {E(T["subject"]["site"])}. Score {F["total"]}.'))
feed.sort(key=lambda x: dt(x[0]), reverse=True)
feed_html = ''.join(f'<li><time class="s m num">{when(t)}</time><p class="s bd">{m}</p></li>' for t, m in feed)
team = (f'<section class="tm" aria-labelledby="h-tm"><h2 id="h-tm">What the team did</h2>'
        f'<p class="s m sub">{tm.get("agents")} agents, {tm.get("tasks")} tasks since your first scan.</p><ol class="feed">{feed_html}</ol></section>')

page_main = f'''
<div class="td">
 <section class="now" aria-labelledby="h-now"><h1 class="d" id="h-now">{head}</h1><p class="lead bd">{lead}</p>{base}</section>
 <section class="pls" aria-labelledby="h-pl"><h2 id="h-pl">Your presence</h2><ul class="pil">{''.join(pillars)}</ul></section>
 <aside class="side">{needs}{team}</aside>
</div>'''

CSS = (R / 'review/core.css').read_text() + """
/* Today v2 (lab 2026-12-01): presence dashboard */
main{padding:8px 0 0}
.td{display:grid;grid-template-columns:minmax(0,640px) 340px;grid-template-areas:"now side" "pls side";justify-content:space-between;column-gap:64px;align-items:start;padding-top:24px}
.now{grid-area:now;min-width:0}.pls{grid-area:pls;min-width:0;margin-top:56px}.side{grid-area:side;min-width:0;display:grid;gap:48px}
.now .d{font-size:clamp(32px,3.3vw,44px)}.now .d b{font-weight:600}
.lead{margin-top:16px;max-width:560px}
.base{margin-top:32px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.base div{padding:16px 16px 16px 0}.base div+div{padding-left:16px;border-left:1px solid var(--line)}
.base dd{margin:4px 0 0;font-size:30px;line-height:1.1;font-weight:600;letter-spacing:-.02em;color:var(--ink)}
.base .was{font-weight:400;letter-spacing:0;margin-left:6px}
h2{font-size:var(--b);font-weight:600;line-height:1.4}
.pil{margin-top:12px;border-top:1px solid var(--ink)}
.pl{padding:24px 0;border-bottom:1px solid var(--line)}
.ph{display:flex;align-items:baseline;justify-content:space-between;gap:16px}
.ph h3{font-size:var(--s);font-weight:600;color:var(--muted);line-height:1.4}
.st{font-weight:600;white-space:nowrap}.st.bad{color:var(--red-ink)}.st.ok{color:#1d6b3a}.st.mid{color:var(--ink)}
.key{margin-top:6px;font-size:21px;line-height:1.35;letter-spacing:-.01em;color:var(--ink);font-weight:600;text-wrap:balance}
.pl .bd.s{margin-top:8px;max-width:560px}
.qs2{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px}
.qs2 li{border:1px solid var(--line);border-radius:999px;padding:3px 12px;line-height:1.5}
.sn,.pd{margin-top:12px}.sn+.pd{margin-top:4px}
.pd{display:flex;align-items:baseline;gap:8px}
.pdot{flex:none;width:9px;height:9px;border-radius:50%;border:1.5px solid #b5aea4;transform:translateY(1px)}
.ent{margin-top:14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 24px}
.ent li{display:grid;grid-template-columns:16px minmax(0,1fr);column-gap:10px;align-items:start}
.ent svg{width:16px;height:16px;margin-top:3px;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ck{stroke:#1d6b3a}.cx{stroke:#9a948b}
.ent li.n .w{color:var(--body);font-weight:400}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.side .sub{margin-top:4px}
.nd{border:1px solid var(--line);border-radius:20px;padding:24px}
.nd .rows{margin:16px 0 20px;border-top:1px solid var(--line)}
.nd .rows li{border-bottom:1px solid var(--line)}
.row{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:12px;align-items:center;min-height:52px;padding:8px 2px;text-decoration:none;color:inherit;transition:background-color .2s}
.row:hover{background:#faf8f5}.row .pn{min-width:0;line-height:1.35}.row .g{white-space:nowrap}.row .g.gp{color:var(--red-ink)}
.nd .btn{width:100%}
.qa{margin-top:14px;text-align:center}
.feed{margin-top:16px}
.feed li{position:relative;padding:0 0 18px 20px}
.feed li:before{content:"";position:absolute;left:3px;top:8px;width:7px;height:7px;border-radius:50%;background:#cfc9c0}
.feed li:first-child:before{background:var(--ink)}
.feed li:after{content:"";position:absolute;left:6px;top:20px;bottom:0;width:1px;background:var(--line)}
.feed li:last-child{padding-bottom:0}.feed li:last-child:after{display:none}
.feed p{margin-top:2px}
@media (max-width:1180px) and (min-width:1024px){.td{grid-template-columns:minmax(0,1fr) 300px;column-gap:40px}}
@media (max-width:1023px){.td{display:flex;flex-direction:column;padding-top:8px}.now{order:1}.side{display:contents}.nd{order:2;margin-top:32px}.pls{order:3;margin-top:48px}.tm{order:4;margin-top:48px}}
@media (max-width:760px){.now .d{font-size:30px}.base div{padding-right:10px}.base div+div{padding-left:10px}.base dd{font-size:26px}.base .was{display:block;margin:2px 0 0}
 .key{font-size:19px}.ent{grid-template-columns:minmax(0,1fr)}.nd{padding:20px}.foot{margin-top:56px}}
""" + appnav.CSS

LABNOTE = (f'<span class="sim">Lab</span><span>Real Aloya CY data, read {E(T["read_at"])}. The AI and site checks ran once on '
           f'{checked.strftime("%-d %b")}. Nothing here sends anything.</span>')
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
(R / 'today.html').write_text(out); print('today.html', len(out), 'pillars', len(pillars), 'entity', n_ok, 'feed', len(feed), 'outside', outside_then, outside_now)
