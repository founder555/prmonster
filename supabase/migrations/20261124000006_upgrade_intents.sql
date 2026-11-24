-- Upgrade intents (waitlist) while payments are not wired. Service role only: RLS on, no policies for anon/authenticated.
create table if not exists public.upgrade_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  email text not null check (char_length(email) <= 254),
  plan text not null check (plan in ('starter','pro')),
  scan_id uuid references public.scans(id) on delete set null,
  source text,
  created_at timestamptz not null default now()
);
create unique index if not exists upgrade_intents_email_plan on public.upgrade_intents (lower(email), plan);
alter table public.upgrade_intents enable row level security;
alter table public.upgrade_intents force row level security;
revoke all on public.upgrade_intents from anon, authenticated;
grant select, insert, update, delete on public.upgrade_intents to service_role;
