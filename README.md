# asunagamer: Purrhaps

One shared guessing game a day, for everyone, hosted by a smug cat who is
usually wrong. Every player in the world gets the
same puzzle, with a limited number of tries, in the spirit of daily word, map and
number games. The puzzle day is Seattle's: a new puzzle unlocks for everyone at
midnight Pacific time.

It is built as a **platform**: the site is a host shell, and each day's game
is a separate sandboxed bundle that talks to the host through a small SDK.
**Every day is three puzzles** written by Mewtex (for now with the
`mewtex-daily` skill, run by hand), played in order. A game can come back on a
later day, but never with an answer or content it has used before. Days join a
queue in `content/daily/` and are numbered automatically, in order, from #1.
Days past the end of the queue show "not ready yet". Finish all three to keep
your streak; the day shares as one combined card.

## Quick start

Requirements: Node 22+ and pnpm 9 (`npm i -g pnpm@9`).

```sh
pnpm install
pnpm dev        # http://localhost:3000, Next.js dev server
```

Production-like local deployment (static export, served the way GitHub Pages serves it):

```sh
pnpm start      # build everything, then serve apps/web/out on http://localhost:3000
```

To check the GitHub Pages base path locally:

```sh
NEXT_PUBLIC_BASE_PATH=/asunagamer pnpm build
node scripts/serve-static.mjs apps/web/out --port 3000 --base /asunagamer
# http://localhost:3000/asunagamer/
```

`/` is the landing page with today's three puzzles and your streak; `/games/`
lists all published days; a puzzle is played at `/play/?p=<1|2|3>` (plus
`n=<puzzleNumber>` when launched from the browser of days). Without `p`, the
play page opens the next unfinished puzzle. The landing page's **Random game**
spins for a random game and one of its levels (`content/levels/`), played at
`/spin/?game=<id>&level=<level>`. Spin results stay apart from daily results,
streaks and stats.

**Temporary development aid:** the landing page's **Browse all games** link opens
`/all-games/`, which lists every game in the published days with a link to each
of its puzzles. Those links add `unlock=1`, so any puzzle opens without
finishing the day's earlier ones. Remove it with `apps/web/src/app/all-games/`,
`GameIndex.tsx`, `parseUnlockAll` in `apps/web/src/lib/day.ts`, the link in
`Landing.tsx` and its CSS in `globals.css`.

**Temporary publish-all mode:** `scripts/assemble-cdn.ts` currently disables the
1-day `PUBLISH_AHEAD_DAYS` cutoff (`PUBLISH_ALL_SCHEDULED = true`) so every
queued game in `content/daily/` is published together and playable via
`/games/`. Pass `pnpm assemble --through <n>` to cap publication explicitly.

**Temporary unlocked queue:** removing a game shifts every later day earlier,
including days already played. Lock published days before a real launch (see
`content/README.md`).

## Your local profile

A guest name and cat avatar are created in this browser on first visit.
Select your avatar or name to change either one. Existing Seattle-day scores
and unfinished boards stay in the same `ResultStore`; no sign-in is required.
**Stats & history** includes every finished puzzle, with totals, tiers, and each
puzzle's score. The browser of days shows each day's progress. Each puzzle can be
finished once, so its first result is also its best. Daily streaks (a day counts
once all three puzzles are finished) and yesterday's read-only comparison use
only the current queue through today.

Clearing browser data removes local progress; if storage is blocked, changes
only last until reload. With an account, finished results sync across devices.

