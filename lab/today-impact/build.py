"""python3 build.py -> data/*.json, today-month2*.html and today-day3*.html (phone; desktop with rail and two columns).
Premium pass (2026-12-06): same rows, same copy, new hand-built components (premium.css, premium.js, no UI kit).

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
    link_hosts = sorted(hosts(today, link=True)); all_hosts = sorted(hosts(today))
    feat_rows = [(x['domain'], x['score']) for x in feat]
    return dict(link_hosts=link_hosts, all_hosts=all_hosts, feat_rows=feat_rows, series_weeks=[w.isoformat() for w in weeks], series=series, weeks=[dfmt(weeks[0]), 'Today'], base=series[0], marks=[(wk(first['listing']), 'First listing'), (wk(first['article']), 'First article')],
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

# ---------------------------------------------------------------- premium kit (redesign 2026-12-06: same content, premium craft)
FAV = {p.stem for p in (D / 'img' / 'fav').glob('*.png')}
NOFAV = {'ideacy.net'}  # its favicon is a generic globe: a monogram reads better
def favsrc(dom):
    if dom in NOFAV: return None
    if dom in FAV: return f'img/fav/{dom}.png'
    if dom in IMG and dom not in ('wordmark',): return f'img/{dom}.png'
    return None
TINTS = [('#EFE9E1', '#6B5A45'), ('#E6ECF5', '#3D5577'), ('#ECE7F6', '#5A4A86'), ('#E3F0EA', '#2F6A4F'), ('#F3E5E2', '#8A3A30')]
def mono(name, cls):
    bg, fg = TINTS[sum(map(ord, name)) % len(TINTS)]
    return f'<span class="{cls} mono" style="--mb:{bg};--mf:{fg}">{E(name[:1].upper())}</span>'
def fav(dom, name='', cls='fvb'):
    s = favsrc(dom)
    return f'<span class="{cls}"><img src="{s}" alt=""></span>' if s else mono(name or dom, cls)
def stack(doms, total, n=4):
    pick = []
    for d in doms:
        if favsrc(d) and d not in pick: pick.append(d)
    pick = pick[:n]; more = total - len(pick)
    return ('<span class="stack" aria-hidden="true">' + ''.join(fav(d, cls='fc') for d in pick)
            + (f'<span class="fc more">+{more}</span>' if more > 0 else '') + '</span>')

# one icon set, drawn for this screen: 24 grid, 1.75 stroke, round caps and joins
IC = dict(
  listing='<rect x="4.5" y="4" width="15" height="16" rx="3.5"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4"/>',
  showcase='<path d="M12 3.6c2.9 1.7 4.4 4.8 4.1 8.9l-2.3 3H10.2l-2.3-3C7.6 8.4 9.1 5.3 12 3.6z"/><circle cx="12" cy="9.6" r="1.7"/><path d="M10 18.2l2 2.3 2-2.3"/>',
  award='<circle cx="12" cy="9.5" r="5.5"/><circle cx="12" cy="9.5" r="2.2"/><path d="M8.6 13.8L7.4 20.5l4.6-2.2 4.6 2.2-1.2-6.7"/>',
  podcast='<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M5.8 11.5a6.2 6.2 0 0 0 12.4 0M12 17.7v2.8M9 20.5h6"/>',
  article='<path d="M4.5 5.5h11v13a1.5 1.5 0 0 0 1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M15.5 9h3.5v9.5a1.5 1.5 0 0 1-3 0M8 9h4.5M8 12.5h4.5M8 16h3"/>',
  data='<path d="M4 20h16"/><rect x="5.5" y="11.5" width="3.2" height="5.5" rx="1"/><rect x="10.4" y="6.5" width="3.2" height="10.5" rx="1"/><rect x="15.3" y="9.5" width="3.2" height="7.5" rx="1"/>',
  wire='<circle cx="12" cy="12" r="1.9"/><path d="M8.6 8.6a4.8 4.8 0 0 0 0 6.8M15.4 8.6a4.8 4.8 0 0 1 0 6.8M5.8 5.8a8.8 8.8 0 0 0 0 12.4M18.2 5.8a8.8 8.8 0 0 1 0 12.4"/>',
  profile='<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.9 16.2c.6-1.5 1.7-2.3 3.1-2.3s2.5.8 3.1 2.3M14.5 10h3M14.5 13.5h2"/>',
  press='<path d="M12 3.2l5.8 6.6L12 20.8 6.2 9.8z"/><circle cx="12" cy="11.4" r="1.7"/><path d="M12 3.2v6.5"/>',
  link='<path d="M10.2 13.8a3.9 3.9 0 0 0 5.5 0l2.7-2.7a3.9 3.9 0 0 0-5.5-5.5l-1.1 1.1"/><path d="M13.8 10.2a3.9 3.9 0 0 0-5.5 0l-2.7 2.7a3.9 3.9 0 0 0 5.5 5.5l1.1-1.1"/>',
  mention='<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-7.2L7.5 20.3V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13h5"/>',
  ai='<path d="M11 4l1.8 4.9 4.9 1.8-4.9 1.8L11 17.4l-1.8-4.9-4.9-1.8 4.9-1.8z"/><path d="M18 15.5v4.2M15.9 17.6h4.2"/>',
  authority='<path d="M12 3.5l7 2.7v5.3c0 4.2-2.9 7.8-7 9-4.1-1.2-7-4.8-7-9V6.2z"/><path d="M8.9 12.1l2.2 2.2 4.1-4.3"/>',
  featured='<path d="M12 4.2l2.3 4.7 5.2.8-3.8 3.6.9 5.2L12 16l-4.6 2.5.9-5.2-3.8-3.6 5.2-.8z"/>',
  score='<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  key='<circle cx="8.2" cy="15.3" r="3.8"/><path d="M11 12.5l7.5-7.5M15.8 7.7l2.4 2.4M13.7 9.8l1.8 1.8"/>',
  question='<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.5v.5M12 16.9v.2"/>',
  ext='<path d="M9 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5V15M13.5 5H19v5.5M19 5l-8 8"/>',
  arrow='<path d="M7 17L17 7M9 7h8v8"/>',
  chev='<path d="M9.5 6l6 6-6 6"/>',
  check='<path d="M5.5 12.5l4.2 4.2L18.5 8"/>',
  clock='<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  repeat='<path d="M17 4.5l2.5 2.5L17 9.5"/><path d="M19.5 7H9a4.5 4.5 0 0 0-4.5 4.5M7 19.5L4.5 17 7 14.5"/><path d="M4.5 17H15a4.5 4.5 0 0 0 4.5-4.5"/>',
  down='<path d="M7 10l5 5 5-5"/>', pull='<path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/>',
  skip='<path d="M14.5 6l-6 6 6 6"/>',
)
def ic(name, cls='ic'): return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true">{IC[name]}</svg>'

_uid = [0]
def uid(p): _uid[0] += 1; return f'{p}{_uid[0]}'

def smooth(pts):
    """Monotone cubic (Fritsch-Carlson): a soft curve that never overshoots the real values."""
    n = len(pts); xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    if n < 3: return 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in pts)
    dx = [xs[i + 1] - xs[i] for i in range(n - 1)]; sl = [(ys[i + 1] - ys[i]) / dx[i] for i in range(n - 1)]
    m = [sl[0]] + [0 if sl[i - 1] * sl[i] <= 0 else (sl[i - 1] + sl[i]) / 2 for i in range(1, n - 1)] + [sl[-1]]
    for i in range(n - 1):
        if sl[i] == 0: m[i] = m[i + 1] = 0; continue
        a, b = m[i] / sl[i], m[i + 1] / sl[i]; t = a * a + b * b
        if t > 9: k = 3 / t ** .5; m[i] = k * a * sl[i]; m[i + 1] = k * b * sl[i]
    d = f'M{xs[0]:.1f},{ys[0]:.1f}'
    for i in range(n - 1):
        h = dx[i] / 3
        d += f' C{xs[i] + h:.1f},{ys[i] + m[i] * h:.1f} {xs[i + 1] - h:.1f},{ys[i + 1] - m[i + 1] * h:.1f} {xs[i + 1]:.1f},{ys[i + 1]:.1f}'
    return d

def spark(vals, color, w=76, h=30):
    lo, hi = min(vals), max(vals); rng = (hi - lo) or 1
    pts = [(i * w / (len(vals) - 1), h - 5 - (v - lo) / rng * (h - 10)) for i, v in enumerate(vals)]
    d = smooth(pts); g = uid('sg'); x, y = pts[-1]
    return (f'<svg class="spark" viewBox="0 0 {w} {h}" aria-hidden="true" data-anim><defs><linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{color}" stop-opacity=".26"/><stop offset="1" stop-color="{color}" stop-opacity="0"/></linearGradient></defs>'
            f'<path class="sa" d="{d} L{w},{h} L0,{h} Z" fill="url(#{g})"/><path class="sl" d="{d}" pathLength="1" stroke="{color}"/>'
            f'<circle class="se" cx="{x:.1f}" cy="{y:.1f}" r="5" fill="{color}" fill-opacity=".18"/><circle class="se" cx="{x:.1f}" cy="{y:.1f}" r="2.6" fill="{color}"/></svg>')

def hero_chart(m, W):
    """Places that feature you, week by week (white on the red card), first-scan baseline dashed, two milestone pins,
    a glowing end point and a scrub cursor (premium.js) that reads each week's value."""
    H = 172; L, R, T, B = 6, 34, 48, 24
    vals = m['series']; n = len(vals) - 1; hi = max(vals) * 1.06; base = m['base']
    X = lambda i: L + i * (W - L - R) / n
    Y = lambda v: T + (H - T - B) * (1 - v / hi)
    pts = [(X(i), Y(v)) for i, v in enumerate(vals)]
    line = smooth(pts); g = uid('hg'); f = uid('gl')
    wk = [dt.date.fromisoformat(x) for x in m['series_weeks']]
    tips = [[round(x, 1), round(y, 1), ('First scan, ' + dfmt(wk[0])) if i == 0 else ('Today' if i == n else 'Week of ' + dfmt(wk[i])), vals[i]] for i, (x, y) in enumerate(pts)]
    s = [f'<div class="chart" data-pts=\'{json.dumps(tips)}\' data-w="{W}" data-h="{H}">',
         f'<svg class="hc" viewBox="0 0 {W} {H}" role="img" aria-label="Places that feature you, week by week, from {base} to {vals[-1]}" data-anim>',
         f'<defs><linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".46"/><stop offset=".7" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
         f'<filter id="{f}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter></defs>']
    for k in (1, 2, 3):
        yy = T + (H - T - B) * k / 4
        s.append(f'<line x1="{L}" x2="{W - R}" y1="{yy:.1f}" y2="{yy:.1f}" class="grid"/>')
    s.append(f'<line x1="{L}" x2="{W - R}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" class="axis"/>')
    s.append(f'<line x1="{L}" x2="{W - R}" y1="{Y(base):.1f}" y2="{Y(base):.1f}" class="basel"/>')
    s.append(f'<text x="{W - R + 8:.1f}" y="{Y(base) + 4:.1f}" class="bv">{base}</text>')
    s.append(f'<path class="ha" d="{line} L{X(n):.1f},{Y(0):.1f} L{X(0):.1f},{Y(0):.1f} Z" fill="url(#{g})"/>')
    s.append(f'<path class="hglow" d="{line}" filter="url(#{f})"/><path class="hl" d="{line}" pathLength="1"/>')
    for i, label in m['marks']:
        x, y = pts[i]; pw = len(label) * 6.1 + 20; px = min(max(x - pw / 2, L), W - R - pw)
        s.append(f'<g class="pin" style="--d:{.5 + i * .09:.2f}s"><line x1="{x:.1f}" x2="{x:.1f}" y1="28" y2="{y - 7:.1f}" class="pinl"/>'
                 f'<rect x="{px:.1f}" y="6" width="{pw:.1f}" height="22" rx="11" class="pinb"/><circle cx="{px + 11:.1f}" cy="17" r="3" class="pind"/>'
                 f'<text x="{px + 18:.1f}" y="21" class="pint">{E(label)}</text><circle cx="{x:.1f}" cy="{y:.1f}" r="4" class="pinp"/></g>')
    x, y = pts[-1]
    s.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="11" class="halo"/><circle cx="{x:.1f}" cy="{y:.1f}" r="5" class="endp"/>'
             f'<text x="{x + 10:.1f}" y="{y + 5:.1f}" class="ev">{vals[-1]}</text>')
    s.append(f'<text x="{L}" y="{H - 4}" class="xl">{E(m["weeks"][0])}</text><text x="{W - R}" y="{H - 4}" class="xl" text-anchor="end">{E(m["weeks"][-1])}</text>')
    s.append(f'<g class="cur"><line x1="0" x2="0" y1="{T - 6}" y2="{Y(0):.1f}"/><circle cx="0" cy="0" r="5.5"/></g>')
    s.append(f'<rect class="hit" x="0" y="0" width="{W}" height="{H}"/></svg><div class="tip" role="status"><b></b><span></span></div></div>')
    return ''.join(s)

