-- Place Bank: a shared, growing registry of places that accept submissions, harvested by agents on a schedule
-- and matched to each scan. Public places only; no customer data enters the bank.
alter table public.destinations add column if not exists segments text[] not null default '{}';
alter table public.destinations add column if not exists submission_kind text not null default 'unknown'
  check (submission_kind in ('free_listing','editorial_pitch','application','paid','community_post','unknown'));
alter table public.destinations add column if not exists verified_at timestamptz;
alter table public.destinations add column if not exists domain text;
create index if not exists destinations_segments_idx on public.destinations using gin (segments);
create index if not exists destinations_topics_idx on public.destinations using gin (audience_topics);
create index if not exists destinations_domain_idx on public.destinations (domain);

create table if not exists public.harvest_cells (
  id text primary key,                        -- segment:category
  segment text not null,
  category text not null,
  priority int not null default 5,
  runs int not null default 0,
  places_found int not null default 0,
  last_run_at timestamptz,
  next_run_at timestamptz not null default now(),
  notes text
);
alter table public.harvest_cells enable row level security;
grant select, insert, update, delete on public.harvest_cells to service_role;

-- Harvest runs on its own slice of the shared Exa cap.
insert into public.budget_pools (id, parent_id, provider, cap_usd) values ('exa:harvest','exa','exa',40)
  on conflict (id) do nothing;

-- Seed the grid: every segment x category, software-shaped cells first.
insert into public.harvest_cells (id, segment, category, priority)
select s || ':' || c, s, c,
  case when s in ('saas','mobile_app','ai_tool','developer_tool','startup_founder') and c in ('listing_directory','review_platform','launch_showcase','backlink_resource','community','newsletter','podcast','award','contributed_article') then 1
       when c in ('listing_directory','backlink_resource','community','contributed_article','podcast') then 3 else 6 end
from unnest(array['saas','mobile_app','ai_tool','developer_tool','ecommerce_brand','local_service','agency_consultancy','startup_founder','nonprofit',
  'artist_visual','musician','author_writer','researcher_academic','creator','professional_expert','hardware_maker','game_studio','fintech','health_wellness','education',
  'mobility_transport','travel_hospitality','food_beverage','real_estate','climate_energy']) s,
unnest(array['listing_directory','review_platform','launch_showcase','award','press_outlet','podcast','speaking_event','contributed_article','community','newsletter',
  'marketplace','gallery_exhibition','grant_program','research_deposit','backlink_resource']) c
on conflict (id) do nothing;

-- Harvest tasks are not tied to a scan.
alter table public.agent_tasks alter column scan_id drop not null;
alter table public.agent_steps alter column scan_id drop not null;
alter table public.agent_messages alter column scan_id drop not null;
alter table public.agent_tasks add column if not exists cell_id text references public.harvest_cells(id) on delete set null;
insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
 ('place_harvester','Place Harvester','intelligence','matcher','firm',40,true,'Grows the shared Place Bank of sites that accept submissions')
on conflict (id) do nothing;
