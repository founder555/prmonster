-- Functions run as definer, callable only by service_role (the Worker).

create or replace function app.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create or replace trigger scans_touch before update on public.scans for each row execute function app.touch_updated_at();
create or replace trigger outreach_touch before update on public.outreach for each row execute function app.touch_updated_at();

-- Scan state machine: terminal states are final; transitions recorded as events.
create or replace function app.guard_scan_state() returns trigger language plpgsql as $$
begin
  if new.state is distinct from old.state then
    if old.state in ('succeeded','failed','cancelled','expired') then
      raise exception 'scan % is terminal (%), cannot move to %', old.id, old.state, new.state using errcode = 'PM001';
    end if;
    if new.state in ('succeeded','partial','failed','cancelled','expired') and new.completed_at is null then
      new.completed_at := now();
    end if;
  end if;
  return new;
end $$;
create or replace trigger scans_state_guard before update of state on public.scans for each row execute function app.guard_scan_state();

-- Append a progress event with a gap-free per-scan sequence.
create or replace function public.append_scan_event(p_scan uuid, p_kind text, p_stage text, p_message text, p_data jsonb default '{}')
returns int language plpgsql security definer set search_path = public, app as $$
declare v_seq int;
begin
  update scans set event_seq = event_seq + 1 where id = p_scan returning event_seq into v_seq;
  if v_seq is null then raise exception 'scan % not found', p_scan; end if;
  insert into scan_events (scan_id, seq, kind, stage, message, data) values (p_scan, v_seq, p_kind, p_stage, p_message, coalesce(p_data,'{}'));
  return v_seq;
end $$;

-- Create scan + first event + audit atomically; idempotent on idempotency_key.
create or replace function public.create_scan(p_idempotency_key text, p_input_raw text, p_input_kind text, p_input_normalized text,
  p_access_token_hash text, p_trace_id text, p_country text default null)
returns table (scan_id uuid, created boolean, state app.scan_state) language plpgsql security definer set search_path = public, app as $$
declare v_id uuid; v_state app.scan_state; v_hash text;
begin
  if exists (select 1 from kill_switches where active and ((scope='global') or (scope='provider' and key='free_scan'))) then
    raise exception 'free scan paused by kill switch' using errcode = 'PM002';
  end if;
  select s.id, s.state into v_id, v_state from scans s where s.idempotency_key = p_idempotency_key;
  if v_id is not null then return query select v_id, false, v_state; return; end if;
  v_hash := encode(extensions.digest(lower(p_input_normalized), 'sha256'), 'hex');
  insert into scans (idempotency_key, input_raw, input_kind, input_normalized, input_hash, access_token_hash, trace_id, country,
                     purge_after, access_expires_at)
  values (p_idempotency_key, p_input_raw, p_input_kind, p_input_normalized, v_hash, p_access_token_hash, p_trace_id, p_country,
          now() + make_interval(days => coalesce((select research_retention_days from country_rules where country = coalesce(p_country,'*')),
                                                  (select research_retention_days from country_rules where country = '*'), 30)),
          now() + interval '30 days')
  on conflict (idempotency_key) do nothing
  returning id, scans.state into v_id, v_state;
  if v_id is null then  -- lost a race
    select s.id, s.state into v_id, v_state from scans s where s.idempotency_key = p_idempotency_key;
    return query select v_id, false, v_state; return;
  end if;
  perform append_scan_event(v_id, 'state', 'intake', 'Scan accepted', jsonb_build_object('state','accepted'));
  insert into audit_log (actor, action, entity, entity_id, scan_id, trace_id, detail)
  values ('system:worker', 'scan.create', 'scan', v_id::text, v_id, p_trace_id, jsonb_build_object('input_kind', p_input_kind));
  return query select v_id, true, v_state;
end $$;

-- Read a scan by capability token (hash compared server-side; token itself never stored).
create or replace function public.scan_by_token(p_scan uuid, p_token_hash text)
returns setof public.scans language sql security definer set search_path = public as $$
  select * from scans where id = p_scan and access_token_hash = p_token_hash and access_expires_at > now();
$$;

-- Budget: atomic reserve against pool and all ancestors. Committed = settled actual + open reserved/uncertain estimates.
create or replace function app.pool_committed(p_pool text) returns numeric language sql stable as $$
  select coalesce(sum(case when r.state='settled' then r.actual_usd when r.state in ('reserved','uncertain') then r.estimated_usd else 0 end),0)
  from budget_reservations r
  where r.pool_id in (with recursive t as (select id from budget_pools where id = p_pool
                       union all select p.id from budget_pools p join t on p.parent_id = t.id) select id from t);
$$;

