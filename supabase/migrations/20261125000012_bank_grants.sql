-- Fix: the Worker (service_role) could only SELECT destinations, so every Place Bank write (Websets harvest,
-- add_to_bank, propose_place registry) failed with 42501. Grant writes and track each cell's webset so a
-- finished webset is ingested even if the run that started it died.
grant insert, update on public.destinations to service_role;
alter table public.harvest_cells add column if not exists webset_id text;
alter table public.harvest_cells add column if not exists ingested_at timestamptz;
alter table public.harvest_cells add column if not exists cost_usd numeric(10,4);
update public.harvest_cells set webset_id = substring(notes from 'webset (webset_[a-z0-9]+)')
  where webset_id is null and notes ~ 'webset webset_';
drop index if exists public.destinations_domain_category_uniq;
create unique index if not exists destinations_domain_category_key on public.destinations (domain, category); -- nulls stay distinct
notify pgrst, 'reload schema';
