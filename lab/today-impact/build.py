"""python3 build.py -> data/*.json, today-month2*.html and today-day3*.html (phone; desktop with rail and two columns).

Today with impact (lab, 2026-12-06). Two directions on one screen: what your team did, what it earned, what is next,
what only you can do. Every number on screen is computed below from rows shaped like the real tables
(placements, ai_citation_checks, scores) plus three proposed tables (web_mentions, domain_authority, impact_snapshots;
see README; migration 37 prepared in migrations/ here, not applied).

State a (month 2): SAMPLE customer "Kestrel Books", invented rows, labelled on screen. Never shipped.
State b (day 3): Aloya CY's real records (brief v6 score 35 and 4 open questions; drafts of 27 and 28 Nov; the approved
Cyprus Tech Ecosystem Map item; the AI-citation dry run of 5 Dec, docs/plans/37 section 6). Dates shifted so the plan
"started" Fri 4 Dec 2026. Starter plan: no journalist email, no weekly AI check (plan-caps.ts), so the AI row is the
proposed one-time baseline check (needs Sam's yes).
"""
import json, pathlib, statistics, datetime as dt
D = pathlib.Path(__file__).parent
(D / 'data').mkdir(exist_ok=True)

I = dict(
  chev='<svg class="chev" viewBox="0 0 9 16"><path d="M1.5 1.5L7.5 8l-6 6.5"/></svg>',
  down='<svg viewBox="0 0 12 12"><path d="M2.5 4.5L6 8l3.5-3.5"/></svg>',
  check='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  dot='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/></svg>',
  pull='<svg viewBox="0 0 24 24"><path d="M12 4v15M6 13l6 6 6-6"/></svg>',
  ext='<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/></svg>',
  key='<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5M14 9l2 2"/></svg>',
  q='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17.2v.1"/></svg>',
)
TAB = {'today': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
       'review': '<circle cx="12" cy="12" r="9"/><path d="M8 12.2l2.7 2.7L16.2 9.4"/>',
       'out': '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
       'results': '<path d="M4 20h16M7 16v-4M12 16V8M17 16v-7"/>',
       'brief': '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
       'places': '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
       'settings': '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
       'more': '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'}
SB = ('<div class="sb" aria-hidden="true"><span>9:41</span><span class="ic">'
      '<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'
      '<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#111" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2"/></svg></span></div>')
IMG = {p.stem for p in (D / 'img').glob('*.png')}

def E(s): return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
def tile(dom, name=''):
    if dom in IMG: return f'<span class="tile"><img src="img/{dom}.png" alt=""></span>'
    return f'<span class="tile mono">{E((name or dom)[:1].upper())}</span>'
def ws_icon(dom, name):
    return f'<img class="fv" src="img/{dom}.png" alt="">' if dom in IMG else f'<span class="fv mono">{E(name[:1])}</span>'
def day(s): return dt.date.fromisoformat(s[:10])
def dfmt(d): return f'{d.day} {d.strftime("%b")}'

# ---------------------------------------------------------------- charts
def spark(vals, w=72, h=26):
    lo, hi = min(vals), max(vals); rng = (hi - lo) or 1
    pts = [(round(i * w / max(1, len(vals) - 1), 1), round(h - 3 - (v - lo) / rng * (h - 6), 1) if hi != lo else h / 2) for i, v in enumerate(vals)]
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts); x, y = pts[-1]
    return (f'<svg class="spark" viewBox="0 0 {w} {h}" aria-hidden="true"><path d="{d}" fill="none" stroke="#111" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>'
            f'<circle cx="{x}" cy="{y}" r="2.6" fill="#111"/></svg>')

