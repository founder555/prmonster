-- App foundation 4/4: app_core (2026-11-27, branch feat/app-foundation; blueprint 33 §3, §4, §4.5, §4.6). NOT applied.
-- Route order (Sam 04:41): easy listings, then medium, then hard listings, then other routes (podcasts, programs,
--   showcases, awards, communities...), journalists last. channel_routes maps each place channel_type to a route kind;
--   destinations and matches carry a difficulty (easy/medium/hard, set by agents from form complexity, login walls, fees,
--   reciprocal asks); route_rank(kind, difficulty) orders the match planner and the approvals queue.
-- Journalist pitching is Pro only by default (Sam 04:41): plan_limits 'journalist_pitching' (starter false, pro true),
--   enforced here on matches, approvals and outreach; change the row to change the rule, no deploy.
-- Tables: channel_routes, plan_limits, usage_counters, matches, approvals (+ view outbound_items), brief_changes,
--   connections, subject_events. Functions: route_rank, subject_plan, plan_allows, usage_consume, append_subject_event,
--   stop_subject, resume_subject. Realtime: subject_events, brief_changes.

-- ---------- route order ---------------------------------------------------------------------------------------------
create table if not exists public.channel_routes (
  channel_type text primary key,
  route_kind text not null check (route_kind in ('listing','other','journalist')),
  note text,
  updated_at timestamptz not null default now()
);
insert into public.channel_routes (channel_type, route_kind, note) values
  ('listing_directory','listing',null), ('backlink_resource','listing',null), ('review_platform','listing',null),
  ('marketplace','listing',null), ('local_directory','listing',null), ('research_deposit','listing',null),
  ('launch_showcase','other','showcase'), ('showcase_speaking_award','other',null), ('gallery_exhibition','other',null),
  ('award','other',null), ('grant_program','other','program'), ('podcast','other',null), ('podcast_editorial','other',null),
  ('speaking_event','other',null), ('community','other',null), ('newsletter','other',null), ('contributed_article','other',null),
  ('contribution_publishing','other',null), ('creator_review_call','other',null), ('paid_release','other',null),
  ('press_outlet','journalist',null), ('journalist','journalist',null), ('expert_request','journalist','journalist requests (HARO-style)')
on conflict (channel_type) do nothing;

alter table public.destinations
  add column if not exists difficulty text,
  add column if not exists difficulty_reasons text[] not null default '{}',
  add column if not exists difficulty_set_by text,
  add column if not exists difficulty_at timestamptz;
alter table public.destinations drop constraint if exists destinations_difficulty_check;
alter table public.destinations add constraint destinations_difficulty_check check (difficulty is null or difficulty in ('easy','medium','hard'));
alter table public.destinations drop constraint if exists destinations_difficulty_reasons_check;
alter table public.destinations add constraint destinations_difficulty_reasons_check
  check (difficulty_reasons <@ array['short_form','long_form','login_wall','account_required','captcha','fee','paid_only','reciprocal_link','reciprocal_ask','review_queue','manual_only','email_only','unknown_form']::text[]);

-- Lower is sooner: listing easy 11 / medium 12 / hard 13 / unknown 14; other 21..24; journalist 31..34.
create or replace function public.route_rank(p_kind text, p_difficulty text) returns int language sql immutable as $$
  select (case p_kind when 'listing' then 1 when 'journalist' then 3 else 2 end) * 10
       + (case p_difficulty when 'easy' then 1 when 'medium' then 2 when 'hard' then 3 else 4 end);
$$;

-- ---------- plans, limits, usage ------------------------------------------------------------------------------------
create table if not exists public.plan_limits (
  plan text not null check (plan in ('starter','pro')),
  key text not null,
  value jsonb not null,             -- boolean for features, number for caps
  note text,
  updated_at timestamptz not null default now(),
  primary key (plan, key)
);
insert into public.plan_limits (plan, key, value, note) values
  ('starter','journalist_pitching','false','Sam 2026-11-27 04:41: journalist pitching is Pro only by default'),
  ('pro','journalist_pitching','true','Sam 2026-11-27 04:41: journalist pitching is Pro only by default')
