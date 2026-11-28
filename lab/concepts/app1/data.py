# PRmonster app1 (LAB ONLY, 2026-11-28). Review data from REAL Aloya drafts:
#  - Pitch Desk v5 drafts work/prm-pitch-data/v5/aloya-{directory,journalist,program,podcast,showcase}.json (lab output, never sent)
#  - PWA Directory submission plan work/ui/subdesk/run3/plans.json (dry run 2026-11-27 03:34 EET, submit not pressed)
# Brief data (brief-paid.json) is the server view model from prmonster/src/routes/brief10.ts briefView(), run read-only.
import json, pathlib, re
from urllib.parse import urlparse
from mdclean import plain
R = pathlib.Path(__file__).parent; W = R.parent.parent

def dom(u):
    try: return (urlparse(u).hostname or '').replace('www.', '')
    except Exception: return ''
def nodash(t):
    if not isinstance(t, str): return t
    t = re.sub(r'(\d)\s*[\u2013\u2014]\s*(\d)', r'\1 to \2', t)
    t = re.sub(r'\s+[\u2013\u2014-]\s+', ', ', t).replace('\u2014', ', ').replace('\u2013', '-')
    t = re.sub(r"(\w)'(\w)", '\\1\u2019\\2', t)  # typographic apostrophe (TechIsland\u2019s)
    return t
def short_url(u): return re.sub(r'^https?://(www\.)?', '', u or '').rstrip('/')

KIND = {'directory_listing': ('listing', 'Directory listing', 'Approve listing'), 'journalist_email': ('email', 'Email to a newsroom', 'Approve email'),
        'program_application': ('application', 'Application', 'Approve application'), 'podcast_guest': ('email', 'Guest request', 'Approve request'),
        'saas_showcase': ('listing', 'Showcase listing', 'Approve listing')}
PLACE = {'IDEA Innovation Center - 12th Cycle': 'IDEA Innovation Center', 'Cyprus Tech Ecosystem Map (TechIsland & Dealroom)': 'Cyprus Tech Ecosystem Map',
         'in-cyprus (Philenews English)': 'in-cyprus', 'Made In Cyprus Podcast': 'Made in Cyprus Podcast'}
TO = {'journalist': 'in-cyprus newsroom', 'podcast': '[podcast host], Made in Cyprus Podcast'}

def item(name):
    d = json.load(open(W / f'prm-pitch-data/v5/aloya-{name}.json')); r = d['result']; rd = r['rendered']; pl = d['place']
    refs = {}
    for c in rd['claims']:
        for s in c['sources']: refs[s['ref']] = s
    order = []
    def num(ref):
        if ref not in refs: return None
        if ref not in order: order.append(ref)
        return order.index(ref) + 1
    qs = {q['need']: q['question'] for q in r['guard'].get('questions', [])}
    parts = []; subj = None
    for p in rd['parts']:
        paras = [[]]
        for s in p['segments']:
            if s['text'] == '\n\n' or s['text'].strip() == '':
                if s['text'] == '\n\n' and paras[-1]: paras.append([])
                continue
            t = s['text'].strip()
            if s['kind'] == 'placeholder':
                need = t.strip('[]'); paras[-1].append({'t': need, 'k': 'gap', 'q': nodash(qs.get(need, 'Tell us in your words.')), 'refs': []})
            else:
                rs = [n for n in (num(x) for x in s['sources']) if n]
                paras[-1].append({'t': nodash(t), 'k': 'c' if s['kind'] == 'claim' and rs else 'n', 'refs': rs})
        part = {'key': p['key'], 'label': nodash(p['label']), 'paras': [x for x in paras if x]}
        if p['key'] == 'subject_line': subj = part
        else: parts.append(part)
    srcs = [{'n': k + 1, 'own': ref.startswith('V'), 'label': 'Your words' if ref.startswith('V') else nodash(refs[ref]['label']).rstrip('.'),
             'url': refs[ref]['url'], 'dom': short_url(refs[ref]['url']), 'quote': nodash(plain(refs[ref]['quote']))} for k, ref in enumerate(order)]
    checks = [{'part': f['part'], 'was': nodash(f['text']), 'why': nodash(f['problem']).replace('"', '\u201c', 1).replace('"', '\u201d', 1), 'now': nodash(f.get('fix') or '')}
              for f in r['guard'].get('claim_check', {}).get('flagged', []) if f.get('action') == 'rewritten']
    kind, tlabel, cta = KIND[pl['type']]
    pname = nodash(PLACE.get(pl['name'], pl['name']))
    return {'id': name, 'kind': kind, 'type': tlabel, 'cta': cta, 'place': pname, 'place_full': nodash(pl['name']), 'url': pl['url'], 'dom': dom(pl['url']),
            'why': nodash(pl.get('fit_reason')), 'how': nodash(pl.get('access')), 'to': TO.get(name), 'angle': nodash((r.get('plan') or {}).get('angle')),
            'subject': subj, 'parts': parts, 'sources': srcs, 'checks': checks, 'gaps': sum(1 for p in parts for para in p['paras'] for l in para if l['k'] == 'gap'),
            'checked': r['guard'].get('claim_check', {}).get('checked'), 'drafted': 'Sat 28 Nov', 'sim_send': True}

