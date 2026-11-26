-- Where the subject is based (2026-11-26). scans.country used to be the visitor's IP country (cf-ipcountry): a scan started
-- through a server in Ireland put a Nicosia founder on Europe/Dublin. The IP country is now kept apart (ip_country, never used
-- for dates); country + timezone come from the customer (explicit) or from explicit location statements on confirmed pages.
alter table public.scans add column if not exists ip_country text;
alter table public.scans add column if not exists timezone text;
alter table public.scans add column if not exists country_source text check (country_source in ('user','evidence'));
alter table public.scans add column if not exists country_evidence jsonb;
-- Existing rows: what was stored was the IP country.
update public.scans set ip_country = country, country = null where country_source is null and ip_country is null and country is not null;
notify pgrst, 'reload schema';