on conflict (plan, key) do nothing;

-- The plan that entitles a subject: its owner's (or its active scan owner's) subscription while active or trialing.
create or replace function public.subject_plan(p_subject uuid) returns text
language sql stable security definer set search_path = public as $$
  select x.plan from subjects s left join scans a on a.id = s.active_scan_id
    join subscriptions x on x.user_id = coalesce(s.owner_user_id, a.owner_user_id)
   where s.id = p_subject and x.status in ('active','trialing') and x.plan is not null;
$$;

-- Feature check. No plan, or no row for the key: not allowed.
create or replace function public.plan_allows(p_subject uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (l.value = 'true'::jsonb) from plan_limits l where l.plan = public.subject_plan(p_subject) and l.key = p_key), false);
$$;

create table if not exists public.usage_counters (
  subject_id uuid not null references public.subjects(id) on delete cascade,
  key text not null,
  period_start date not null,
  used int not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key (subject_id, key, period_start)
);

-- Atomic consume. Numeric caps per plan are decision D4 (no values approved yet): a missing cap row means "no cap set",
-- so the call succeeds and records usage; a subject with no active plan is refused.
create or replace function public.usage_consume(p_subject uuid, p_key text, p_n int default 1, p_period_start date default date_trunc('month', now())::date)
returns table (ok boolean, used int, cap int, reason text) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_plan text; v_cap int; v_used int;
begin
  if p_n < 1 then raise exception 'p_n must be positive'; end if;
  v_plan := public.subject_plan(p_subject);
  if v_plan is null then return query select false, null::int, null::int, 'no_active_plan'::text; return; end if;
  select (l.value #>> '{}')::int into v_cap from plan_limits l where l.plan = v_plan and l.key = p_key and jsonb_typeof(l.value) = 'number';
  insert into usage_counters (subject_id, key, period_start, used) values (p_subject, p_key, p_period_start, 0)
  on conflict (subject_id, key, period_start) do nothing;
  select u.used into v_used from usage_counters u where u.subject_id = p_subject and u.key = p_key and u.period_start = p_period_start for update;
  if v_cap is not null and v_used + p_n > v_cap then return query select false, v_used, v_cap, 'limit_reached'::text; return; end if;
  update usage_counters u set used = u.used + p_n, updated_at = now()
   where u.subject_id = p_subject and u.key = p_key and u.period_start = p_period_start returning u.used into v_used;
  return query select true, v_used, v_cap, case when v_cap is null then 'no_cap_set' else 'ok' end;
end $$;

-- ---------- matches (subject x place), replaces the planned first_moves --------------------------------------------
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  destination_id uuid references public.destinations(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  route_kind text not null check (route_kind in ('listing','other','journalist')),
  difficulty text check (difficulty is null or difficulty in ('easy','medium','hard')),
  difficulty_reasons text[] not null default '{}',
  route_rank int generated always as (public.route_rank(route_kind, difficulty)) stored,
  fit int check (fit is null or fit between 1 and 5),
  reason text,
  rank int,                          -- planner's order inside the same route_rank
  state text not null default 'proposed' check (state in ('proposed','queued','drafting','awaiting_approval','sent','submitted','skipped','blocked','stopped')),
  blocked_reason text,
  visible_on_plan boolean not null default true,
  created_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (destination_id is not null or opportunity_id is not null)
);
create unique index if not exists matches_subject_destination_uq on public.matches (subject_id, destination_id) where destination_id is not null;
create index if not exists matches_queue_idx on public.matches (subject_id, state, route_rank, rank);
create or replace trigger matches_touch before update on public.matches for each row execute function app.touch_updated_at();

create or replace function app.matches_fill_and_gate() returns trigger language plpgsql security definer set search_path = public as $$
declare d destinations%rowtype;
begin
  if new.destination_id is not null and (new.route_kind is null or new.difficulty is null) then
    select * into d from destinations where id = new.destination_id;
    if new.route_kind is null then new.route_kind := coalesce((select route_kind from channel_routes where channel_type = d.channel_type), 'other'); end if;
    if new.difficulty is null and tg_op = 'INSERT' then new.difficulty := d.difficulty; new.difficulty_reasons := coalesce(nullif(new.difficulty_reasons, '{}'), d.difficulty_reasons, '{}'); end if;
  end if;
  if new.route_kind is null then new.route_kind := 'other'; end if;
  if new.route_kind = 'journalist' and new.state in ('queued','drafting','awaiting_approval','sent')
     and (tg_op = 'INSERT' or old.state is distinct from new.state) and not public.plan_allows(new.subject_id, 'journalist_pitching') then
    raise exception 'journalist pitching is not on this plan' using errcode = 'PM007';
  end if;
  return new;
end $$;
create or replace trigger matches_fill_and_gate before insert or update on public.matches for each row execute function app.matches_fill_and_gate();

-- ---------- approvals: the one queue (outreach, submissions, questions, stops, follow-ups, reply answers) -----------
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  kind text not null check (kind in ('outreach','submission','question','stop','follow_up','reply_response')),
  ref_id uuid not null,              -- outreach.id / submissions.id / customer_questions.id ...
  match_id uuid references public.matches(id) on delete set null,
  route_kind text check (route_kind is null or route_kind in ('listing','other','journalist')),
  route_rank int,
  payload_hash text not null,        -- the exact version shown; the item table keeps its own hash check too
  title text,
  summary text,
  state text not null default 'pending' check (state in ('pending','approved','rejected','stale','expired','voided')),
  reason text,
  requested_by text not null default 'system',
  requested_at timestamptz not null default now(),
  expires_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  via text check (via is null or via in ('app','email','ops','system')),
  updated_at timestamptz not null default now()
);
create unique index if not exists approvals_one_pending_uq on public.approvals (kind, ref_id) where state = 'pending';
create index if not exists approvals_queue_idx on public.approvals (subject_id, state, route_rank, expires_at, requested_at);
create index if not exists approvals_ref_idx on public.approvals (ref_id);
create or replace trigger approvals_touch before update on public.approvals for each row execute function app.touch_updated_at();

