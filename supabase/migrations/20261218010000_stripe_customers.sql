-- Which Stripe customer belongs to which player, so a returning subscriber
-- reuses their customer (and its history) instead of getting a new one.
-- Only the billing Edge Functions (service role) read or write it.

create table public.stripe_customers (
  user_id     uuid        primary key references auth.users (id) on delete cascade,
  customer_id text        not null unique check (customer_id ~ '^cus_[A-Za-z0-9]+$'),
  created_at  timestamptz not null default now()
);

alter table public.stripe_customers enable row level security;

-- No policies: players never read or write this table directly.
revoke all on public.stripe_customers from anon, authenticated;
revoke all on public.entitlements from anon;
revoke insert, update, delete on public.entitlements from authenticated;