def climb_svg(weeks, vals, base, marks, W=326, H=128):
    """Cumulative places that feature the customer, week by week, against the first-scan baseline (dashed)."""
    L, R, T, B = 4, 26, 20, 22
    hi = max(vals) * 1.12; n = len(vals) - 1
    X = lambda i: L + i * (W - L - R) / n
    Y = lambda v: T + (H - T - B) * (1 - v / hi)
    line = 'M' + ' L'.join(f'{X(i):.1f},{Y(v):.1f}' for i, v in enumerate(vals))
    area = line + f' L{X(n):.1f},{Y(0):.1f} L{X(0):.1f},{Y(0):.1f} Z'
    s = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Places that feature you, week by week">',
         f'<path d="{area}" fill="#111" fill-opacity=".05" stroke="none"/>',
         f'<line x1="{L}" x2="{W-R}" y1="{Y(base):.1f}" y2="{Y(base):.1f}" stroke="#8E8E93" stroke-width="1" stroke-dasharray="3 3"/>',
         f'<line x1="{L}" x2="{W-R}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" stroke="rgba(60,60,67,.25)" stroke-width=".8"/>',
         f'<path d="{line}" fill="none" stroke="#111" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>']
    for i, v in enumerate(vals): s.append(f'<circle cx="{X(i):.1f}" cy="{Y(v):.1f}" r="2" fill="#111"/>')
    for i, label in marks:
        a = 'start' if i < n / 2 else 'end'
        s.append(f'<circle cx="{X(i):.1f}" cy="{Y(vals[i]):.1f}" r="4" fill="#111" stroke="#fff" stroke-width="1.5"/>')
        s.append(f'<text class="ms" x="{X(i) + (-7 if a == "end" else 7):.1f}" y="{Y(vals[i]) + (-9 if a == "end" else 17):.1f}" text-anchor="{a}">{E(label)}</text>')
    s.append(f'<text x="{X(n)+6:.1f}" y="{Y(vals[-1])+4:.1f}" class="ms">{vals[-1]}</text>')
    s.append(f'<text x="{X(n)+6:.1f}" y="{Y(base)+4:.1f}">{base}</text>')
    s.append(f'<text x="{L}" y="{H-5}">{E(weeks[0])}</text><text x="{W-R}" y="{H-5}" text-anchor="end">{E(weeks[-1])}</text></svg>')
    return ''.join(s)

def proof_svg(W=326, H=64):
    """lib/proof.ts PROOF_OFFSETS inside the Starter watch (proof_watch_days 60, plan-caps.ts)."""
    offs = [0, 1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60]; L, R = 6, 8
    X = lambda d: L + (d / 60) ** 0.5 * (W - L - R)  # square-root scale: the early, frequent checks stay readable
    s = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Check days after an item goes out">',
         f'<text class="b" x="{X(0):.1f}" y="11">{len(offs)} checks on the live page</text>',
         f'<line x1="{X(0)}" x2="{X(60)}" y1="30" y2="30" stroke="rgba(60,60,67,.3)" stroke-width="1.2"/>']
    for d in offs: s.append(f'<circle cx="{X(d):.1f}" cy="30" r="{4 if d in (0, 60) else 3}" fill="#fff" stroke="#111" stroke-width="1.5"/>')
    for d, lab in [(0, 'Day 0'), (3, 'Day 3'), (14, 'Day 14'), (30, 'Day 30'), (60, 'Day 60')]:
        a = 'start' if d == 0 else 'end' if d == 60 else 'middle'
        s.append(f'<text x="{X(d):.1f}" y="54" text-anchor="{a}">{lab}</text>')
    return ''.join(s) + '</svg>'

# ---------------------------------------------------------------- state a: SAMPLE month 2 (rows shaped like the tables)
SUBJ_A = {'id': '00000000-0000-4000-8000-00000000a001', 'display_name': 'Kestrel Books', 'primary_url': 'https://kestrelbooks.app', 'plan': 'pro'}
FIRST_SCAN = '2026-10-12T09:20:00Z'
P = [  # found_on, outlet, host, item (subject_events refs.item), label, earned_kind, link_rel, Open PageRank, CrUX bucket
 ('2026-10-16', 'BetaList', 'betalist.com', 'listing', 'owned', None, '', 5.2, 100000),
 ('2026-10-18', 'SaaSHub', 'saashub.com', 'listing', 'owned', None, 'nofollow', 4.9, 100000),
 ('2026-10-21', 'AlternativeTo', 'alternativeto.net', 'listing', 'owned', None, 'ugc nofollow', 5.6, 10000),
 ('2026-10-24', 'Startup Stash', 'startupstash.com', 'listing', 'owned', None, '', 4.6, 1000000),
 ('2026-10-29', 'Uneed', 'uneed.best', 'showcase', 'owned', None, '', 4.1, 1000000),
 ('2026-11-03', 'Product Hunt', 'producthunt.com', 'showcase', 'owned', None, 'nofollow', 7.1, 1000),
 ('2026-11-06', 'G2', 'g2.com', 'listing', 'owned', None, 'nofollow', 6.8, 10000),
 ('2026-11-10', 'Indie Hackers', 'indiehackers.com', 'community_post', 'owned', None, 'ugc nofollow', 5.9, 10000),
 ('2026-11-14', 'The Freelance Files', 'freelancefiles.fm', 'podcast_guest', 'earned', 'contributed', '', 3.2, None),
 ('2026-11-19', 'Dealroom', 'dealroom.co', 'listing', 'owned', None, '', 5.5, 100000),
 ('2026-11-24', 'Bookkeeping Today', 'bookkeepingtoday.com', 'article', 'earned', 'contributed', '', 4.4, None),
 ('2026-11-27', 'Small Business Tech Awards', 'sbtechawards.com', 'award_entry', 'earned', 'contributed', '', 3.9, None),
 ('2026-12-02', 'Freelance Weekly', 'freelanceweekly.co', 'wire_piece', 'earned', 'contributed', '', 3.6, None),
 ('2026-12-06', 'The Fintech Times', 'thefintechtimes.com', 'journalist_email', 'earned', 'reported', '', 6.1, 100000),
]
placements = [dict(id=f'p{i:02d}', subject_id=SUBJ_A['id'], url=f'https://{h}/kestrel-books', outlet=o, label=lab, earned_kind=ek, link_rel=rel,
                   verification='supported', observed_at=d + 'T06:10:00Z', refs_item=it, match='link') for i, (d, o, h, it, lab, ek, rel, a, c) in enumerate(P)]
