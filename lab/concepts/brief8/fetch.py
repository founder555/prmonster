#!/usr/bin/env python3
"""Snapshot the firm brief into firm.json. Prefers scan b3e674b2 (fresh run) when succeeded, else c66f7146."""
import json, subprocess, os
D = os.path.dirname(os.path.abspath(__file__))
API = 'https://api.supabase.com/v1/projects/<SUPABASE_PROJECT_REF>/database/query'
def q(sql):
    r = subprocess.run(['curl', '-s', '-X', 'POST', API, '-H', 'content-type: application/json', '-d', json.dumps({'query': sql})], capture_output=True, text=True)
    return json.loads(r.stdout)
for sid in ['b3e674b2-e19d-4513-bfe4-109651e3a5a2', 'c66f7146-2778-400c-aa4f-10309c9a7cfc']:
    st = q(f"select state from scans where id='{sid}'")
    print(sid, st)
    if st and st[0]['state'] == 'succeeded':
        b = q(f"select id, version, content from briefs where scan_id='{sid}' order by version desc limit 1")
        if b and (b[0]['content'] or {}).get('firm'):
            out = dict(scan_id=sid, brief_id=b[0]['id'], version=b[0]['version'], subject=b[0]['content'].get('subject'), firm=b[0]['content']['firm'])
            secs = b[0]['content'].get('sections') or {}
            out['evidence'] = {e['evidence_id']: dict(url=e.get('url'), title=e.get('title') or e.get('name')) for v in secs.values() if isinstance(v, list) for e in v if isinstance(e, dict) and e.get('evidence_id')}
            json.dump(out, open(os.path.join(D, 'firm.json'), 'w'), indent=1, ensure_ascii=False)
            print('saved', sid, b[0]['id'], 'v', b[0]['version']); break
