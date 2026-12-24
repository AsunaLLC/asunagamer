-- Anonymous events are insert-only; bound each call and the whole project so a
-- guest cannot fill the database. The counters hold no source, IP or player id.
create table public.event_ingest_limits (
  singleton             boolean primary key default true check (singleton),
  hour_start            timestamptz not null default date_trunc('hour', now()),
  hour_kept             integer not null default 0 check (hour_kept >= 0),
  day_start             date not null default (now() at time zone 'UTC')::date,
  day_kept              integer not null default 0 check (day_kept >= 0),
  rejected_total        bigint not null default 0 check (rejected_total >= 0),
  last_rejected_at      timestamptz,
  last_rejected_reason  text check (last_rejected_reason in ('hour limit', 'day limit'))
);

alter table public.event_ingest_limits enable row level security;
revoke all on public.event_ingest_limits from anon, authenticated;
insert into public.event_ingest_limits (singleton) values (true);

-- 100k/hour covers a large launch spike; 250k/day bounds sustained ingestion.
-- The web batches at most 25 notes and 16 KiB. Invalid notes stay best effort.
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
      -- Malformed notes are skipped; they never affect play or the quota.
      null;
    end;
  end loop;

  update public.event_ingest_limits
     set hour_start = quota.hour_start, hour_kept = quota.hour_kept + kept,
         day_start = quota.day_start, day_kept = quota.day_kept + kept,
         rejected_total = quota.rejected_total, last_rejected_at = quota.last_rejected_at,
         last_rejected_reason = quota.last_rejected_reason
   where singleton;
  return kept;
end;
$$;

revoke all on function public.log_events(jsonb) from public;
grant execute on function public.log_events(jsonb) to anon, authenticated;

-- Admin-only visibility: this is a project-wide quota, not per player. The
-- dashboard can flag incomplete stats without ever exposing source identities.
-- The admin Edge Function may read it with service role after checking the caller.
create function public.event_ingest_status()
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
  return (
    select jsonb_build_object(
      'hourLimit', 100000,
      'dayLimit', 250000,
      'hourKept', case when hour_start = date_trunc('hour', now()) then hour_kept else 0 end,
      'dayKept', case when day_start = (now() at time zone 'UTC')::date then day_kept else 0 end,
      'rejectedTotal', rejected_total,
      'lastRejectedAt', last_rejected_at,
      'lastRejectedReason', last_rejected_reason
    ) from public.event_ingest_limits where singleton
  );
end;
$$;

revoke all on function public.event_ingest_status() from public, anon;
grant execute on function public.event_ingest_status() to authenticated, service_role;
