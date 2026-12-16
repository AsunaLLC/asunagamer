-- Days now hold three puzzles, and a game can return with a new puzzle, so a
-- result is identified by its puzzle id (`puzzleIdOf` in @purrhaps/core):
-- the game id for a game's first puzzle, `<game-id>@<queued time>` after.
-- Also keep the slot (1..3) and the game's title at play time.

alter table public.results
  add column puzzle_id  text,
  add column slot       smallint check (slot between 1 and 3),
  add column game_title text     check (char_length(game_title) between 1 and 120);

update public.results set puzzle_id = game_id where puzzle_id is null;

alter table public.results
  alter column puzzle_id set not null,
  add constraint results_puzzle_id_check check (
    char_length(puzzle_id) <= 96
    and puzzle_id ~ '^[a-z0-9]+(-[a-z0-9]+)*(@[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z)?$'
    and split_part(puzzle_id, '@', 1) = game_id
  ),
  drop constraint results_pkey,
  add primary key (user_id, puzzle_id);

create or replace function public.merge_results(rows jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 1000 then
    raise exception 'rows must be an array of at most 1000 results';
  end if;

  insert into public.results as r
    (user_id, puzzle_id, game_id, puzzle_number, slot, game_title, outcome, tries, max_tries,
     share_body, score_label, score, perfect, completed_at)
  select distinct on (x.puzzle_id)
    uid, x.puzzle_id, x.game_id, x.puzzle_number, x.slot, x.game_title, x.outcome, x.tries, x.max_tries,
    x.share_body, x.score_label, x.score, x.perfect, x.completed_at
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
end;
$$;

revoke execute on function public.merge_results(jsonb) from public, anon;
grant execute on function public.merge_results(jsonb) to authenticated;
