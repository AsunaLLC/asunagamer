# Playtest feedback

The human feedback loop for deciding which games are fun. **Every game counts as a
keep unless someone flags it.** User, 2026-12-16: "ok for feedback, let's assume
keep and only provide feedback if it is at all negative". Testers only speak up
when something is off; what they send from the site lands in a small Supabase
table (manual reports can still be GitHub issues), and `pnpm feedback` turns both
into a per-game summary that the game ledger (and later an agent reviewer) can use.

## Where it shows

Wherever Supabase is configured (`NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`): staging and production (purrhaps.io)
alike. Without Supabase (local and CI builds) the site renders none of it: no
control, no panel, no gap. One flag decides it: `FEEDBACK_ENABLED` in
`apps/web/src/lib/config.ts`.

The e2e specs follow the build: with Supabase configured (`apps/web/.env.local`,
which `e2e/fixtures.ts` reads as `ACCOUNTS_BUILD`) the panel is there and sends
(the insert is stubbed: a failure, then success, then locked), otherwise it is
absent. CI builds guest-only, so run the feedback specs locally against a build
made with `.env.local` in place; the network is stubbed either way.

## Sending feedback (players and testers)

1. Finish any game: today's puzzle, one from `/games/`, or a random spin.
2. If anything about it was off, press **Something off? Tell us** on the results
   screen (it stays collapsed otherwise). Pick what's wrong (Not fun, Confusing
   rules, Too easy, Too hard, Bugs or controls, Feels like a clone, Too long;
   any number), choose **Fix it** (the default) or **Cut the game**, and add a note
   (up to 500 characters) if you like. Answers are saved on the device as you tap,
   so you can come back to them.
3. Press **Send**. It goes to the Purrhaps team only, not to a public page. A
   device sends once per puzzle (or spin level); after that the answers stay as
   sent. If it can't be sent (offline, too much feedback at once, or the table
   isn't there yet), the panel says so and keeps the answers to try again.

Send needs at least one problem or a note. No GitHub account is needed.

## The feedback table

`supabase/migrations/20261221120000_feedback.sql`. One table, no Edge Function,
built to stay inside the free tier. A row is:

- `build` (`production` or `staging`), `game_id`, `game_version`, and `puzzle_id`:
  the daily puzzle id (`<game-id>` or `<game-id>@<queued>`) or a random spin level
  (`<game-id>/<level-id>`);
- `problems` (from the fixed list), `verdict` (`fix` or `cut`) and `comment`
  (optional, at most 500 characters);
- `user_id` when the player is signed in, set by the database from `auth.uid()`
  (deleting the account deletes their rows), and `created_at`.

Nothing else: no IP address, user agent, device id, board or puzzle payload.

- **Access:** the site (publishable key) can only insert, and only those answer
  columns; nobody can read, change or delete rows through the API. Read them in
  the Supabase dashboard (Table editor, `feedback`) or with `pnpm feedback`.
- **Abuse limits:** the site sends one per puzzle per device. In the database, a
  trigger turns away a signed-in player's 11th row in an hour, and everyone's 21st
  in a minute or 501st in a day, so a flood can't fill the database. Checks on
  every column reject anything else. A CAPTCHA (Cloudflare Turnstile) is the next
  step if floods get past this; it needs a server-side check (an Edge Function).
- **Retention:** a nightly pg_cron job (`feedback-retention`) deletes rows older
  than 180 days. To do it by hand:
  `delete from public.feedback where created_at < now() - interval '180 days';`
- **Size:** a row is about half a kilobyte, so even 100 a day for 180 days is
  under 10 MB. The daily cap bounds the worst case at roughly 500 rows a day.

The migration is applied centrally (the session that owns live Supabase config
runs `supabase db push`). Until it is, Send shows its error state and nothing
else on the results screen changes.

## Manual reports (GitHub issues)

Anyone can still file the "Game feedback (playtest)" issue form on
`AsunaLLC/asunagamer` by hand; issues are public, so keep notes spoiler-light. An
issue carries the same answers ("What's off?", "Fix or cut?", the note) plus the
game id, title and version, puzzle number or "Random spin level", outcome, result
line, score and site commit. The form applies the `feedback` label, and
`.github/workflows/feedback-labels.yml` adds `game:<id>` from the "Game id" field
when that id is a real game (`games/<id>/` exists, so nobody can mint arbitrary
labels).

## Reading it back

```sh
pnpm feedback                   # flagged games, then the implicit keeps (table + issues)
pnpm feedback --source supabase # only the feedback table (github: only issues)
pnpm feedback --markdown        # table + tester notes
pnpm feedback --json            # GameFeedbackSummary[] for every published game
pnpm feedback --ledger          # { "<game-id>": "Playtest: ..." } for flagged games only
pnpm ledger --sync-feedback     # write those lines into docs/game-ledger.json (statuses unchanged)
pnpm feedback --game time-warp  # one game
```

The table is read with the service-role key from your local environment
(`SUPABASE_SERVICE_ROLE_KEY`, or `SUPABASE_SECRET_KEY`), never committed. Without
it, the logged-in Supabase CLI (`npx supabase login`) fetches the key into memory
for the run. The project URL comes from `SUPABASE_URL`, else the repository's
`SUPABASE_URL` variable. `--rows <file>` reads saved rows instead.

Issues need the GitHub CLI (`gh auth login`). `--input <file>` reads saved
`gh issue list --json number,body,url,createdAt,author` output instead. If one
source can't be read, the summary says so and shows the other. The list
of published games comes from the live site's catalog (`--catalog <url|file>` to
override; it falls back to `content/daily/`), so a game nobody flagged shows up as
**implicitly kept**.

For each flagged game it reports: reports (one per tester, their latest: a GitHub
login or a signed-in player; each guest row counts on its own), versions reported
on, how often each problem was picked, the Fix / Cut tally with the leaning verdict
(`Split` on a tie), issue numbers and row ids, and every note. Players sent table
comments privately, so `--ledger` (whose lines get committed) quotes only GitHub
issue notes. `--ledger` lists only flagged games, so `pnpm ledger --sync-feedback` drops a game's old `Playtest:` line
once it is no longer flagged. Tester verdicts are input, not the decision: see
"Feedback loop" in [game-ledger.md](game-ledger.md) for how a summary becomes a
ledger change.

## Changing the form

The panel's choices are `FEEDBACK_PROBLEMS` and `VERDICTS` in
`packages/core/src/feedback.ts`; the table's checks list the same values, so a new
problem needs a migration too (`feedbackRow()` builds the row). The issue form and
its parser share `FEEDBACK_FIELDS` and `PROBLEM_LABELS` (field ids are the URL
prefill keys; labels are the `### ` headings in the issue body). Change
`.github/ISSUE_TEMPLATE/game-feedback.yml` and `FEEDBACK_FIELDS` together;
`feedback.test.ts` fails if they drift. The form uses text inputs rather than
dropdowns or checkboxes because GitHub only prefills text fields from the URL.
