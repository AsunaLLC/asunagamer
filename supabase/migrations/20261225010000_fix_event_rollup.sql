-- The hourly rollup rebuilds yesterday and today (Seattle) from raw events.
-- Its lower bound was `(date - 1) at time zone 'America/Los_Angeles'`, which
-- reads the date as UTC midnight and so starts at 08:00 Seattle (16:00 in
-- summer) the day before yesterday. That day's totals were never cleared, so
-- the insert hit event_daily's primary key and every run after the first
-- event that afternoon failed. Cast to timestamp first: the window now
-- starts at midnight Seattle yesterday, the same day the delete starts from.
create or replace function public.rollup_events()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.event_daily
   where day >= ((now() at time zone 'America/Los_Angeles')::date - 1);

  insert into public.event_daily (day, env, name, page, mode, game_id, n, wins, perfects, score_sum, ms_sum)
  select (at at time zone 'America/Los_Angeles')::date,
         env,
         name,
         coalesce(page, ''),
         coalesce(mode, ''),
         coalesce(game_id, ''),
         count(*),
         count(*) filter (where name = 'puzzle_finish' and props->>'outcome' = 'won'),
         count(*) filter (where name = 'puzzle_finish' and props->>'perfect' = 'true'),
         coalesce(sum((props->>'score')::integer) filter (where name = 'puzzle_finish'), 0),
         coalesce(sum((props->>'ms')::integer) filter (where name = 'puzzle_load'), 0)
    from public.events
   where at >= (((now() at time zone 'America/Los_Angeles')::date - 1)::timestamp at time zone 'America/Los_Angeles')
   group by 1, 2, 3, 4, 5, 6;

  delete from public.events where at < now() - interval '90 days';
$$;

revoke all on function public.rollup_events() from public, anon, authenticated;
