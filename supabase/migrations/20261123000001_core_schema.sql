-- PRmonster S1 foundation: core records. Private research purges after 30 days.
create schema if not exists app;

create type app.scan_state as enum ('accepted','reserved','queued','running','awaiting_information','awaiting_approval','paused','succeeded','partial','failed','cancelled','expired');
create type app.job_state as enum ('queued','running','succeeded','partial','failed','skipped','cancelled');
create type app.verification as enum ('unverified','supported','contradicted','unknown');
create type app.placement_label as enum ('earned','paid','owned','syndicated');
create type app.outreach_state as enum ('draft','awaiting_approval','approved','queued','sent','uncertain','failed','cancelled','suppressed');

-- Kill switches: global / provider / tenant / channel / job. Checked before every side effect.
create table public.kill_switches (
  scope text not null check (scope in ('global','provider','tenant','channel','job')),
  key text not null default '*',
  active boolean not null default false,
  reason text,
  updated_at timestamptz not null default now(),
  primary key (scope, key)
);

-- Per-country rules engine (launch is global; '*' is the default row).
create table public.country_rules (
  country text primary key,               -- ISO 3166-1 alpha-2 or '*'
  outreach_allowed boolean not null default true,
  consent_basis text not null default 'explicit_opt_in' check (consent_basis in ('explicit_opt_in','legitimate_interest','prohibited')),
  research_retention_days int not null default 30 check (research_retention_days between 1 and 30),
  notes text,
  policy_version text not null default 'v1',
  updated_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'unknown' check (kind in ('person','company','project','work','unknown')),
  display_name text,
  primary_url text,
  aliases text[] not null default '{}',
  country text,
  created_at timestamptz not null default now(),
  purge_after timestamptz not null default now() + interval '30 days'
);

create table public.identities (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  kind text not null check (kind in ('domain','profile','work','alias')),
  url text,
  value text,
  match_basis text not null,
  confidence numeric(4,3) not null check (confidence between 0 and 1),
  state text not null default 'candidate' check (state in ('candidate','confirmed','rejected','namesake')),
  created_at timestamptz not null default now(),
  unique (subject_id, kind, url)
);

create table public.scans (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references public.subjects(id) on delete set null,
  owner_user_id uuid references auth.users(id) on delete set null,
  idempotency_key text not null unique,
  input_raw text not null check (char_length(input_raw) <= 500),
  input_kind text not null check (input_kind in ('url','name','work')),
  input_normalized text not null,
  input_hash text not null,
  country text,
  state app.scan_state not null default 'accepted',
  state_reason text,
  workflow_version text not null default 'free-scan/1',
  source_policy text not null default 'public-only/1',
  access_token_hash text not null,          -- sha256 of capability token; token never stored
  access_expires_at timestamptz not null default now() + interval '30 days',
  event_seq int not null default 0,
  lease_owner text,
  lease_until timestamptz,
  pause_reason text,
  deadline_at timestamptz not null default now() + interval '15 minutes',
  trace_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  claimed_at timestamptz,
  purge_after timestamptz not null default now() + interval '30 days'
);
create index scans_input_hash_idx on public.scans (input_hash, created_at desc);
create index scans_purge_idx on public.scans (purge_after);
create index scans_owner_idx on public.scans (owner_user_id);

create table public.scan_events (
  id bigint generated always as identity primary key,
  scan_id uuid not null references public.scans(id) on delete cascade,
  seq int not null,
  kind text not null check (kind in ('state','progress','finding','warning','error','result')),
  stage text,
  message text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (scan_id, seq)
);

-- Desks = specialist research/work units with an owning role (blueprint §3/§5).
create table public.desks (
  id text primary key,
  name text not null,
  department text not null check (department in ('management','intelligence','evidence','editorial','distribution','trust','outcomes','finance')),
  owner_role text not null,
  phase text not null check (phase in ('free_scan','firm')),
  build_order int,
  enabled boolean not null default false,
  description text
);

create table public.desk_jobs (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid references public.scans(id) on delete cascade,
  desk_id text not null references public.desks(id),
  operation_key text not null unique,
  state app.job_state not null default 'queued',
  attempts int not null default 0,
  max_iterations int not null default 6,
  max_sources int not null default 20,
  output jsonb,
  error text,
  trace_id text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index desk_jobs_scan_idx on public.desk_jobs (scan_id);

-- Public sources (shared, no private content). Canonical family groups syndicated copies.
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  canonical_url text not null,
  family_key text not null,
  domain text not null,
  title text,
  published_at timestamptz,
  first_observed_at timestamptz not null default now(),
  origin_class text not null default 'unknown' check (origin_class in ('owned','earned_reported','earned_contributed','paid','syndicated','partner','profile','directory','unknown'))
);
create index sources_family_idx on public.sources (family_key);

