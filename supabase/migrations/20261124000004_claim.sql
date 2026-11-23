-- Claim: a signed-in user saves a scan they hold the capability link for.
-- Subject ownership is granted only when verified (email domain matches the scanned site); otherwise the scan is saved, the subject stays unowned.
create or replace function public.claim_scan(p_scan uuid, p_token_hash text, p_user uuid, p_verified boolean)
returns table (scan_id uuid, subject_id uuid, subject_owned boolean) language plpgsql security definer set search_path = public as $$
declare v scans%rowtype; v_owned boolean := false;
begin
  select * into v from scans where id = p_scan and access_token_hash = p_token_hash and access_expires_at > now() for update;
  if not found then raise exception 'not_found' using errcode = 'PM404'; end if;
  if v.owner_user_id is not null and v.owner_user_id <> p_user then raise exception 'claimed_by_other' using errcode = 'PM409'; end if;
  update scans set owner_user_id = p_user, claimed_at = coalesce(claimed_at, now()) where id = p_scan;
  if v.subject_id is not null and p_verified then
    update subjects set owner_user_id = p_user where id = v.subject_id and (owner_user_id is null or owner_user_id = p_user);
    v_owned := found;
  end if;
  insert into audit_log (actor, action, entity, entity_id, scan_id, detail)
  values ('user:' || p_user, 'scan.claimed', 'scan', p_scan, p_scan, jsonb_build_object('verified', p_verified, 'subject_owned', v_owned));
  return query select p_scan, v.subject_id, v_owned;
end $$;
revoke all on function public.claim_scan(uuid, text, uuid, boolean) from public, anon, authenticated;

create or replace function public.scans_for_user(p_user uuid)
returns table (id uuid, input_raw text, state text, created_at timestamptz, claimed_at timestamptz, purge_after timestamptz)
language sql security definer set search_path = public as $$
  select id, input_raw, state, created_at, claimed_at, purge_after from scans where owner_user_id = p_user order by created_at desc limit 50;
$$;
revoke all on function public.scans_for_user(uuid) from public, anon, authenticated;
