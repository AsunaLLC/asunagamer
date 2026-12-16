-- Purrhaps accounts: one row per finished game per player.
--
-- Rows are keyed by game id, not puzzle number: a game is played on exactly
-- one day, while (pre-launch) a puzzle number can move to another game.
-- Players read their own rows directly (row-level security). All writes go
-- through merge_results(), which applies the earliest-finish-wins rule.

create table public.results (
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  game_id       text        not null check (game_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(game_id) <= 64),
  puzzle_number integer     not null check (puzzle_number >= 1),
  outcome       text        not null check (outcome in ('won', 'lost')),
  tries         smallint    not null,
  max_tries     smallint    not null check (max_tries between 1 and 100),
  share_body    text        not null check (char_length(share_body) <= 600),
  score_label   text                 check (char_length(score_label) <= 80),
  score         smallint             check (score between 0 and 100),
  perfect       boolean,
  completed_at  timestamptz not null,
  synced_at     timestamptz not null default now(),
  primary key (user_id, game_id),
  check (tries between 1 and max_tries)
);

alter table public.results enable row level security;

create policy "Players read their own results"
  on public.results for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- No insert, update or delete policies: clients write through the function below.

create function public.merge_results(rows jsonb)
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
    (user_id, game_id, puzzle_number, outcome, tries, max_tries, share_body, score_label, score, perfect, completed_at)
  select distinct on (x.game_id)
    uid, x.game_id, x.puzzle_number, x.outcome, x.tries, x.max_tries, x.share_body, x.score_label, x.score, x.perfect, x.completed_at
  from jsonb_to_recordset(rows) as x(
    game_id text, puzzle_number integer, outcome text, tries smallint, max_tries smallint,
    share_body text, score_label text, score smallint, perfect boolean, completed_at timestamptz
  )
  order by x.game_id, x.completed_at
  on conflict (user_id, game_id) do update set
    puzzle_number = excluded.puzzle_number,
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

-- Account deletion, required for apps with sign-in in the App Store.
-- Deleting the auth user cascades to their results.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.merge_results(jsonb) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.merge_results(jsonb) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
