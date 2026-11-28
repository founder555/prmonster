# PRmonster app Phase 0 concepts (LAB ONLY, 2026-11-27). Builds data/app0.json from REAL Aloya data:
#  - brief: briefs rows for scan b3e674b2 (v1..v6) read via Supabase management API (read only) -> data/briefs-all.json
#  - pitch drafts: work/prm-pitch-data/drafts-v3-{0,1,4}.json (Pitch Desk v3, real StaRouter output)
#  - submission dry run: work/ui/subdesk/run3/plans.json (PWA Directory, 2026-11-27 03:34 EET) + its screenshots
# Anything that did not happen is marked sim=True and shown with a "Simulated" tag in the lab.
import json, pathlib, re, base64, io
from urllib.parse import urlparse
from PIL import Image
R = pathlib.Path(__file__).parent; W = R.parent.parent
def dom(u):
    try: return (urlparse(u).hostname or '').replace('www.', '')
    except Exception: return ''
def nodash(t): return re.sub(r'\s*[\u2013\u2014]\s*', ', ', t or '')
def short_url(u): return re.sub(r'^https?://(www\.)?', '', u or '').rstrip('/')

TYPE = {'directory_listing': 'Directory listing', 'program_application': 'Application', 'journalist_email': 'Email to a reporter'}

def draft_item(i, iid):
    d = json.load(open(W / f'prm-pitch-data/drafts-v3-{i}.json'))[0]
    r = d['result']['rendered']; pl = d['place']
    refs = {}
    for c in r['claims']:
        for s in c['sources']: refs[s['ref']] = s
    order = []
    def num(ref):
        if ref not in order: order.append(ref)
        return order.index(ref) + 1
    parts = []
    for p in r['parts']:
        paras = [[]]
        for s in p['segments']:
            if s['text'] == '\n\n':
                if paras[-1]: paras.append([])
                continue
            t = s['text'].strip()
            if not t: continue
            if s['kind'] == 'placeholder':
                paras[-1].append({'t': t.strip('[]'), 'k': 'gap', 'refs': []})
            else:
                paras[-1].append({'t': nodash(t), 'k': s['kind'], 'refs': [num(x) for x in s['sources']]})
        parts.append({'key': p['key'], 'label': p['label'], 'paras': [x for x in paras if x]})
    srcs = [{'n': k + 1, 'own': ref.startswith('V'), 'label': 'Your words' if ref.startswith('V') else nodash(refs[ref]['label']),
             'url': refs[ref]['url'], 'dom': short_url(refs[ref]['url']), 'quote': nodash(re.sub(r'\s+', ' ', refs[ref]['quote']))} for k, ref in enumerate(order)]
    flags = [{'was': nodash(f['text']), 'why': nodash(f['problem']), 'now': nodash(f.get('fix') or '')}
             for f in d['result']['guard'].get('claim_check', {}).get('flagged', []) if f.get('action') == 'rewritten']
    subj = None
    if r.get('subject_line'):
        sp = next(p for p in parts if p['key'] == 'subject_line'); parts = [p for p in parts if p['key'] != 'subject_line']
        subj = sp['paras'][0]
    return {'id': iid, 'kind': pl['type'], 'type': TYPE[pl['type']], 'place': nodash(pl['name']).replace(' (TechIsland & Dealroom)', ''),
            'place_full': nodash(pl['name']), 'url': pl['url'], 'dom': dom(pl['url']), 'why': nodash(pl['fit_reason']),
            'subject': subj, 'parts': parts, 'sources': srcs, 'gaps': len(r['placeholders']), 'checks': flags}

items = [draft_item(0, 'techisland'), draft_item(1, 'idea'), draft_item(4, 'cyprusmail')]

# PWA Directory: real submission plan + dry run (run3). Short description: REUSED from the TechIsland listing draft (lab pairing).
plans = json.load(open(W / 'ui/subdesk/run3/plans.json'))
pr = next(x for x in plans['results'] if x['place'] == 'PWA Directory'); pp = pr['plan']
SRC = {'scan: the customer\'s own URL': 'The link you scanned', 'brief: subject': 'Your brief', 'brief: firm.profile.segments': 'Your brief (closest option)',
       'brief: owned page https://aloya.cy/about': 'Your About page'}
fields = []
for f in pp['fields']:
    lab = f['label'].strip()
    lab = {"YOUR APP'S ADDRESS": 'Website', 'APP NAME': 'Name', 'CATEGORY': 'Category', 'YOUR EMAIL (FOR THE REVIEW OUTCOME)': 'Email', 'SHORT DESCRIPTION': 'Short description'}.get(lab, lab)
    fields.append({'label': lab, 'value': f.get('value'), 'src': SRC.get(f.get('source') or '', None), 'state': f['state'],
                   'src_url': 'https://aloya.cy/about' if 'about' in (f.get('source') or '') else ('https://aloya.cy' if 'scan' in (f.get('source') or '') else None)})