create table public.evidence_items (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid references public.scans(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,
  desk_job_id uuid references public.desk_jobs(id) on delete set null,
  source_id uuid references public.sources(id) on delete set null,
  kind text not null check (kind in ('fact','inference','gap','opportunity','quote')),
  origin text not null default 'source' check (origin in ('source','customer_verbatim','system')),
  claim text not null,
  supporting_passage text,                  -- exact span from the source; required for facts/quotes
  entity_match text not null default 'unknown' check (entity_match in ('matched','namesake','ambiguous','unknown')),
  verification app.verification not null default 'unverified',
  rights_basis text,
  contradictions jsonb not null default '[]',
  observed_at timestamptz not null default now(),
  published_at timestamptz,
  retrieved_via text,                       -- 'exa.search' | 'exa.contents' | 'browser' | 'upload'
  provider_request_id text,
  created_at timestamptz not null default now(),
  purge_after timestamptz not null default now() + interval '30 days',
  check (kind not in ('fact','quote') or (supporting_passage is not null and source_id is not null))
);
create index evidence_scan_idx on public.evidence_items (scan_id);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid references public.scans(id) on delete cascade,
  kind text not null,
  name text not null,
  url text,
  readiness text not null default 'research_candidate' check (readiness in ('research_candidate','actionable','expired','ineligible')),
  eligibility text, fees text, deadline_at timestamptz, deadline_tz text, contact_route text,
  automation_status text not null default 'unknown' check (automation_status in ('allowed','manual_only','ai_banned','unknown')),
  evidence_ids uuid[] not null default '{}',
  checked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.briefs (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  version int not null default 1,
  state text not null check (state in ('complete','partial','ambiguous','sparse','failed')),
  content jsonb not null,
  evidence_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (scan_id, version)
);

-- Consent is an append-only event log. Silence is never consent: only an explicit 'granted' row counts.
create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references public.subjects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  contact_hash text not null,                -- sha256 of normalized email/handle
  purpose text not null check (purpose in ('service_request','report_delivery','alerts','marketing','outreach_on_behalf','publication')),
  channel text not null check (channel in ('email','telegram','whatsapp','web','other')),
  action text not null check (action in ('granted','revoked')),
  source text not null,                      -- e.g. 'signup_checkbox', 'signed_link', 'unsubscribe'
  policy_version text not null,
  country text,
  evidence jsonb not null default '{}',      -- request id, ip hash, wording shown
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index consent_lookup_idx on public.consent_records (contact_hash, purpose, channel, created_at desc);

create table public.suppressions (
  contact_hash text not null,
  channel text not null,
  reason text not null check (reason in ('unsubscribe','bounce','complaint','manual','deletion')),
  created_at timestamptz not null default now(),
  primary key (contact_hash, channel)
);

-- Outreach: consent-first, exact-version approval, committed outbox with operation key.
create table public.outreach (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  consent_id uuid references public.consent_records(id),
  channel text not null,
  destination text not null,
  recipient_hash text not null,
  subject_line text,
  body text not null,
  body_hash text not null default '',       -- set by trigger: sha256(subject, body, destination, recipient)
  approved_hash text,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  approval_expires_at timestamptz,
  state app.outreach_state not null default 'draft',
  operation_key text not null unique,
  provider_receipt jsonb,
  country text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.placements (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  outreach_id uuid references public.outreach(id) on delete set null,
  source_id uuid references public.sources(id) on delete set null,
  url text not null,
  outlet text,
  label app.placement_label not null,
  earned_kind text check (earned_kind in ('reported','contributed')),
  link_rel text not null default '',
  verification app.verification not null default 'unverified',
  family_key text,
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (label not in ('paid','syndicated') or link_rel ~ '\mnofollow\M' or link_rel ~ '\msponsored\M'),
  check (label = 'earned' or earned_kind is null)
);

-- Budget: pools with hard caps, reserve-then-settle. Unknown liability keeps its reservation.
create table public.budget_pools (
  id text primary key,
  provider text not null,
  parent_id text references public.budget_pools(id),
  cap_usd numeric(12,4) not null check (cap_usd >= 0),
  description text
);

create table public.budget_reservations (
  id uuid primary key default gen_random_uuid(),
  pool_id text not null references public.budget_pools(id),
  scan_id uuid references public.scans(id) on delete set null,
  operation_key text not null unique,
  operation text not null,                   -- 'search.auto', 'contents.text', ...
  pricing_version text not null,
  estimated_usd numeric(12,4) not null check (estimated_usd > 0),
  actual_usd numeric(12,4) check (actual_usd >= 0),
  state text not null default 'reserved' check (state in ('reserved','settled','released','uncertain')),
  provider_request_id text,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index budget_res_pool_idx on public.budget_reservations (pool_id, state);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,                       -- 'system:worker', 'role:chief_of_staff', 'user:<uuid>'
  action text not null,
  entity text not null,
  entity_id text,
  scan_id uuid,
  trace_id text,
  detail jsonb not null default '{}'
);
create index audit_scan_idx on public.audit_log (scan_id);

create table public.purge_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  counts jsonb not null
);
