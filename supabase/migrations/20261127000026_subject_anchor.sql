-- App foundation 1/4 (2026-11-27, branch feat/app-foundation; blueprint 33 §3.1). Additive only. NOT applied to production.
-- Everything the app shows hangs off a subject (who we represent), not a scan. A subject gets an active (paid) scan, a
-- retention level and a one-line; scan-keyed tables get subject_id (filled from the scan on insert, backfilled here);
-- owner read RLS goes through the subject: its verified owner (claim_scan, unchanged) or the owner of its active scan
-- (set only by anchor_subject, service role, when the scan's owner pays or onboards).

alter table public.subjects
  add column if not exists one_line text,
  add column if not exists active_scan_id uuid references public.scans(id) on delete set null,
  add column if not exists retention text not null default 'standard',
  add column if not exists retained_at timestamptz,
  add column if not exists event_seq int not null default 0,
  add column if not exists updated_at timestamptz not null default now();
alter table public.subjects drop constraint if exists subjects_retention_check;
alter table public.subjects add constraint subjects_retention_check check (retention in ('standard','claimed','customer'));
alter table public.subjects drop constraint if exists subjects_one_line_check;
alter table public.subjects add constraint subjects_one_line_check check (one_line is null or char_length(one_line) <= 300);
create index if not exists subjects_active_scan_idx on public.subjects (active_scan_id) where active_scan_id is not null;
create or replace trigger subjects_touch before update on public.subjects for each row execute function app.touch_updated_at();

-- subject_id on the scan-keyed tables the app reads per subject.
alter table public.briefs             add column if not exists subject_id uuid references public.subjects(id) on delete cascade;
alter table public.scores             add column if not exists subject_id uuid references public.subjects(id) on delete cascade;
alter table public.customer_questions add column if not exists subject_id uuid references public.subjects(id) on delete cascade;
alter table public.agent_tasks        add column if not exists subject_id uuid references public.subjects(id) on delete cascade;
alter table public.agent_messages     add column if not exists subject_id uuid references public.subjects(id) on delete cascade;
create index if not exists briefs_subject_idx             on public.briefs (subject_id, created_at desc);
create index if not exists scores_subject_idx             on public.scores (subject_id, created_at desc);
create index if not exists customer_questions_subject_idx on public.customer_questions (subject_id, state);
create index if not exists agent_tasks_subject_idx        on public.agent_tasks (subject_id, created_at desc);
create index if not exists agent_messages_subject_idx     on public.agent_messages (subject_id, id);

-- Fill subject_id from the scan when the writer did not set it (existing code keeps working unchanged).
create or replace function app.fill_subject_from_scan() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.subject_id is null and new.scan_id is not null then
    select s.subject_id into new.subject_id from scans s where s.id = new.scan_id;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['briefs','scores','customer_questions','agent_tasks','agent_messages'] loop
    execute format('create or replace trigger %I before insert on public.%I for each row execute function app.fill_subject_from_scan()', t || '_fill_subject', t);
  end loop;
end $$;

-- Backfill. briefs_guard re-checks cited evidence on any update; it is off for this one column backfill only.
alter table public.briefs disable trigger briefs_guard;
update public.briefs b set subject_id = s.subject_id from public.scans s where s.id = b.scan_id and b.subject_id is null and s.subject_id is not null;
alter table public.briefs enable trigger briefs_guard;
update public.scores x             set subject_id = s.subject_id from public.scans s where s.id = x.scan_id and x.subject_id is null and s.subject_id is not null;
update public.customer_questions x set subject_id = s.subject_id from public.scans s where s.id = x.scan_id and x.subject_id is null and s.subject_id is not null;
update public.agent_tasks x        set subject_id = s.subject_id from public.scans s where s.id = x.scan_id and x.subject_id is null and s.subject_id is not null;
update public.agent_messages x     set subject_id = s.subject_id from public.scans s where s.id = x.scan_id and x.subject_id is null and s.subject_id is not null;

-- Who may read a subject's rows: its verified owner, or the owner of its active (paid) scan.
create or replace function public.owns_subject(p_subject uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from subjects s left join scans a on a.id = s.active_scan_id
                  where s.id = p_subject and (select auth.uid()) is not null
                    and (s.owner_user_id = (select auth.uid()) or a.owner_user_id = (select auth.uid())));
$$;
revoke all on function public.owns_subject(uuid) from public, anon;
grant execute on function public.owns_subject(uuid) to authenticated, service_role;

-- Subject-owner read policies (permissive; they add to the scan-owner policies, never narrow them).
drop policy if exists subjects_active_scan_read on public.subjects;
create policy subjects_active_scan_read on public.subjects for select to authenticated using (public.owns_subject(id));
drop policy if exists briefs_subject_owner_read on public.briefs;
create policy briefs_subject_owner_read on public.briefs for select to authenticated using (public.owns_subject(subject_id));
grant select on public.scores, public.customer_questions to authenticated;
drop policy if exists scores_subject_owner_read on public.scores;
create policy scores_subject_owner_read on public.scores for select to authenticated using (public.owns_subject(subject_id));
drop policy if exists customer_questions_subject_owner_read on public.customer_questions;
create policy customer_questions_subject_owner_read on public.customer_questions for select to authenticated using (public.owns_subject(subject_id));

-- Anchor a subject on the paid scan. Service role only (the Worker calls it on payment / onboarding).
-- Refuses when the scan is not the user's, when another user owns the subject, or when another user holds a scan of it.
-- Never changes subjects.owner_user_id (that stays the verified-domain claim); access comes through active_scan_id.
create or replace function public.anchor_subject(p_scan uuid, p_user uuid)
returns table (subject_id uuid, active_scan_id uuid) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v scans%rowtype; v_sub subjects%rowtype;
begin
  select * into v from scans where id = p_scan for update;
  if not found then raise exception 'not_found' using errcode = 'PM404'; end if;
  if v.owner_user_id is distinct from p_user then raise exception 'scan not owned by user' using errcode = 'PM403'; end if;
  if v.subject_id is null then raise exception 'scan has no subject' using errcode = 'PM404'; end if;
  select * into v_sub from subjects where id = v.subject_id for update;
  if v_sub.owner_user_id is not null and v_sub.owner_user_id <> p_user then raise exception 'subject owned by another user' using errcode = 'PM409'; end if;
  if exists (select 1 from scans x where x.subject_id = v.subject_id and x.owner_user_id is not null and x.owner_user_id <> p_user) then
    raise exception 'another user holds a scan of this subject' using errcode = 'PM409';
  end if;
  update subjects set active_scan_id = p_scan where id = v.subject_id;
  insert into audit_log (actor, action, entity, entity_id, scan_id, detail)
  values ('user:' || p_user, 'subject.anchored', 'subject', v.subject_id::text, p_scan, jsonb_build_object('active_scan_id', p_scan));
  return query select v.subject_id, p_scan;
end $$;
revoke all on function public.anchor_subject(uuid, uuid) from public, anon, authenticated;
grant execute on function public.anchor_subject(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