items = [item(n) for n in ('directory', 'journalist', 'program', 'podcast', 'showcase')]

# PWA Directory: a real form read (dry run 27 Nov, 03:34 EET, submit not pressed). Its short description reuses the TechIsland draft's
# short description (lab pairing, tagged in the UI).
plans = json.load(open(W / 'ui/subdesk/run3/plans.json'))
pp = next(x for x in plans['results'] if x['place'] == 'PWA Directory')['plan']
LBL = {"YOUR APP'S ADDRESS": 'Website', 'APP NAME': 'Name', 'CATEGORY': 'Category', 'YOUR EMAIL (FOR THE REVIEW OUTCOME)': 'Email', 'SHORT DESCRIPTION': 'Short description'}
SRC = {"scan: the customer's own URL": ('The link you scanned', 'https://aloya.cy'), 'brief: subject': ('Your brief', None),
       'brief: firm.profile.segments': ('Your brief, closest option on their list', None), 'brief: owned page https://aloya.cy/about': ('Your About page', 'https://aloya.cy/about')}
ti = items[0]; sd = next(p for p in ti['parts'] if p['key'] == 'short_description')
used = sorted({n for para in sd['paras'] for l in para for n in l['refs']}); remap = {n: k + 1 for k, n in enumerate(used)}
fields = []
for f in pp['fields']:
    lab = LBL.get(f['label'].strip(), f['label'].strip().capitalize())
    if f['state'] == 'skip': continue
    if f['state'] == 'needs_draft':
        fields.append({'key': 'short_description', 'label': lab, 'paras': [[{**l, 'refs': [remap[n] for n in l['refs']]} for l in para] for para in sd['paras']], 'reused': True}); continue
    s = SRC.get(f.get('source') or '', (None, None))
    fields.append({'key': lab.lower(), 'label': lab, 'paras': [[{'t': f['value'], 'k': 'v', 'refs': [], 'src': s[0], 'src_url': s[1]}]]})
pwa = {'id': 'pwa', 'kind': 'form', 'type': 'Listing form', 'cta': 'Approve listing', 'place': 'PWA Directory', 'place_full': 'PWA Directory', 'url': pp['form_url'], 'dom': 'pwa.directory',
       'why': 'A directory of web apps you can install. Aloya runs in the browser, so it fits.', 'how': None, 'to': None, 'angle': None, 'subject': None,
       'parts': fields, 'sources': [{**s, 'n': remap[s['n']]} for s in ti['sources'] if s['n'] in remap], 'checks': [], 'gaps': 0, 'checked': None,
       'drafted': 'Fri 27 Nov', 'read_at': 'Fri 27 Nov, 03:34', 'skipped': [f['label'].strip().capitalize() for f in pp['fields'] if f['state'] == 'skip'],
       'paid': 'The page offers a paid fast track, $19.99 once. We chose the free listing. Paying is only ever your call.', 'sim_send': True}
items.insert(1, pwa)

for it in items:
    s = json.dumps(it, ensure_ascii=False)
    assert '\u2014' not in s and '\u2013' not in s, it['id']
out = {'subject': {'name': 'Aloya CY', 'site': 'aloya.cy', 'person': 'Samuel Adu-Berekorang'}, 'items': items}
(R / 'data/review.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
print('ok', [(i['id'], i['kind'], i['gaps'], len(i['sources']), len(i['checks'])) for i in items])
