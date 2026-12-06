-- 37. Impact on Today (lab concept 2026-12-06, lab/today-impact/README.md). PREPARED, NOT APPLIED. Move to supabase/migrations
-- and apply only on Sam's explicit yes: BEGIN/ROLLBACK dry run first, then its own transaction (HANDOFF "Run, test, deploy").
-- Additive only: three new tables, nothing existing changes.
--   web_mentions      pages outside the customer's own site that name or link to them, each read live before it counts
--   domain_authority  public authority readings per domain (Open PageRank, Common Crawl ranks) and the CrUX popularity bucket
--   impact_snapshots  the customer's metrics at plan start (baseline) and weekly, each value with its source, for Today's trends

begin;

create table if not exists public.web_mentions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  url text not null check (url ~ '^https?://'),
  host text not null,
  title text,
  found_via text not null check (found_via in ('scan','proof','exa','gdelt','hn','alerts_rss','bing_wmt','customer')),
  match text not null check (match in ('link','name')),          -- lib/proof.ts findMention
  link_rel text not null default '',                              -- lib/proof.ts relOf: '' passes authority; nofollow, ugc, sponsored do not
  snippet text,                                                   -- the passage that names the customer (dashes stripped)
  placement_id uuid references public.placements(id) on delete set null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  live boolean not null default true,                             -- false once a re-read no longer finds the customer
  unique (subject_id, url)
);
create index if not exists web_mentions_subject_idx on public.web_mentions (subject_id, first_seen_at desc);

create table if not exists public.domain_authority (
  domain text not null,
  source text not null check (source in ('openpagerank','commoncrawl')),
  score numeric(4,2) check (score between 0 and 10),              -- Open PageRank 0 to 10; Common Crawl rows keep rank only
  rank bigint,
  referring_domains bigint,
  crux_bucket int check (crux_bucket in (1000,5000,10000,50000,100000,500000,1000000)),
  history jsonb not null default '[]'::jsonb,                     -- [{date, open_page_rank, estimated}] as the API returns it
  as_of date not null,                                            -- the data release the reading belongs to
  fetched_at timestamptz not null default now(),
  primary key (domain, source)
);

create table if not exists public.impact_snapshots (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  kind text not null check (kind in ('baseline','weekly')),
  taken_on date not null,
  metrics jsonb not null,                                         -- {places_live:{value,source,as_of}, links:{value,follow,nofollow,...}, ...}
  created_at timestamptz not null default now(),
  unique (subject_id, kind, taken_on)
);

alter table public.web_mentions enable row level security;
alter table public.web_mentions force row level security;
alter table public.impact_snapshots enable row level security;
alter table public.impact_snapshots force row level security;
alter table public.domain_authority enable row level security;
alter table public.domain_authority force row level security;
grant select on public.web_mentions, public.impact_snapshots, public.domain_authority to authenticated;
grant all on public.web_mentions, public.impact_snapshots, public.domain_authority to service_role;
drop policy if exists web_mentions_owner_read on public.web_mentions;
create policy web_mentions_owner_read on public.web_mentions for select to authenticated using (public.owns_subject(subject_id));
drop policy if exists impact_snapshots_owner_read on public.impact_snapshots;
create policy impact_snapshots_owner_read on public.impact_snapshots for select to authenticated using (public.owns_subject(subject_id));
drop policy if exists domain_authority_read on public.domain_authority;
create policy domain_authority_read on public.domain_authority for select to authenticated using (true);  -- public data about public sites

commit;

-- Rollback (not run):
-- begin; drop table if exists public.impact_snapshots; drop table if exists public.web_mentions; drop table if exists public.domain_authority; commit;
