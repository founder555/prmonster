-- Rolled-back check of migration 32 on a fresh copy of migrations 1-31 (PGlite). Seeds: A = one owner (backfilled),
-- B = two owners (left alone), C = already anchored (left alone), D = claimed by another user (left alone).
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000a2');
insert into public.subjects (id, display_name) values ('10000000-0000-0000-0000-00000000000a','A'),('10000000-0000-0000-0000-00000000000b','B'),('10000000-0000-0000-0000-00000000000c','C'),('10000000-0000-0000-0000-00000000000d','D');
update public.subjects set owner_user_id='00000000-0000-0000-0000-0000000000a2' where id='10000000-0000-0000-0000-00000000000d';
insert into public.scans (id, subject_id, owner_user_id, idempotency_key, input_raw, input_kind, input_normalized, input_hash, access_token_hash, trace_id, created_at) values
 ('20000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a1','k1','a','name','a','h','t','tr', now()-interval '2 days'),
 ('20000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a1','k2','a','name','a','h','t','tr', now()-interval '1 day'),
 ('20000000-0000-0000-0000-0000000000a3','10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000a1','k3','a','name','a','h','t','tr', now()),
 ('20000000-0000-0000-0000-0000000000b1','10000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000a1','k4','b','name','b','h','t','tr', now()),
 ('20000000-0000-0000-0000-0000000000b2','10000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000a2','k5','b','name','b','h','t','tr', now()),
 ('20000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-0000000000a1','k6','d','name','d','h','t','tr', now());
insert into public.briefs (scan_id, version, state, content) select id, 1, 'complete', '{}' from public.scans where id <> '20000000-0000-0000-0000-0000000000a3';
update public.subjects set active_scan_id='20000000-0000-0000-0000-0000000000a1' where id='10000000-0000-0000-0000-00000000000c';

begin;
\i MIGRATION
select 'inside' as at, (select count(*) from information_schema.columns where table_name in ('outreach','submissions') and column_name='match_id') as match_cols,
  (select count(*) from public.plan_limits where key in ('drafts_per_day','drafts_per_month','brief_rewrites_per_day')) as cap_rows,
  (select active_scan_id::text from public.subjects where id='10000000-0000-0000-0000-00000000000a') as a_active,
  (select active_scan_id is null from public.subjects where id='10000000-0000-0000-0000-00000000000b') as b_untouched,
  (select active_scan_id::text from public.subjects where id='10000000-0000-0000-0000-00000000000c') as c_kept,
  (select active_scan_id is null from public.subjects where id='10000000-0000-0000-0000-00000000000d') as d_untouched,
  (select count(*) from public.subjects where owner_user_id is not null) as owner_ids_set,
  (select count(*) from public.audit_log where actor='system:migration_32') as audit_rows,
  to_regclass('public.approval_prefs') is not null as prefs, to_regclass('public.approval_digests') is not null as digests;
rollback;
select 'after_rollback' as at, (select count(*) from information_schema.columns where table_name in ('outreach','submissions') and column_name='match_id') as match_cols,
  (select count(*) from public.plan_limits where key like 'drafts%') as cap_rows,
  (select count(*) from public.subjects where active_scan_id is not null) as anchored, to_regclass('public.approval_prefs') as prefs;