WM = [  # web_mentions (proposed): pages found at the first scan, then by the weekly sweep (GDELT DOC, Exa, HN Algolia), each read live
 ('2026-10-12', 'crunchbase.com', 'scan', 'link', ''), ('2026-10-12', 'linkedin.com', 'scan', 'link', 'nofollow'),
 ('2026-10-12', 'reddit.com', 'scan', 'name', ''), ('2026-10-12', 'freelancerfaq.org', 'scan', 'name', ''),
 ('2026-10-26', 'medium.com', 'exa', 'name', ''), ('2026-11-09', 'thefreelancecfo.com', 'exa', 'link', ''),
 ('2026-11-16', 'news.ycombinator.com', 'hn', 'link', 'nofollow'), ('2026-11-23', 'smallbizdaily.net', 'gdelt', 'name', ''),
 ('2026-11-30', 'soloist.blog', 'exa', 'name', ''), ('2026-11-30', 'taxtipsfor.me', 'exa', 'link', '')]
web_mentions = [dict(subject_id=SUBJ_A['id'], url=f'https://{h}/', host=h, found_via=v, match=m, link_rel=r, first_seen_at=d + 'T05:00:00Z', live=True) for d, h, v, m, r in WM]
domain_authority = [dict(domain=h, source='openpagerank', score=a, crux_bucket=c, as_of='2026-12-01') for (_, _, h, _, _, _, _, a, c) in P]
OWN_HIST = [('2026-06-01', 2.0), ('2026-07-01', 2.0), ('2026-08-01', 2.1), ('2026-09-01', 2.1), ('2026-10-01', 2.1), ('2026-11-01', 2.6), ('2026-12-01', 2.9)]
domain_authority.append(dict(domain='kestrelbooks.app', source='openpagerank', score=2.9, crux_bucket=None, as_of='2026-12-01',
                             history=[dict(date=d, open_page_rank=v, estimated=False) for d, v in OWN_HIST]))
NAMED = [1, 1, 2, 2, 3, 4, 4, 5]; CITED = [0, 0, 1, 1, 1, 2, 2, 3]
ai = []  # ai_citation_checks (migration 35 columns): 8 questions x 2 engines a week (Pro: ai_citation_queries 8, ai_citation_runs_per_week 1)
for w in range(8):
    run_at = (dt.datetime(2026, 10, 12, 3) + dt.timedelta(weeks=w)).isoformat() + 'Z'
    for q in range(8):
        for e, model in (('exa_answer', None), ('model:balanced', 'google/gemini-2.5-flash')):
            k = q * 2 + (e != 'exa_answer')
            ai.append(dict(subject_id=SUBJ_A['id'], run_id=f'run{w}', run_at=run_at, query=('What is Kestrel Books?' if q == 0 else f'category question {q}'),
                           query_kind='brand' if q == 0 else 'category', engine=e, model=model, mentioned=k < NAMED[w],
                           cited=(e == 'exa_answer' and q < CITED[w]), misread=(w < 3 and q == 0 and e != 'exa_answer'), error=None))
scores = [dict(scan_id='s1', brief_version=1, total=31, created_at=FIRST_SCAN), dict(scan_id='s1', brief_version=9, total=54, created_at='2026-12-05T06:00:00Z')]
A = dict(note='SAMPLE DATA. Invented customer and rows, shaped like the real tables, for the lab only.', subject=SUBJ_A, first_scan=FIRST_SCAN,
         placements=placements, web_mentions=web_mentions, domain_authority=domain_authority, ai_citation_checks=ai, scores=scores)
(D / 'data' / 'month2-sample.json').write_text(json.dumps(A, indent=1))

