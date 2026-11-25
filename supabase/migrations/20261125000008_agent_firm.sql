-- Agent firm runtime (2026-11-25). Agents plan, reason in tool loops, talk on a shared board, delegate,
-- ask the customer precise questions, and rescore when answers arrive. Inngest owns durability; these
-- tables are the authoritative record of who did what, why, with which tool, and what it cost.

create table if not exists public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  parent_id uuid references public.agent_tasks(id) on delete set null,
  agent text not null,                       -- catalog id (e.g. listings_scout)
  role text not null,                        -- firm role (roles.ts) the agent acts under
  goal text not null,
  context jsonb not null default '{}',
  round int not null default 1,
  created_by text not null,                  -- agent id or 'system'
  state text not null default 'queued' check (state in ('queued','running','done','failed','cancelled')),
  result jsonb,
  turns int not null default 0,
  max_turns int not null default 8,
  cost_usd numeric(10,4) not null default 0,
  error text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists agent_tasks_scan_idx on public.agent_tasks (scan_id, round);

-- Shared board: findings, questions, objections, handoffs between agents. to_agent null = everyone.
create table if not exists public.agent_messages (
  id bigserial primary key,
  scan_id uuid not null references public.scans(id) on delete cascade,
  task_id uuid references public.agent_tasks(id) on delete set null,
  from_agent text not null,
  to_agent text,
  kind text not null check (kind in ('finding','question','answer','request','objection','handoff','plan','note','verdict')),
  body text not null,
  refs jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists agent_messages_scan_idx on public.agent_messages (scan_id, id);

-- Every reasoning turn and tool call, for audit, replay and the live activity view.
create table if not exists public.agent_steps (
  id bigserial primary key,
  task_id uuid not null references public.agent_tasks(id) on delete cascade,
  scan_id uuid not null references public.scans(id) on delete cascade,
  agent text not null,
  turn int not null,
  thought text,
  tool text,
  tool_input jsonb,
  tool_output text,
  model text,
  cost_usd numeric(10,4) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists agent_steps_task_idx on public.agent_steps (task_id, turn);

-- Precise questions for the customer (Interviewer). Answers are customer-origin evidence and trigger a rescore.
create table if not exists public.customer_questions (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  brief_version int not null default 1,
  asked_by text not null default 'interviewer',
  question text not null,
  why text not null,
  kind text not null default 'text' check (kind in ('text','choice','link','number')),
  options jsonb not null default '[]',
  affects text[] not null default '{}',      -- score dimensions this answer can change
  answer text,
  answered_at timestamptz,
  state text not null default 'open' check (state in ('open','answered','skipped','expired')),
  created_at timestamptz not null default now()
);
create index if not exists customer_questions_scan_idx on public.customer_questions (scan_id, state);

-- Evidence-tied score. Every point comes from a named check with its evidence; no prediction of placement.
create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  brief_version int not null,
  total int not null check (total between 0 and 100),
  dimensions jsonb not null,                 -- {findability:{score,max,checks:[...]}, proof:..., story:..., authority:...}
  method_version text not null,
  created_at timestamptz not null default now(),
  unique (scan_id, brief_version)
);

-- Destination registry grows from agent research; seeds stay, discoveries are labelled and re-checked.
alter table public.destinations add column if not exists category text;
alter table public.destinations add column if not exists discovered_by text;
alter table public.destinations add column if not exists discovered_scan uuid references public.scans(id) on delete set null;
alter table public.destinations add column if not exists evidence_url text;
alter table public.destinations add column if not exists evidence_passage text;
alter table public.destinations add column if not exists how_to text;
alter table public.destinations add column if not exists cost_note text;
alter table public.destinations add column if not exists times_matched int not null default 0;
create index if not exists destinations_official_url_idx on public.destinations (official_url);

alter table public.opportunities add column if not exists category text;
alter table public.opportunities add column if not exists fit_reason text;
alter table public.opportunities add column if not exists how_to text;
alter table public.opportunities add column if not exists found_by text;
alter table public.opportunities add column if not exists destination_id uuid references public.destinations(id) on delete set null;
alter table public.opportunities add column if not exists fit_score int;
alter table public.opportunities add column if not exists critic_note text;

do $$ declare t text; begin
  foreach t in array array['agent_tasks','agent_messages','agent_steps','customer_questions','scores'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on sequence public.agent_messages_id_seq, public.agent_steps_id_seq to service_role;

-- The agent firm's desks (registry used by desk_jobs and the operator view).
insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
 ('chief_of_staff','Chief of Staff','management','chief_of_staff','free_scan',10,true,'Plans the scan, assigns agents, reads the board, decides further rounds'),
 ('presence_scout','Presence & Listings Scout','intelligence','scout','free_scan',20,true,'Profiles, directories, listings the subject is or should be on'),
 ('press_scout','Press & Journalist Scout','intelligence','beat_researcher','free_scan',21,true,'Coverage, and the reporters and outlets that cover this beat'),
 ('showcase_scout','Showcase & Awards Scout','intelligence','matcher','free_scan',22,true,'Launch sites, showcases, galleries, awards, marketplaces'),
 ('voice_scout','Podcasts & Speaking Scout','intelligence','calendar_policy_analyst','free_scan',23,true,'Podcasts, calls for speakers, events, communities'),
 ('archivist','Proof Archivist','evidence','archivist','free_scan',24,true,'What the subject has made and can prove, from their own pages'),
 ('fact_checker_agent','Fact-checker','editorial','fact_checker','free_scan',30,true,'Challenges findings, rejects unsupported claims'),
 ('outlet_fit_critic','Outlet-fit Critic','editorial','outlet_fit_critic','free_scan',31,true,'Rejects places that do not fit; ranks the rest'),
 ('scorer','Scorer','evidence','data_analyst','free_scan',32,true,'Scores findability, proof, story, authority from checks'),
 ('interviewer','Interviewer','evidence','interviewer','free_scan',33,true,'Writes the precise questions only the customer can answer'),
 ('editor','Brief Editor','editorial','verbatim_editor','free_scan',34,true,'Writes stories, what holds them back, first move')
on conflict (id) do update set name=excluded.name, enabled=true, description=excluded.description;
