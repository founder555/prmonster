-- 2026-11-27 (Sam approved 02:58 EET): Stripe billing for Starter ($25/mo) and Pro ($100/mo). Additive only.
-- One row per user: their Stripe customer and current subscription, written only by the Worker (service role) from
-- Checkout and webhooks. Owners can read their own row; nobody else reads or writes it.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan text check (plan is null or plan in ('starter','pro')),
  status text not null default 'none',          -- Stripe subscription status, or 'none' before the first one
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;
drop policy if exists subscriptions_owner_read on public.subscriptions;
create policy subscriptions_owner_read on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));

-- Webhook idempotency: one row per Stripe event id. Service role only.
create table if not exists public.billing_events (
  id text primary key,                          -- Stripe event id (evt_...)
  type text not null,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.billing_events enable row level security;
alter table public.billing_events force row level security;
revoke all on public.billing_events from anon, authenticated;
grant select, insert, update, delete on public.billing_events to service_role;

notify pgrst, 'reload schema';
