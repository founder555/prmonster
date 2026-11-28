-- App foundation 2/4 (2026-11-27, branch feat/app-foundation; blueprint 33 finding 1 / gap 1). NOT applied to production.
-- Fix: the daily purge_private_research() deleted every scan past purge_after (30 days), including claimed and paid ones,
-- and briefs, scores, questions, agent work and files cascade from scans. Now:
--   * anonymous (never claimed, never paid) research keeps the 30-day purge, unchanged;
--   * a claimed scan (owner_user_id set, by claim_scan or any other path) becomes retention 'claimed': purge_after cleared
--     on the scan, its evidence, its files and its subject;
--   * a paying user (subscriptions.status active / trialing / past_due) gets retention 'customer' on every scan they own
--     and every subject those scans or they own;
--   * the purge itself skips retained scans, subjects and their evidence even if a purge_after date is still set.
-- Retention after cancellation is decision D10 (open): a cancelled subscription changes nothing here.
-- purge_after becomes nullable (null = never purged by the job). Readers: only scans_for_user returns it.

alter table public.scans          alter column purge_after drop not null;
alter table public.subjects       alter column purge_after drop not null;
alter table public.evidence_items alter column purge_after drop not null;
alter table public.scan_files     alter column purge_after drop not null;

alter table public.scans add column if not exists retention text not null default 'standard';
alter table public.scans drop constraint if exists scans_retention_check;
alter table public.scans add constraint scans_retention_check check (retention in ('standard','claimed','customer'));
alter table public.scans add column if not exists retained_at timestamptz;
create index if not exists scans_retention_idx on public.scans (retention) where retention <> 'standard';

create or replace function app.retention_level(p text) returns int language sql immutable as $$
  select case p when 'customer' then 2 when 'claimed' then 1 else 0 end;
$$;

-- Raise (never lower) a scan's retention and clear purge dates on everything that hangs off it.
create or replace function app.retain_scan(p_scan uuid, p_level text) returns void
language plpgsql security definer set search_path = public, app as $$
declare v_subject uuid;
begin
  if p_level not in ('claimed','customer') then raise exception 'bad retention level %', p_level; end if;
  update scans set retention = case when app.retention_level(retention) >= app.retention_level(p_level) then retention else p_level end,
                   retained_at = coalesce(retained_at, now()), purge_after = null
   where id = p_scan returning subject_id into v_subject;
  update evidence_items set purge_after = null where scan_id = p_scan and purge_after is not null;
  update scan_files set purge_after = null where scan_id = p_scan and purge_after is not null;
  if v_subject is not null then
    update subjects set retention = case when app.retention_level(retention) >= app.retention_level(p_level) then retention else p_level end,
                        retained_at = coalesce(retained_at, now()), purge_after = null
     where id = v_subject;
    update evidence_items set purge_after = null where subject_id = v_subject and purge_after is not null;
  end if;
end $$;

-- Everything a user owns becomes customer data while they pay.
create or replace function app.retain_user(p_user uuid) returns int
language plpgsql security definer set search_path = public, app as $$
declare r record; n int := 0;
begin
  for r in select id from scans where owner_user_id = p_user loop perform app.retain_scan(r.id, 'customer'); n := n + 1; end loop;
  update subjects set retention = 'customer', retained_at = coalesce(retained_at, now()), purge_after = null
   where owner_user_id = p_user and retention <> 'customer';
  return n;
end $$;

-- Claim (any path that sets scans.owner_user_id): keep it.
create or replace function app.scans_retain_on_owner() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.owner_user_id is not null and (tg_op = 'INSERT' or old.owner_user_id is distinct from new.owner_user_id) then
    perform app.retain_scan(new.id, case when exists (select 1 from subscriptions s where s.user_id = new.owner_user_id
                                                       and s.status in ('active','trialing','past_due')) then 'customer' else 'claimed' end);
  end if;
  return null;
end $$;
create or replace trigger scans_retain_on_owner after insert or update of owner_user_id on public.scans
  for each row execute function app.scans_retain_on_owner();

-- Payment (Stripe webhook writes subscriptions): keep everything the payer owns.
create or replace function app.subscriptions_retain() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.status in ('active','trialing','past_due') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform app.retain_user(new.user_id);
    insert into audit_log (actor, action, entity, entity_id, detail)
    values ('system:db', 'retention.customer', 'user', new.user_id::text, jsonb_build_object('status', new.status, 'plan', new.plan));
  end if;
  return null;
end $$;
create or replace trigger subscriptions_retain after insert or update of status on public.subscriptions
  for each row execute function app.subscriptions_retain();

-- Rows written later for a retained scan (new evidence from a rescore, answers, files) are born retained.
create or replace function app.born_retained() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.purge_after is not null and new.scan_id is not null
     and exists (select 1 from scans s where s.id = new.scan_id and s.retention <> 'standard') then
    new.purge_after := null;
  end if;
  return new;
end $$;
create or replace trigger evidence_born_retained before insert on public.evidence_items for each row execute function app.born_retained();
create or replace trigger scan_files_born_retained before insert on public.scan_files for each row execute function app.born_retained();

-- The purge: same counts and audit as before, retained rows skipped.
create or replace function public.purge_private_research() returns jsonb language plpgsql security definer set search_path = public as $$
declare v_scans int; v_evidence int; v_subjects int; v_audit int; v_counts jsonb;
begin
  delete from evidence_items e where e.purge_after < now()
     and not exists (select 1 from scans s where s.id = e.scan_id and s.retention <> 'standard')
     and not exists (select 1 from subjects j where j.id = e.subject_id and j.retention <> 'standard');
  get diagnostics v_evidence = row_count;
  update audit_log a set detail = jsonb_build_object('purged', true)
   where a.scan_id in (select s.id from scans s where s.purge_after < now() and s.retention = 'standard'
                         and not exists (select 1 from subjects j where j.id = s.subject_id and j.retention <> 'standard'));
  get diagnostics v_audit = row_count;
  delete from scans s where s.purge_after < now() and s.retention = 'standard'
     and not exists (select 1 from subjects j where j.id = s.subject_id and j.retention <> 'standard');
  get diagnostics v_scans = row_count;
  delete from subjects s where s.purge_after < now() and s.owner_user_id is null and s.retention = 'standard'
     and not exists (select 1 from scans x where x.subject_id = s.id);
  get diagnostics v_subjects = row_count;
  v_counts := jsonb_build_object('scans', v_scans, 'evidence', v_evidence, 'audit_scrubbed', v_audit, 'subjects', v_subjects);
  insert into purge_runs (counts) values (v_counts);
  insert into audit_log (actor, action, entity, detail) values ('system:cron','purge.run','purge_runs',v_counts);
  return v_counts;
end $$;
revoke all on function public.purge_private_research() from public, anon, authenticated;
grant execute on function public.purge_private_research() to service_role;
revoke all on function app.retain_scan(uuid, text), app.retain_user(uuid) from public;
grant execute on function app.retain_scan(uuid, text), app.retain_user(uuid) to service_role;

-- Backfill: every scan already claimed, and everything paying users own.
do $$ declare r record; begin
  for r in select id from scans where owner_user_id is not null and retention = 'standard' loop perform app.retain_scan(r.id, 'claimed'); end loop;
  for r in select user_id from subscriptions where status in ('active','trialing','past_due') loop perform app.retain_user(r.user_id); end loop;
end $$;
