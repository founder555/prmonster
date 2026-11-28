# Seeds the five REAL Pitch Desk v5 Aloya drafts (lab output, never sent) as outreach rows exactly as saveDraft() writes them:
# insert state=draft, then update to awaiting_approval. Drafting only: nothing queues or sends.
import json, hashlib, uuid, pathlib
W = pathlib.Path(__file__).resolve().parents[3]
SCAN, BRIEF, SUBJ = 'b3e674b2-e19d-4513-bfe4-109651e3a5a2', 'c5aa0156-18a9-4b7b-8e1f-cb5fc4df31c0', '6769db3d-55b7-467c-bae3-aa1ec5bdc33c'
CH = {'directory_listing': 'web_form', 'saas_showcase': 'web_form', 'journalist_email': 'email', 'podcast_guest': 'email', 'program_application': 'web_form'}
def lit(o): return "'" + (o if isinstance(o, str) else json.dumps(o, ensure_ascii=False)).replace("'", "''") + "'"
out = ['begin;']
for n in ['directory', 'program', 'podcast', 'showcase']:  # journalist refused by app.outreach_plan_gate (PM007, not on this plan)
    d = json.load(open(W / f'prm-pitch-data/v5/aloya-{n}.json')); r = d['result']; x = r['rendered']; pl = d['place']
    dest = pl.get('url') or pl['name']; rid = str(uuid.uuid4())
    lead = None
    if r.get('plan') and r['plan'].get('lead_fact'): lead = next((f['text'] for f in r.get('facts') or [] if f['id'] == r['plan']['lead_fact']), None)
    plan = {'angle': r['plan'].get('angle'), 'readers': r['plan'].get('readers'), 'lead': lead} if r.get('plan') else None
    guard = {**r['guard'], 'plan': plan, 'turns': r.get('turns'), 'llm_calls': r.get('llm_calls'), 'tokens': r.get('tokens')}
    out.append(f"insert into public.outreach (id,subject_id,scan_id,brief_id,origin,channel,destination,recipient_hash,body,state,place,place_type,operation_key) values ({lit(rid)},{lit(SUBJ)},{lit(SCAN)},{lit(BRIEF)},'pitch_desk',{lit(CH[pl['type']])},{lit(dest)},{lit(hashlib.sha256(('place:'+dest.lower()).encode()).hexdigest())},'','draft',{lit(pl)}::jsonb,{lit(pl['type'])},{lit('pitch:'+str(uuid.uuid4()))});")
    out.append(f"update public.outreach set state='awaiting_approval', subject_line={lit(x['subject_line']) if x.get('subject_line') else 'null'}, body={lit(x['body'])}, draft={lit({'parts': x['parts'], 'placeholders': x['placeholders']})}::jsonb, claims={lit(x['claims'])}::jsonb, guard={lit(guard)}::jsonb, last_error=null where id={lit(rid)} and state='draft';")
out.append('commit;')
pathlib.Path(__file__).with_name('seed.sql').write_text('\n'.join(out)); print(len(out))
