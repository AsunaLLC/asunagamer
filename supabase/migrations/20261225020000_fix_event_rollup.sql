-- The hourly rollup rebuilds yesterday and today (Seattle) from raw events.
-- Its lower bound was `(date - 1) at time zone 'America/Los_Angeles'`, which
-- reads the date as UTC midnight and so starts at 08:00 Seattle (07:00 in
-- summer) the day before yesterday. That day's totals were never cleared, so
-- the insert hit event_daily's primary key and every run after the first
-- event that morning failed (production, from 2026-12-23 08:07 UTC). Casting to
-- timestamp first starts the window at midnight Seattle yesterday, the same
-- day the delete starts from.
--
-- The body takes the time as a parameter so tests can replay day boundaries
-- and both clock changes; pg_cron still calls rollup_events().
create or replace function public.rollup_events_at(p_now timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.event_daily
   where day >= ((p_now at time zone 'America/Los_Angeles')::date - 1);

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
   where at >= (((p_now at time zone 'America/Los_Angeles')::date - 1)::timestamp at time zone 'America/Los_Angeles')
   group by 1, 2, 3, 4, 5, 6;

  delete from public.events where at < p_now - interval '90 days';
$$;

revoke all on function public.rollup_events_at(timestamptz) from public, anon, authenticated;

create or replace function public.rollup_events()
returns void
language sql
security definer
set search_path = ''
as $$ select public.rollup_events_at(now()) $$;

revoke all on function public.rollup_events() from public, anon, authenticated;

-- For the health check (scripts/rollup-health.ts), which reads it with the
-- public key: when the hourly rollup last ran, how that went, and when it last
-- succeeded. Times and a status only; never the error text.
create or replace function public.rollup_health()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'lastRunAt', (select d.start_time from cron.job_run_details d where d.jobid = j.jobid
                   and d.status in ('succeeded', 'failed') order by d.start_time desc limit 1),
    'lastStatus', (select d.status from cron.job_run_details d where d.jobid = j.jobid
                   and d.status in ('succeeded', 'failed') order by d.start_time desc limit 1),
    'lastSuccessAt', (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid
                   and d.status = 'succeeded'))
  from cron.job j
  where j.jobname = 'rollup-events'
$$;

revoke all on function public.rollup_health() from public;
grant execute on function public.rollup_health() to anon, authenticated, service_role;
