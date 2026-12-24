-- The key to today's backup, by calendar date instead of day number.
--
-- 20261224130000_open_past_days.sql turned a day number into a date with a
-- copy of EPOCH_DATE. Asking for the date itself leaves that constant in one
-- place (packages/core/src/day.ts), and a key can never open another day that
-- once had, or later gets, the same number.
--
-- The key is HMAC-SHA256('day:<YYYY-MM-DD>', secret), given only while that
-- date is today in Seattle by this database's clock, ten minutes of grace
-- either side. Nothing live called the old version.

drop function public.free_day_key(integer);

create function public.free_day_key(day date)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(extensions.hmac('day:' || to_char(day, 'YYYY-MM-DD'), s.decrypted_secret, 'sha256'), 'base64')
    from vault.decrypted_secrets s
   where s.name = 'day_key_secret'
     and day between ((now() - interval '10 minutes') at time zone 'America/Los_Angeles')::date
                 and ((now() + interval '10 minutes') at time zone 'America/Los_Angeles')::date;
$$;

revoke execute on function public.free_day_key(date) from public;
grant execute on function public.free_day_key(date) to anon, authenticated;
