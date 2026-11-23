-- Runs all gate checks then raises 'ALL_OK' so every change rolls back.
do $$
declare r record; v_scan uuid; v_subj uuid; v_c uuid; v_o uuid; ok boolean; n int;
begin
  -- idempotent scan create
  select * into r from public.create_scan('test-idem-1','example.com','url','https://example.com','h1','t1');
  assert r.created, 'first create should create'; v_scan := r.scan_id;
  select * into r from public.create_scan('test-idem-1','example.com','url','https://example.com','h1','t1');
  assert not r.created and r.scan_id = v_scan, 'duplicate create must return same scan';
  assert (select count(*) from scan_events where scan_id = v_scan) = 1, 'one accepted event';
  -- terminal state guard
  update scans set state='succeeded' where id=v_scan;
  begin update scans set state='running' where id=v_scan; assert false, 'terminal must not reopen'; exception when sqlstate 'PM001' then null; end;
  -- budget: benchmark sub-cap 25 enforced; dup key safe
  select * into r from public.reserve_budget('exa:benchmark','op-1','search.auto',20,'exa-2026-11-23');
  assert r.ok, 'reserve 20 ok';
  select * into r from public.reserve_budget('exa:benchmark','op-1','search.auto',20,'exa-2026-11-23');
  assert r.reason='duplicate_operation_key', 'dup key';
  select * into r from public.reserve_budget('exa:benchmark','op-2','search.auto',6,'exa-2026-11-23');
  assert not r.ok and r.reason='cap_exceeded:exa:benchmark', 'sub-cap must deny: '||r.reason;
  perform public.settle_budget('op-1','settled',4);
  select * into r from public.reserve_budget('exa:benchmark','op-2','search.auto',6,'exa-2026-11-23');
  assert r.ok, 'after settle at 4, 6 more fits';
  -- shared cap 250 across pools
  select * into r from public.reserve_budget('exa:free_scan','op-3','search.auto',240,'exa-2026-11-23');
  assert r.ok, '240 fits (10 used)';
  select * into r from public.reserve_budget('exa:free_scan','op-4','search.auto',0.01,'exa-2026-11-23');
  assert not r.ok and r.reason='cap_exceeded:exa', 'shared cap must deny: '||r.reason;
  perform public.settle_budget('op-3','uncertain');
  select * into r from public.reserve_budget('exa:free_scan','op-5','search.auto',0.01,'exa-2026-11-23');
  assert not r.ok, 'uncertain keeps its reservation';
  -- outreach: silence is not consent; approval bound to exact version
  insert into subjects (display_name) values ('Test') returning id into v_subj;
  update kill_switches set active=false where scope='channel' and key='email';
  insert into outreach (subject_id, channel, destination, recipient_hash, body, operation_key)
    values (v_subj,'email','desk@example.org','rh1','Hello','ob-1') returning id into v_o;
  update outreach set approved_hash = body_hash, approved_at=now() where id=v_o;
  begin update outreach set state='queued' where id=v_o; assert false, 'no consent must block'; exception when sqlstate 'PM004' then null; end;
  insert into consent_records (subject_id, contact_hash, purpose, channel, action, source, policy_version)
    values (v_subj,'ch1','outreach_on_behalf','email','granted','signed_link','v1') returning id into v_c;
  update outreach set consent_id=v_c where id=v_o;
  update outreach set body='Hello edited' where id=v_o;
  assert (select approved_hash is null from outreach where id=v_o), 'edit must clear approval';
  begin update outreach set state='queued' where id=v_o; assert false, 'unapproved version must block'; exception when sqlstate 'PM003' then null; end;
  update outreach set approved_hash = body_hash where id=v_o;
  update outreach set state='queued' where id=v_o;
  insert into consent_records (subject_id, contact_hash, purpose, channel, action, source, policy_version)
    values (v_subj,'ch1','outreach_on_behalf','email','revoked','unsubscribe','v1');
  assert not public.consent_active('ch1','outreach_on_behalf','email'), 'revocation wins';
  -- nofollow on paid/syndicated
  insert into placements (subject_id, url, label) values (v_subj,'https://x.test/a','paid');
  insert into placements (subject_id, url, label) values (v_subj,'https://x.test/b','syndicated');
  assert (select bool_and(link_rel ~ 'nofollow') from placements where subject_id=v_subj), 'nofollow forced';
  -- purge
  update scans set purge_after = now() - interval '1 day' where id=v_scan;
  perform public.purge_private_research();
  assert not exists (select 1 from scans where id=v_scan), 'purged';
  assert exists (select 1 from budget_reservations where operation_key='op-1'), 'ledger kept';
  -- RLS present everywhere
  select count(*) into n from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind='r' and not c.relrowsecurity;
  assert n = 0, n||' tables without RLS';
  raise exception 'ALL_OK';
end $$;