create or replace function app.approvals_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare m matches%rowtype;
begin
  if tg_op = 'INSERT' then
    if new.match_id is not null then
      select * into m from matches where id = new.match_id;
      if found then
        if m.subject_id <> new.subject_id then raise exception 'match belongs to another subject' using errcode = 'PM008'; end if;
        new.route_kind := coalesce(new.route_kind, m.route_kind); new.route_rank := coalesce(new.route_rank, m.route_rank);
      end if;
    end if;
    if new.route_rank is null and new.route_kind is not null then new.route_rank := public.route_rank(new.route_kind, null); end if;
    if new.state <> 'pending' then raise exception 'approvals start pending' using errcode = 'PM008'; end if;
    if new.kind in ('outreach','follow_up','reply_response') and new.route_kind = 'journalist'
       and not public.plan_allows(new.subject_id, 'journalist_pitching') then
      raise exception 'journalist pitching is not on this plan' using errcode = 'PM007';
    end if;
    if exists (select 1 from kill_switches where active and scope = 'tenant' and key = new.subject_id::text) then
      raise exception 'subject is stopped' using errcode = 'PM002';
    end if;
    return new;
  end if;
  -- UPDATE: a decision is final; an approval can only later go stale (payload changed) or be voided (stop).
  if new.state is distinct from old.state then
    if not (old.state = 'pending' or (old.state = 'approved' and new.state in ('stale','voided'))) then
      raise exception 'approval % is % and cannot become %', old.id, old.state, new.state using errcode = 'PM008';
    end if;
    if new.state = 'approved' and old.expires_at is not null and old.expires_at <= now() then
      raise exception 'approval expired' using errcode = 'PM003';
    end if;
    if new.state in ('approved','rejected') then new.decided_at := coalesce(new.decided_at, now()); end if;
  end if;
  if new.payload_hash is distinct from old.payload_hash then raise exception 'payload_hash is fixed; request a new approval' using errcode = 'PM008'; end if;
  return new;
