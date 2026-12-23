-- Failed payments, and never two subscriptions for one player.

-- One checkout at a time per player. The billing function claims the row
-- (token + deadline) while it looks for an existing subscription and opens a
-- Checkout page, so two taps, two tabs or direct calls can't both start one.
-- The deadline frees a claim whose function died.
alter table public.stripe_customers
  add column checkout_token uuid,
  add column checkout_until timestamptz;

-- One player, one Stripe customer, one subscription. A player already has one
-- row here and one in stripe_customers; now the two must agree, so what the
-- account screen shows is always the subscription that checkout checks and the
-- customer portal opens. Rows that don't agree are pre-launch tests.
delete from public.entitlements e
 where e.stripe_subscription_id is null
    or not exists (
      select 1 from public.stripe_customers c
       where c.user_id = e.user_id and c.customer_id = e.stripe_customer_id);

alter table public.stripe_customers
  add constraint stripe_customers_player_customer_key unique (user_id, customer_id);

alter table public.entitlements
  alter column stripe_customer_id set not null,
  alter column stripe_subscription_id set not null,
  add constraint entitlements_player_customer_fkey
    foreign key (user_id, stripe_customer_id)
    references public.stripe_customers (user_id, customer_id) on delete cascade;

-- Same as 20261218000000_premium.sql, plus `paymentFailed` when a player
-- without Premium still has a subscription that can't collect its payment.
-- Premium stays off (is_premium() is unchanged); the account screen offers to
-- fix the card or cancel instead of selling a second subscription.
-- 'paused' is a trial that ended with no card: it needs the same two choices.
create or replace function public.premium_status()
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
    when exists (
      select 1 from public.entitlements e
       where e.user_id = auth.uid()
         and e.status in ('past_due', 'unpaid', 'paused'))
    then jsonb_build_object('premium', false, 'paymentFailed', true)
    else jsonb_build_object('premium', false)
  end;
$$;
