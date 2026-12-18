-- Purrhaps Premium: who may play past days.
--
-- A player has Premium when either is true:
--   1. an active subscription row in public.entitlements (written only by the
--      Stripe webhook, which runs with the service role), or
--   2. their verified email is on the staff list in public.is_premium().
--
-- The staff list lives here, not in the web app, so it also governs what the
-- database serves once past puzzles move behind row-level security. To change
-- it, add a migration that replaces is_premium(); never edit this file.

create table public.entitlements (
  user_id                uuid        primary key references auth.users (id) on delete cascade,
  stripe_customer_id     text        unique check (char_length(stripe_customer_id) <= 255),
  stripe_subscription_id text        unique check (char_length(stripe_subscription_id) <= 255),
  -- Stripe subscription statuses, stored as Stripe sends them.
  status                 text        not null check (status in (
                           'active', 'trialing', 'past_due', 'unpaid', 'canceled',
                           'incomplete', 'incomplete_expired', 'paused')),
  current_period_end     timestamptz not null,
  updated_at             timestamptz not null default now()
);

alter table public.entitlements enable row level security;

create policy "Players read their own entitlement"
  on public.entitlements for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- No insert, update or delete policies: only the webhook (service role) writes.

-- True when the signed-in player has Premium. Used by the app and, later, by
-- row-level policies on past puzzles.
create function public.is_premium()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select true
       from public.entitlements e
      where e.user_id = auth.uid()
        and e.status in ('active', 'trialing')
        and e.current_period_end > now())
    or
    (select true
       from auth.users u
      where u.id = auth.uid()
        and u.email_confirmed_at is not null
        and lower(u.email) in (
          'wesleychan@asunaai.com',
          'kaimihata@asunaai.com'
        )),
    false);
$$;

-- What the account screen shows: whether the player has Premium, where it
-- comes from, and when a subscription renews or ends.
create function public.premium_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then jsonb_build_object('premium', false)
    when exists (
      select 1 from public.entitlements e
       where e.user_id = auth.uid()
         and e.status in ('active', 'trialing')
         and e.current_period_end > now())
    then (
      select jsonb_build_object(
               'premium', true,
               'source', 'subscription',
               'periodEnd', to_char(e.current_period_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        from public.entitlements e
       where e.user_id = auth.uid())
    when public.is_premium() then jsonb_build_object('premium', true, 'source', 'staff')
    else jsonb_build_object('premium', false)
  end;
$$;

revoke execute on function public.is_premium() from public, anon;
revoke execute on function public.premium_status() from public, anon;
grant execute on function public.is_premium() to authenticated;
grant execute on function public.premium_status() to authenticated;