def model_a(A, today=dt.date(2026, 12, 6)):
    base = day(A['first_scan'])
    weeks = [base + dt.timedelta(weeks=i) for i in range(9)]; weeks[-1] = today
    nofollow = lambda rel: any(x in rel for x in ('nofollow', 'sponsored', 'ugc'))
    def hosts(d, link=None, follow=None, scan_only=False):
        out = set()
        rows = [(day(p['observed_at']), p['url'].split('/')[2], p['match'], p['link_rel'], 'proof') for p in A['placements']] + \
               [(day(m['first_seen_at']), m['host'], m['match'], m['link_rel'], m['found_via']) for m in A['web_mentions']]
        for when, h, match, rel, via in rows:
            if when > d or (link is not None and (match == 'link') != link) or (follow is not None and (not nofollow(rel)) != follow): continue
            out.add(h)
        return out
    live = lambda d: len([p for p in A['placements'] if day(p['observed_at']) <= d])
    at_scan_featured = 2  # crunchbase.com and freelancerfaq.org: outside pages that featured them at the first scan (web_mentions found_via scan, not profiles)
    series = [live(d) + at_scan_featured for d in weeks]
    links = [len(hosts(d, link=True)) for d in weeks]
    follow = len(hosts(today, link=True, follow=True))
    mentions = [len(hosts(d)) for d in weeks]
    new_week = len(hosts(today)) - len(hosts(today - dt.timedelta(days=7)))
    runs = sorted({r['run_id'] for r in A['ai_citation_checks']})
    named = [sum(r['mentioned'] for r in A['ai_citation_checks'] if r['run_id'] == x) for x in runs]
    asked = sum(1 for r in A['ai_citation_checks'] if r['run_id'] == runs[-1])
    cited = sum(r['cited'] for r in A['ai_citation_checks'] if r['run_id'] == runs[-1])
    own = next(x for x in A['domain_authority'] if x['domain'] == 'kestrelbooks.app')
    feat = [x for x in A['domain_authority'] if x['domain'] != 'kestrelbooks.app']
    top = max(feat, key=lambda x: x['score'])
    first = {}
    for p in A['placements']: first.setdefault(p['refs_item'], day(p['observed_at']))
    wk = lambda dd: min(range(len(weeks)), key=lambda i: abs((weeks[i] - dd).days))
    return dict(series=series, weeks=[dfmt(weeks[0]), 'Today'], base=series[0], marks=[(wk(first['listing']), 'First listing'), (wk(first['article']), 'First article')],
                links=links, follow=follow, nof=links[-1] - follow, mentions=mentions, new_week=new_week, named=named, asked=asked, cited=cited,
                own=[h['open_page_rank'] for h in own['history']], own_base=OWN_HIST[4][1], med=round(statistics.median(x['score'] for x in feat), 1), top=top,
                top100k=len([x for x in feat if x['crux_bucket'] and x['crux_bucket'] <= 100000]), n_live=len(A['placements']), week_n=(today - base).days // 7 + 1,
                base_date=dfmt(base), live_now=series[-1])

# ---------------------------------------------------------------- state b: Aloya CY, real records, dates shifted (plan start Fri 4 Dec)
B = dict(note='Real Aloya CY records (brief v6, drafts of 27 and 28 Nov, approved TechIsland item, AI-citation dry run 5 Dec). Dates shifted: plan start Fri 4 Dec 2026.',
         subject={'display_name': 'Aloya CY', 'primary_url': 'https://aloya.cy', 'plan': 'starter'}, plan_started='2026-12-04',
         score={'total': 35, 'brief_version': 6, 'questions_open': 4},
         approved=[{'place': 'Cyprus Tech Ecosystem Map', 'dom': 'thetechisland.org', 'item': 'listing'}],
         ready=[{'place': 'software.gallery', 'dom': 'software.gallery', 'item': 'Showcase listing', 'gaps': 1, 'field': ['Tagline', 'Every bus, bike and scooter in Cyprus in one app'], 'gap': 'Your first comment: why you built it.'},
                {'place': 'Made In Cyprus Podcast', 'dom': 'podcasts.apple.com', 'item': 'Guest request', 'gaps': 1},
                {'place': 'IDEA Innovation Center', 'dom': 'ideacy.net', 'item': 'Application', 'gaps': 4, 'closes': '12 Feb 2027'},
                {'place': 'PWA Directory', 'dom': 'pwa.directory', 'item': 'Listing', 'gaps': 0}],
         plan_places=['Cyprus Startup Directory', 'Cyprus Mail', 'in-cyprus'],
         ai_dry_run={'date': '2026-12-05', 'questions': 3, 'engines': ['exa_answer', 'model:balanced'], 'answers': 6, 'named': 3, 'cited': 3, 'misread': 1,
                     'misread_as': 'Alloya, a US credit union', 'fix_hosts': ['moovitapp.com', 'publictransport.com.cy', 'motionbuscard.org.cy']})
(D / 'data' / 'day3-aloya.json').write_text(json.dumps(B, indent=1))

# ---------------------------------------------------------------- pieces
def nav(dom, name):
    return (f'<header class="nav" id="nav"><img class="wm" src="img/wordmark.png" alt="PRmonster"><span class="it">Today</span><span class="r">'
            f'<button class="ws" aria-label="Switch workspace">{ws_icon(dom, name)}{E(name)}{I["down"]}</button></span></header>')