create or replace function public.reserve_budget(p_pool text, p_operation_key text, p_operation text, p_estimated numeric,
  p_pricing_version text, p_scan uuid default null)
returns table (reservation_id uuid, ok boolean, reason text, remaining_usd numeric) language plpgsql security definer set search_path = public, app as $$
declare v_existing record; v_pool record; v_committed numeric; v_min_remaining numeric := null;
begin
  select * into v_existing from budget_reservations where operation_key = p_operation_key;
  if found then return query select v_existing.id, v_existing.state in ('reserved','settled','uncertain'), 'duplicate_operation_key'::text, null::numeric; return; end if;
  if exists (select 1 from kill_switches where active and (scope='global' or (scope='provider' and key = (select provider from budget_pools where id=p_pool)))) then
    return query select null::uuid, false, 'kill_switch'::text, null::numeric; return;
  end if;
  if not exists (select 1 from budget_pools where id = p_pool) then
    return query select null::uuid, false, 'unknown_pool'::text, null::numeric; return;
  end if;
  -- lock the whole pool chain in a stable order to serialize concurrent reservations
  perform 1 from budget_pools where id in (with recursive chain as (select id, parent_id from budget_pools where id = p_pool
           union all select p.id, p.parent_id from budget_pools p join chain c on p.id = c.parent_id) select id from chain)
    order by id for update;
  for v_pool in with recursive chain as (select id, parent_id, cap_usd from budget_pools where id = p_pool
                 union all select p.id, p.parent_id, p.cap_usd from budget_pools p join chain c on p.id = c.parent_id)
                select * from chain loop
    v_committed := app.pool_committed(v_pool.id);
    if v_committed + p_estimated > v_pool.cap_usd then
      insert into audit_log (actor, action, entity, entity_id, scan_id, detail)
      values ('role:budget_controller','budget.denied','budget_pool',v_pool.id,p_scan,jsonb_build_object('estimated',p_estimated,'committed',v_committed,'cap',v_pool.cap_usd));
      return query select null::uuid, false, ('cap_exceeded:' || v_pool.id)::text, greatest(v_pool.cap_usd - v_committed,0); return;
    end if;
    v_min_remaining := least(coalesce(v_min_remaining, v_pool.cap_usd - v_committed - p_estimated), v_pool.cap_usd - v_committed - p_estimated);
  end loop;
  return query insert into budget_reservations (pool_id, scan_id, operation_key, operation, pricing_version, estimated_usd)
    values (p_pool, p_scan, p_operation_key, p_operation, p_pricing_version, p_estimated)
    returning id, true, 'reserved'::text, v_min_remaining;
end $$;

-- Settle with actual cost, release unused, or mark uncertain (keeps reservation until reconciled).
create or replace function public.settle_budget(p_operation_key text, p_outcome text, p_actual numeric default null, p_provider_request_id text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_state text;
begin
  if p_outcome not in ('settled','released','uncertain') then raise exception 'bad outcome %', p_outcome; end if;
  if p_outcome = 'settled' and p_actual is null then raise exception 'settled requires actual'; end if;
  update budget_reservations set state = p_outcome, actual_usd = case when p_outcome='settled' then p_actual else actual_usd end,
         provider_request_id = coalesce(p_provider_request_id, provider_request_id),
         settled_at = case when p_outcome in ('settled','released') then now() else settled_at end
   where operation_key = p_operation_key and state in ('reserved','uncertain')
   returning state into v_state;
  return coalesce(v_state, 'noop');
end $$;

create or replace function public.budget_status(p_pool text) returns table (pool_id text, cap_usd numeric, committed_usd numeric, remaining_usd numeric)
language sql stable security definer set search_path = public, app as $$
  select id, cap_usd, app.pool_committed(id), cap_usd - app.pool_committed(id) from budget_pools where id = p_pool;
$$;

-- Consent: active iff latest record for (contact, purpose, channel) is 'granted', not expired, and not suppressed.
create or replace function public.consent_active(p_contact_hash text, p_purpose text, p_channel text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select action = 'granted' and (expires_at is null or expires_at > now())
                   from consent_records where contact_hash = p_contact_hash and purpose = p_purpose and channel = p_channel
                   order by created_at desc, id desc limit 1), false)
     and not exists (select 1 from suppressions where contact_hash = p_contact_hash and channel = p_channel);
$$;