def proof_track(W, offs=(0, 1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60), watch=60):
    """lib/proof.ts PROOF_OFFSETS inside the Starter watch (proof_watch_days 60, plan-caps.ts), square-root scale."""
    H = 58; L, R = 8, 10
    X = lambda d: L + (d / watch) ** 0.5 * (W - L - R)
    s = [f'<svg class="pt" viewBox="0 0 {W} {H}" role="img" aria-label="{len(offs)} check days after an item goes out, day 0 to day {watch}" data-anim>',
         f'<line x1="{X(0):.1f}" x2="{X(watch):.1f}" y1="20" y2="20" class="ptl"/><line x1="{X(0):.1f}" x2="{X(watch):.1f}" y1="20" y2="20" class="ptf" pathLength="1"/>']
    for k, d in enumerate(offs):
        r = 5 if d in (0, watch) else 3.6
        s.append(f'<circle cx="{X(d):.1f}" cy="20" r="{r}" class="ptd{" p0" if d == 0 else ""}" style="--i:{k}"/>')
    for d, lab in [(0, 'Day 0'), (3, 'Day 3'), (14, 'Day 14'), (30, 'Day 30'), (watch, f'Day {watch}')]:
        a = 'start' if d == 0 else 'end' if d == watch else 'middle'
        s.append(f'<text x="{X(d):.1f}" y="48" text-anchor="{a}">{lab}</text>')
    return ''.join(s) + '</svg>'