ti = items[0]
short = next(p for p in ti['parts'] if p['key'] == 'short_description')
used = sorted({n for para in short['paras'] for l in para for n in l['refs']})
remap = {n: k + 1 for k, n in enumerate(used)}
short_paras = [[{**l, 'refs': [remap[n] for n in l['refs']]} for l in para] for para in short['paras']]
short_srcs = [{**s, 'n': remap[s['n']]} for s in ti['sources'] if s['n'] in remap]
pwa = {'id': 'pwa', 'kind': 'submission', 'type': 'Listing form', 'place': 'PWA Directory', 'place_full': 'PWA Directory', 'url': pp['form_url'], 'dom': 'pwa.directory',
       'why': None, 'subject': None, 'fields': fields, 'read_at': 'Fri 27 Nov, 03:34',
       'parts': [{'key': 'short_description', 'label': 'Short description', 'paras': short_paras, 'sim': True}], 'sources': short_srcs,
       'stop': {'title': 'Paid option on the page', 'text': 'There is a paid fast track ($19.99, one time). We take the free listing. Paying is only ever your call.'},
       'gaps': 0, 'checks': [], 'optional_empty': [f['label'] for f in pp['fields'] if f['state'] == 'skip']}
items.append(pwa)

# Brief v6 (latest), full and unblurred
B = json.load(open(R / 'data/briefs-all.json')); v6 = B[-1]; c = v6['content']; f = c['firm']
dims = []
NAMES = {'proof': 'Proof', 'story': 'Story', 'authority': 'Authority', 'findability': 'Findability'}
for k, v in f['score']['dimensions'].items():
    dims.append({'key': k, 'name': NAMES[k], 'score': v['score'], 'max': v['max'],
                 'checks': [{'id': x['id'], 'label': x['label'], 'pts': x['points'], 'max': x['max'], 'passed': x['passed'], 'fix': nodash(x['fix'])} for x in v['checks']]})
ev = []
for sec in ('work', 'identity', 'presence'):
    for e in c['sections'][sec]:
        if e.get('claim') and e.get('url') and e.get('verification') == 'supported':
            ev.append({'claim': nodash(e['claim']), 'url': e['url'], 'dom': short_url(e['url']), 'label': e.get('label')})
seen = set(); ev = [e for e in ev if not (e['claim'] in seen or seen.add(e['claim']))]
places = [{'name': nodash(p['name']), 'url': p['url'], 'dom': dom(p['url']), 'why': nodash(p.get('why')), 'cost': p.get('cost'), 'cat': p.get('category')} for p in f['places']['team']]
brief = {'id': v6['id'], 'version': 6, 'created_at': v6['created_at'], 'subject': c['subject'], 'headline': nodash(f['headline']), 'summary': nodash(f['summary']),
         'total': f['score']['total'], 'note': nodash(f['score']['note']), 'dims': dims,
         'next': {'action': nodash(f['first_move']['action']), 'why': nodash(f['first_move']['why'])},
         'holding': [{'issue': nodash(h['issue']), 'why': nodash(h['why']), 'fix': nodash(h['fix']), 'dim': h['dimension']} for h in f['holding_back']],
         'stories': [{'title': nodash(s['title']), 'angle': nodash(s['angle']), 'now': nodash(s['why_now'])} for s in f['stories']],
         'evidence': ev, 'places': places,
         'questions': [{'q': nodash(q['question']), 'why': nodash(q['why']), 'state': q['state'], 'answer': q.get('answer')} for q in f['questions']],
         'disclaimers': [nodash(x) for x in c['disclaimers']]}

# Simulated update sequence on top of v6. U1 is a real event (PWA Directory form read 03:34) whose brief effect is simulated.
# U3 score delta computed with the real scorer rule (score.ts: listings scale 1 domain -> 3 of 7 points).
updates = [
    {'v': 7, 'sim': True, 'when': 'Fri 27 Nov, 03:35', 'cause': 'Our submission desk read the PWA Directory form',
     'line': 'Added PWA Directory to where you fit. Its free listing takes our draft; the $19.99 fast track stays your call. Score unchanged.',
     'section': 'places', 'add_place': {'name': 'PWA Directory', 'url': 'https://pwa.directory/submit', 'dom': 'pwa.directory', 'why': 'A directory of web apps you can install. Aloya runs in the browser, so it fits.', 'cost': 'Free (paid fast track optional)'}},
    {'v': 8, 'sim': True, 'when': 'Simulated', 'cause': 'You approved the TechIsland listing',
     'line': 'Your next move is now the IDEA 12th cycle application. It closes on 12 Feb 2027 and three answers need your words.',
     'section': 'next', 'next': {'action': 'Finish the IDEA 12th cycle application before 12 Feb 2027.', 'why': 'Three answers need your words: the problem you solve, who is on the team, and what the program would help you do next.'}},
    {'v': 9, 'sim': True, 'when': 'Simulated', 'cause': 'Your TechIsland listing went live',
     'line': 'Listed in directories went from 0 to 3 of 7 points, so your score went from 35 to 38. A listing you submitted counts as findability, not as outside proof.',
     'section': 'score', 'score': {'dim': 'findability', 'check': 'listings', 'pts': 3, 'total': 38},
     'holding_replace': {'idx': 1, 'issue': 'Missing from most regional startup directories', 'why': 'You are on the Cyprus Tech Ecosystem Map now. The SFC CY startup directory still does not list you.', 'fix': 'Submit Aloya CY to the SFC CY startup directory.'},
     'headline': 'Aloya CY has its first directory listing but no outside proof yet'},
    {'v': None, 'sim': True, 'when': 'Simulated', 'cause': 'Weekly recheck of your sources',
     'line': 'We checked your site and listings again. Nothing changed, so the brief stays as it is.', 'section': None},
]

