-- PREPARED, NOT APPLIED (2026-12-05). Needs Sam's yes before it runs on production.
-- Backup table for tools/place-scope/retag-scope.ts --apply: every destination whose geographies the retag changes keeps its
-- old value here first, so the retag can be undone row by row. Also moves the column default off {global}: a place inserted
-- without a scope is unknown (not global). Code already sets geographies on every insert path; this closes the default too.
begin;
create table if not exists public.destinations_scope_backup (
  destination_id uuid not null references public.destinations(id) on delete cascade,
  run_id text not null,
  old_geographies text[] not null,
  new_geographies text[] not null,
  scope text not null check (scope in ('global', 'regional', 'unknown')),
  evidence text,
  method text not null,
  created_at timestamptz not null default now(),
  primary key (destination_id, run_id)
);
alter table public.destinations_scope_backup enable row level security; -- service role only; no policies
alter table public.destinations alter column geographies set default '{unknown}'::text[];
commit;
-- Undo one run:
--   update public.destinations d set geographies = b.old_geographies from public.destinations_scope_backup b
--   where b.destination_id = d.id and b.run_id = '<run id>';
--   alter table public.destinations alter column geographies set default '{global}'::text[];