def seg_ring(segs, size=100, sw=10):
    """One arc per AI answer of the newest run: cited, named, misread, not yet. Fitness-ring geometry, segmented."""
    import math
    N = len(segs); r = (size - sw) / 2; c = size / 2; gap = 5.5 if N > 10 else 9
    P = lambda a: (c + r * math.cos(math.radians(a)), c + r * math.sin(math.radians(a)))
    out = [f'<svg class="ring" viewBox="0 0 {size} {size}" aria-hidden="true" data-anim>']
    for i, cls in enumerate(segs):
        a0 = -90 + i * 360 / N + gap / 2; a1 = -90 + (i + 1) * 360 / N - gap / 2
        (x0, y0), (x1, y1) = P(a0), P(a1)
        out.append(f'<path class="sg {cls}" style="--i:{i}" d="M{x0:.2f},{y0:.2f} A{r},{r} 0 0 1 {x1:.2f},{y1:.2f}" stroke-width="{sw}"/>')
    return ''.join(out) + '</svg>'

def gauge(value, maxv, base, grad, size=100, sw=10):
    """270 degree gauge (0 to max), with a tick where the value stood at the first scan."""
    import math
    r = (size - sw) / 2; c = size / 2
    P = lambda a, rr=r: (c + rr * math.cos(math.radians(a)), c + rr * math.sin(math.radians(a)))
    (x0, y0), (x1, y1) = P(135), P(45)
    d = f'M{x0:.2f},{y0:.2f} A{r},{r} 0 1 1 {x1:.2f},{y1:.2f}'; g = uid('gg')
    s = (f'<svg class="gauge" viewBox="0 0 {size} {size}" aria-hidden="true" data-anim><defs><linearGradient id="{g}" x1="0" y1="1" x2="1" y2="0">'
         f'<stop offset="0" stop-color="{grad[0]}"/><stop offset="1" stop-color="{grad[1]}"/></linearGradient></defs>'
         f'<path d="{d}" class="gt" stroke-width="{sw}"/><path d="{d}" class="gv" pathLength="100" stroke="url(#{g})" stroke-width="{sw}" style="--p:{value / maxv * 100:.1f}"/>')
    if base is not None:
        a = 135 + 270 * base / maxv; (bx0, by0), (bx1, by1) = P(a, r - sw / 2 - 3), P(a, r + sw / 2 + 3)
        s += f'<line x1="{bx0:.2f}" y1="{by0:.2f}" x2="{bx1:.2f}" y2="{by1:.2f}" class="gb"/>'
    return s + '</svg>'

