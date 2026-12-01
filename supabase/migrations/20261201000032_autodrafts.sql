-- Phase 2: drafts reach Review on their own (docs/plans/34-phase2-plan.md, Sam approved S1-S9 defaults 2026-12-01 14:30).
-- Additive only. NOT applied to production. Check in BEGIN/ROLLBACK first, apply on Sam's yes.
--   1. outreach.match_id, submissions.match_id (+ indexes; one live autodraft per match; one match per subject x opportunity)
--   2. approval_prefs (digest cadence per subject) and approval_digests (one digest per subject per local day)
--   3. plan_limits caps: drafts_per_day (starter 3, pro 5), drafts_per_month (30, 80), brief_rewrites_per_day (3, 3)
--   4. [S5] backfill subjects.active_scan_id from claimed scans, with the same rules as anchor_subject (one owner only).
--      subjects.owner_user_id is NOT written: it stays the verified-domain claim (anchor_subject never sets it either);
--      subject_plan() and owns_subject() already read the active scan's owner, so the plan and ownership resolve the same.

-- 1. match ids on the items a match produced -------------------------------------------------------------------------
alter table public.outreach    add column if not exists match_id uuid references public.matches(id) on delete set null;
alter table public.submissions add column if not exists match_id uuid references public.matches(id) on delete set null;
create unique index if not exists outreach_match_live_uq on public.outreach (match_id)
  where match_id is not null and state not in ('failed','cancelled');
create unique index if not exists submissions_match_live_uq on public.submissions (match_id)
  where match_id is not null and state not in ('failed','cancelled');
-- One match per (subject, opportunity), like matches_subject_destination_uq for Place Bank rows.
create unique index if not exists matches_subject_opportunity_uq on public.matches (subject_id, opportunity_id) where opportunity_id is not null;
create index if not exists outreach_subject_origin_idx on public.outreach (subject_id, origin, created_at desc);

-- 2. approval email preferences + digest ledger ----------------------------------------------------------------------
create table if not exists public.approval_prefs (
  subject_id uuid primary key references public.subjects(id) on delete cascade,
  cadence text not null default 'daily_digest' check (cadence in ('daily_digest','off')),
  digest_hour int not null default 9 check (digest_hour between 0 and 23),
  tz text,                                   -- IANA zone; null = the owner's scan timezone, else Europe/Nicosia
  updated_at timestamptz not null default now()
);
create or replace trigger approval_prefs_touch before update on public.approval_prefs for each row execute function app.touch_updated_at();
alter table public.approval_prefs enable row level security;
drop policy if exists approval_prefs_owner_read on public.approval_prefs;
create policy approval_prefs_owner_read on public.approval_prefs for select to authenticated using (public.owns_subject(subject_id));
grant select on public.approval_prefs to authenticated;
grant all on public.approval_prefs to service_role;

create table if not exists public.approval_digests (
  subject_id uuid not null references public.subjects(id) on delete cascade,
  local_day date not null,
  pending int not null,
  provider_id text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (subject_id, local_day)
);
alter table public.approval_digests enable row level security;   -- service role only
grant all on public.approval_digests to service_role;

-- 3. caps (S1, S7) ---------------------------------------------------------------------------------------------------
insert into public.plan_limits (plan, key, value, note) values
  ('starter','drafts_per_day','3','Sam 2026-12-01 S1'), ('pro','drafts_per_day','5','Sam 2026-12-01 S1'),
  ('starter','drafts_per_month','30','Sam 2026-12-01 S1'), ('pro','drafts_per_month','80','Sam 2026-12-01 S1'),
  ('starter','brief_rewrites_per_day','3','Sam 2026-12-01 S7'), ('pro','brief_rewrites_per_day','3','Sam 2026-12-01 S7')
on conflict (plan, key) do nothing;

-- 4. [S5] backfill the subject anchor --------------------------------------------------------------------------------
-- For each subject without an active scan: exactly one user owns scans of it, the subject is not claimed by someone else,
-- and that user's newest scan with a brief becomes the active scan. Subjects with two owners are left alone.
with owners as (
  select x.subject_id, min(x.owner_user_id::text)::uuid as owner_user_id
    from public.scans x where x.subject_id is not null and x.owner_user_id is not null
   group by x.subject_id having count(distinct x.owner_user_id) = 1
), pick as (
  select distinct on (o.subject_id) o.subject_id, x.id as scan_id, o.owner_user_id
    from owners o join public.scans x on x.subject_id = o.subject_id and x.owner_user_id = o.owner_user_id
   where exists (select 1 from public.briefs b where b.scan_id = x.id)
   order by o.subject_id, x.created_at desc
), done as (
  update public.subjects s set active_scan_id = p.scan_id
    from pick p
   where s.id = p.subject_id and s.active_scan_id is null
     and (s.owner_user_id is null or s.owner_user_id = p.owner_user_id)
  returning s.id, p.scan_id, p.owner_user_id
)
insert into public.audit_log (actor, action, entity, entity_id, scan_id, detail)
select 'system:migration_32', 'subject.anchored', 'subject', d.id::text, d.scan_id, jsonb_build_object('active_scan_id', d.scan_id, 'backfill', true)
  from done d;

select app.refresh_outbound_items();
notify pgrst, 'reload schema';
