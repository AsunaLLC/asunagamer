-- Forget the Stripe sandbox's customers and subscriptions on PRODUCTION, once,
-- during the switch to live payments (docs/stripe-go-live.md, step 4).
-- Not a migration on purpose: `pnpm supabase:push` must never run it, and
-- staging must keep its rows.
--
-- Why: live Stripe doesn't know sandbox ids. A left-over stripe_customers row
-- breaks checkout, the portal and account deletion for that player ("No such
-- customer"), and its entitlements row keeps giving Premium for a test card.
-- Deleting the customer deletes its entitlement too (foreign key, on delete
-- cascade, 20261223120000_failed_payments.sql).
--
-- __SWITCH_AT__ is the UTC time taken just before the live secrets were set,
-- so a live customer made after the switch is never deleted. Without a real
-- time the cast fails and nothing is deleted. Accounts, results and streaks
-- are untouched.

with gone as (
  delete from public.stripe_customers
   where created_at < '__SWITCH_AT__'::timestamptz
  returning user_id
)
-- The counts read the tables as they were before the delete, hence `not in`.
select (select count(*) from gone) as customers_deleted,
       (select count(*) from public.entitlements where user_id in (select user_id from gone)) as entitlements_deleted,
       (select count(*) from public.stripe_customers where user_id not in (select user_id from gone)) as customers_left,
       (select count(*) from public.entitlements where user_id not in (select user_id from gone)) as entitlements_left;