def num(v, dec=0):
    return f'<span class="num" data-count="{v}" data-dec="{dec}">{v:.{dec}f}</span>'

def pill(txt, cls=''): return f'<span class="pill {cls}">{E(txt)}</span>'

def mtile(accent, icon, label, value_html, detail='', delta='', delta_cls='up', viz='', foot='', cls='', aria=''):
    return (f'<a class="mt press {cls}" href="#" style="--ac:var(--{accent});--acs:var(--{accent}-soft)" aria-label="{E(aria or label)}, open the proof">'
            f'<span class="mh"><span class="mi">{ic(icon)}</span><span class="ml">{E(label)}</span>{ic("arrow", "go")}</span>'
            f'<span class="mv">{value_html}</span>'
            + (f'<span class="mr">{pill(delta, delta_cls) if delta else ""}{viz}</span>' if (delta or viz) else '')
            + (f'<span class="md">{E(detail)}</span>' if detail else '') + (foot or '') + '</a>')

def ring_tile(accent, icon, label, ring_svg, center, unit, legend, detail, delta='', delta_cls='up', cls=''):
    lg = ''.join(f'<span><i class="{k}"></i>{E(t)}</span>' for k, t in legend)
    return (f'<a class="mt ringt press {cls}" href="#" style="--ac:var(--{accent});--acs:var(--{accent}-soft)" aria-label="{E(label)}, open the proof">'
            f'<span class="mh"><span class="mi">{ic(icon)}</span><span class="ml">{E(label)}</span>{ic("arrow", "go")}</span>'
            f'<span class="rw"><span class="rg">{ring_svg}<span class="rc"><b>{center}</b><small>{E(unit)}</small></span></span>'
            f'<span class="lgd">{lg}{pill(delta, delta_cls) if delta else ""}</span></span>'
            f'<span class="md">{E(detail)}</span></a>')

def swarm(rows, top, med):
    """Each place that featured you, placed by its Open PageRank score on a 0 to 10 line; lanes stop overlaps."""
    lanes = []; out = []
    for dom, sc in sorted(rows, key=lambda r: r[1]):
        for li, last in enumerate(lanes):
            if sc - last >= .78: lanes[li] = sc; break
        else: lanes.append(sc); li = len(lanes) - 1
        out.append(f'<span class="sw-i{" top" if dom == top else ""}" style="--x:{sc / 10:.3f};--l:{li}" title="{E(dom)} {sc}">{fav(dom, dom, "fc")}</span>')
    nl = len(lanes)
    return (f'<span class="swarm" style="--lanes:{nl}" aria-hidden="true"><span class="sw-axis"></span>'
            f'<span class="sw-med" style="--x:{med / 10:.3f}"><b>Median {med}</b></span>' + ''.join(out)
            + '<span class="sw-t t0" style="--x:0">0</span><span class="sw-t" style="--x:.5">5</span><span class="sw-t t1" style="--x:1">10</span></span>')

# ---------------------------------------------------------------- chrome
def nav(dom, name):
    return (f'<header class="nav" id="nav"><img class="wm" src="img/wordmark.png" alt="PRmonster"><span class="it">Today</span><span class="r">'
            f'<button class="ws press" aria-label="Switch workspace">{fav(dom, name, "wsf")}<span>{E(name)}</span>{ic("down")}</button></span></header>')
def rail(dom, name, review_n):
    h = (f'<aside class="rail"><img class="wm" src="img/wordmark.png" alt="PRmonster">'
         f'<button class="ws press">{fav(dom, name, "wsf")}<span class="wn">{E(name)}</span>{ic("down")}</button><nav>')
    for k, t, n in [('today', 'Today', ''), ('review', 'Review', str(review_n)), ('out', 'Out the door', ''), ('results', 'Results', ''), ('brief', 'Brief', ''), ('places', 'Places', '')]:
        h += f'<a class="it{" on" if k == "today" else ""}" href="#"><svg viewBox="0 0 24 24">{TAB[k]}</svg>{t}{f"<span class=n>{n}</span>" if n else ""}</a>'
    return h + f'</nav><span class="sp"></span><a class="it" href="#"><svg viewBox="0 0 24 24">{TAB["settings"]}</svg>Settings</a></aside>'
def tabs():
    return '<nav class="tabs" aria-label="Tabs">' + ''.join(f'<a href="#"{" class=on aria-current=page" if k == "today" else ""}><svg viewBox="0 0 24 24">{TAB[k]}</svg>{t}</a>'
        for k, t in [('today', 'Today'), ('review', 'Review'), ('out', 'Out the door'), ('results', 'Results'), ('more', 'More')]) + '</nav>'
MON = ('<span class="mon" aria-hidden="true"><img class="body" src="img/monster-body.png" alt=""><span class="eye"><img class="sclera" src="img/monster-sclera.png" alt="">'
       '<img class="iris" src="img/monster-iris.png" alt=""></span></span>')
def status(nx, plan):
    return (f'<div class="stat" role="status">{MON}<span class="tt"><b>Your team is on</b><span>Next run {E(nx)}</span></span>'
            f'<span class="planchip"><i></i>{E(plan)}</span></div>')
