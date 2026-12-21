-- The dev tier: the people building Purrhaps.
--
-- A dev has everything Premium has, plus:
--   * the "Browse all games" page, where any puzzle opens in any order, and
--   * days after today in "All days" (as far as the build publishes them:
--     every scheduled day on staging, today + 1 on purrhaps.io).
--
-- The dev list lives here, like Premium's staff list, so the database stays
-- the only source of truth; the web app never grants it. To change it, add a
-- migration that replaces is_dev(); never edit this file.

-- True when the signed-in player's verified email is on the dev list.
create function public.is_dev()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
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

-- A dev always has Premium. Same as 20261218000000_premium.sql, plus is_dev(),
-- so premium_status() reports a dev as staff Premium.
create or replace function public.is_premium()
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
        ))
    or public.is_dev(),
    false);
$$;

revoke execute on function public.is_dev() from public, anon;
grant execute on function public.is_dev() to authenticated;
