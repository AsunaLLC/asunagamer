-- The admin dashboard lives on staging.purrhaps.io, whose accounts are in the
-- staging Supabase project, but the numbers that matter are production's.
-- The admin-insights Edge Function in this (production) project checks the
-- caller against the staging project's dev list, then reads admin_dashboard()
-- with its own service key; so the function also lets service_role in.
-- Nothing else changes: anon and ordinary players are still refused.
--
-- account_exists(): for the staging sign-in through Cloudflare Access (the
-- access-session Edge Function signs in existing accounts only). Service
-- role only: nobody else can probe which emails have accounts.

create or replace function public.admin_dashboard(p_days integer, p_env text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today      date := (now() at time zone 'America/Los_Angeles')::date;
  from_day   date;
  from_ts    timestamptz;
  prev_from  date;
  prev_to    date;
  result     jsonb;
begin
  -- A dev signed in here, or the admin-insights Edge Function with this
  -- project's service key (it has checked the dev list on staging's project).
  if not (public.is_dev() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_days not in (7, 30, 90) or p_env not in ('production', 'staging') then
    raise exception 'Bad range or deployment' using errcode = '22023';
  end if;

  from_day  := today - (p_days - 1);
  from_ts   := from_day::timestamp at time zone 'America/Los_Angeles';
  prev_to   := from_day - 1;
  prev_from := from_day - p_days;

  with ev as (
    select e.*, (e.at at time zone 'America/Los_Angeles')::date as day
      from public.events e
     where e.env = p_env and e.at >= from_ts
  ),
  signups as (
    select (u.created_at at time zone 'America/Los_Angeles')::date as day
      from auth.users u
     where u.created_at >= from_ts
  ),
  days as (
    select d::date as day from generate_series(from_day, today, interval '1 day') d
  ),
  per_day as (
    select days.day,
           count(ev.id) filter (where ev.name = 'visit')                                        as visits,
           count(ev.id) filter (where ev.name = 'visit' and ev.props->>'returning' = 'false')   as new_visits,
           count(ev.id) filter (where ev.name = 'puzzle_load')                                  as loads,
           count(ev.id) filter (where ev.name = 'puzzle_start')                                 as starts,
           count(ev.id) filter (where ev.name = 'puzzle_finish')                                as finishes,
           count(ev.id) filter (where ev.name = 'day_complete')                                 as day_completes,
           count(ev.id) filter (where ev.name = 'share')                                        as shares,
           count(ev.id) filter (where ev.name = 'error')                                        as errors,
           count(ev.id) filter (where ev.name = 'checkout_start')                               as checkout_starts,
           percentile_cont(0.5) within group (order by (ev.props->>'ms')::integer)
             filter (where ev.name = 'puzzle_load')                                             as load_p50,
           percentile_cont(0.95) within group (order by (ev.props->>'ms')::integer)
             filter (where ev.name = 'puzzle_load')                                             as load_p95
      from days
      left join ev on ev.day = days.day
     group by days.day
  ),
  per_day_signups as (
    select days.day, count(s.day) as signups
      from days left join signups s on s.day = days.day
     group by days.day
  ),
  prev as (
    select coalesce(sum(n) filter (where name = 'visit'), 0)          as visits,
           coalesce(sum(n) filter (where name = 'puzzle_finish'), 0)  as finishes,
           coalesce(sum(n) filter (where name = 'day_complete'), 0)   as day_completes,
           coalesce(sum(n) filter (where name = 'share'), 0)          as shares,
           coalesce(sum(n) filter (where name = 'error'), 0)          as errors,
           coalesce(sum(n) filter (where name = 'checkout_start'), 0) as checkout_starts
      from public.event_daily
     where env = p_env and day between prev_from and prev_to
  ),
  games as (
    select ev.game_id, ev.mode,
           count(*) filter (where ev.name = 'puzzle_load')                                       as loads,
           count(*) filter (where ev.name = 'puzzle_start')                                      as starts,
           count(*) filter (where ev.name = 'puzzle_finish')                                     as finishes,
           count(*) filter (where ev.name = 'puzzle_finish' and ev.props->>'outcome' = 'won')    as wins,
           count(*) filter (where ev.name = 'puzzle_finish' and ev.props->>'perfect' = 'true')   as perfects,
           round(avg((ev.props->>'score')::integer) filter (where ev.name = 'puzzle_finish'))   as avg_score,
           percentile_cont(0.5) within group (order by (ev.props->>'ms')::integer)
             filter (where ev.name = 'puzzle_load')                                              as load_p50,
           percentile_cont(0.95) within group (order by (ev.props->>'ms')::integer)
             filter (where ev.name = 'puzzle_load')                                              as load_p95,
           count(*) filter (where ev.name = 'error')                                             as errors
      from ev
     where ev.game_id is not null and ev.mode is not null
     group by ev.game_id, ev.mode
  ),
  feedback as (
    select f.game_id, count(*) as reports, count(*) filter (where f.verdict = 'cut') as cut_votes
      from public.feedback f
     where f.build = p_env and f.created_at >= from_ts
     group by f.game_id
  ),
  visits as (
    select * from ev where ev.name = 'visit'
  )
  select jsonb_build_object(
    'range', jsonb_build_object('days', p_days, 'env', p_env, 'from', from_day, 'to', today, 'generatedAt', now()),
    'kpis', jsonb_build_object(
      'visits',         jsonb_build_object('current', (select coalesce(sum(visits), 0) from per_day),          'previous', (select visits from prev)),
      'finishes',       jsonb_build_object('current', (select coalesce(sum(finishes), 0) from per_day),        'previous', (select finishes from prev)),
      'dayCompletes',   jsonb_build_object('current', (select coalesce(sum(day_completes), 0) from per_day),   'previous', (select day_completes from prev)),
      'shares',         jsonb_build_object('current', (select coalesce(sum(shares), 0) from per_day),          'previous', (select shares from prev)),
      'errors',         jsonb_build_object('current', (select coalesce(sum(errors), 0) from per_day),          'previous', (select errors from prev)),
      'checkoutStarts', jsonb_build_object('current', (select coalesce(sum(checkout_starts), 0) from per_day), 'previous', (select checkout_starts from prev)),
      'signups',        jsonb_build_object(
                          'current',  (select count(*) from signups),
                          'previous', (select count(*) from auth.users u
                                        where (u.created_at at time zone 'America/Los_Angeles')::date between prev_from and prev_to))
    ),
    'accounts', jsonb_build_object(
      'total',        (select count(*) from auth.users),
      'premiumActive', (select count(*) from public.entitlements
                         where status in ('active', 'trialing') and current_period_end > now()),
      'premiumPastDue', (select count(*) from public.entitlements where status in ('past_due', 'unpaid')),
      'premiumEnded',   (select count(*) from public.entitlements
                          where status in ('canceled', 'incomplete_expired') and updated_at >= from_ts)
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'day', d.day, 'visits', d.visits, 'newVisits', d.new_visits, 'loads', d.loads,
               'starts', d.starts, 'finishes', d.finishes, 'dayCompletes', d.day_completes,
               'shares', d.shares, 'errors', d.errors, 'checkoutStarts', d.checkout_starts,
               'signups', s.signups,
               'loadP50', round(d.load_p50::numeric), 'loadP95', round(d.load_p95::numeric)
             ) order by d.day), '[]'::jsonb)
        from per_day d join per_day_signups s using (day)
    ),
    'funnel', jsonb_build_object(
      'loads',        (select count(*) from ev where name = 'puzzle_load' and mode = 'daily'),
      'starts',       (select count(*) from ev where name = 'puzzle_start' and mode = 'daily'),
      'finishes',     (select count(*) from ev where name = 'puzzle_finish' and mode = 'daily'),
      'dayCompletes', (select count(*) from ev where name = 'day_complete')
    ),
    'streaks', (
      select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket, 'visits', n) order by ord), '[]'::jsonb)
        from (
          select b.ord, b.bucket, count(v.id) as n
            from (values (1, '0'), (2, '1'), (3, '2-3'), (4, '4-7'), (5, '8-14'), (6, '15-30'), (7, '31+'))
                   as b(ord, bucket)
            left join visits v on b.bucket = case
                   when coalesce((v.props->>'streak')::integer, 0) = 0 then '0'
                   when (v.props->>'streak')::integer = 1 then '1'
                   when (v.props->>'streak')::integer <= 3 then '2-3'
                   when (v.props->>'streak')::integer <= 7 then '4-7'
                   when (v.props->>'streak')::integer <= 14 then '8-14'
                   when (v.props->>'streak')::integer <= 30 then '15-30'
                   else '31+' end
           group by b.ord, b.bucket
        ) streak_buckets
    ),
    'games', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'gameId', g.game_id, 'mode', g.mode, 'loads', g.loads, 'starts', g.starts,
               'finishes', g.finishes, 'wins', g.wins, 'perfects', g.perfects, 'avgScore', g.avg_score,
               'loadP50', round(g.load_p50::numeric), 'loadP95', round(g.load_p95::numeric), 'errors', g.errors,
               'feedback', coalesce(f.reports, 0), 'cutVotes', coalesce(f.cut_votes, 0)
             ) order by g.loads desc, g.game_id), '[]'::jsonb)
        from games g
        left join feedback f on f.game_id = g.game_id and g.mode = 'daily'
    ),
    'traffic', jsonb_build_object(
      'referrers', (
        select coalesce(jsonb_agg(jsonb_build_object('host', host, 'visits', n) order by n desc, host), '[]'::jsonb)
          from (select coalesce(props->>'referrer', '') as host, count(*) as n
                  from visits group by 1 order by 2 desc, 1 limit 10) r
      ),
      'pages', (
        select coalesce(jsonb_agg(jsonb_build_object('page', page, 'visits', n) order by n desc, page), '[]'::jsonb)
          from (select coalesce(page, 'other') as page, count(*) as n from visits group by 1) p
      ),
      'standalone', (select count(*) from visits where props->>'standalone' = 'true')
    ),
    'health', jsonb_build_object(
      'byKind', (
        select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'count', n) order by n desc, kind), '[]'::jsonb)
          from (select coalesce(props->>'kind', 'unknown') as kind, count(*) as n
                  from ev where name = 'error' group by 1) k
      ),
      'top', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'kind', kind, 'message', message, 'gameId', game_id, 'count', n, 'lastSeen', last_seen
               ) order by n desc, last_seen desc), '[]'::jsonb)
          from (select coalesce(props->>'kind', 'unknown') as kind,
                       coalesce(props->>'message', '') as message,
                       game_id, count(*) as n, max(at) as last_seen
                  from ev where name = 'error'
                 group by 1, 2, 3 order by 4 desc, 5 desc limit 15) t
      )
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_dashboard(integer, text) from public, anon;
grant execute on function public.admin_dashboard(integer, text) to authenticated, service_role;

create function public.account_exists(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users where lower(email) = lower(p_email));
$$;

revoke all on function public.account_exists(text) from public, anon, authenticated;
grant execute on function public.account_exists(text) to service_role;
