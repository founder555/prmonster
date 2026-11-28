-- Submission Desk (2026-11-27, branch feat/submission-desk). Additive only; NOT applied to production.
-- The firm fills listing / directory / showcase forms for the customer. A plan is read first; nothing is pressed
-- without a mandate (list_submit) + the customer's approval of this exact submission (payload hash) + SUBMISSIONS_LIVE.

-- Mandate as specified in work/better-prbot/30-onboarding-plan.md. "if not exists" so the onboarding migration can own it.
create table if not exists public.mandates (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  scopes text[] not null default '{}',
  rule_version text,
  consent_id uuid references public.consent_records(id),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists mandates_subject_active_idx on public.mandates (subject_id) where revoked_at is null;
alter table public.mandates enable row level security;

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  destination_id uuid not null references public.destinations(id) on delete restrict,
  mode text not null default 'dry_run' check (mode in ('dry_run','live')),
  state text not null default 'planning' check (state in ('planning','needs_input','awaiting_approval','approved','stopped','dry_run_done','submitting','submitted','submitted_unconfirmed','failed','cancelled')),
  approved_fields jsonb not null default '{}'::jsonb,   -- approved values from the pitch desk / onboarding (key -> text)
  draft_ref text,                                        -- pitch desk draft id the approved texts came from
  plan jsonb,                                            -- SubmissionPlan (fields, stops, questions, signals)
  stops jsonb not null default '[]'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  stops_approved text[] not null default '{}',
  approved_payload_hash text,                            -- sha256 of approvalPayload(plan) at approval
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz,
  attempts int not null default 0,
  error text,
  created_by text,                                       -- 'ops' or the user id
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists submissions_scan_idx on public.submissions (scan_id, created_at desc);
create index if not exists submissions_dest_idx on public.submissions (destination_id);
create unique index if not exists submissions_one_open_live on public.submissions (scan_id, destination_id) where mode = 'live' and state not in ('failed','cancelled');
alter table public.submissions enable row level security;

-- Proof for Placement Proof: screenshots live in the private 'uploads' bucket (service key only).
create table if not exists public.submission_proofs (
  id bigserial primary key,
  submission_id uuid not null references public.submissions(id) on delete cascade,
  kind text not null check (kind in ('plan_screenshot','dry_run_filled','confirmation')),
  storage_path text,
  page_url text,
  http_status int,
  confirmation_text text,
  captured_at timestamptz not null default now()
);
create index if not exists submission_proofs_sub_idx on public.submission_proofs (submission_id, captured_at);
alter table public.submission_proofs enable row level security;

-- Owner read (same pattern as subscriptions): the customer who owns the scan sees its submissions and proofs.
grant select on public.submissions, public.submission_proofs, public.mandates to authenticated;
drop policy if exists submissions_owner_read on public.submissions;
create policy submissions_owner_read on public.submissions for select to authenticated
  using (exists (select 1 from public.scans s where s.id = scan_id and s.owner_user_id = (select auth.uid())));
drop policy if exists submission_proofs_owner_read on public.submission_proofs;
create policy submission_proofs_owner_read on public.submission_proofs for select to authenticated
  using (exists (select 1 from public.submissions x join public.scans s on s.id = x.scan_id where x.id = submission_id and s.owner_user_id = (select auth.uid())));
drop policy if exists mandates_owner_read on public.mandates;
create policy mandates_owner_read on public.mandates for select to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.submissions, public.submission_proofs, public.mandates to service_role;
grant usage, select on sequence public.submission_proofs_id_seq to service_role;