def sh(title, meta='', count=''):
    return (f'<div class="sh"><h3>{E(title)}{f"<span class=cnt>{E(count)}</span>" if count else ""}</h3>{f"<span class=meta>{E(meta)}</span>" if meta else ""}</div>')

def wallet(front, behind, n_all):
    st = ''.join(f'<div class="strip s{k}">{fav(d, p, "fvb")}<span class="tx"><b>{E(p)}</b><span>{E(dd)}</span></span>{ic("chev", "chev")}</div>'
                 for k, (d, p, dd) in enumerate(behind))
    return (f'<div class="wallet">{st}{front}</div>'
            f'<div class="swipe" aria-hidden="true"><span>{ic("skip")}Skip</span><span class="trk"><i></i></span><span>Approve{ic("chev")}</span></div>'
            f'<a class="seeall press" href="#">See all {n_all} in Review{ic("chev")}</a>'
            '<p class="sf">Swipe left to skip. Swipe right approves once nothing is missing. Nothing goes out until you say yes.</p>')
def pass_card(dom, place, kind, field, gap, primary, need):
    return (f'<div class="pass sw" data-gaps="{1 if gap else 0}"><div class="ph">{fav(dom, place, "fvb lg")}<span class="tx"><span class="kick">{E(kind)}</span>'
            f'<span class="pn">{E(place)}</span></span>{pill(need, "red") if need else ""}</div><div class="perf" aria-hidden="true"></div>'
            + (f'<div class="pf"><span class="l">{E(field[0])}</span><span class="v">{E(field[1])}</span></div>' if field else '')
            + (f'<div class="gap"><span class="l">{ic("key", "gk")}Only you can write this</span><p class="q">{E(gap)}</p><div class="inp">A sentence or two</div></div>' if gap else '')
            + f'<div class="btns"><button class="btn s press">Skip</button><button class="btn p press">{E(primary)}</button></div></div>')

def only_card(icon, title, detail, chip):
    return (f'<a class="only press" href="#"><span class="oi">{ic(icon)}</span><span class="tx"><b>{E(title)}</b><span>{E(detail)}</span>{pill(chip, "red soft")}</span>'
            f'{ic("chev", "chev")}</a>')

SPARKS = ''.join(f'<i style="--a:{a}deg"></i>' for a in (-64, -32, 0, 32, 64))
def feed(rows):
    won = sum(1 for r in rows if r[1] == 'won'); did = len(rows) - won
    h = (f'<div class="feedsum"><img class="mlook" src="img/monster-lookup.png" alt="">'
         f'<span class="tx"><b>{won} {"win" if won == 1 else "wins"} since yesterday</b><span>And {did} things your team did</span></span></div><div class="feed">')
    for tm, kind, t, d in rows:
        node = (f'<span class="node won">{ic("check")}<span class="burst" aria-hidden="true">{SPARKS}</span></span>' if kind == 'won'
                else '<span class="node did"><i></i></span>')
        h += (f'<div class="ev {kind}"><span class="tm">{E(tm)}</span>{node}<div class="evc">'
              + ('<span class="earned">Earned</span>' if kind == 'won' else '') + f'<p class="t">{E(t)}</p>{f"<p class=d>{E(d)}</p>" if d else ""}</div></div>')
    return h + '</div>'

def ladder(rungs):
    nxt = next((i for i, r in enumerate(rungs) if r[2] == 0 and r[3] > 0), None)
    h = '<div class="ladder">'
    for i, (name, icon, live, flight, note, word) in enumerate(rungs):
        st = 'live' if live else ('fly' if flight else 'zero')
        climbed = ' climbed' if (i > 0 and live) else ''
        ct = f'<b>{live}</b><span>{E(word)}</span>' if live else ''
        fl = f'<span class="fl">{flight} on its way</span>' if flight else ''
        h += (f'<a class="rung {st}{climbed}{" next" if i == nxt else ""} press" href="#" style="--i:{i}"><span class="rail-l" aria-hidden="true"></span>'
              f'<span class="nd">{ic(icon)}</span><span class="tx"><span class="t">{E(name)}{"<span class=nx>Next up</span>" if i == nxt else ""}</span>'
              f'<span class="d">{E(note)}</span></span><span class="ct">{ct}{fl}</span></a>')
    return h + '</div>'

def cal(top, big, icon=None):
    return f'<span class="cal"><span class="ct">{E(top)}</span>{ic(icon) if icon else f"<b>{E(big)}</b>"}</span>'
def coming(rows):
    return '<div class="card list">' + ''.join(
        f'<div class="crow">{cal(*c)}<span class="tx"><b>{E(t)}</b><span>{E(d)}</span></span><span class="tm">{E(tm)}</span></div>' for c, t, d, tm in rows) + '</div>'

def page(title, body, desk=False, w14=False):
    cls = 'lab' + (' desk' if desk else '') + (' w14' if w14 else '')
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
            f'<meta name="theme-color" content="#F4F3F0"><meta name="robots" content="noindex,nofollow"><title>{E(title)} · PRmonster lab</title>'
            f'<link rel="stylesheet" href="premium.css"><script src="premium.js" defer></script></head><body class="{cls}">{SB}\n{body}'
            '<div class="toast" id="toast" role="status"></div><div class="home-ind" aria-hidden="true"></div></body></html>')