# Outbound timeline: PWA Directory. Steps 1 and 3 are real (run3 03:34), the rest simulated.
def img64(p, w=720):
    im = Image.open(p).convert('RGB'); im = im.resize((w, int(im.height * w / im.width)))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=70, optimize=True); return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
shots = {k: img64(W / 'ui/subdesk/run3/shots' / [x for x in (W / 'ui/subdesk/run3/shots').iterdir() if '5a0445fa' in x.name and k in x.name][0].name) for k in ('plan', 'filled')}
timeline = {'item': 'pwa', 'place': 'PWA Directory', 'dom': 'pwa.directory', 'url': 'https://pwa.directory/submit', 'kind': 'Listing form', 'steps': [
    {'k': 'read', 'title': 'Read the form', 'who': 'Submission desk', 'when': 'Fri 27 Nov, 03:34', 'sim': False,
     'text': 'pwa.directory/submit answered. Of 8 fields, we can fill 4 from your brief, 1 needs your words and 3 optional ones stay empty. A paid fast track ($19.99) is on the page; we take the free listing.',
     'proof': {'img': 'plan', 'alt': 'PWA Directory submit page as our test browser read it', 'cap': 'The form as we read it, 03:34.'}},
    {'k': 'draft', 'title': 'Drafted your short description', 'who': 'Pitch desk', 'when': 'Fri 27 Nov', 'sim': True,
     'text': 'Written only from your own pages. Each sentence is checked against the quote it cites.', 'draft': True},
    {'k': 'dry', 'title': 'Test fill', 'who': 'Submission desk', 'when': 'Fri 27 Nov, 03:34', 'sim': False,
     'text': 'Filled 4 fields in our test browser, 0 failed. Submit was not pressed.',
     'proof': {'img': 'filled', 'alt': 'PWA Directory form filled with Aloya CY details, not submitted', 'cap': 'Filled, not submitted.'}},
    {'k': 'approved', 'title': 'Approved by you', 'who': 'You', 'when': 'Simulated', 'sim': True,
     'text': 'You approved this exact version. If a word changes, it comes back to you.'},
    {'k': 'submitted', 'title': 'Submitted', 'who': 'Submission desk', 'when': 'Simulated', 'sim': True,
     'text': 'We sent the free listing. The site showed its confirmation page and we kept a copy.'},
    {'k': 'live', 'title': 'Seen live', 'who': 'Verifier', 'when': 'Simulated', 'sim': True,
     'text': 'Your listing is up on pwa.directory. We opened it and matched your name and link.'},
    {'k': 'result', 'title': 'Added to Results', 'who': 'Verifier', 'when': 'Simulated', 'sim': True,
     'text': 'Filed as a listing you submitted. We recheck it every week and tell you if it goes down.'},
]}

voice = json.load(open(W / 'ui/onboard/data.json'))['voice']
out = {'subject': {'name': 'Aloya CY', 'site': 'aloya.cy', 'plan': 'Starter'}, 'items': items, 'brief': brief, 'updates': updates,
       'timeline': timeline, 'shots': shots, 'voice': [{'q': v['q'], 'dom': v['dom'], 'src': v['src']} for v in voice],
       'outbound': [{'id': 'pwa', 'place': 'PWA Directory', 'dom': 'pwa.directory', 'type': 'Listing form'}] +
                   [{'id': x['id'], 'place': x['place'], 'dom': x['dom'], 'type': x['type']} for x in items[:3]]}
s = json.dumps(out, ensure_ascii=False)
assert '\u2014' not in s and '\u2013' not in s, 'dash in data'
(R / 'data/app0.json').write_text(s)
print('ok', len(s), [i['id'] for i in items], [len(i['sources']) for i in items])
