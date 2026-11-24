-- Fix: the Worker (service_role) must be able to claim scans, list a user's scans and record upgrade intents.
grant execute on function public.claim_scan(uuid, text, uuid, boolean) to service_role;
grant execute on function public.scans_for_user(uuid) to service_role;
grant select, insert, update, delete on public.upgrade_intents to service_role;