def assemble(title, dom, name, review_n, nx, plan, lab, mark, left, right, phone_order, desk, w14):
    lt = (f'<div class="lt"><p class="ov">Sunday 6 December<span class="labchip">{E(mark)}</span></p><h1 id="lt">Today</h1></div>')
    if desk:
        body = rail(dom, name, review_n) + (f'<main class="scroll"><div class="top">{lt}{status(nx, plan)}</div>{lab}<div class="cols">'
               f'<div class="col">{"".join(left)}</div><div class="col">{"".join(right)}</div></div></main>')
        return page(title + ', desktop', body, True, w14)
    body = (nav(dom, name) + f'<main class="scroll" id="scroll">{lt}{status(nx, plan)}<p class="hint">{ic("pull")}Pull down to refresh. Updated 09:41.</p>'
            + ''.join(phone_order) + lab + '</main>' + tabs())
    return page(title, body)

# ---------------------------------------------------------------- screen a (month 2, sample)
LINK_C, MENT_C = '#2F6BFF', '#0E9F9A'
def screen_a(desk=False, w14=False):
    m = model_a(A); W = 438 if desk else 318
    lab = ('<p class="labnote"><b>Sample data.</b> Kestrel Books is an invented Pro customer in month 2. Every number is computed by build.py from rows shaped like '
           'placements, ai_citation_checks and scores, plus the proposed web_mentions, domain_authority and impact_snapshots tables.</p>')
    top = sh('Top story') + (
        '<article class="clip press"><div class="paper" aria-hidden="true"></div>'
        f'<div class="mast">{fav("thefintechtimes.com", "The Fintech Times", "fvb lg")}<span class="tx"><span class="outlet">The Fintech Times</span>'
        '<span class="when">Quoted · Found 06:10</span></span><span class="livechip"><i></i>Live</span></div>'
        '<h2>You are quoted in The Fintech Times</h2><p class="lede">An editor used your answer on late invoices. The article links to your site.</p>'
        '<blockquote><svg class="qm" viewBox="0 0 32 24" aria-hidden="true"><path d="M1 24V14.5C1 6.6 5.4 1.7 12.6 0l1.6 3.2C10 4.7 8 7.6 7.8 11H13v13zM18.5 24V14.5C18.5 6.6 22.9 1.7 30.1 0l1.6 3.2c-4.2 1.5-6.2 4.4-6.4 7.8h5.2v13z"/></svg><p>Most freelancers do not need more software. They need to get paid on time.</p></blockquote>'
        f'<div class="cta"><a class="btn-live" href="#">Open the live page{ic("ext")}</a><span class="proofnote">{ic("check")}Checked on the page</span></div></article>')
    hero = (sh('Your impact', f'Since {m["base_date"]}') +
            '<section class="hero" aria-label="Your impact"><div class="grain" aria-hidden="true"></div>'
            f'<div class="hh"><span class="hk">Places that feature you</span>{pill("+" + str(m["live_now"] - m["base"]) + " since your first scan", "glass")}</div>'
            f'<p class="big">{num(m["live_now"])}<span>places feature you now</span></p>'
            f'<p class="hs">You started with {m["base"]} on {m["base_date"]}. Week {m["week_n"]} with your team.</p>'
            + hero_chart(m, W) +
            '<p class="hleg"><span><i></i>Live, checked on the page</span><span><i class="d"></i>Your first scan</span><span class="scrubhint">Drag to read a week</span></p></section>')
    L, M = m['links'], m['mentions']
    runs = sorted({x['run_id'] for x in A['ai_citation_checks']})
    last = [r for r in A['ai_citation_checks'] if r['run_id'] == runs[-1]]
    segs = sorted(['cit' if r['cited'] else 'nam' if r['mentioned'] else 'mis' if r['misread'] else 'non' for r in last], key=['cit', 'nam', 'mis', 'non'].index)
    t_links = mtile('link', 'link', 'Links to your site', f'{num(L[-1])}<small>from {L[0]}</small>',
                    f'{m["follow"]} pass authority. {m["nof"]} are nofollow or ugc, counted apart.', f'+{L[-1] - L[0]}', 'up', spark(L, LINK_C),
                    stack(['producthunt.com', 'g2.com', 'alternativeto.net', 'betalist.com'] + m['link_hosts'], len(m['link_hosts'])))
    t_ment = mtile('mention', 'mention', 'Sites that mention you', f'{num(M[-1])}<small>from {M[0]}</small>',
                   f'Your name, read on each page. {m["new_week"]} new this week.', f'+{M[-1] - M[0]}', 'up', spark(M, MENT_C),
                   stack(['reddit.com', 'medium.com', 'news.ycombinator.com', 'crunchbase.com'] + m['all_hosts'], len(m['all_hosts'])))
    t_ai = ring_tile('ai', 'ai', 'AI answers that name you', seg_ring(segs), f'{num(m["named"][-1])}<i>of {m["asked"]}</i>', 'answers',
                     [('cit', f'{m["cited"]} cite your site'), ('nam', f'{segs.count("nam")} name you'), ('non', f'{segs.count("non")} not yet')],
                     'Exa web answers and a Gemini model, every Monday.', f'+{m["named"][-1] - m["named"][0]}')
    t_auth = ring_tile('auth', 'authority', 'Your site authority', gauge(m['own'][-1], 10, m['own_base'], ('#FFB21E', '#FF6A00')),
                       num(m['own'][-1], 1), 'of 10', [('gb', f'{m["own_base"]} at your first scan')],
                       'Open PageRank, from Common Crawl links.', f'+{m["own"][-1] - m["own_base"]:.1f}')
    t_feat = mtile('feat', 'featured', 'Where you were featured', f'{num(m["med"], 1)}<small>median authority</small>',
                   f'Highest: {m["top"]["domain"]} at {m["top"]["score"]}. {m["top100k"]} are among the 100,000 most visited sites in Chrome.',
                   foot=swarm(m['feat_rows'], m['top']['domain'], m['med']), cls='wide')
    bento = (f'<div class="bento">{t_links}{t_ment}{t_ai}{t_auth}{t_feat}</div>'
             '<p class="sf">Tap any number for its proof: the live page, the day it was found, the source.</p>')
    impact = hero + bento
    ready = (sh('Ready for your approval', count='3') + wallet(
        pass_card('freelancertools.org', 'Freelancer Tools Awards 2027', 'Award entry', ('Category', 'Best tool for solo businesses'),
                  'One result a customer got, in numbers.', 'Add it and approve', '1 line'),
        [('podcasts.apple.com', 'The Solo Business', 'Guest request. Ready to approve.'), ('capterra.com', 'Capterra', 'Listing. Ready to approve.')], 3))
    only = sh('Only you can do this') + only_card('key', 'Verify your G2 profile', 'Sign in with your work email.', 'About 5 min')
    since = sh('Since yesterday') + feed([
        ('06:10', 'won', 'You are quoted in The Fintech Times.', 'Found on the page. It links to your site.'),
        ('06:04', 'did', 'Your team prepared an award entry for Freelancer Tools Awards.', 'It needs one line from you.'),
        ('Sat', 'won', 'Bookkeeping Today added a link to your site.', 'Your team asked after it named you without one.'),
        ('Sat', 'did', 'Your team checked the 9 places your items went to.', 'Nothing new on 8 of them yet.')])
    lad = (sh('The ladder', 'Easy wins first') + '<div class="card">' + ladder([
        ('Listings and directories', 'listing', 6, 1, 'BetaList, G2, Dealroom and 3 more', 'live'), ('Showcases and launches', 'showcase', 2, 0, 'Product Hunt, Uneed', 'live'),
        ('Awards, grants and programs', 'award', 1, 2, 'Shortlisted: Small Business Tech Awards', 'live'), ('Podcasts and talks', 'podcast', 1, 1, 'The Freelance Files', 'live'),
        ('Articles and posts', 'article', 2, 1, 'Bookkeeping Today, Indie Hackers', 'live'), ('Data stories', 'data', 0, 1, 'Late invoices survey, being written', 'live'),
        ('Expert Wire', 'wire', 1, 0, 'Picked up by Freelance Weekly', 'live'), ('Profile and Wikidata fixes', 'profile', 3, 0, 'Wikidata item, schema, About page', 'done'),
        ('Journalists', 'press', 1, 1, 'Last on the ladder, on Pro', 'live')]) + '</div><p class="sf">Filled: live and checked. Ring: on its way.</p>')
    come = sh('Coming up') + coming([
        (('Sun', '6'), 'Next run', 'Your team plans and drafts', '14:00'), (('Mon', '7'), 'AI answer check', 'The same 8 questions, so weeks compare', '05:00'),
        (('Jan', '15'), 'Small Business Tech Awards', 'Winners announced', ''), (('Month', '', 'repeat'), 'Authority update', "Common Crawl's next link graph", 'Monthly')])
    return assemble('Today, month 2 (sample)', 'kestrelbooks.app', 'Kestrel Books', 3, 'today 14:00', 'Pro', lab, 'Sample data',
                    [top, ready, only, since, come], [impact, lad], [top, impact, ready, only, since, lad, come], desk, w14)

