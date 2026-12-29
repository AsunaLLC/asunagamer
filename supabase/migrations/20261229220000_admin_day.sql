-- One puzzle day on the admin dashboard: how that day's own three puzzles did
-- on that date, and the same for the day before. Read-only, raw events only.
--
-- admin_day() lets in the same callers as admin_dashboard(): a dev signed in
-- here, or the admin-insights Edge Function with this project's service key
-- (it has checked the dev list first). Counts only: events hold no user or
-- device to give away.
--
-- The caller gives the date and its day number, so the number's start date
-- stays in one place (EPOCH_DATE, packages/core/src/day.ts). Only daily events
-- for that number, on that date, count: past days opened by Premium players
-- are left out. Today is compared with yesterday up to the same time in
-- Seattle; an earlier day with the full day before it.
--
-- The body takes the time as a parameter so tests can replay any moment.

create function public.admin_day_at(p_day date, p_number integer, p_env text, p_now timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz         constant text := 'America/Los_Angeles';
  local_now  timestamp := p_now at time zone tz;
  is_today   boolean := p_day = local_now::date;
  from_ts    timestamptz := p_day::timestamp at time zone tz;
  until_ts   timestamptz := (p_day + 1)::timestamp at time zone tz;
  prev_from  timestamptz := (p_day - 1)::timestamp at time zone tz;
  prev_until timestamptz := from_ts;
  -- rollup_events() deletes raw events older than this.
  kept_from  timestamptz := p_now - interval '90 days';
  counts     jsonb;
begin
  if p_day is null or p_number is null or p_number not between 1 and 100000
     or p_env is null or p_env not in ('production', 'staging') or p_day > local_now::date then
    raise exception 'Bad day or deployment' using errcode = '22023';
  end if;
  if is_today then
    prev_until := least((local_now - interval '1 day') at time zone tz, from_ts);
  end if;

  select jsonb_object_agg(p.k, jsonb_build_object(
    'puzzles', (
      select coalesce(jsonb_agg(to_jsonb(g) order by g."puzzleId"), '[]'::jsonb)
        from (
          select e.puzzle_id as "puzzleId",
                 count(*) filter (where e.name = 'puzzle_load')   as loads,
                 count(*) filter (where e.name = 'puzzle_start')  as starts,
                 count(*) filter (where e.name = 'puzzle_finish') as finishes,
                 count(*) filter (where e.name = 'puzzle_finish' and e.props->>'outcome' = 'won') as wins,
                 round(avg((e.props->>'score')::integer) filter (where e.name = 'puzzle_finish')) as "avgScore"
            from public.events e
           where e.env = p_env and e.at >= p.a and e.at < p.b
             and e.mode = 'daily' and e.puzzle_number = p.n and e.puzzle_id is not null
             and e.name in ('puzzle_load', 'puzzle_start', 'puzzle_finish')
           group by e.puzzle_id
        ) g
    ),
    'visits', t.visits, 'dayCompletes', t.day_completes, 'shares', t.shares,
    'randomLoads', t.random_loads, 'randomFinishes', t.random_finishes))
    into counts
    from (values ('current', from_ts, until_ts, p_number), ('previous', prev_from, prev_until, p_number - 1)) p(k, a, b, n)
   cross join lateral (
     select count(*) filter (where e.name = 'visit')                                                     as visits,
            count(*) filter (where e.name = 'day_complete' and e.puzzle_number = p.n)                    as day_completes,
            count(*) filter (where e.name = 'share' and e.mode = 'daily' and e.puzzle_number = p.n)      as shares,
            count(*) filter (where e.name = 'puzzle_load' and e.mode = 'spin')                           as random_loads,
            count(*) filter (where e.name = 'puzzle_finish' and e.mode = 'spin')                         as random_finishes
       from public.events e
      where e.env = p_env and e.at >= p.a and e.at < p.b
   ) t;

  return jsonb_build_object(
    'day', p_day, 'number', p_number, 'env', p_env, 'now', p_now, 'today', is_today,
    -- Null, not zero, for a day whose events are (partly) deleted, and before Day 1.
    'current',  case when from_ts >= kept_from then counts->'current' end,
    'previous', case when prev_from >= kept_from and p_number > 1 then counts->'previous' end
  );
end;
$$;

-- Only admin_day() calls it: it checks nobody itself.
revoke all on function public.admin_day_at(date, integer, text, timestamptz) from public, anon, authenticated, service_role;

create function public.admin_day(p_day date, p_number integer, p_env text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_dev() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return public.admin_day_at(p_day, p_number, p_env, now());
end;
$$;

revoke all on function public.admin_day(date, integer, text) from public, anon;
grant execute on function public.admin_day(date, integer, text) to authenticated, service_role;
