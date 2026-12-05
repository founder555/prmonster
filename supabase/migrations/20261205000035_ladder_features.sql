-- Ladder features (2026-12-05, branch feat/ladder-features, docs/plans/37-ladder-features.md). Additive only.
-- APPLIED to production 2026-12-05 ~03:25 EET on Sam's yes (03:17), after a BEGIN/ROLLBACK dry run. service_role grant added before apply.
-- Placement Proof and Rapid Reaction need no new table (placements + subject_events refs; outreach + approvals). This file:
--   1. the Exa budget sub-pool the three features spend from (exa:ladder, under the shared exa cap; $25 proposed);
--   2. ai_citation_checks: one row per question x engine per weekly run, kept for the trend (AI-citation tracking, Pro).
-- Until this is applied every ladder Exa call is refused by reserve_budget (unknown_pool), so nothing is spent.

begin;

insert into public.budget_pools (id, provider, parent_id, cap_usd, description) values
  ('exa:ladder', 'exa', 'exa', 25.0000, 'Placement Proof, Rapid Reaction and AI-citation checks (feat/ladder-features); bounded by the shared exa cap')
on conflict do nothing;

create table if not exists public.ai_citation_checks (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  run_id uuid not null,                                   -- one weekly run of one subject
  run_at timestamptz not null default now(),
  query text not null check (length(query) between 3 and 300),
  query_kind text not null default 'category' check (query_kind in ('brand','category')),
  engine text not null check (engine ~ '^(exa_answer|model:[a-z_]+|page:[A-Za-z0-9 _.-]+)$'),
  model text,                                             -- the model that answered (StaRouter x-starouter-model), when known
  mentioned boolean not null default false,               -- the answer names the customer
  cited boolean not null default false,                   -- the answer cites the customer's own site
  misread boolean not null default false,                 -- a brand answer used the customer's name for someone else (a wrong answer to correct)
  third_party_mentions int not null default 0 check (third_party_mentions >= 0), -- cited pages (read live) that name the customer
  cited_urls jsonb not null default '[]'::jsonb,          -- the customer's own pages cited
  other_hosts jsonb not null default '[]'::jsonb,         -- other sites cited (what to fix: places to get listed)
  answer_excerpt text,                                    -- first 600 characters of the answer, for the customer's own review
  error text,
  created_at timestamptz not null default now()
);
create index if not exists ai_citation_checks_subject_idx on public.ai_citation_checks (subject_id, run_at desc);
create index if not exists ai_citation_checks_run_idx on public.ai_citation_checks (run_id);
alter table public.ai_citation_checks enable row level security;
alter table public.ai_citation_checks force row level security;
grant select on public.ai_citation_checks to authenticated;
grant all on public.ai_citation_checks to service_role;   -- the Worker writes through PostgREST as service_role; public's default ACL (owner postgres) gives it no INSERT/SELECT
drop policy if exists ai_citation_checks_owner_read on public.ai_citation_checks;
create policy ai_citation_checks_owner_read on public.ai_citation_checks for select to authenticated using (public.owns_subject(subject_id));

commit;

-- Rollback (not run):
-- begin; drop table if exists public.ai_citation_checks; delete from public.budget_pools where id = 'exa:ladder'
--   and not exists (select 1 from public.budget_reservations where pool_id = 'exa:ladder'); commit;
