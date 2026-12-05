-- "Needs you" asks (Sam, 2026-12-05 02:12). APPLIED to production 2026-12-05 ~03:25 EET on Sam's yes (03:17).
-- One typed row per thing only the customer can give: a question, a proof or document, a manual step on a platform,
-- a deadline about to pass, a reply that needs them. Read by src/lib/needs-you.ts; until this table exists the code
-- answers "migration_pending" and nothing else changes. Additive only; nothing existing is altered.
-- The send desk needs NO migration (status in outreach.provider_receipt, public.suppressions, autonomy in audit_log).
begin;

create table if not exists public.asks (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  kind text not null check (kind in ('question','proof','manual_step','deadline','reply')),
  title text not null check (length(title) between 1 and 200),
  why text,
  answer_type text not null default 'text' check (answer_type in ('text','file','done','yes_no')),
  urgent boolean not null default false,
  due_at timestamptz,
  ref jsonb not null default '{}',          -- {outreach_id | approval_id | submission_id | match_id | url}
  action_url text,                          -- where the step happens (a platform's sign-in page, /app/review)
  dedupe_key text not null,                 -- one open ask per (subject, key)
  state text not null default 'open' check (state in ('open','answered','done','expired','cancelled')),
  answer text,
  answer_file jsonb,                        -- {path, name, mime, size, sha256} in the private uploads bucket; never shared
  answered_at timestamptz,
  answered_by uuid references auth.users(id) on delete set null,
  notified_at timestamptz,                  -- when the "needs you" email that carried it went out
  notice_id text,                           -- that email's idempotency key (bundles asks; counts notices a day)
  notice_urgent boolean,
  created_by text not null default 'agent',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists asks_open_dedupe_uq on public.asks (subject_id, dedupe_key) where state = 'open';
create index if not exists asks_subject_state_idx on public.asks (subject_id, state, created_at);
create index if not exists asks_unnotified_idx on public.asks (subject_id) where state = 'open' and notified_at is null;
create or replace trigger asks_touch before update on public.asks for each row execute function app.touch_updated_at();

alter table public.asks enable row level security;
drop policy if exists asks_owner_read on public.asks;
create policy asks_owner_read on public.asks for select to authenticated using (public.owns_subject(subject_id));
grant select on public.asks to authenticated;
grant all on public.asks to service_role;

-- A stopped subject's open asks are cancelled with everything else (stop_subject is unchanged; the Worker cancels them
-- in the stop handler too). Purge follows the subject (on delete cascade).

commit;

-- Rollback (not run):
--   begin; drop table if exists public.asks; commit;