def rail(dom, name, review_n):
    h = f'<aside class="rail"><img class="wm" src="img/wordmark.png" alt="PRmonster"><button class="ws">{ws_icon(dom, name)}<span>{E(name)}</span>{I["down"]}</button>'
    for k, t, n in [('today', 'Today', ''), ('review', 'Review', str(review_n)), ('out', 'Out the door', ''), ('results', 'Results', ''), ('brief', 'Brief', ''), ('places', 'Places', '')]:
        h += f'<a class="it{" on" if k == "today" else ""}" href="#"><svg viewBox="0 0 24 24">{TAB[k]}</svg>{t}{f"<span class=n>{n}</span>" if n else ""}</a>'
    return h + f'<span class="sp"></span><a class="it" href="#"><svg viewBox="0 0 24 24">{TAB["settings"]}</svg>Settings</a></aside>'
def tabs():
    return '<nav class="tabs" aria-label="Tabs">' + ''.join(f'<a href="#"{" class=on aria-current=page" if k == "today" else ""}><svg viewBox="0 0 24 24">{TAB[k]}</svg>{t}</a>'
        for k, t in [('today', 'Today'), ('review', 'Review'), ('out', 'Out the door'), ('results', 'Results'), ('more', 'More')]) + '</nav>'
MON = ('<span class="mon" aria-hidden="true"><img class="body" src="img/monster-body.png" alt=""><span class="eye"><img class="sclera" src="img/monster-sclera.png" alt="">'
       '<img class="iris" src="img/monster-iris.png" alt=""></span></span>')
def status(nx): return f'<div class="stat" role="status"><span class="on">{MON}<span class="tt"><b>Your team is on</b><span>Next run {E(nx)}</span></span></span></div>'
def sh(title, meta='', nb=''):
    return f'<div class="sh"><span>{E(title)}{f" <span class=nb>{E(nb)}</span>" if nb else ""}</span>{f"<b>{E(meta)}</b>" if meta else ""}</div>'
def mrow(label, value, small='', detail='', chg='', chg_cls='', vals=None, base_txt='', pending=False):
    v = f'<span class="v pending">{E(value)}</span>' if pending else f'<span class="v">{E(value)}{f"<small>{E(small)}</small>" if small else ""}</span>'
    rt = ''
    if chg or vals or base_txt:
        rt = ('<span class="rt">' + (f'<span class="chg {chg_cls}">{E(chg)}</span>' if chg else '') + (spark(vals) if vals else '')
              + (f'<span class="base">{E(base_txt)}</span>' if base_txt else '') + '</span>')
    return f'<a class="row mrow" href="#"><span class="tx"><span class="t">{E(label)}</span>{v}{f"<span class=d>{E(detail)}</span>" if detail else ""}</span>{rt}{I["chev"]}</a>'
def rung(name, live, flight, note, word='live'):
    dots = ''.join('<i></i>' for _ in range(min(live, 8))) + ''.join('<i class="o"></i>' for _ in range(min(flight, 8 - min(live, 8))))
    n = f'<b>{live}</b>{word}' if (live or flight) else ''
    return (f'<a class="row rung" href="#" style="--inset:16px"><span class="tx"><span class="t">{E(name)}</span><span class="d">{E(note)}</span></span>'
            f'<span class="dots" aria-hidden="true">{dots or "<i class=z></i>"}</span><span class="n">{n}</span></a>')
def feed(rows):
    h = '<div class="grp feed" style="--inset:82px">'
    for tm, kind, t, d in rows:
        h += (f'<div class="row"><span class="tm">{E(tm)}</span><span class="ico {kind}">{I["check"] if kind == "won" else I["dot"]}</span>'
              f'<span class="tx"><span class="t wr">{E(t)}</span>{f"<span class='d wr'>{E(d)}</span>" if d else ""}</span></div>')
    return h + '</div>'
def ready_inline(dom, place, kind, field, gap, primary):
    return (f'<div class="open"><div class="hd">{tile(dom, place)}<span class="tx"><span class="kick">{E(kind)}</span><span class="ttl">{E(place)}</span></span></div>'
            + (f'<div class="fld"><p class="l">{E(field[0])}</p><p class="v">{E(field[1])}</p></div>' if field else '')
            + (f'<div class="gap"><p class="l">Only you can write this</p><p class="q">{E(gap)}</p><div class="inp">A sentence or two</div></div>' if gap else '')
            + f'<div class="btns"><button class="btn s sm">Skip</button><button class="btn p">{E(primary)}</button></div></div>')
