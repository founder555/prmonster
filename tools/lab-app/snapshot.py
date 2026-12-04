# LAB ONLY (2026-12-04): read-only snapshot of one paying owner's subject from the production database, for the lab app
# Worker (lab/app). Every statement is a SELECT sent with the Management API's read_only flag; nothing is written.
# Output: lab/app/fixture.json (gitignored: it holds real rows). Emails are replaced; scan tokens and claim hashes dropped.
# Run: python3 tools/lab-app/snapshot.py <user_id> <subject_id>   (shell credentials: the Supabase connector)
import json, pathlib, sys, urllib.request
REF = 'okrcbidkmpkgjamhrbyd'
U, S = sys.argv[1], sys.argv[2]
def q(sql):
    assert sql.lstrip().lower().startswith(('select', 'with')), sql[:40]
    req = urllib.request.Request(f'https://api.supabase.com/v1/projects/{REF}/database/query', method='POST',
        data=json.dumps({'query': sql, 'read_only': True}).encode(), headers={'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r: return json.loads(r.read())
def rows(sql): r = q(f"select coalesce(json_agg(t), '[]'::json) as j from ({sql}) t"); return r[0]['j']
SC = f"select id from scans where owner_user_id = '{U}' and subject_id = '{S}'"
out = {
 'user': {'id': U, 'email': 'owner@lab.prmonster.test'},
 'subjects': rows(f"select * from subjects where id = '{S}'"),
 'scans': rows(f"""select s.*, null as access_token_hash, null as notify_claim_hash, null as idempotency_key, null as notify_email,
   json_build_object('display_name', j.display_name, 'primary_url', j.primary_url, 'kind', j.kind) as subjects
   from scans s left join subjects j on j.id = s.subject_id where s.id in ({SC})"""),
 'briefs': rows(f"select * from briefs where scan_id in ({SC})"),
 'scores': rows(f"select * from scores where scan_id in ({SC})"),
 'evidence_items': rows(f"""select e.*, json_build_object('url', s.url, 'domain', s.domain, 'title', s.title, 'origin_class', s.origin_class) as sources,
   (select json_build_object('desk_id', d.desk_id) from desk_jobs d where d.id = e.desk_job_id) as desk_jobs
   from evidence_items e left join sources s on s.id = e.source_id where e.scan_id in ({SC})"""),
 'agent_steps': rows(f"select scan_id, agent, tool, case when tool in ('read_pages','browse') then tool_input end as tool_input from agent_steps where scan_id in ({SC})"),
 'agent_messages': rows(f"select scan_id, kind, body, created_at from agent_messages where scan_id in ({SC}) and kind = 'objection'"),
 'customer_questions': rows(f"select * from customer_questions where scan_id in ({SC})"),
 'scan_events': rows(f"select * from scan_events where scan_id in ({SC})"),
 'opportunities': rows(f"select * from opportunities where scan_id in ({SC})"),
 'approvals': rows(f"select * from approvals where subject_id = '{S}'"),
 'outreach': rows(f"select * from outreach where subject_id = '{S}'"),
 'subject_events': rows(f"select * from subject_events where subject_id = '{S}'"),
 'matches': rows(f"""select m.*, (select json_build_object('name', d.name, 'official_url', d.official_url, 'domain', d.domain) from destinations d where d.id = m.destination_id) as destinations,
   (select json_build_object('name', o.name, 'url', o.url) from opportunities o where o.id = m.opportunity_id) as opportunities from matches m where m.subject_id = '{S}'"""),
 'placements': rows(f"select * from placements where subject_id = '{S}'"),
 'subscriptions': rows(f"select * from subscriptions where user_id = '{U}'"),
}
p = pathlib.Path(__file__).resolve().parent.parent.parent / 'lab/app/fixture.json'
p.write_text(json.dumps(out, ensure_ascii=False))
print({k: len(v) if isinstance(v, list) else 1 for k, v in out.items()}, p.stat().st_size)