end $$;
create or replace trigger approvals_guard before insert or update on public.approvals for each row execute function app.approvals_guard();

-- An outreach edit changes body_hash (app.guard_outreach); open or granted approvals of the old text go stale.
create or replace function app.outreach_stale_approvals() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.body_hash is distinct from old.body_hash then
    update approvals set state = 'stale', reason = 'content changed after it was shown'
     where ref_id = new.id and kind in ('outreach','follow_up','reply_response') and state in ('pending','approved') and payload_hash <> new.body_hash;
  end if;
  return null;
end $$;
create or replace trigger outreach_stale_approvals after update on public.outreach for each row execute function app.outreach_stale_approvals();

-- Journalist pitches need the plan feature before they can wait for approval or go out. place_type exists only once
-- feat/pitch-desk's migration 25 is applied; read through to_jsonb so this trigger works before and after it.
create or replace function app.outreach_plan_gate() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.state in ('awaiting_approval','approved','queued','sent') and (tg_op = 'INSERT' or old.state is distinct from new.state)
     and to_jsonb(new) ->> 'place_type' = 'journalist_email'
     and not public.plan_allows(new.subject_id, 'journalist_pitching') then
    raise exception 'journalist pitching is not on this plan' using errcode = 'PM007';
  end if;
  return new;
end $$;
create or replace trigger outreach_plan_gate before insert or update on public.outreach for each row execute function app.outreach_plan_gate();