# ---------------------------------------------------------------- screen b (day 3, Aloya)
def screen_b(desk=False, w14=False):
    b = B; ai_ = b['ai_dry_run']; r = b['ready']; W = 438 if desk else 318
    lab = ('<p class="labnote"><b>Aloya CY, real records.</b> Brief v6, the drafts of 27 and 28 Nov, the approved TechIsland item and the AI answer dry run of 5 Dec. '
           'Dates shifted so the plan started Fri 4 Dec, and live submissions are assumed on (today SUBMISSIONS_LIVE is off). Rows that wait for a first reading need new jobs (README).</p>')
    top = sh('Top story') + (
        f'<article class="clip win press"><div class="mast">{fav("thetechisland.org", "Cyprus Tech Ecosystem Map", "fvb lg")}<span class="tx"><span class="outlet">Cyprus Tech Ecosystem Map</span>'
        '<span class="when">Listing · Approved Fri</span></span></div><h2>Your first listing is approved</h2>'
        '<p class="lede">It goes out with the next run. Then your team checks the page itself until Aloya shows up there.</p>'
        '<ol class="steps" aria-label="Where this item is"><li class="done"><i>' + ic('check') + '</i>Approved</li><li class="now"><i></i>Goes out next run</li><li><i></i>Checked on the page</li></ol></article>')
    segs = ['cit'] * ai_['cited'] + ['mis'] * ai_['misread'] + ['non'] * (ai_['answers'] - ai_['named'] - ai_['misread'])
    hero = (sh('Your impact', 'Since Fri 4 Dec') +
            '<section class="hero d3" aria-label="Your impact"><div class="grain" aria-hidden="true"></div>'
            '<video class="bounce" src="img/bounce.webm" poster="img/bounce-poster.png" autoplay loop muted playsinline aria-hidden="true"></video>'
            '<div class="hh"><span class="hk">Your starting line is saved</span></div>'
            f'<p class="big">Day {num(3)}</p><p class="hs">Nothing is live yet, and that is normal. From here every number shows its change.</p>'
            f'<div class="chips">{pill("Brief score 35", "glass")}{pill("AI answers " + str(ai_["named"]) + " of " + str(ai_["answers"]), "glass")}{pill("0 live", "glass")}</div>'
            '<div class="ptw"><p class="pth">12 checks on the live page</p>' + proof_track(W - 28) +
            '<p class="hleg"><span>After an item goes out, your team checks the place on these days. A find is kept with the live link and a screenshot.</span></p></div></section>')
    inprog = [x['dom'] for x in b['approved']] + [x['dom'] for x in r]
    t_places = mtile('feat', 'featured', 'Places that feature you', f'{num(0)}<small>live</small>',
                     '1 approved and 4 ready for your yes. 3 more places in your plan.', 'Baseline', 'base', '', stack(inprog, len(inprog), 5), cls='wide')
    t_ai = ring_tile('ai', 'ai', 'AI answers that name you', seg_ring(segs), f'{num(ai_["named"])}<i>of {ai_["answers"]}</i>', 'answers',
                     [('cit', '3 cite aloya.cy'), ('mis', '1 misread'), ('non', '2 not yet')],
                     f'One model took you for {ai_["misread_as"]}.', '1 to fix', 'warn')
    t_score = ring_tile('ink', 'score', 'Your brief score', gauge(35, 100, None, ('#6E6D74', '#111111')), num(35), 'of 100',
                        [('ink', '4 questions wait')], 'Counted from what we can source.', 'Baseline', 'base')
    pend = ''.join(f'<div class="prow"><span class="mi" style="--ac:var(--{a});--acs:var(--{a}-soft)">{ic(i)}</span><span class="tx"><b>{E(t)}</b><span>{E(d)}</span></span>'
                   f'<span class="when"><span class="shim"></span><b>{E(w[1])}</b><span>{E(w[0])}</span></span></div>' for a, i, t, d, w in [
        ('link', 'link', 'Links to your site', 'Every outside page that links to aloya.cy, read live. Nofollow counted apart.', ('First count', 'Mon 7 Dec')),
        ('mention', 'mention', 'Sites that mention you', 'News, blogs and directories that name Aloya.', ('First sweep', 'Mon 7 Dec')),
        ('auth', 'authority', 'Your site authority', 'Open PageRank, 0 to 10, with monthly history back to 2018, so you start with a trend.', ('First reading', 'Mon 7 Dec'))])
    bento = (f'<div class="bento">{t_places}{t_ai}{t_score}</div><div class="card pending"><p class="ph2">{ic("clock")}Waiting for a first reading</p>{pend}</div>'
             '<p class="sf">No number here is a guess. A row waits until its first real reading.</p>')
    impact = hero + bento
    ready = (sh('Ready for your approval', count='4') + wallet(
        pass_card(r[0]['dom'], r[0]['place'], r[0]['item'], r[0]['field'], r[0]['gap'], 'Add it and approve', '1 line'),
        [(r[2]['dom'], r[2]['place'], 'Application. Closes 12 Feb 2027.'), (r[1]['dom'], r[1]['place'], 'Guest request. 1 line to write.')], 4))
    only = sh('Only you can do this') + only_card('question', '4 questions about Aloya', 'Your answers sharpen every draft.', '4 open')
    since = sh('Since yesterday') + feed([
        ('06:12', 'did', 'Your team asked AI answer engines about Aloya.', 'Named in 3 of 6 answers. One mixed you up with another company.'),
        ('06:05', 'did', 'Your team prepared a showcase listing for software.gallery.', 'It needs one line from you.'),
        ('Fri', 'won', 'You approved the Cyprus Tech Ecosystem Map listing.', 'Your first item. It goes out with the next run.'),
        ('Fri', 'did', 'Your starting line was saved.', 'Score 35, AI answers 3 of 6, nothing live yet.')])
    lad = (sh('The ladder', 'Easy wins first') + '<div class="card">' + ladder([
        ('Listings and directories', 'listing', 0, 2, 'Cyprus Tech Ecosystem Map, PWA Directory', 'live'), ('Showcases and launches', 'showcase', 0, 1, 'software.gallery', 'live'),
        ('Awards, grants and programs', 'award', 0, 1, 'IDEA Innovation Center', 'live'), ('Podcasts and talks', 'podcast', 0, 1, 'Made In Cyprus Podcast', 'live'),
        ('Profile and AI answer fixes', 'profile', 0, 1, 'Correct how AI answers describe you', 'done'), ('Articles and posts', 'article', 0, 0, 'After your first listings', 'live'),
        ('Journalists', 'press', 0, 0, 'Last on the ladder, on Pro', 'live')]) + '</div><p class="sf">Filled: live and checked. Ring: on its way.</p>')
    come = sh('Coming up') + coming([
        (('Mon', '7'), 'Next run', 'Your team plans and drafts', '06:00'), (('Mon', '7'), 'First impact readings', 'Links, mentions and authority', ''),
        (('Feb', '12'), 'IDEA Innovation Center', 'Applications close', '')])
    return assemble('Today, day 3 (Aloya)', 'aloya.cy', 'Aloya CY', 4, 'tomorrow 06:00', 'Starter', lab, 'Aloya, real records, dates shifted',
                    [top, ready, only, since, come], [impact, lad], [top, impact, ready, only, since, lad, come], desk, w14)

OUT = {'today-month2.html': screen_a(), 'today-month2-desktop.html': screen_a(True), 'today-month2-desktop-1440.html': screen_a(True, True),
       'today-day3.html': screen_b(), 'today-day3-desktop.html': screen_b(True), 'today-day3-desktop-1440.html': screen_b(True, True)}
for n, h in OUT.items():
    assert '\u2013' not in h and '\u2014' not in h, f'dash in {n}'
    assert 'Founder' not in h, f'Founder in {n}'
    (D / n).write_text(h)
print('wrote', ', '.join(OUT))