**Storage schema and swap point:** `apps/web/src/lib/storage.ts` supplies the
`KeyValueStore` used by `ResultStore` in `packages/core/src/results.ts`.
`dg:v3:results` maps puzzle ids to validated results (including original puzzle
number, slot and completion time); `dg:v3:state:<puzzleId>` holds each board as
JSON. A game's first puzzle has its game id as puzzle id; a returning game's
later puzzles are `<gameId>@<queued time>` (assigned by `scheduleDays`), so
results never collide and survive queue changes. The store reads old
`dg:v2:results` and associates a `dg:v2:state:<n>` board only with its recorded
`dg:v2:game:<n>` owner or matching historical result (each a game's first puzzle).
New writes use v3 without deleting v2. Unidentified boards stay untouched.
Profile and social keys remain `dg:v2:profile` and `dg:v2:social:<profileId>`.
The profile's `avatar` is a cat ID from `apps/web/src/lib/avatars.ts`. Older
profiles and links without one use a stable cat derived from the player ID.
Older profiles and links with the original `Guest XXXX` name for that ID show
the same generated cat name. Custom names are preserved.
For a database, replace the storage adapter with a synchronized local cache
behind the same interface; games still exchange state only through the SDK.

## Local challenges and groups

After finishing all three of today's puzzles, **Share score** includes your
scores and a challenge link carrying them. Emoji grids are only included in
copied or shared results, not displayed in the app. Earlier days share without
opening a daily challenge. Open a friend's link on the same puzzle day to save
their challenge in this browser. The app hides each of their scores until you
finish that puzzle. **Add friend** keeps them in your standings (one per
puzzle); **Head-to-head** compares puzzles with both results on file.

Create a group under **Friends & groups** and exchange **Share invite** links.
Joining adds the inviter to your local group, not a live roster. Send an invite
back to be added on their device. Swap challenge links each day to update scores.
Wins rank by fewest tries, losses tie and missing scores have no rank.

Links contain your display name, cat avatar and random profile ID plus either the
group ID and name or the day's puzzles and scores. Anyone with the link can read it;
scores are not verified. Friends and groups are specific to a profile in this browser.

## Checks

```sh
pnpm check      # typecheck + unit tests + full build
pnpm e2e        # Playwright against the built site (run `pnpm build` first;
                # first time: pnpm --filter @purrhaps/web exec playwright install chromium)
```

## How it fits together

```
apps/web            Next.js host shell (static export). `/` landing page, `/play/` game page, `/spin/` random game:
                    picks the puzzle number, loads the manifest, runs the game iframe,
                    owns stats/streaks/share.
packages/core       Puzzle numbering, manifest contract, results & stats (no DOM, no React).
packages/sdk        Host↔game postMessage protocol: game side + host side.
packages/theme      Purrhaps brand kit: design tokens, font, mascot, voice (host + games).
packages/game-kit   Game-side DOM helpers: how-to-play intro + demo player, lives, kit.css.
games/*            One bundle per game (Vite → one self-contained index.html).
content/daily/      The puzzle queue: one <queued>.json per day of three puzzles; numbered in order.
content/levels/     Each game's level library (3+ levels) for the home page's random spin.
scripts/            assemble-cdn.ts (validates content, publishes games + daily manifests),
                    mewtex.ts (status/check for the mewtex-daily skill),
                    serve-static.mjs (local GitHub Pages-like server).
apps/web/perf/      measure-load.ts (`pnpm measure`: how fast games open on a throttled phone).
```

A day works like this:

1. The host computes the **puzzle number** from the current date in Seattle (`America/Los_Angeles`; #1 = 2026-12-16).
2. It fetches `cdn/daily/{n}/manifest.json`, which lists the day's three puzzles: each names a game bundle and carries its puzzle payload.
3. For the puzzle being played (the next unfinished one, unless `?p=` picks a finished one), it loads `cdn/games/{id}/{version}/index.html` in an iframe with `sandbox="allow-scripts"` (an opaque origin, so the game cannot touch the host's storage or DOM).
4. The game says `ready`; the host answers with `init` (the puzzle, any saved state, and the brand font, so bundles don't each carry a copy).
5. The game reports state, guesses and its final result through the SDK. The host validates them, stores them in localStorage per puzzle, unlocks the next puzzle, and once all three are done offers one combined share card.

Opening a game is kept fast on purpose:

- An inline script in every page's `<head>` (`apps/web/src/lib/boot.ts`) starts
  today's manifest request before the app's JavaScript has downloaded (and, on
  `/play/`, the day's game bundles too, the one being opened first).
- Manifests and the catalog are reused from memory and `sessionStorage` for up
  to 10 minutes (Pages' own `max-age`), then rechecked in the background
  (`apps/web/src/lib/cdn.ts`).
- The landing page prefetches the next puzzle's bundle, and `/games/`
  prefetches each day's manifest and bundles when its card scrolls into view
  or is touched. Bundle paths are versioned, so the sandboxed frame reuses the
  cached copy.
- Mewtex holds the game's box while it loads, so the page never sits blank or
  jumps.

`pnpm measure` (after `pnpm build`, or `--url https://…` for the live site)
reports how long landing → play, `/games/` → game and a cold `/play/` take on a
throttled phone. Run it before and after anything that touches loading.

`pnpm assemble` generates the `cdn/` tree into `apps/web/public/cdn/` (gitignored).
That makes it part of the static site, so GitHub Pages hosts everything. The tree
has the same layout a real CDN would hold, so moving it to Azure later means
setting `NEXT_PUBLIC_CDN_BASE_URL`.

Answers are client-side by design (the same trade-off the classic daily word games
make): the manifest contains the answer. Days are published through tomorrow
(Seattle time), so tomorrow's answer is readable early by anyone who looks.

## Deployment

**Staging** is GitHub Pages: `.github/workflows/pages.yml` deploys on every
push to `main` and daily, so upcoming puzzles are always published before
midnight Seattle time. In the repository settings, Pages → Source must be
**GitHub Actions**. Staging builds show a "Staging" badge and ask search
engines not to index them.

**Production** is `https://purrhaps.io` on Cloudflare Pages:
`.github/workflows/production.yml`. To ship, open Actions → **Deploy
production** → Run workflow, and give the branch, tag or commit to promote
(default `main`). It builds and checks that commit, moves the `production`
branch to it and uploads the build. Its daily run rebuilds `production`, so new
puzzles appear without shipping unpromoted code. To roll back, run it with an
older commit.

Production setup, once:

1. The Cloudflare Pages project `purrhaps` (the first production run creates
   it, production branch `main`), with custom domains `purrhaps.io` and
   `www.purrhaps.io`.
   The domain is registered at Spaceship with its nameservers pointed at
   Cloudflare.
2. Repository secrets `CLOUDFLARE_API_TOKEN` (a token with Account →
   Cloudflare Pages → Edit) and `CLOUDFLARE_ACCOUNT_ID`.
3. Supabase redirect URLs for purrhaps.io (see Accounts below).

Note: GitHub pauses scheduled workflows in public repos after 60 days without
activity. If the site stops getting new puzzles, re-enable the workflow.

## Accounts (optional)

Players can play as guests (results stay in the browser's localStorage) or sign
in with Google, Apple or an emailed link to keep results and streaks on every
device. Accounts use [Supabase](https://supabase.com) straight from the browser,
so the site stays a static export. With no Supabase settings the site is
guest-only and shows no sign-in button (CI and e2e run this way).

How it works: finished results sync to a `results` table, one row per puzzle
(keyed by puzzle id), readable only by its owner (row-level security). Writes
go through the `merge_results` database function: per puzzle the **earliest
finish wins**,
so replaying a puzzle on a second device never overwrites the first result.
Half-played boards, the local profile, friends and groups stay on their
device. Signing out clears this device's results (they are in the account).
The schema is in `supabase/migrations/`; the merge rules are `planSync` in
`packages/core/src/sync.ts`.

### Setting it up

1. Create a Supabase project. Apply the schema with the
   [Supabase CLI](https://supabase.com/docs/guides/cli): `supabase link`, then
   `supabase db push` (or paste the migration into the SQL editor).
2. **Auth → URL configuration:** set the Site URL to the live site
   (`https://purrhaps.io`), and add redirect URLs for every place the site
   runs, ending in `/auth/callback/`: `http://localhost:3000/auth/callback/`,
   `https://purrhaps.io/auth/callback/` and the staging site
   `https://<owner>.github.io/<repo>/auth/callback/`.
3. **Auth → Providers:** enable Google (an OAuth client from Google Cloud) and
   Apple (a Services ID and key from an Apple Developer account), following
   Supabase's guide for each. Email is on by default.
4. **Auth → Email templates:** keep the `{{ .ConfirmationURL }}` link in both
   **Magic link or OTP** and **Confirm sign up**. The site does not ask for
   `{{ .Token }}`. `signInWithOtp` sets `emailRedirectTo` to the callback in
   step 2, including the Pages base path. Open the newest link in the browser
   and on the device that requested it: the Supabase client automatically
   exchanges the redirect code using the [PKCE verifier](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
   stored there. Resending is available after 60 seconds.
5. **Auth → SMTP:** before launch, connect an email provider (Resend, Postmark
   or similar). Supabase's built-in email is rate-limited and meant for testing.
6. Give the site the project URL and publishable key. Locally, in
   `apps/web/.env.local`:
   ```sh
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   For the deployed sites (staging and production), add repository variables `SUPABASE_URL` and
   `SUPABASE_PUBLISHABLE_KEY`. Both values are public by design; never put the
   secret (service role) key in the site.
7. **Invite players to sign in** once a method works for everyone (step 5, or
   Google): set the repository variable `ACCOUNT_PROMPTS` to `on` (locally,
   `NEXT_PUBLIC_ACCOUNT_PROMPTS=on`). That shows guests with a streak of 2+
   days a "save my streak" card that "Not now" hides for a week on that
   device. Sign-in itself always lives in the profile (a Sign in section at
   the top for guests) and the results dialogs; the header never has its own
   Sign in button.

## Adding a game

See [docs/creating-a-game.md](docs/creating-a-game.md).

## Writing a day

Run the `mewtex-daily` skill (`/mewtex-daily` in Claude Code). It reads
`pnpm mewtex status`, picks three eligible games from different mechanic
families, writes new content for each, and validates the day with
`pnpm mewtex check`. See [content/README.md](content/README.md) for the format.

## Playtest feedback

Every game counts as a keep unless a tester flags it. The results screen has a
small "Something off? Tell us" control; what testers flag arrives as prefilled GitHub
issues, and `pnpm feedback` summarizes them per game. See
[docs/playtest-feedback.md](docs/playtest-feedback.md).