-- ---------- brief_changes: what changed in the live brief and which event caused it ---------------------------------
create table if not exists public.brief_changes (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  brief_id uuid references public.briefs(id) on delete set null,
  from_version int,
  to_version int,
  cause_event text not null,        -- e.g. prmonster/scan.answers_provided
  cause_event_id text,
  cause_ref jsonb not null default '{}',
  no_change boolean not null default false,
  summary text not null,            -- customer-safe line ("Updated after your listing on X went live.")
  sections text[] not null default '{}',
  sources jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists brief_changes_subject_idx on public.brief_changes (subject_id, created_at desc);

-- ---------- connections (customer mailboxes etc.; tokens stay at Composio) ----------------------------------------
create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,
  provider text not null check (provider in ('composio_gmail','composio_outlook','google_send','cf_inbound')),
  external_account_id text,         -- Composio connected account id
  account_email_hash text,
  scopes text[] not null default '{}',
  status text not null default 'active' check (status in ('active','expired','revoked')),
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists connections_external_uq on public.connections (provider, external_account_id) where external_account_id is not null;
create index if not exists connections_subject_idx on public.connections (subject_id, status);
create or replace trigger connections_touch before update on public.connections for each row execute function app.touch_updated_at();

-- ---------- subject_events: customer-safe activity feed (Today, Firm at work) ---------------------------------------
create table if not exists public.subject_events (
  id bigint generated always as identity primary key,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  seq int not null,
  kind text not null check (kind in ('state','progress','finding','approval','outbound','result','brief','notice','stop','resume')),
  actor text not null default 'system',
  message text not null,
  refs jsonb not null default '{}',
  customer_visible boolean not null default true,
  created_at timestamptz not null default now(),
  unique (subject_id, seq)
);
create index if not exists subject_events_feed_idx on public.subject_events (subject_id, seq desc);

create or replace function public.append_subject_event(p_subject uuid, p_kind text, p_message text, p_actor text default 'system',
  p_refs jsonb default '{}', p_visible boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare v_seq int;
begin
  update subjects set event_seq = event_seq + 1 where id = p_subject returning event_seq into v_seq;
  if v_seq is null then raise exception 'subject % not found', p_subject using errcode = 'PM404'; end if;
  insert into subject_events (subject_id, seq, kind, actor, message, refs, customer_visible)
  values (p_subject, v_seq, p_kind, coalesce(p_actor,'system'), p_message, coalesce(p_refs,'{}'), coalesce(p_visible, true));
  return v_seq;
end $$;

-- ---------- stop means stop (blueprint §4.6) -----------------------------------------------------------------------
-- Revokes the active mandate and its consent, sets the tenant kill switch (app.guard_outreach already refuses queue/send
-- under it), voids pending and not-yet-executed approvals, cancels unsent outreach, stops queued matches, cancels open
-- submissions (when feat/submission-desk's table exists), logs. Idempotent. The Worker then sends
-- prmonster/subject.stopped so Inngest cancels running and sleeping runs (cancelOn). Provider actions already done stay done.
create or replace function public.stop_subject(p_subject uuid, p_reason text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m int := 0; v_a int := 0; v_o int := 0; v_x int := 0; v_s int := 0; v_c int := 0; v_n int; v_counts jsonb; r record;
begin
  perform 1 from subjects where id = p_subject for update;
  if not found then raise exception 'subject % not found', p_subject using errcode = 'PM404'; end if;
  for r in update mandates set revoked_at = now(), revoked_reason = coalesce(p_reason, 'stopped')
            where subject_id = p_subject and revoked_at is null returning consent_id loop
    v_m := v_m + 1;
    -- created_at = clock_timestamp(): consent_active() reads the newest row by created_at, so the revocation must sort
    -- after the grant even when both happen in one transaction (now() would tie and fall back to a random uuid order).
    insert into consent_records (subject_id, user_id, contact_hash, purpose, channel, action, source, policy_version, country, evidence, created_at)
    select c.subject_id, c.user_id, c.contact_hash, c.purpose, c.channel, 'revoked', 'stop_subject', c.policy_version, c.country,
           jsonb_build_object('reason', p_reason, 'actor', p_actor, 'granted_id', c.id), greatest(clock_timestamp(), c.created_at + interval '1 millisecond')
      from consent_records c where c.id = r.consent_id and c.action = 'granted';
    get diagnostics v_n = row_count; v_c := v_c + v_n;
  end loop;
  insert into kill_switches (scope, key, active, reason, updated_at) values ('tenant', p_subject::text, true, coalesce(p_reason,'stopped'), now())
  on conflict (scope, key) do update set active = true, reason = excluded.reason, updated_at = now();
  update approvals set state = 'voided', reason = coalesce(p_reason, 'stopped')
   where subject_id = p_subject and (state = 'pending' or (state = 'approved' and (
         (kind in ('outreach','follow_up','reply_response') and exists (select 1 from outreach o where o.id = ref_id and o.state in ('draft','awaiting_approval','approved','queued'))))));
  get diagnostics v_a = row_count;
  update outreach set state = 'cancelled' where subject_id = p_subject and state in ('draft','awaiting_approval','approved','queued');
  get diagnostics v_o = row_count;
  update matches set state = 'stopped', blocked_reason = coalesce(p_reason, 'stopped')
   where subject_id = p_subject and state in ('proposed','queued','drafting','awaiting_approval');
  get diagnostics v_x = row_count;
  if to_regclass('public.submissions') is not null then
    execute $q$update public.submissions set state = 'cancelled', error = coalesce(error, $2), updated_at = now()
                where subject_id = $1 and state in ('planning','needs_input','awaiting_approval','approved','stopped','dry_run_done')$q$
      using p_subject, 'stopped: ' || coalesce(p_reason, '');
    get diagnostics v_s = row_count;
  end if;
  v_counts := jsonb_build_object('mandates_revoked', v_m, 'consents_revoked', v_c, 'approvals_voided', v_a, 'outreach_cancelled', v_o, 'matches_stopped', v_x, 'submissions_cancelled', v_s);
  perform public.append_subject_event(p_subject, 'stop', 'Your firm is stopped. Nothing new goes out until you resume and grant a new mandate.', coalesce(p_actor,'system'), v_counts, true);
  insert into audit_log (actor, action, entity, entity_id, detail) values (coalesce(p_actor,'system'), 'subject.stopped', 'subject', p_subject::text, v_counts || jsonb_build_object('reason', p_reason));
  return v_counts;
end $$;

-- Resume clears the tenant kill switch only. Mandates stay revoked: new work needs a new consent + mandate.
create or replace function public.resume_subject(p_subject uuid, p_actor text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update kill_switches set active = false, reason = 'resumed', updated_at = now() where scope = 'tenant' and key = p_subject::text and active;
  if not found then return false; end if;
  perform public.append_subject_event(p_subject, 'resume', 'Your firm is resumed. Grant a new mandate to let it act for you again.', coalesce(p_actor,'system'), '{}', true);
  insert into audit_log (actor, action, entity, entity_id) values (coalesce(p_actor,'system'), 'subject.resumed', 'subject', p_subject::text);
  return true;
end $$;

-- ---------- outbound_items: one status vocabulary over outreach (+ submissions when that table exists) ---------------
-- Statuses: drafted, waiting_for_you, approved, sent, submitted, submitted_unconfirmed, failed, withdrawn, opted_out
-- (replied / follow_up_scheduled / listed / declined / no_answer / bounced arrive with threads in Phase 4).
-- feat/submission-desk: after creating submissions, run `select app.refresh_outbound_items();` to add its rows.
create or replace function app.refresh_outbound_items() returns void language plpgsql as $$
declare v_sql text;
begin
  v_sql := $v$create or replace view public.outbound_items with (security_invoker = true) as
    select 'outreach'::text as item_kind, o.id as item_id, o.subject_id, o.channel, o.destination as target, o.subject_line as title,
      case o.state::text when 'draft' then 'drafted' when 'awaiting_approval' then 'waiting_for_you' when 'approved' then 'approved'
        when 'queued' then 'approved' when 'sent' then 'sent' when 'uncertain' then 'sent' when 'failed' then 'failed'
        when 'cancelled' then 'withdrawn' when 'suppressed' then 'opted_out' end as status,
      (o.state::text = 'uncertain') as needs_check, o.state::text as raw_state, o.created_at, o.updated_at
    from public.outreach o$v$;
  if to_regclass('public.submissions') is not null then
    v_sql := v_sql || $v$
    union all
    select 'submission', s.id, s.subject_id, 'form', d.name, d.name,
      case s.state when 'planning' then 'drafted' when 'dry_run_done' then 'drafted' when 'needs_input' then 'waiting_for_you'
        when 'awaiting_approval' then 'waiting_for_you' when 'stopped' then 'waiting_for_you' when 'approved' then 'approved'
        when 'submitting' then 'approved' when 'submitted' then 'submitted' when 'submitted_unconfirmed' then 'submitted_unconfirmed'
        when 'failed' then 'failed' when 'cancelled' then 'withdrawn' end,
      (s.state = 'submitted_unconfirmed'), s.state, s.created_at, s.updated_at
    from public.submissions s left join public.destinations d on d.id = s.destination_id
    where s.mode = 'live'$v$;
  end if;
  execute v_sql;
  execute 'grant select on public.outbound_items to authenticated, service_role';
end $$;
select app.refresh_outbound_items();

-- ---------- RLS ------------------------------------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['channel_routes','plan_limits','usage_counters','matches','approvals','brief_changes','connections','subject_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.channel_routes, public.plan_limits, public.usage_counters, public.matches, public.approvals,
  public.brief_changes, public.connections, public.subject_events to authenticated;
drop policy if exists channel_routes_read on public.channel_routes;
create policy channel_routes_read on public.channel_routes for select to authenticated using (true);
drop policy if exists plan_limits_read on public.plan_limits;
create policy plan_limits_read on public.plan_limits for select to authenticated using (true);
drop policy if exists usage_counters_owner_read on public.usage_counters;
create policy usage_counters_owner_read on public.usage_counters for select to authenticated using (public.owns_subject(subject_id));
drop policy if exists matches_owner_read on public.matches;
create policy matches_owner_read on public.matches for select to authenticated using (public.owns_subject(subject_id) and visible_on_plan);
drop policy if exists approvals_owner_read on public.approvals;
create policy approvals_owner_read on public.approvals for select to authenticated using (public.owns_subject(subject_id));
drop policy if exists brief_changes_owner_read on public.brief_changes;
create policy brief_changes_owner_read on public.brief_changes for select to authenticated using (public.owns_subject(subject_id));
drop policy if exists connections_owner_read on public.connections;
create policy connections_owner_read on public.connections for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists subject_events_owner_read on public.subject_events;
create policy subject_events_owner_read on public.subject_events for select to authenticated using (customer_visible and public.owns_subject(subject_id));
-- outbound_items is security_invoker: owners need to read their own outreach rows (drafts, statuses).
grant select on public.outreach to authenticated;
drop policy if exists outreach_subject_owner_read on public.outreach;
create policy outreach_subject_owner_read on public.outreach for select to authenticated using (public.owns_subject(subject_id));

revoke all on function public.route_rank(text, text) from public;
grant execute on function public.route_rank(text, text) to authenticated, service_role;
revoke all on function public.subject_plan(uuid), public.plan_allows(uuid, text), public.usage_consume(uuid, text, int, date),
  public.append_subject_event(uuid, text, text, text, jsonb, boolean), public.stop_subject(uuid, text, text),
  public.resume_subject(uuid, text) from public, anon, authenticated;
grant execute on function public.subject_plan(uuid), public.plan_allows(uuid, text), public.usage_consume(uuid, text, int, date),
  public.append_subject_event(uuid, text, text, text, jsonb, boolean), public.stop_subject(uuid, text, text),
  public.resume_subject(uuid, text) to service_role;

-- ---------- Realtime (Postgres Changes, RLS-filtered for signed-in owners) -----------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'subject_events') then
      execute 'alter publication supabase_realtime add table public.subject_events';
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'brief_changes') then
      execute 'alter publication supabase_realtime add table public.brief_changes';
    end if;
  end if;
end $$;

-- Sent history must survive a scan purge (blueprint §3.3.6): scan_id foreign keys on outreach / submissions that cascade
-- (feat/pitch-desk migration 25, feat/submission-desk migration 30) become ON DELETE SET NULL (submissions.scan_id also
-- becomes nullable). Idempotent; those branches call it again at the end of their migrations when applied after this one.
create or replace function app.fix_scan_fks() returns int language plpgsql as $$
declare r record; n int := 0;
begin
  for r in select c.conrelid::regclass::text as tbl, c.conname from pg_constraint c
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
           where c.contype = 'f' and c.confrelid = 'public.scans'::regclass and a.attname = 'scan_id' and c.confdeltype = 'c'
             and c.conrelid in (select oid from pg_class where relname in ('outreach','submissions') and relnamespace = 'public'::regnamespace) loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    if r.tbl in ('submissions','public.submissions') then execute 'alter table public.submissions alter column scan_id drop not null'; end if;
    execute format('alter table %s add constraint %I foreign key (scan_id) references public.scans(id) on delete set null', r.tbl, r.conname);
    n := n + 1;
  end loop;
  return n;
end $$;
select app.fix_scan_fks();

notify pgrst, 'reload schema';
