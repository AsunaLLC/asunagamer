-- Who may open a past day, decided on the server.
--
-- The site's Pages Function (apps/web/edge/lock.ts) serves past days and the
-- random game's levels only after asking the database. Premium is
-- is_premium(). Without it, a player keeps the days they finished, but a
-- result row alone proves nothing: merge_results() stores what the browser
-- says. So each row also records two things only the database sets:
--
--   first_synced_at  when the row first arrived. Inside the day's own free
--                    window, the player could open that day anyway.
--   keeps_access     the player had Premium when it arrived.
--
-- Nothing here depends on how is_premium() decides.

alter table public.results
  add column first_synced_at timestamptz not null default now(),
  add column keeps_access    boolean     not null default false;

update public.results set first_synced_at = synced_at;

-- Same as 20261217000000_results_by_puzzle.sql, plus keeps_access. A later
-- merge never moves first_synced_at.
create or replace function public.merge_results(rows jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  has_premium boolean := public.is_premium();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 1000 then
    raise exception 'rows must be an array of at most 1000 results';
  end if;

  insert into public.results as r
    (user_id, puzzle_id, game_id, puzzle_number, slot, game_title, outcome, tries, max_tries,
     share_body, score_label, score, perfect, completed_at, keeps_access)
  select distinct on (x.puzzle_id)
    uid, x.puzzle_id, x.game_id, x.puzzle_number, x.slot, x.game_title, x.outcome, x.tries, x.max_tries,
    x.share_body, x.score_label, x.score, x.perfect, x.completed_at, has_premium
  from jsonb_to_recordset(rows) as x(
    puzzle_id text, game_id text, puzzle_number integer, slot smallint, game_title text, outcome text,
    tries smallint, max_tries smallint, share_body text, score_label text, score smallint, perfect boolean,
    completed_at timestamptz
  )
  order by x.puzzle_id, x.completed_at
  on conflict (user_id, puzzle_id) do update set
    game_id       = excluded.game_id,
    puzzle_number = excluded.puzzle_number,
    slot          = excluded.slot,
    game_title    = excluded.game_title,
    outcome       = excluded.outcome,
    tries         = excluded.tries,
    max_tries     = excluded.max_tries,
    share_body    = excluded.share_body,
    score_label   = excluded.score_label,
    score         = excluded.score,
    perfect       = excluded.perfect,
    completed_at  = excluded.completed_at,
    synced_at     = now()
  -- Earliest finish wins: a later replay never overwrites the first result.
  where excluded.completed_at < r.completed_at;

  -- A subscriber playing a puzzle they already had a row for keeps it too.
  if has_premium then
    update public.results r
       set keeps_access = true
      from jsonb_to_recordset(rows) as x(puzzle_id text)
     where r.user_id = uid and r.puzzle_id = x.puzzle_id and not r.keeps_access;
  end if;
end;
$$;

revoke execute on function public.merge_results(jsonb) from public, anon;
grant execute on function public.merge_results(jsonb) to authenticated;

-- May the signed-in player open the past day holding `puzzle_ids`, which was
-- free from `free_from` until `free_until`? The Pages Function supplies all
-- three. A player calling this directly learns only what they already know.
create function public.can_open_day(puzzle_ids text[], free_from timestamptz, free_until timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_premium() or exists (
    select 1
      from public.results r
     where r.user_id = auth.uid()
       and r.puzzle_id = any (puzzle_ids)
       and (r.keeps_access or (r.first_synced_at >= free_from and r.first_synced_at < free_until)));
$$;

revoke execute on function public.can_open_day(text[], timestamptz, timestamptz) from public, anon;
grant execute on function public.can_open_day(text[], timestamptz, timestamptz) to authenticated;

-- The backup for today's puzzles. If the Pages Function can't answer (its
-- free daily quota ran out, say), the site loads an encrypted copy of today
-- from its static files and asks here for the key. The key exists only while
-- the day is free, by this database's clock, so a copy of an ended or later
-- day stays unreadable.
--
-- The key is HMAC-SHA256('day:<n>', secret). The secret lives in Vault as
-- `day_key_secret` and matches the DAY_KEY_SECRET the site was built with
-- (docs/premium-lock.md). Days count from EPOCH_DATE in Seattle
-- (packages/core/src/day.ts), ten minutes of grace either side.
create function public.free_day_key(day integer)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(extensions.hmac('day:' || day, s.decrypted_secret, 'sha256'), 'base64')
    from vault.decrypted_secrets s
   where s.name = 'day_key_secret'
     and day between ((now() - interval '10 minutes') at time zone 'America/Los_Angeles')::date - date '2026-12-16' + 1
                 and ((now() + interval '10 minutes') at time zone 'America/Los_Angeles')::date - date '2026-12-16' + 1;
$$;

revoke execute on function public.free_day_key(integer) from public;
grant execute on function public.free_day_key(integer) to anon, authenticated;
