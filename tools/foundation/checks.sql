-- Assertions run INSIDE the dry-run transaction after migrations 26-29 (tools/foundation/dryrun.sh), then ROLLBACK.
-- Uses the founder's test scan b3e674b2 (owner d1c5a78f, subject 6769db3d). Nothing here survives the rollback.
create temp table _chk (n serial, name text, ok boolean, detail text) on commit drop;
do $chk$
declare
  v_user uuid := 'd1c5a78f-979a-440c-9eaf-694e0d2ee4b3'; v_scan uuid := 'b3e674b2-e19d-4513-bfe4-109651e3a5a2';
  v_subj uuid := '6769db3d-55b7-467c-bae3-aa1ec5bdc33c';
  v_consent uuid; v_bad_consent uuid; v_out uuid; v_appr uuid; v_appr2 uuid; v_dest uuid; v_jdest uuid; v_counts jsonb;
  v_n int; v_m int; v_before int; v_err text; v_tbl text;
begin
  -- schema present
  foreach v_tbl in array array['mandates','voice_lines','approvals','matches','brief_changes','connections','plan_limits','usage_counters','subject_events','channel_routes'] loop
    insert into _chk(name, ok) values ('table ' || v_tbl, to_regclass('public.' || v_tbl) is not null);
  end loop;
  insert into _chk(name, ok) values ('view outbound_items', to_regclass('public.outbound_items') is not null);
  insert into _chk(name, ok, detail) select 'realtime publication', count(*) = 2, string_agg(tablename, ',') from pg_publication_tables
   where pubname = 'supabase_realtime' and tablename in ('subject_events','brief_changes');

  -- subject anchor backfill
  select count(*) into v_n from briefs where subject_id is null; insert into _chk(name, ok, detail) values ('briefs backfilled', v_n = 0, v_n || ' null');
  select count(*) into v_n from customer_questions where subject_id is null; insert into _chk(name, ok, detail) values ('questions backfilled', v_n = 0, v_n || ' null');

  -- retention: every claimed scan retained, none of them purgeable; purge keeps them
  select count(*) into v_n from scans where owner_user_id is not null and (retention = 'standard' or purge_after is not null);
  insert into _chk(name, ok, detail) values ('claimed scans retained', v_n = 0, v_n || ' not retained');
  select count(*) into v_before from scans where retention <> 'standard';
  update scans set purge_after = now() - interval '1 day' where id = v_scan;  -- simulate an old date that slipped through
  v_counts := public.purge_private_research();
  select count(*) into v_n from scans where retention <> 'standard';
  insert into _chk(name, ok, detail) values ('purge keeps retained scans', v_n = v_before and exists (select 1 from scans where id = v_scan), v_counts::text);
  insert into _chk(name, ok, detail) select 'purge keeps retained briefs', count(*) > 0, count(*) || ' briefs' from briefs where scan_id = v_scan;
  insert into evidence_items (scan_id, subject_id, kind, origin, claim) values (v_scan, v_subj, 'inference', 'system', 'dry-run evidence');
  select count(*) into v_n from evidence_items where scan_id = v_scan and claim = 'dry-run evidence' and purge_after is null;
  insert into _chk(name, ok) values ('new evidence on retained scan born retained', v_n = 1);

  -- payment: subscription active -> customer retention; anchor
  update subscriptions set status = 'active', plan = 'starter' where user_id = v_user;
  insert into _chk(name, ok) select 'payment -> customer retention', retention = 'customer' from scans where id = v_scan;
  perform public.anchor_subject(v_scan, v_user);
  insert into _chk(name, ok) select 'anchor sets active scan', active_scan_id = v_scan from subjects where id = v_subj;
  insert into _chk(name, ok, detail) values ('starter plan', public.subject_plan(v_subj) = 'starter', public.subject_plan(v_subj));
  insert into _chk(name, ok) values ('starter: no journalist pitching', not public.plan_allows(v_subj, 'journalist_pitching'));

  -- consent purpose fix: mandate needs a granted outreach_on_behalf consent for this subject
  insert into consent_records (subject_id, user_id, contact_hash, purpose, channel, action, source, policy_version)
  values (v_subj, v_user, 'dryrun', 'service_request', 'web', 'granted', 'dryrun', 'v1') returning id into v_bad_consent;
  begin
    insert into mandates (subject_id, user_id, scopes, consent_id) values (v_subj, v_user, array['list_submit'], v_bad_consent);
    insert into _chk(name, ok) values ('mandate refuses wrong consent purpose', false);
  exception when others then insert into _chk(name, ok, detail) values ('mandate refuses wrong consent purpose', sqlstate = 'PM004', sqlerrm); end;
  begin
    insert into consent_records (subject_id, user_id, contact_hash, purpose, channel, action, source, policy_version)
    values (v_subj, v_user, 'dryrun', 'act_on_behalf', 'web', 'granted', 'dryrun', 'v1');
    insert into _chk(name, ok) values ('consent check still refuses act_on_behalf', false);
  exception when check_violation then insert into _chk(name, ok) values ('consent check still refuses act_on_behalf', true); end;
  insert into consent_records (subject_id, user_id, contact_hash, purpose, channel, action, source, policy_version)
  values (v_subj, v_user, 'dryrun', 'outreach_on_behalf', 'web', 'granted', 'onboarding', 'v1') returning id into v_consent;
  insert into mandates (subject_id, user_id, scopes, consent_id) values (v_subj, v_user, array['list_submit','draft_pitches'], v_consent);
  insert into _chk(name, ok) values ('mandate with outreach_on_behalf', true);

  -- route order + difficulty
  select id into v_dest from destinations where channel_type = 'listing_directory' limit 1;
  select id into v_jdest from destinations where channel_type = 'press_outlet' limit 1;
  update destinations set difficulty = 'easy', difficulty_reasons = array['short_form'] where id = v_dest;
  insert into matches (subject_id, destination_id, state) values (v_subj, v_dest, 'queued');
  insert into _chk(name, ok, detail) select 'listing match easy rank 11', route_kind = 'listing' and difficulty = 'easy' and route_rank = 11, route_kind || '/' || coalesce(difficulty,'-') || '/' || route_rank from matches where subject_id = v_subj and destination_id = v_dest;
  insert into _chk(name, ok) values ('rank order', public.route_rank('listing','hard') < public.route_rank('other','easy') and public.route_rank('other','hard') < public.route_rank('journalist','easy') and public.route_rank('listing','easy') < public.route_rank('listing','medium'));
  insert into matches (subject_id, destination_id, state) values (v_subj, v_jdest, 'proposed');
  insert into _chk(name, ok) values ('journalist match may be proposed on starter', true);
  begin
    update matches set state = 'queued' where subject_id = v_subj and destination_id = v_jdest;
    insert into _chk(name, ok) values ('starter: journalist match cannot queue', false);
  exception when others then insert into _chk(name, ok, detail) values ('starter: journalist match cannot queue', sqlstate = 'PM007', sqlerrm); end;
  begin
    insert into approvals (subject_id, kind, ref_id, route_kind, payload_hash) values (v_subj, 'outreach', gen_random_uuid(), 'journalist', 'x');
    insert into _chk(name, ok) values ('starter: journalist approval refused', false);
  exception when others then insert into _chk(name, ok, detail) values ('starter: journalist approval refused', sqlstate = 'PM007', sqlerrm); end;
  update subscriptions set plan = 'pro' where user_id = v_user;
  update matches set state = 'queued' where subject_id = v_subj and destination_id = v_jdest;
  insert into _chk(name, ok) values ('pro: journalist match queues', true);

  -- usage counters (no numeric caps approved yet -> recorded, no cap)
  select count(*) into v_n from public.usage_consume(v_subj, 'pitches_per_month', 1) u where u.ok and u.used = 1 and u.reason = 'no_cap_set';
  insert into plan_limits (plan, key, value) values ('pro', 'dryrun_cap', '1');
  select count(*) into v_m from public.usage_consume(v_subj, 'dryrun_cap', 1) u where u.ok;
  select count(*) into v_m from public.usage_consume(v_subj, 'dryrun_cap', 1) u where not u.ok and u.reason = 'limit_reached';
  insert into _chk(name, ok) values ('usage_consume records + caps', v_n = 1 and v_m = 1);

  -- approvals: outreach edit makes the approval stale
  insert into outreach (subject_id, consent_id, channel, destination, recipient_hash, subject_line, body, operation_key)
  values (v_subj, v_consent, 'email', 'dryrun@example.com', 'rh', 'Hello', 'First text', 'dryrun-1') returning id into v_out;
  insert into approvals (subject_id, kind, ref_id, payload_hash, match_id)
  select v_subj, 'outreach', v_out, o.body_hash, (select id from matches where subject_id = v_subj and destination_id = v_dest) from outreach o where o.id = v_out returning id into v_appr;
  insert into _chk(name, ok) select 'approval inherits route_rank', route_rank = 11 from approvals where id = v_appr;
  update outreach set body = 'Edited text' where id = v_out;
  insert into _chk(name, ok) select 'edit -> approval stale', state = 'stale' from approvals where id = v_appr;
  begin
    update approvals set state = 'approved' where id = v_appr;
    insert into _chk(name, ok) values ('stale approval cannot be approved', false);
  exception when others then insert into _chk(name, ok, detail) values ('stale approval cannot be approved', sqlstate = 'PM008', sqlerrm); end;
  insert into approvals (subject_id, kind, ref_id, payload_hash) select v_subj, 'outreach', v_out, body_hash from outreach where id = v_out returning id into v_appr2;
  insert into _chk(name, ok) select 'outbound_items maps state', status = 'drafted' from outbound_items where item_id = v_out;

  -- stop means stop
  v_counts := public.stop_subject(v_subj, 'dry-run stop', 'user:' || v_user);
  insert into _chk(name, ok, detail) select 'stop: approval voided', state = 'voided', v_counts::text from approvals where id = v_appr2;
  insert into _chk(name, ok) select 'stop: mandate revoked', count(*) = 0 from mandates where subject_id = v_subj and revoked_at is null;
  insert into _chk(name, ok) values ('stop: consent no longer active', not public.consent_active('dryrun', 'outreach_on_behalf', 'web'));
  insert into _chk(name, ok) select 'stop: tenant kill switch', active from kill_switches where scope = 'tenant' and key = v_subj::text;
  insert into _chk(name, ok) select 'stop: outreach cancelled', state = 'cancelled' from outreach where id = v_out;
  insert into _chk(name, ok) select 'stop: matches stopped', count(*) = 0 from matches where subject_id = v_subj and state = 'queued';
  insert into _chk(name, ok) select 'stop: event logged', count(*) = 1 from subject_events where subject_id = v_subj and kind = 'stop';
  begin
    insert into approvals (subject_id, kind, ref_id, payload_hash) values (v_subj, 'question', gen_random_uuid(), 'x');
    insert into _chk(name, ok) values ('stopped: no new approvals', false);
  exception when others then insert into _chk(name, ok, detail) values ('stopped: no new approvals', sqlstate = 'PM002', sqlerrm); end;
  v_counts := public.stop_subject(v_subj, 'again', 'system');
  insert into _chk(name, ok, detail) values ('stop is idempotent', (v_counts->>'approvals_voided')::int = 0 and (v_counts->>'mandates_revoked')::int = 0, v_counts::text);
  insert into _chk(name, ok) values ('resume', public.resume_subject(v_subj, 'system'));
  insert into _chk(name, ok) select 'resume clears kill switch', not active from kill_switches where scope = 'tenant' and key = v_subj::text;
end $chk$;
select n, name, ok, detail from _chk order by n;
