-- Operator keys (hashed). Lets operators run firm scans and harvests without exposing Worker secrets.
create table if not exists public.ops_keys (id uuid primary key default gen_random_uuid(), key_hash text not null unique, label text not null, active boolean not null default true, created_at timestamptz not null default now());
alter table public.ops_keys enable row level security;
grant select on public.ops_keys to service_role;
