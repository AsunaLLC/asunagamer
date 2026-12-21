-- Playtest feedback from the results screen ("Something off? Tell us").
--
-- One small table and no Edge Function, to stay well inside the free tier.
-- The web app inserts straight through the Data API with the publishable key
-- (signed in or not); nobody can read, change or delete rows through the API.
-- Read it in the Supabase dashboard, or with the service role (`pnpm feedback`).
--
-- A row holds what the player picked, nothing about their device: no IP, user
-- agent or screenshot. A signed-in player's rows carry their account id (set
-- here from auth.uid(), never by the client); deleting the account deletes them.
--
-- Abuse limits live here too (the trigger below): a signed-in player can send
-- at most 10 an hour, and everyone together at most 20 a minute and 500 a day,
-- so a flood can't fill the database. The site also sends at most one per
-- puzzle per device. A CAPTCHA (Turnstile) would need a server-side check, so
-- it waits until a flood gets past these. Rows older than 180 days are deleted
-- nightly.

create table public.feedback (
  id           bigint      generated always as identity primary key,
  created_at   timestamptz not null default now(),
  build        text        not null check (build in ('production', 'staging')),
  game_id      text        not null check (game_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(game_id) <= 64),
  game_version text        not null check (game_version ~ '^[0-9A-Za-z.+-]+$' and char_length(game_version) <= 32),
  -- The daily puzzle's id (`<game-id>` or `<game-id>@<queued time>`) or a
  -- random spin level (`<game-id>/<level-id>`).
  puzzle_id    text        not null check (
                 char_length(puzzle_id) <= 120
                 and puzzle_id ~ '^[a-z0-9]+(-[a-z0-9]+)*(@[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z|/[a-z0-9]+(-[a-z0-9]+)*)?$'),
  -- What's wrong, from the panel's fixed list (FEEDBACK_PROBLEMS in @purrhaps/core).
  problems     text[]      not null default '{}' check (
                 cardinality(problems) <= 7
                 and problems <@ array['not-fun', 'confusing-rules', 'too-easy', 'too-hard', 'bugs', 'clone', 'too-long']),
  verdict      text        not null default 'fix' check (verdict in ('fix', 'cut')),
  comment      text        check (char_length(comment) between 1 and 500),
  user_id      uuid        references auth.users (id) on delete cascade,
  constraint feedback_game_matches check (regexp_replace(puzzle_id, '[@/].*$', '') = game_id),
  constraint feedback_says_something check (cardinality(problems) > 0 or comment is not null)
);

create index feedback_created_at on public.feedback (created_at);
create index feedback_user_created_at on public.feedback (user_id, created_at) where user_id is not null;

alter table public.feedback enable row level security;

-- Clients may insert the answer columns and nothing else: no reads, updates or
-- deletes, and no say over id, created_at or user_id.
revoke all on table public.feedback from anon, authenticated;
grant insert (build, game_id, game_version, puzzle_id, problems, verdict, comment)
  on table public.feedback to anon, authenticated;

create policy "Anyone can send feedback as themselves"
  on public.feedback for insert
  to anon, authenticated
  with check (user_id is not distinct from (select auth.uid()));

-- Stamps the row with the sender and the time, and turns away floods. Runs as
-- the owner so it can count rows the sender can't read. The advisory lock
-- makes concurrent inserts take turns, so the caps hold exactly.
create function public.feedback_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_id := auth.uid();
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('public.feedback'));
  if new.user_id is not null and (
       select count(*) from public.feedback f
        where f.user_id = new.user_id and f.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'feedback rate limit' using hint = 'Too much feedback from this account. Try again later.';
  end if;
  if (select count(*) from public.feedback f where f.created_at > now() - interval '1 minute') >= 20
     or (select count(*) from public.feedback f where f.created_at > now() - interval '1 day') >= 500 then
    raise exception 'feedback rate limit' using hint = 'Too much feedback right now. Try again later.';
  end if;
  return new;
end;
$$;

revoke all on function public.feedback_before_insert() from public, anon, authenticated;

create trigger feedback_before_insert
  before insert on public.feedback
  for each row execute function public.feedback_before_insert();

-- Keep the table small: drop feedback older than 180 days, nightly.
create extension if not exists pg_cron;
select cron.schedule('feedback-retention', '23 4 * * *', $$delete from public.feedback where created_at < now() - interval '180 days'$$);
