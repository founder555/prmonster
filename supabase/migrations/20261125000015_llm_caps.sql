-- StaRouter call caps. Every LLM call (AgentKit agents and the json() composers) passes llm_gate first.
--   agent phase:   per-scan cap (300) AND global daily ceiling (3,000, UTC day). Past 90% of the scan cap agents are told to finish.
--   compose phase: the editor, pitch and copy desk may run past the agent cap by compose_headroom (40) and past the daily
--                  ceiling, so a scan that hit a cap still gets a whole brief from what exists. Never a half-written brief.
--   other phase:   calls with no scan (legacy routes, harvest): daily ceiling only.
-- The ('provider','llm') kill switch (and 'global') stops every phase.
create table if not exists public.llm_caps (key text primary key, value int not null, note text, updated_at timestamptz not null default now());
insert into public.llm_caps (key, value, note) values
  ('per_scan', 300, 'StaRouter calls per scan, agents (b3e674b2 used ~160-230 agent inferences)'),
  ('compose_headroom', 40, 'extra calls per scan for editor, pitch and copy desk after the agent cap'),
  ('daily', 3000, 'global StaRouter calls per UTC day'),
  ('wind_down_pct', 90, 'agents are told to finish once the scan passes this share of per_scan')
on conflict (key) do nothing;

create table if not exists public.llm_usage_scan (
  scan_id uuid primary key references public.scans(id) on delete cascade,
  calls int not null default 0, agent_calls int not null default 0, compose_calls int not null default 0,
  prompt_tokens bigint not null default 0, completion_tokens bigint not null default 0,
  denied int not null default 0, capped_at timestamptz, updated_at timestamptz not null default now());
create table if not exists public.llm_usage_day (
  day date primary key, calls int not null default 0, prompt_tokens bigint not null default 0, completion_tokens bigint not null default 0,
  denied int not null default 0, updated_at timestamptz not null default now());
alter table public.llm_caps enable row level security;
alter table public.llm_usage_scan enable row level security;
alter table public.llm_usage_day enable row level security;
grant select, insert, update on public.llm_caps, public.llm_usage_scan, public.llm_usage_day to service_role;

insert into public.kill_switches (scope, key, active, reason) values ('provider', 'llm', false, 'Stops every StaRouter call (agents and composers)')
on conflict do nothing;

create or replace function public.llm_gate(p_scan uuid, p_phase text default 'agent', p_n int default 1)
returns table (ok boolean, reason text, scan_calls int, day_calls int, scan_cap int, day_cap int, wind_down boolean)
language plpgsql security definer set search_path = public as $$
declare v_cap int; v_head int; v_daily int; v_pct int; v_day date := (now() at time zone 'utc')::date; v_s int := 0; v_d int := 0; v_limit int;
begin
  select coalesce(max(value) filter (where key='per_scan'),300), coalesce(max(value) filter (where key='compose_headroom'),40),
         coalesce(max(value) filter (where key='daily'),3000), coalesce(max(value) filter (where key='wind_down_pct'),90)
    into v_cap, v_head, v_daily, v_pct from llm_caps;
  insert into llm_usage_day (day) values (v_day) on conflict (day) do nothing;
  select calls into v_d from llm_usage_day where day = v_day for update;
  if p_scan is not null then
    insert into llm_usage_scan (scan_id) values (p_scan) on conflict (scan_id) do nothing;
    select calls into v_s from llm_usage_scan where scan_id = p_scan for update;
  end if;
  if exists (select 1 from kill_switches k where k.active and (k.scope='global' or (k.scope='provider' and k.key='llm'))) then
    update llm_usage_day set denied = denied + 1, updated_at = now() where day = v_day;
    return query select false, 'kill_switch'::text, v_s, v_d, v_cap, v_daily, true; return;
  end if;
  if p_phase = 'compose' then
    v_limit := v_cap + v_head;  -- composers ignore the daily ceiling so a started scan always finishes its brief
    if p_scan is not null and v_s + p_n > v_limit then
      update llm_usage_scan set denied = denied + 1, updated_at = now() where scan_id = p_scan;
      return query select false, 'scan_compose_cap'::text, v_s, v_d, v_cap, v_daily, true; return;
    end if;
  else
    if v_d + p_n > v_daily then
      update llm_usage_day set denied = denied + 1, updated_at = now() where day = v_day;
      if p_scan is not null then update llm_usage_scan set denied = denied + 1, capped_at = coalesce(capped_at, now()), updated_at = now() where scan_id = p_scan; end if;
      return query select false, 'daily_cap'::text, v_s, v_d, v_cap, v_daily, true; return;
    end if;
    if p_scan is not null and p_phase = 'agent' and v_s + p_n > v_cap then
      update llm_usage_scan set denied = denied + 1, capped_at = coalesce(capped_at, now()), updated_at = now() where scan_id = p_scan;
      return query select false, 'scan_cap'::text, v_s, v_d, v_cap, v_daily, true; return;
    end if;
  end if;
  update llm_usage_day set calls = calls + p_n, updated_at = now() where day = v_day;
  if p_scan is not null then
    update llm_usage_scan set calls = calls + p_n,
      agent_calls = agent_calls + case when p_phase = 'agent' then p_n else 0 end,
      compose_calls = compose_calls + case when p_phase = 'compose' then p_n else 0 end, updated_at = now() where scan_id = p_scan;
  end if;
  return query select true, 'ok'::text, v_s + p_n, v_d + p_n, v_cap, v_daily, (v_s + p_n) * 100 >= v_cap * v_pct;
end $$;

create or replace function public.llm_record_tokens(p_scan uuid, p_prompt int, p_completion int)
returns void language plpgsql security definer set search_path = public as $$
declare v_day date := (now() at time zone 'utc')::date;
begin
  update llm_usage_day set prompt_tokens = prompt_tokens + coalesce(p_prompt,0), completion_tokens = completion_tokens + coalesce(p_completion,0), updated_at = now() where day = v_day;
  if p_scan is not null then
    update llm_usage_scan set prompt_tokens = prompt_tokens + coalesce(p_prompt,0), completion_tokens = completion_tokens + coalesce(p_completion,0), updated_at = now() where scan_id = p_scan;
  end if;
end $$;
revoke all on function public.llm_gate(uuid, text, int), public.llm_record_tokens(uuid, int, int) from public, anon, authenticated;
grant execute on function public.llm_gate(uuid, text, int), public.llm_record_tokens(uuid, int, int) to service_role;
notify pgrst, 'reload schema';
