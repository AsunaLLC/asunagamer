-- The event table and its three indexes share 100 MiB (about one fifth of the
-- free project's 500 MB), leaving room for accounts, results and feedback.
-- A representative event plus indexes used about 336 physical bytes in
-- PostgreSQL (PGlite); 250k/day cannot be retained for 90 days here.
-- Refuse new notes at this physical cap, not play.
alter table public.event_ingest_limits
  add column storage_limit bigint not null default 104857600 check (storage_limit > 0),
  add column storage_bytes bigint not null default 0 check (storage_bytes >= 0),
  add column storage_checked_at timestamptz,
  add column storage_rejected_total bigint not null default 0 check (storage_rejected_total >= 0),
  add column storage_last_rejected_at timestamptz;

create or replace function public.log_events(events jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  kept integer := 0;
  remaining integer;
  attempted integer;
  index integer := 0;
  hour_limit constant integer := 100000;
  day_limit constant integer := 250000;
  batch_limit constant integer := 25;
  byte_limit constant integer := 16384;
  hour_start timestamptz := date_trunc('hour', now());
  day_start date := (now() at time zone 'UTC')::date;
  quota public.event_ingest_limits%rowtype;
  reason text;
begin
  if events is null or jsonb_typeof(events) <> 'array' or jsonb_array_length(events) > batch_limit
     or octet_length(events::text) > byte_limit then
    return 0;
  end if;
  attempted := jsonb_array_length(events);
  if attempted = 0 then return 0; end if;

  select * into quota from public.event_ingest_limits where singleton for update;
  if quota.hour_start <> hour_start then
    quota.hour_start := hour_start;
    quota.hour_kept := 0;
  end if;
  if quota.day_start <> day_start then
    quota.day_start := day_start;
    quota.day_kept := 0;
  end if;
  -- O(indexes), not a scan of rows. At 90% of the cap, recheck each second
  -- to bound the overshoot; elsewhere five seconds is enough.
  if quota.storage_checked_at is null or
     quota.storage_checked_at <= now() - interval '5 seconds' or
     (quota.storage_bytes >= quota.storage_limit * 0.9 and quota.storage_checked_at <= now() - interval '1 second') then
    quota.storage_bytes := pg_catalog.pg_total_relation_size('public.events'::regclass);
    quota.storage_checked_at := now();
  end if;

  if quota.storage_bytes >= quota.storage_limit then
    quota.rejected_total := quota.rejected_total + attempted;
    quota.storage_rejected_total := quota.storage_rejected_total + attempted;
    quota.storage_last_rejected_at := now();
    update public.event_ingest_limits
       set storage_bytes = quota.storage_bytes, storage_checked_at = quota.storage_checked_at,
           rejected_total = quota.rejected_total, storage_rejected_total = quota.storage_rejected_total,
           storage_last_rejected_at = quota.storage_last_rejected_at
     where singleton;
    return 0;
  end if;

  remaining := greatest(0, least(hour_limit - quota.hour_kept, day_limit - quota.day_kept));
  for e in select value from jsonb_array_elements(events) loop
    index := index + 1;
    if kept >= remaining then
      reason := case when quota.day_kept + kept >= day_limit then 'day limit' else 'hour limit' end;
      quota.rejected_total := quota.rejected_total + attempted - index + 1;
      quota.last_rejected_at := now();
      quota.last_rejected_reason := reason;
      exit;
    end if;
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
    exception when data_exception or integrity_constraint_violation or raise_exception then
      null;
    end;
  end loop;

  update public.event_ingest_limits
     set hour_start = quota.hour_start, hour_kept = quota.hour_kept + kept,
         day_start = quota.day_start, day_kept = quota.day_kept + kept,
         rejected_total = quota.rejected_total, last_rejected_at = quota.last_rejected_at,
         last_rejected_reason = quota.last_rejected_reason, storage_bytes = quota.storage_bytes,
         storage_checked_at = quota.storage_checked_at
   where singleton;
  return kept;
end;
$$;

revoke all on function public.log_events(jsonb) from public;
grant execute on function public.log_events(jsonb) to anon, authenticated;

-- Keep the old reason fields for hourly/daily quotas: older deployed dashboards
-- still accept them. Physical rejections have their own reason and counters.
create or replace function public.event_ingest_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  bytes bigint := pg_catalog.pg_total_relation_size('public.events'::regclass);
begin
  if not (public.is_dev() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'hourLimit', 100000,
      'dayLimit', 250000,
      'hourKept', case when hour_start = date_trunc('hour', now()) then hour_kept else 0 end,
      'dayKept', case when day_start = (now() at time zone 'UTC')::date then day_kept else 0 end,
      'rejectedTotal', rejected_total,
      'lastRejectedAt', last_rejected_at,
      'lastRejectedReason', last_rejected_reason,
      'storageLimit', storage_limit,
      'storageBytes', bytes,
      'storageFull', bytes >= storage_limit,
      'storageRejectedTotal', storage_rejected_total,
      'storageLastRejectedAt', storage_last_rejected_at,
      'storageReason', case when bytes >= storage_limit then 'storage limit' else null end
    ) from public.event_ingest_limits where singleton
  );
end;
$$;

revoke all on function public.event_ingest_status() from public, anon;
grant execute on function public.event_ingest_status() to authenticated, service_role;

-- Cleanup still runs when writes are refused. Reset the cheap cached size so
-- the next call can see any pages reclaimed by a vacuum. Existing rollup logic
-- is unchanged; raw notes older than 90 days are never needed for daily totals.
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
         env, name, coalesce(page, ''), coalesce(mode, ''), coalesce(game_id, ''),
         count(*),
         count(*) filter (where name = 'puzzle_finish' and props->>'outcome' = 'won'),
         count(*) filter (where name = 'puzzle_finish' and props->>'perfect' = 'true'),
         coalesce(sum((props->>'score')::integer) filter (where name = 'puzzle_finish'), 0),
         coalesce(sum((props->>'ms')::integer) filter (where name = 'puzzle_load'), 0)
    from public.events
   where at >= (((now() at time zone 'America/Los_Angeles')::date - 1) at time zone 'America/Los_Angeles')
   group by 1, 2, 3, 4, 5, 6;

  delete from public.events where at < now() - interval '90 days';
  update public.event_ingest_limits set storage_checked_at = null where singleton;
$$;

revoke all on function public.rollup_events() from public, anon, authenticated;

-- Plain VACUUM reuses freed pages but does not shrink a heap when live rows
-- remain at its end. A daily FULL vacuum compacts the capped 100 MiB table and
-- indexes so physical space is returned and new notes can resume. The lock is
-- on events only; play, sign-in and saved results use separate tables. A
-- separate, single-statement pg_cron job keeps VACUUM outside a transaction.
select cron.schedule('compact-events', '17 4 * * *', $$vacuum (full, analyze) public.events$$);
