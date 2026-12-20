-- Usage and health events: adoption, traffic and errors for the dashboard.
--
-- Anonymous by design. An event carries no user id, device id, IP address or
-- free text from the player: only which page or puzzle, what happened, and a
-- few numbers. The web app sends them in batches through log_events(); nobody
-- can read them through the API (no select policy), only the dashboard, which
-- connects with the service role or as the database owner.
--
-- Raw events are kept 90 days. Every night, after the Pacific puzzle day ends,
-- rollup_events() folds the last two puzzle days into event_daily (kept
-- forever, a few hundred rows a day) and deletes raw rows older than that.

create table public.events (
  id            bigint      generated always as identity primary key,
  at            timestamptz not null default now(),
  env           text        not null check (env in ('production', 'staging')),
  name          text        not null check (name in (
                  'visit', 'puzzle_load', 'puzzle_start', 'puzzle_finish', 'day_complete',
                  'share', 'sign_in_start', 'sign_in', 'checkout_start', 'error')),
  page          text        check (page in ('landing', 'play', 'spin', 'games', 'auth', 'other')),
  mode          text        check (mode in ('daily', 'spin')),
  puzzle_number integer     check (puzzle_number between 1 and 100000),
  slot          smallint    check (slot between 1 and 9),
  game_id       text        check (game_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(game_id) <= 64),
  puzzle_id     text        check (puzzle_id ~ '^[A-Za-z0-9@/:._-]+$' and char_length(puzzle_id) <= 120),
  -- Small numbers and flags that belong to one event, checked by event_props().
  props         jsonb       not null default '{}' check (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 1024)
);

create index events_at on public.events (at);
create index events_name_at on public.events (name, at);

alter table public.events enable row level security;
-- No policies: the API can neither read nor write the table directly.

-- One row per puzzle day (Seattle time), deployment, event, page and game.
create table public.event_daily (
  day        date     not null,
  env        text     not null,
  name       text     not null,
  page       text     not null default '',
  mode       text     not null default '',
  game_id    text     not null default '',
  -- How many events.
  n          bigint   not null,
  -- puzzle_finish only: wins, perfect scores and the sum of scores (for averages).
  wins       bigint   not null default 0,
  perfects   bigint   not null default 0,
  score_sum  bigint   not null default 0,
  -- puzzle_load only: the sum of load times in ms (for averages).
  ms_sum     bigint   not null default 0,
  primary key (day, env, name, page, mode, game_id)
);

alter table public.event_daily enable row level security;
-- No policies: dashboard only.

-- An event's props, rebuilt from the keys we know with their types and
-- ranges checked. Anything else is dropped; a wrong type or range raises, and
-- log_events() then skips the event. See EventProps in apps/web/src/lib/events.ts.
create function public.event_props(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  o jsonb;
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return '{}'::jsonb;
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'props must be an object';
  end if;
  o := jsonb_strip_nulls(jsonb_build_object(
    'outcome',    p->>'outcome',
    'perfect',    (p->'perfect')::boolean,
    'score',      (p->'score')::integer,
    'tries',      (p->'tries')::integer,
    'maxTries',   (p->'maxTries')::integer,
    'ms',         (p->'ms')::integer,
    'returning',  (p->'returning')::boolean,
    'streak',     (p->'streak')::integer,
    'days',       (p->'days')::integer,
    'standalone', (p->'standalone')::boolean,
    'referrer',   p->>'referrer',
    'provider',   p->>'provider',
    'kind',       p->>'kind',
    'message',    p->>'message'
  ));
  if not coalesce(o->>'outcome' in ('won', 'lost'), true)
     or not coalesce((o->>'score')::integer between 0 and 100, true)
     or not coalesce((o->>'tries')::integer between 0 and 1000, true)
     or not coalesce((o->>'maxTries')::integer between 1 and 1000, true)
     or not coalesce((o->>'ms')::integer between 0 and 600000, true)
     or not coalesce((o->>'streak')::integer between 0 and 100000, true)
     or not coalesce((o->>'days')::integer between 0 and 100000, true)
     or not coalesce(o->>'referrer' ~ '^[a-z0-9.-]{1,100}$', true)
     or not coalesce(o->>'provider' in ('google', 'apple', 'email'), true)
     or not coalesce(o->>'kind' in ('game', 'manifest', 'script', 'promise', 'save', 'sync', 'checkout', 'sign_in'), true)
     or not coalesce(char_length(o->>'message') <= 200, true) then
    raise exception 'props out of range';
  end if;
  return o;
end;
$$;

-- Called by the web app (publishable key, signed in or not) with a JSON array
-- of events. Invalid events are dropped, not raised: a bad batch must never
-- break a page, and it tells an attacker nothing. At most 50 per call.
create function public.log_events(events jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  kept integer := 0;
begin
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > 50 then
    return 0;
  end if;
  for e in select value from jsonb_array_elements(events) loop
    begin
      insert into public.events (env, name, page, mode, puzzle_number, slot, game_id, puzzle_id, props)
      values (
        e->>'env',
        e->>'name',
        e->>'page',
        e->>'mode',
        (e->>'puzzleNumber')::integer,
        (e->>'slot')::smallint,
        e->>'gameId',
        e->>'puzzleId',
        public.event_props(e->'props')
      );
      kept := kept + 1;
    exception when others then
      -- A malformed event: skip it and keep the rest of the batch.
      null;
    end;
  end loop;
  return kept;
end;
$$;

revoke all on function public.log_events(jsonb) from public;
grant execute on function public.log_events(jsonb) to anon, authenticated;

-- Fold the last two puzzle days into event_daily (idempotent: it recomputes
-- those days), then drop raw events older than 90 days.
create function public.rollup_events()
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
   where at >= (((now() at time zone 'America/Los_Angeles')::date - 1) at time zone 'America/Los_Angeles')
   group by 1, 2, 3, 4, 5, 6;

  delete from public.events where at < now() - interval '90 days';
$$;

revoke all on function public.rollup_events() from public, anon, authenticated;

-- Hourly, so today's row stays fresh enough for a dashboard; it only touches
-- today and yesterday.
create extension if not exists pg_cron;
select cron.schedule('rollup-events', '7 * * * *', $$select public.rollup_events()$$);