def ready_row(dom, place, detail):
    return f'<a class="row" href="#">{tile(dom, place)}<span class="tx"><span class="t">{E(place)}</span><span class="d">{E(detail)}</span></span>{I["chev"]}</a>'
def row3(t, d, dt_, dom=None):
    st = ' style="--inset:68px"' if dom else ''
    return f'<div class="row"{st}>{tile(dom) if dom else ""}<span class="tx"><span class="t">{E(t)}</span><span class="d">{E(d)}</span></span><span class="dt">{E(dt_)}</span></div>'
def page(title, body, desk=False, w14=False):
    cls = 'lab' + (' desk' if desk else '') + (' w14' if w14 else '')
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
            f'<meta name="theme-color" content="#F2F2F7"><meta name="robots" content="noindex,nofollow"><title>{E(title)} · PRmonster lab</title>'
            f'<link rel="stylesheet" href="../today-native/native.css"><link rel="stylesheet" href="impact.css"></head><body class="{cls}">{SB}\n{body}'
            '<div class="home-ind" aria-hidden="true"></div></body></html>')
def assemble(title, dom, name, review_n, nx, lab, left, right, phone_order, desk, w14, mark):
    lt = f'<div class="lt"><p class="ov">Sunday 6 December <span class="nb">{E(mark)}</span></p><h1 id="lt">Today</h1></div>'
    if desk:
        body = rail(dom, name, review_n) + (f'<main class="scroll"><div class="top">{lt}{status(nx)}</div>{lab}<div class="cols">'
               f'<div class="col">{"".join(left)}</div><div class="col">{"".join(right)}</div></div></main>')
        return page(title + ', desktop', body, True, w14)
    body = (nav(dom, name) + f'<main class="scroll" id="scroll">{lt}{status(nx)}<p class="hint">{I["pull"]}Pull down to refresh. Updated 09:41.</p>'
            + ''.join(phone_order) + lab + '</main>' + tabs())
    return page(title, body)

