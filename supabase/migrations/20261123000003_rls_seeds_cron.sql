-- RLS on every table. Anonymous: nothing (scan results go through the Worker with a capability token).
-- Authenticated: read-only access to rows they own. All writes go through the Worker (service_role).
do $$
declare t text;
begin
  foreach t in array array['kill_switches','country_rules','subjects','identities','scans','scan_events','desks','desk_jobs','sources',
    'evidence_items','opportunities','briefs','consent_records','suppressions','outreach','placements','budget_pools',
    'budget_reservations','audit_log','purge_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

grant select on public.subjects, public.identities, public.scans, public.scan_events, public.evidence_items,
  public.opportunities, public.briefs, public.placements, public.consent_records, public.desks to authenticated;

create policy subjects_owner_read on public.subjects for select to authenticated using (owner_user_id = (select auth.uid()));
create policy identities_owner_read on public.identities for select to authenticated
  using (exists (select 1 from public.subjects s where s.id = subject_id and s.owner_user_id = (select auth.uid())));
create policy scans_owner_read on public.scans for select to authenticated using (owner_user_id = (select auth.uid()));
create policy scan_events_owner_read on public.scan_events for select to authenticated
  using (exists (select 1 from public.scans s where s.id = scan_id and s.owner_user_id = (select auth.uid())));
create policy evidence_owner_read on public.evidence_items for select to authenticated
  using (exists (select 1 from public.scans s where s.id = scan_id and s.owner_user_id = (select auth.uid())));
create policy opportunities_owner_read on public.opportunities for select to authenticated
  using (exists (select 1 from public.scans s where s.id = scan_id and s.owner_user_id = (select auth.uid())));
create policy briefs_owner_read on public.briefs for select to authenticated
  using (exists (select 1 from public.scans s where s.id = scan_id and s.owner_user_id = (select auth.uid())));
create policy placements_owner_read on public.placements for select to authenticated
  using (exists (select 1 from public.subjects s where s.id = subject_id and s.owner_user_id = (select auth.uid())));
create policy consent_self_read on public.consent_records for select to authenticated using (user_id = (select auth.uid()));
create policy desks_read on public.desks for select to authenticated using (true);
-- service_role bypasses RLS; FORCE RLS applies to table owner only. Explicit service policies are unnecessary.

-- Hide token hash column from authenticated readers.
revoke select (access_token_hash) on public.scans from authenticated;

-- Seeds -----------------------------------------------------------------------
insert into public.country_rules (country, outreach_allowed, consent_basis, research_retention_days, notes) values
  ('*', true, 'explicit_opt_in', 30, 'Global default: explicit opt-in for any message on a customer''s behalf; 30-day private research retention.')
on conflict do nothing;

insert into public.kill_switches (scope, key, active, reason) values
  ('global','*',false,null),
  ('provider','free_scan',false,null),
  ('provider','exa',false,null),
  ('channel','email',true,'Outreach channel off until S4 gate passes')
on conflict do nothing;

insert into public.budget_pools (id, provider, parent_id, cap_usd, description) values
  ('exa', 'exa', null, 250.0000, 'Shared hard cap on all Exa spend (Sam, 2026-11-23)'),
  ('exa:benchmark', 'exa', 'exa', 25.0000, 'First real-scan benchmark ceiling (blueprint §8, founder-approved $25)'),
  ('exa:free_scan', 'exa', 'exa', 250.0000, 'Free scans; bounded by the shared exa cap')
on conflict do nothing;

insert into public.desks (id, name, department, owner_role, phase, build_order, enabled, description) values
  ('identity',            'Identity / presence',        'intelligence', 'identity_verifier',   'free_scan', null, true,  'Own site and genuine linked profiles; namesakes never merged'),
  ('coverage',            'Coverage / citation',        'intelligence', 'scout',               'free_scan', null, true,  'Reporting, contributions, appearances; canonical families; origin labels'),
  ('work_evidence',       'Work / evidence',            'evidence',     'archivist',           'free_scan', null, true,  'Source-backed facts about work; unknowns kept; no invented quotes'),
  ('opportunity',         'Opportunity scout',          'intelligence', 'matcher',             'free_scan', null, true,  'Routes with eligibility, fees, deadline, contact route, automation status'),
  ('comparable',          'Comparable cases',           'intelligence', 'beat_researcher',     'free_scan', null, true,  'Comparable people/work and the channel that worked; no percentiles'),
  ('practitioner_evidence','Practitioner Evidence',     'evidence',     'verbatim_editor',     'firm', 1, false, 'First paid desk: expert''s own words turned into source-ready evidence'),
  ('rapid_reaction',      'Release-Day / Rapid Reaction','intelligence','calendar_policy_analyst','firm', 2, false, 'Official releases and news windows; expert reaction in their words'),
  ('expert_wire',         'Expert Wire',                'distribution', 'publisher',           'firm', 3, false, 'Consented expert commentary distribution'),
  ('ai_citation',         'AI-citation layer',          'outcomes',     'search_presence_steward','firm', 4, false, 'Discoverability in AI answers; measured, never promised')
on conflict do nothing;

-- Daily purge at 03:15 UTC (pg_cron runs in UTC on Supabase).
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('prmonster-purge-private-research', '15 3 * * *', $$select public.purge_private_research()$$);
