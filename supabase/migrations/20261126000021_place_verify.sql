-- Place Bank at scale (items 5 + 6, Sam 2026-11-26): every place is checked by the Place Verifier and the bank grows from
-- open lists (GitHub), Exa search missions and Websets. Additive only: new columns, tables, indexes and rows. Nothing
-- existing is dropped or rewritten. Behaviour stays off until PLACE_VERIFY_ENABLED / HARVEST_MIX_ENABLED are set.

-- What the verifier recorded on each place (latest verdict; the history is in place_verifications).
alter table public.destinations add column if not exists place_key text;            -- normalized host + path (placekey.ts)
alter table public.destinations add column if not exists place_type text;           -- finer kind: playlist, radio, cfp, accelerator, subreddit, awesome_list...
alter table public.destinations add column if not exists submit_url text;
alter table public.destinations add column if not exists verify_status text
  check (verify_status is null or verify_status in ('verified','needs_review','dead','parked','spam','no_route','closed','pay_to_play'));
alter table public.destinations add column if not exists verify_http_status int;
alter table public.destinations add column if not exists verify_final_url text;
alter table public.destinations add column if not exists takes_submissions boolean;
alter table public.destinations add column if not exists category_match boolean;
alter table public.destinations add column if not exists audience_match boolean;
alter table public.destinations add column if not exists suggested_category text;
alter table public.destinations add column if not exists open_state text check (open_state is null or open_state in ('open','closed','rolling','unknown'));
alter table public.destinations add column if not exists deadline_at timestamptz;
alter table public.destinations add column if not exists cost_kind text check (cost_kind is null or cost_kind in ('free','freemium','paid','unknown'));
alter table public.destinations add column if not exists fee_text text;
alter table public.destinations add column if not exists pay_to_play boolean;
alter table public.destinations add column if not exists red_flags text[] not null default '{}';
alter table public.destinations add column if not exists verify_evidence_url text;
alter table public.destinations add column if not exists verify_quote text;
alter table public.destinations add column if not exists verify_notes text;
alter table public.destinations add column if not exists verify_method text;       -- fetch | exa | browser (+ how the text was read)
alter table public.destinations add column if not exists next_verify_at timestamptz;
alter table public.destinations add column if not exists verify_runs int not null default 0;
alter table public.destinations add column if not exists source_lists text[] not null default '{}'; -- where a seeded place came from
alter table public.destinations add column if not exists counted boolean not null default true;  -- harvested places count once verified

-- One row per place key. Existing (domain, category) uniqueness stays; places on shared platforms (reddit.com/r/x,
-- github.com/owner/list) carry domain null so they never collide on it, and dedupe on place_key instead.
-- Not partial, so PostgREST upserts can name it (on_conflict=place_key); nulls stay distinct.
create unique index if not exists destinations_place_key_key on public.destinations (place_key);
create index if not exists destinations_verify_due_idx on public.destinations (next_verify_at nulls first) where do_not_misroute = false;
create index if not exists destinations_verify_status_idx on public.destinations (verify_status);
create index if not exists destinations_category_idx on public.destinations (category);

-- Backfill keys for existing rows (lowercased host without www + path without trailing slash; query and fragment dropped).
with k as (
  select id, key, row_number() over (partition by key order by created_at, id) rn from (
    select id, created_at, lower(regexp_replace(regexp_replace(regexp_replace(official_url, '^https?://(www\.)?', ''), '[?#].*$', ''), '/+$', '')) as key
    from public.destinations where place_key is null and official_url ~ '^https?://') s)
update public.destinations d set place_key = k.key from k
  where d.id = k.id and k.rn = 1 and not exists (select 1 from public.destinations x where x.place_key = k.key);

-- History of every verification (evidence trail, precision audits).
create table if not exists public.place_verifications (
  id bigserial primary key,
  destination_id uuid references public.destinations(id) on delete cascade,
  place_key text,
  status text not null,
  result jsonb not null,
  method text,
  llm_calls numeric(6,3),
  exa_usd numeric(10,4),
  created_at timestamptz not null default now()
);
create index if not exists place_verifications_dest_idx on public.place_verifications (destination_id, created_at desc);
alter table public.place_verifications enable row level security;
grant select, insert on public.place_verifications to service_role;
grant usage, select on sequence public.place_verifications_id_seq to service_role;

-- Daily meter for the verifier and missions (StaRouter calls, Exa dollars, browser milliseconds), so the work spreads
-- across days and never eats the scans' share of the 3,000-call daily ceiling.
create table if not exists public.place_work_days (
  day date primary key,
  verify_llm_calls int not null default 0,
  verify_places int not null default 0,
  harvest_exa_usd numeric(10,4) not null default 0,
  browser_ms int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.place_work_days enable row level security;
grant select, insert, update on public.place_work_days to service_role;
insert into public.llm_caps (key, value) values ('place_verify_daily', 900), ('place_verify_scan_reserve', 1500), ('place_browser_ms_daily', 300000),
  ('place_harvest_cents_daily', 100), ('place_seed_batch', 500)
  on conflict (key) do nothing;

-- Harvest missions (item 6): entity-type x category quotas, Exa search discovery with per-region query variants.
create table if not exists public.harvest_missions (
  id text primary key,                        -- category:place_type
  category text not null,
  place_type text,
  for_entities text[] not null default '{}',
  quota int not null default 300,
  found int not null default 0,
  verified int not null default 0,
  cursor jsonb not null default '{}'::jsonb,  -- next query variant / region index
  runs int not null default 0,
  last_run_at timestamptz,
  next_run_at timestamptz not null default now(),
  cost_usd numeric(10,4) not null default 0,
  notes text
);
alter table public.harvest_missions enable row level security;
grant select, insert, update on public.harvest_missions to service_role;

-- The Place Verifier desk (AgentKit) for places the batch pipeline could not settle.
insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
 ('place_verifier','Place Verifier','intelligence','matcher','firm',41,true,'Checks each Place Bank entry: live, takes submissions, fit, deadline, cost, red flags')
on conflict (id) do nothing;
notify pgrst, 'reload schema';