# ---------------------------------------------------------------- screen a (month 2, sample)
def screen_a(desk=False, w14=False):
    m = model_a(A); W = 470 if desk else 326
    lab = ('<p class="labnote"><b>Sample data.</b> Kestrel Books is an invented Pro customer in month 2. Every number is computed by build.py from rows shaped like '
           'placements, ai_citation_checks and scores, plus the proposed web_mentions, domain_authority and impact_snapshots tables.</p>')
    top = sh('Top story') + ('<div class="grp" style="--inset:16px"><div class="hl"><span class="k">' + tile('thefintechtimes.com', 'The Fintech Times') +
           'The Fintech Times · Found 06:10</span><h2>You are quoted in The Fintech Times</h2>'
           '<p>An editor used your answer on late invoices. The article links to your site.</p>'
           '<p class="q">"Most freelancers do not need more software. They need to get paid on time."</p>'
           f'<a class="lk" href="#">Open the live page {I["ext"]}</a></div></div>')
    climb = (f'<div class="climb"><p class="ttl">{m["live_now"]} places feature you now</p>'
             f'<p class="sub">You started with {m["base"]} on {m["base_date"]}. Week {m["week_n"]} with your team.</p>'
             + climb_svg(m['weeks'], m['series'], m['base'], m['marks'], W=W)
             + '<p class="leg"><span><i></i>Live, checked on the page</span><span><i class="d"></i>Your first scan</span></p></div>')
    rows = (mrow('Links to your site', str(m['links'][-1]), f'from {m["links"][0]}', f'{m["follow"]} pass authority. {m["nof"]} are nofollow or ugc, counted apart.',
                 f'+{m["links"][-1] - m["links"][0]}', '', m['links'])
            + mrow('Sites that mention you', str(m['mentions'][-1]), f'from {m["mentions"][0]}', f'Your name, read on each page. {m["new_week"]} new this week.',
                   f'+{m["mentions"][-1] - m["mentions"][0]}', '', m['mentions'])
            + mrow('AI answers that name you', f'{m["named"][-1]} of {m["asked"]}', '', f'Your site cited in {m["cited"]}. Exa web answers and a Gemini model, every Monday.',
                   f'+{m["named"][-1] - m["named"][0]}', '', m['named'])
            + mrow('Your site authority', f'{m["own"][-1]}', 'of 10', f'Open PageRank, from Common Crawl links. {m["own_base"]} at your first scan.',
                   f'+{m["own"][-1] - m["own_base"]:.1f}', '', m['own'])
            + mrow('Where you were featured', f'{m["med"]}', 'median authority', f'Highest: {m["top"]["domain"]} at {m["top"]["score"]}. '
                   f'{m["top100k"]} are among the 100,000 most visited sites in Chrome.'))
    impact = (sh('Your impact', f'Since {m["base_date"]}') + f'<div class="grp" style="--inset:16px">{climb}{rows}</div>'
              + '<p class="sf">Tap any number for its proof: the live page, the day it was found, the source.</p>')
    ready = (sh('Ready for your approval', '3') + '<div class="grp">'
             + ready_inline('freelancertools.org', 'Freelancer Tools Awards 2027', 'Award entry', ('Category', 'Best tool for solo businesses'), 'One result a customer got, in numbers.', 'Add it and approve')
             + ready_row('capterra.com', 'Capterra', 'Listing. Ready to approve.') + ready_row('podcasts.apple.com', 'The Solo Business', 'Guest request. Ready to approve.')
             + f'<a class="row lnkrow" href="#" style="--inset:16px"><span class="tx"><span class="t">See all 3 in Review</span></span>{I["chev"]}</a></div>'
             + '<p class="sf">Nothing goes out until you say yes.</p>')
    only = (sh('Only you can do this') + '<div class="grp">'
            + f'<a class="row" href="#"><span class="tile red">{I["key"]}</span><span class="tx"><span class="t">Verify your G2 profile</span><span class="d">Sign in with your work email. About 5 minutes.</span></span>{I["chev"]}</a></div>')
    since = sh('Since yesterday') + feed([
        ('06:10', 'won', 'You are quoted in The Fintech Times.', 'Found on the page. It links to your site.'),
        ('06:04', 'did', 'Your team prepared an award entry for Freelancer Tools Awards.', 'It needs one line from you.'),
        ('Sat', 'won', 'Bookkeeping Today added a link to your site.', 'Your team asked after it named you without one.'),
        ('Sat', 'did', 'Your team checked the 9 places your items went to.', 'Nothing new on 8 of them yet.')])
    ladder = (sh('The ladder', 'Easy wins first') + '<div class="grp" style="--inset:16px">'
              + rung('Listings and directories', 6, 1, 'BetaList, G2, Dealroom and 3 more') + rung('Showcases and launches', 2, 0, 'Product Hunt, Uneed')
              + rung('Awards, grants and programs', 1, 2, 'Shortlisted: Small Business Tech Awards') + rung('Podcasts and talks', 1, 1, 'The Freelance Files')
              + rung('Articles and posts', 2, 1, 'Bookkeeping Today, Indie Hackers') + rung('Data stories', 0, 1, 'Late invoices survey, being written')
              + rung('Expert Wire', 1, 0, 'Picked up by Freelance Weekly') + rung('Profile and Wikidata fixes', 3, 0, 'Wikidata item, schema, About page', 'done')
              + rung('Journalists', 1, 1, 'Last on the ladder, on Pro') + '</div><p class="sf">Filled dot: live and checked. Ring: on its way.</p>')
    coming = (sh('Coming up') + '<div class="grp" style="--inset:16px">' + row3('Next run', 'Your team plans and drafts', 'Today 14:00')
              + row3('AI answer check', 'The same 8 questions, so weeks compare', 'Mon 05:00') + row3('Small Business Tech Awards', 'Winners announced', '15 Jan')
              + row3('Authority update', 'Common Crawl\'s next link graph', 'Monthly') + '</div>')
    return assemble('Today, month 2 (sample)', 'kestrelbooks.app', 'Kestrel Books', 3, 'today 14:00', lab,
                    [top, ready, only, since, coming], [impact, ladder], [top, impact, ready, only, since, ladder, coming], desk, w14, 'Sample data, see note at the foot')

