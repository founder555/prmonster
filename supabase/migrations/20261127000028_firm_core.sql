-- App foundation 3/4: firm_core (2026-11-27, branch feat/app-foundation; blueprint 33 §3.3 items 1, 2, 5). NOT applied.
-- The ONE place mandates and voice_lines are created. Columns are exactly those of 30-onboarding-plan.md, which
-- feat/submission-desk (migration 30, mandates) and feat/pitch-desk (migration 25, voice_lines) also used, so this file
-- runs safely before or after either branch migration ("if not exists" + "add column if not exists" + named policies).
-- Branches: drop your create-table blocks for these two tables (see docs/33-foundation-phase1.md, "Branch reconciliation").
--
-- Consent purpose fix (finding 2): the mandate's consent row uses purpose 'outreach_on_behalf', which the existing
-- consent_records check already allows (30-onboarding-plan wrote 'act_on_behalf', which the check refuses). The check is
-- NOT widened. A trigger refuses an active mandate whose consent row is missing, not 'granted', not 'outreach_on_behalf',
-- or for another subject, so a wrong purpose fails loudly at write time instead of silently blocking every send later.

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
alter table public.mandates add column if not exists revoked_reason text;
create index if not exists mandates_subject_active_idx on public.mandates (subject_id) where revoked_at is null;
create unique index if not exists mandates_one_active_per_subject on public.mandates (subject_id) where revoked_at is null;
alter table public.mandates drop constraint if exists mandates_scopes_check;
alter table public.mandates add constraint mandates_scopes_check
  check (scopes <@ array['list_submit','apply_programs','draft_pitches','send_pitches']::text[]);

create table if not exists public.voice_lines (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  text text not null check (length(text) between 3 and 600),
  source_url text,
  evidence_id uuid references public.evidence_items(id) on delete set null,
  origin text not null default 'scan' check (origin in ('scan','customer_edit')),
  original_text text,
  approved_at timestamptz,
  retired_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists voice_lines_subject_idx on public.voice_lines (subject_id) where approved_at is not null and retired_at is null;

create or replace function app.guard_mandate() returns trigger language plpgsql security definer set search_path = public as $$
declare c consent_records%rowtype;
begin
  if new.revoked_at is not null then return new; end if;
  if cardinality(new.scopes) = 0 then raise exception 'mandate needs at least one scope' using errcode = 'PM010'; end if;
  if new.consent_id is null then raise exception 'mandate needs a consent record' using errcode = 'PM004'; end if;
  select * into c from consent_records where id = new.consent_id;
  if not found or c.action <> 'granted' or c.purpose <> 'outreach_on_behalf'
     or (c.subject_id is not null and c.subject_id <> new.subject_id)
     or (c.expires_at is not null and c.expires_at <= now()) then
    raise exception 'mandate consent must be a granted outreach_on_behalf record for this subject' using errcode = 'PM004';
  end if;
  return new;
end $$;
create or replace trigger mandates_guard before insert or update on public.mandates for each row execute function app.guard_mandate();

alter table public.mandates enable row level security;
alter table public.mandates force row level security;
alter table public.voice_lines enable row level security;
alter table public.voice_lines force row level security;
revoke all on public.mandates, public.voice_lines from anon, authenticated;
grant select on public.mandates, public.voice_lines to authenticated;
grant select, insert, update, delete on public.mandates, public.voice_lines to service_role;
drop policy if exists mandates_subject_owner_read on public.mandates;
create policy mandates_subject_owner_read on public.mandates for select to authenticated using (public.owns_subject(subject_id));
drop policy if exists voice_lines_subject_owner_read on public.voice_lines;
create policy voice_lines_subject_owner_read on public.voice_lines for select to authenticated using (public.owns_subject(subject_id));

notify pgrst, 'reload schema';