-- Outreach gate: cannot be queued/sent without explicit consent, exact-version approval, country permission, no kill switch.
create or replace function app.guard_outreach() returns trigger language plpgsql as $$
declare v_c record;
begin
  new.body_hash := encode(extensions.digest(coalesce(new.subject_line,'') || E'\n' || new.body || E'\n' || new.destination || E'\n' || new.recipient_hash, 'sha256'),'hex');
  -- any edit to content after approval invalidates approval
  if tg_op = 'UPDATE' and new.body_hash is distinct from old.body_hash then
    new.approved_hash := null; new.approved_at := null; new.approved_by := null;
    if new.state in ('approved','queued') then new.state := 'awaiting_approval'; end if;
  end if;
  if new.state in ('queued','sent') and (tg_op = 'INSERT' or old.state is distinct from new.state) then
    if new.approved_hash is null or new.approved_hash <> new.body_hash then raise exception 'outreach % not approved for this exact version', new.id using errcode='PM003'; end if;
    if new.approval_expires_at is not null and new.approval_expires_at < now() then raise exception 'approval expired' using errcode='PM003'; end if;
    select * into v_c from consent_records where id = new.consent_id;
    if not found or not public.consent_active(v_c.contact_hash, v_c.purpose, v_c.channel) then
      raise exception 'no active explicit consent (silence is not consent)' using errcode='PM004';
    end if;
    if exists (select 1 from suppressions where contact_hash = new.recipient_hash and channel = new.channel) then
      raise exception 'recipient suppressed' using errcode='PM004';
    end if;
    if exists (select 1 from country_rules where country = coalesce(new.country,'*') and (not outreach_allowed or consent_basis='prohibited')) then
      raise exception 'outreach not allowed in country %', coalesce(new.country,'*') using errcode='PM005';
    end if;
    if exists (select 1 from kill_switches where active and (scope='global' or (scope='channel' and key=new.channel) or (scope='tenant' and key=new.subject_id::text))) then
      raise exception 'kill switch active' using errcode='PM002';
    end if;
  end if;
  return new;
end $$;
create or replace trigger outreach_guard before insert or update on public.outreach for each row execute function app.guard_outreach();

-- Briefs may only cite evidence that is not contradicted; facts must be supported to appear as claims (checked in app + here).
create or replace function app.guard_brief() returns trigger language plpgsql as $$
begin
  if exists (select 1 from evidence_items e where e.id = any(new.evidence_ids) and (e.verification = 'contradicted' or e.scan_id is distinct from new.scan_id)) then
    raise exception 'brief cites contradicted or foreign evidence' using errcode='PM006';
  end if;
  return new;
end $$;
create or replace trigger briefs_guard before insert or update on public.briefs for each row execute function app.guard_brief();

-- Placement nofollow normalization: paid/syndicated get nofollow automatically.
create or replace function app.placement_rel() returns trigger language plpgsql as $$
begin
  if new.label in ('paid','syndicated') and new.link_rel !~ '\mnofollow\M' then
    new.link_rel := trim(both ' ' from new.link_rel || ' nofollow' || case when new.label='paid' and new.link_rel !~ '\msponsored\M' then ' sponsored' else '' end);
  end if;
  return new;
end $$;
create or replace trigger placements_rel before insert or update on public.placements for each row execute function app.placement_rel();

-- 30-day purge of private research. Budget ledger rows are kept (scan_id set null); audit details for purged scans are scrubbed.
create or replace function public.purge_private_research() returns jsonb language plpgsql security definer set search_path = public as $$
declare v_scans int; v_evidence int; v_subjects int; v_audit int; v_counts jsonb;
begin
  delete from evidence_items where purge_after < now(); get diagnostics v_evidence = row_count;
  update audit_log a set detail = jsonb_build_object('purged', true)
   where a.scan_id in (select id from scans where purge_after < now());
  get diagnostics v_audit = row_count;
  delete from scans where purge_after < now(); get diagnostics v_scans = row_count;
  delete from subjects s where s.purge_after < now() and s.owner_user_id is null
     and not exists (select 1 from scans x where x.subject_id = s.id);
  get diagnostics v_subjects = row_count;
  v_counts := jsonb_build_object('scans', v_scans, 'evidence', v_evidence, 'audit_scrubbed', v_audit, 'subjects', v_subjects);
  insert into purge_runs (counts) values (v_counts);
  insert into audit_log (actor, action, entity, detail) values ('system:cron','purge.run','purge_runs',v_counts);
  return v_counts;
end $$;

revoke all on function public.append_scan_event, public.create_scan, public.scan_by_token, public.reserve_budget,
  public.settle_budget, public.budget_status, public.consent_active, public.purge_private_research from public, anon, authenticated;
grant execute on function public.append_scan_event, public.create_scan, public.scan_by_token, public.reserve_budget,
  public.settle_budget, public.budget_status, public.consent_active, public.purge_private_research to service_role;
grant usage on schema app to service_role;
