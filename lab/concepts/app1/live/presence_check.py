# Today v2 (LAB ONLY, 2026-12-01): free, read-only presence checks for Aloya CY's own site and Wikidata, plus a summary of
# the small AI-answers check in data/ai-check/raw.jsonl (6 StaRouter answers: 2 routed models x 3 prompts, no web search).
# Writes ../data/presence.json. No paid API, no Exa. Run: python3 live/presence_check.py
import json, pathlib, re, urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo
R = pathlib.Path(__file__).parent.parent
SITE = 'https://aloya.cy'; NAMES = ('aloya cy', 'aloya')
UA = {'user-agent': 'Mozilla/5.0 (PRmonster lab presence check)'}
def get(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30) as r: return r.status, r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e: return e.code, ''
now = datetime.now(ZoneInfo('Europe/Bucharest')).isoformat(timespec='minutes')
_, home = get(SITE + '/')
ld = []
for m in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', home, re.S):
    try: j = json.loads(m); ld += j if isinstance(j, list) else [j]
    except Exception: pass
org = next((x for x in ld if x.get('@type') == 'Organization'), None)
llms, _ = get(SITE + '/llms.txt')
rs, robots = get(SITE + '/robots.txt')
ss, smap = get(SITE + '/sitemap.xml'); locs = re.findall(r'<loc>(.*?)</loc>', smap)
AI_BOTS = ('GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended')
wd = {}
for q in ('Aloya CY', 'Aloya', 'StaUniverse'):
    _, t = get('https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=20&search=' + urllib.request.quote(q))
    wd[q] = [(h.get('label'), h.get('description')) for h in json.loads(t or '{}').get('search', [])]
wd_match = [h for v in wd.values() for h in v if 'cyprus' in (h[1] or '').lower() or 'mobility' in (h[1] or '').lower() or 'transit' in (h[1] or '').lower()]
ai = [json.loads(l) for l in (R / 'data/ai-check/raw.jsonl').read_text().splitlines() if l.strip()]
out = {
    'checked_at': now,
    'search': {'sitemap_pages': len(locs), 'greek_pages': sum('/el' in l for l in locs), 'robots_ok': rs == 200 and 'Disallow: /\n' not in robots,
               'noindex_on_home': bool(re.search(r'<meta[^>]*robots[^>]*noindex', home, re.I)), 'canonical': 'rel="canonical"' in home},
    'entity': {
        'org_schema': bool(org), 'schema_name': org and org.get('name'), 'schema_alt': org and org.get('alternateName'),
        'schema_sameas': (org or {}).get('sameAs', []), 'founder_in_schema': bool(org and org.get('founder')),
        'llms_txt': llms == 200, 'ai_crawlers_allowed': all(b in robots for b in AI_BOTS),
        'wikidata_item': bool(wd_match), 'wikidata_searched': list(wd),
    },
    'ai': {'answers': len(ai), 'models': sorted({a['model'] for a in ai}), 'prompts': list(dict.fromkeys(a['prompt'] for a in ai)),
           'named': sum(1 for a in ai if any(n in a['answer'].lower() for n in NAMES) and 'not certain' not in a['answer'].lower() and 'credit union' not in a['answer'].lower()),
           'confused_with_other': sum(1 for a in ai if 'credit union' in a['answer'].lower()),
           'mentioned_in_answer_to_brand_question_only': [a['model'] for a in ai if a['prompt'] == 'What is Aloya CY?'],
           'web_search': False, 'calls': 7, 'checked': '2026-12-01 14:40 EET'},
}
(R / 'data/presence.json').write_text(json.dumps(out, ensure_ascii=False, indent=1)); print(json.dumps(out, ensure_ascii=False, indent=1))