# ---------------------------------------------------------------- screen b (day 3, Aloya)
def screen_b(desk=False, w14=False):
    b = B; ai_ = b['ai_dry_run']; r = b['ready']; W = 470 if desk else 326
    lab = ('<p class="labnote"><b>Aloya CY, real records.</b> Brief v6, the drafts of 27 and 28 Nov, the approved TechIsland item and the AI answer dry run of 5 Dec. '
           'Dates shifted so the plan started Fri 4 Dec, and live submissions are assumed on (today SUBMISSIONS_LIVE is off). Rows that wait for a first reading need new jobs (README).</p>')
    top = sh('Top story') + ('<div class="grp" style="--inset:16px"><div class="hl"><span class="k">' + tile('thetechisland.org') +
           'Cyprus Tech Ecosystem Map · Approved Fri</span><h2>Your first listing is approved</h2>'
           '<p>It goes out with the next run. Then your team checks the page itself until Aloya shows up there.</p></div></div>')
    start = ('<div class="climb"><p class="ttl">Your starting line is saved</p>'
             '<p class="sub">Day 3. Nothing is live yet, and that is normal. From here every number shows its change.</p>'
             + proof_svg(W=W) + '<p class="leg"><span>After an item goes out, your team checks the place on these days. A find is kept with the live link and a screenshot.</span></p></div>')
    rows = (mrow('Places that feature you', '0', 'live', '1 approved and 4 ready for your yes. 3 more places in your plan.', '', '', None, 'Baseline')
            + mrow('AI answers that name you', f'{ai_["named"]} of {ai_["answers"]}', '', f'Exa named and cited aloya.cy 3 times. One model took you for {ai_["misread_as"]}.',
                   '1 to fix', 'warn', None, 'Baseline')
            + mrow('Your brief score', '35', 'of 100', 'Counted from what we can source. 4 questions wait in your brief.', '', '', None, 'Baseline')
            + mrow('Links to your site', 'First count Mon 7 Dec', '', 'Every outside page that links to aloya.cy, read live. Nofollow counted apart.', pending=True)
            + mrow('Sites that mention you', 'First sweep Mon 7 Dec', '', 'News, blogs and directories that name Aloya.', pending=True)
            + mrow('Your site authority', 'First reading Mon 7 Dec', '', 'Open PageRank, 0 to 10, with monthly history back to 2018, so you start with a trend.', pending=True))
    impact = (sh('Your impact', 'Since Fri 4 Dec') + f'<div class="grp" style="--inset:16px">{start}{rows}</div>'
              + '<p class="sf">No number here is a guess. A row waits until its first real reading.</p>')
    ready = (sh('Ready for your approval', '4') + '<div class="grp">' + ready_inline(r[0]['dom'], r[0]['place'], r[0]['item'], r[0]['field'], r[0]['gap'], 'Add it and approve')
             + ready_row(r[1]['dom'], r[1]['place'], 'Guest request. 1 line to write.') + ready_row(r[2]['dom'], r[2]['place'], 'Application. Closes 12 Feb 2027.')
             + f'<a class="row lnkrow" href="#" style="--inset:16px"><span class="tx"><span class="t">See all 4 in Review</span></span>{I["chev"]}</a></div>'
             + '<p class="sf">Nothing goes out until you say yes.</p>')
    only = (sh('Only you can do this') + '<div class="grp">'
            + f'<a class="row" href="#"><span class="tile red">{I["q"]}</span><span class="tx"><span class="t">4 questions about Aloya</span><span class="d">Your answers sharpen every draft.</span></span>{I["chev"]}</a></div>')
    since = sh('Since yesterday') + feed([
        ('06:12', 'did', 'Your team asked AI answer engines about Aloya.', 'Named in 3 of 6 answers. One mixed you up with another company.'),
        ('06:05', 'did', 'Your team prepared a showcase listing for software.gallery.', 'It needs one line from you.'),
        ('Fri', 'won', 'You approved the Cyprus Tech Ecosystem Map listing.', 'Your first item. It goes out with the next run.'),
        ('Fri', 'did', 'Your starting line was saved.', 'Score 35, AI answers 3 of 6, nothing live yet.')])
    ladder = (sh('The ladder', 'Easy wins first') + '<div class="grp" style="--inset:16px">'
              + rung('Listings and directories', 0, 2, 'Cyprus Tech Ecosystem Map, PWA Directory') + rung('Showcases and launches', 0, 1, 'software.gallery')
              + rung('Awards, grants and programs', 0, 1, 'IDEA Innovation Center') + rung('Podcasts and talks', 0, 1, 'Made In Cyprus Podcast')
              + rung('Profile and AI answer fixes', 0, 1, 'Correct how AI answers describe you', 'done') + rung('Articles and posts', 0, 0, 'After your first listings')
              + rung('Journalists', 0, 0, 'Last on the ladder, on Pro') + '</div><p class="sf">Filled dot: live and checked. Ring: on its way.</p>')
    coming = (sh('Coming up') + '<div class="grp" style="--inset:16px">' + row3('Next run', 'Your team plans and drafts', 'Tomorrow 06:00')
              + row3('First impact readings', 'Links, mentions and authority', 'Mon 7 Dec') + row3('IDEA Innovation Center', 'Applications close', '12 Feb', 'ideacy.net') + '</div>')
    return assemble('Today, day 3 (Aloya)', 'aloya.cy', 'Aloya CY', 4, 'tomorrow 06:00', lab,
                    [top, ready, only, since, coming], [impact, ladder], [top, impact, ready, only, since, ladder, coming], desk, w14, 'Aloya, real records, dates shifted')

OUT = {'today-month2.html': screen_a(), 'today-month2-desktop.html': screen_a(True), 'today-month2-desktop-1440.html': screen_a(True, True),
       'today-day3.html': screen_b(), 'today-day3-desktop.html': screen_b(True), 'today-day3-desktop-1440.html': screen_b(True, True)}
for n, h in OUT.items():
    assert '\u2013' not in h and '\u2014' not in h, f'dash in {n}'
    (D / n).write_text(h)
print('wrote', ', '.join(OUT))
