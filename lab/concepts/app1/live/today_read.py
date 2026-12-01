# Today (LAB ONLY, 2026-12-01): read-only snapshot of the real Aloya CY state from the live database (PostgREST GET only,
# service role injected by the sandbox proxy; no insert/update/delete/rpc). Writes ../data/today.json without row ids.
# Run: python3 live/today_read.py   (shell credentials: supabase-prmonster-rest)
import json, pathlib, re, urllib.request
from urllib.parse import quote
R = pathlib.Path(__file__).parent.parent
B = 'https://okrcbidkmpkgjamhrbyd.supabase.co/rest/v1/'
SCAN = '<scan id>'
def get(path):
    with urllib.request.urlopen(urllib.request.Request(B + path, method='GET'), timeout=30) as r: return json.loads(r.read())
scan = get(f'scans?id=eq.{SCAN}&select=subject_id,created_at')[0]; SUB = scan['subject_id']
subj = get(f'subjects?id=eq.{SUB}&select=display_name,primary_url')[0]
outreach = get(f'outreach?scan_id=eq.{SCAN}&origin=eq.pitch_desk&select=state,place_type,place,created_at,approved_at&order=created_at')
briefs = get(f'briefs?scan_id=eq.{SCAN}&select=version,created_at&order=version.desc&limit=1')
latest = get(f'briefs?scan_id=eq.{SCAN}&select=content&order=version.desc&limit=1')[0]['content']
scores = get(f'scores?scan_id=eq.{SCAN}&select=brief_version,total&order=brief_version.desc&limit=1')
qs = get(f'customer_questions?scan_id=eq.{SCAN}&select=state,question')
counts = {t: get(f'{t}?subject_id=eq.{SUB}&select=subject_id') for t in ('approvals', 'subject_events', 'brief_changes', 'matches', 'submissions')}
f = latest['firm']
out = {
    'read_at': 'Tue 1 Dec 2026',
    'subject': {'name': subj['display_name'], 'site': re.sub(r'^https?://', '', subj['primary_url'] or '').rstrip('/')},
    'drafts': [{'state': o['state'], 'type': o['place_type'], 'place': o['place']['name'], 'url': o['place'].get('url'),
                'created_at': o['created_at'], 'approved_at': o['approved_at']} for o in outreach],
    'brief': {'version': briefs[0]['version'], 'at': briefs[0]['created_at'], 'score': scores[0]['total'] if scores else None,
              'team': f.get('team'), 'first_move': f.get('first_move'), 'holding_back': f.get('holding_back')},
    'scan_at': scan['created_at'],
    'plan_places': [{'name': d['name'], 'url': d.get('url')} for d in (latest.get('strategy') or {}).get('destinations') or []],
    'open_questions': [{'question': q['question'], 'why': q.get('why')} for q in f.get('questions') or [] if q.get('state') == 'open'],
    'questions': {'open': sum(1 for q in qs if q['state'] == 'open'), 'answered': sum(1 for q in qs if q['state'] == 'answered')},
    'rows_for_subject': {k: len(v) for k, v in counts.items()},
}
(R / 'data/today.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(json.dumps({k: out[k] for k in ('drafts', 'questions', 'rows_for_subject')}, ensure_ascii=False)[:1500])
