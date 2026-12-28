# asunagamer: Purrhaps

One shared guessing game a day, for everyone, hosted by a smug cat who is
usually wrong. Every player in the world gets the
same puzzle, in the spirit of daily word, map and
number games. The puzzle day is Seattle's: a new puzzle unlocks for everyone at
midnight Pacific time.

It is built as a **platform**: the site is a host shell, and each day's game
is a separate sandboxed bundle that talks to the host through a small SDK.
**Every day is three puzzles** written by Mewtex (for now with the
`mewtex-daily` skill, run by hand), played in order. A game can come back on a
later day, but never with an answer or content it has used before. Days join a
queue in `content/daily/` and are numbered automatically, in order, from #1.
Puzzle content (the queue and the level libraries) lives in the private repo
AsunaLLC/purrhaps-content, checked out as the submodule `content/`, so future
answers never sit in this public repo ([docs/content.md](docs/content.md)).
Days past the end of the queue show "not ready yet". Finish all three to keep
your streak; the day shares as one short post that fits on X.

## Quick start

Requirements: Node 22+ and pnpm 9 (`npm i -g pnpm@9`).

```sh
pnpm install    # also checks out content/ (private: needs access to AsunaLLC/purrhaps-content)
pnpm dev        # http://localhost:3000, Next.js dev server
```

Without access to the content repo, `pnpm install` warns and everything that
reads puzzle content (`pnpm check`, `pnpm test`, builds, e2e) stops with a
message; the lints still run. In a new worktree, `pnpm install` (or
`pnpm content:init`) checks it out there too.

Production-like local deployment (static export, served the way the static host serves it):

```sh
pnpm start      # build everything, then serve apps/web/out on http://localhost:3000
```

Both deployments serve from the root. To check a sub-path deployment (`NEXT_PUBLIC_BASE_PATH`) locally:

```sh
NEXT_PUBLIC_BASE_PATH=/purrhaps pnpm build
node scripts/serve-static.mjs apps/web/out --port 3000 --base /purrhaps
# http://localhost:3000/purrhaps/
```

`/` is the landing page with today's three puzzles and your streak; `/games/`
lists all published days; a puzzle is played at `/play/?p=<1|2|3>` (plus
`n=<puzzleNumber>` when launched from the browser of days). Without `p`, the
play page opens the next unfinished puzzle. The landing page's **Random game**
spins for a random game and one of its levels (`content/levels/`), played at
`/spin/?game=<id>&level=<level>`. Spin results stay apart from daily results,
streaks and stats. With `NEXT_PUBLIC_PREMIUM=on`, everyone gets one free random
game a day, the same for all (`useSpinOffer` in `apps/web/src/lib/spin.ts`);
unlimited random games and All days (`/games/`) are Premium (`premiumOnlyAccess` in `apps/web/src/lib/access.ts`),
enforced on the server ([docs/premium-lock.md](docs/premium-lock.md)).

**Which days are published** depends on the build
(`packages/core/src/publish.ts`): production (purrhaps.io, and any build
without `NEXT_PUBLIC_SITE_ENV=staging`) publishes today, plus tomorrow
only in its release window (the last `RELEASE_LEAD_HOURS`, 8, before midnight
Seattle time), so no answers go out early. Staging publishes every
queued day in `content/daily/` for testing, and so do `pnpm dev`,
`pnpm build:all` and `pnpm check` (`pnpm assemble --all`). Pass
`pnpm assemble --through <n>` to cap publication explicitly.

**Temporary unlocked queue:** removing a game shifts every later day earlier,
including days already played. Lock published days before a real launch (see
`docs/content.md`).

## Your local profile

Anyone can play without signing in. When accounts are on, guests see only a
**Sign in** button in the header: the display name and cat avatar (created in
this browser) appear, and can be changed, once a player signs in. With
accounts off, every player keeps that local profile. Metric/Imperial and sound
are also in each game's "How to play" dialog, so guests keep them. Existing
Seattle-day scores and unfinished boards stay in the same `ResultStore`.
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
The local profile stays under `dg:v2:profile`.
The profile's `avatar` is a cat ID from `apps/web/src/lib/avatars.ts`. Older
profiles without one use a stable cat derived from the player ID.
Older profiles with the original `Guest XXXX` name for that ID show
the same generated cat name. Custom names are preserved.
For a database, replace the storage adapter with a synchronized local cache
behind the same interface; games still exchange state only through the SDK.

## Sharing scores

After all three puzzles are finished, **Share score** copies or shares one
spoiler-free card for the day and a plain link to the home page. Scores appear
in the text, not in the URL. The message does not include your profile.
Emoji grids appear only in copied or shared results, not in the app.

## Checks

```sh
pnpm check      # typecheck + unit tests + full build
pnpm e2e        # Playwright against the built site (run `pnpm build:all` first;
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
                    serve-static.mjs (local static server).
apps/web/perf/      measure-load.ts (`pnpm measure`: how fast games open on a throttled phone),
                    lighthouse.ts (`pnpm perf`: Lighthouse scoreboard and budgets).
```

A day works like this:

1. The host computes the **puzzle number** from the current date in Seattle (`America/Los_Angeles`; #1 = 2026-12-24).
2. It fetches `cdn/daily/{n}/manifest.json`, which lists the day's three puzzles: each names a game bundle and carries its puzzle payload.
3. For the puzzle being played (the next unfinished one, unless `?p=` picks a finished one), it loads `cdn/games/{id}/{version}/index.html` in an iframe with `sandbox="allow-scripts"` (an opaque origin, so the game cannot touch the host's storage or DOM).
4. The game says `ready`; the host answers with `init` (the puzzle, any saved state, and the brand font, so bundles don't each carry a copy).
5. The game reports state, guesses and its final result through the SDK. The host validates them, stores them in localStorage per puzzle, unlocks the next puzzle, and once all three are done offers one short share post for the day (`packages/core/src/share.ts`).

Opening a game is kept fast on purpose:

- An inline script in every page's `<head>` (`apps/web/src/lib/boot.ts`) starts
  today's manifest request before the app's JavaScript has downloaded (and, on
  `/play/`, the day's game bundles too, the one being opened first).
- Manifests and the catalog are reused from memory and `sessionStorage` for up
  to 10 minutes (Pages' own `max-age`), then rechecked in the background
  (`apps/web/src/lib/cdn.ts`).
- The landing page prefetches the next puzzle's bundle, and `/games/`
  prefetches each day's manifest and the bundle it opens on when its card
  scrolls into view, and the whole day when it is touched. Bundle paths are
  versioned, so the sandboxed frame reuses the cached copy.
- Mewtex holds the game's box while it loads, so the page never sits blank or
  jumps.

`pnpm measure` (after `pnpm build`, or `--url https://…` for the live site)
reports how long landing → play, `/games/` → game and a cold `/play/` take on a
throttled phone. Run it before and after anything that touches loading.

`pnpm perf` runs Lighthouse (mobile profile, median of 5 runs) on `/`,
`/games/`, `/play/` and the two heaviest game bundles through `/spin/`, and
writes a scoreboard with scores, Core Web Vitals, transfer sizes and the top
opportunities to `apps/web/perf/results/scoreboard.md`. CI
(`.github/workflows/lighthouse.yml`) runs it with `--assert` against
`apps/web/perf/lighthouse-budgets.json`, so a regression fails the build.

`pnpm assemble` generates the `cdn/` tree into `apps/web/public/cdn/` (gitignored).
That makes it part of the static site, so Cloudflare Pages serves everything. The tree
has the same layout a real CDN would hold, so moving it to Azure later means
setting `NEXT_PUBLIC_CDN_BASE_URL`.

With Premium on, puzzles are the exception: they are never public files. A
Cloudflare Pages Function serves today to everyone, past days and random-game
levels to Premium players, and a later day to nobody. See
[docs/premium-lock.md](docs/premium-lock.md).

Answers are client-side by design (the same trade-off the classic daily word games
make): today's manifest contains the answer, for anyone who looks. Without
Premium, a build also exposes tomorrow up to 8 hours before it starts.

## Deployment

**Staging** is `https://staging.purrhaps.io` on Cloudflare Pages (project
`purrhaps-staging`): `.github/workflows/staging.yml` deploys every push to
`main`. It publishes every queued day, and only the dev accounts can open it
(Cloudflare Access). Staging builds show a "Staging" badge and ask search
engines not to index them.

**Production** is `https://purrhaps.io` on Cloudflare Pages:
`.github/workflows/production.yml`. Scheduled runs go hourly through
tomorrow's release window (the last 8 hours before midnight Seattle time, PST
or PDT). Each asks purrhaps.io which days it serves (`pnpm release:plan`) and
deploys `main` only if a queued day is missing, so the first run in the window
ships `main` and publishes tomorrow, and a late, dropped or failed GitHub run
is covered by the next one. Every scheduled run ends with the health check,
which opens an issue if tomorrow isn't live 4 hours before midnight or if a
day is live before its window. When the problem is a day that should be live
returning 404, the health check also starts a production deploy of `main`
itself (at most one an hour, never for other failures), so one late GitHub
timer isn't enough to leave a day out. To ship sooner, open
Actions → **Deploy production** → Run workflow (default `main`), or run
`gh workflow run production.yml -f ref=main`. Each run builds and checks the
commit, uploads the build and moves the `production` branch to it, so
`production` always names what is live. To roll back, run it with an older
commit; that lasts until the next release window ships `main` again, so revert the
change on `main` too.

Production setup, once:

1. The Cloudflare Pages project `purrhaps` (the first production run creates
   it, production branch `main`), with custom domains `purrhaps.io` and
   `www.purrhaps.io`.
   The domain is registered at Spaceship with its nameservers pointed at
   Cloudflare.
2. Repository secrets `CLOUDFLARE_API_TOKEN` (a token with Account →
   Cloudflare Pages → Edit) and `CLOUDFLARE_ACCOUNT_ID`.
3. Supabase redirect URLs for purrhaps.io (see Accounts below).

Staging setup, once (same Cloudflare account and secrets; already done):

1. The Cloudflare Pages project `purrhaps-staging` (the first staging run
   creates it and attaches `staging.purrhaps.io`), and in the `purrhaps.io`
   zone a proxied `CNAME staging → purrhaps-staging.pages.dev`.
2. Cloudflare Zero Trust (team `purrhaps`) → Access: the self-hosted app
   "Purrhaps staging" for `staging.purrhaps.io`, `purrhaps-staging.pages.dev`
   and `*.purrhaps-staging.pages.dev`, with the One-time PIN login and the
   "Dev accounts" policy (Allow: the dev emails). Never put `purrhaps.io`,
   `www.purrhaps.io` or `purrhaps.pages.dev` behind Access.
3. Only then the repository variable `STAGING_ACCESS=on`: until it is, the
   staging workflow builds and checks but never uploads.
4. The staging Supabase project (Accounts → "Two projects" below).

Note: GitHub pauses scheduled workflows in public repos after 60 days without
activity. If the site stops getting new puzzles, re-enable the workflow.

## Accounts (optional)

Players can play as guests (results stay in the browser's localStorage) or sign
in with Google, Apple or an emailed code to keep results and streaks on every
device. Accounts use [Supabase](https://supabase.com) straight from the browser,
so the site stays a static export. With no Supabase settings the site is
guest-only and shows no sign-in button (CI and e2e run this way).

How it works: finished results sync to a `results` table, one row per puzzle
(keyed by puzzle id), readable only by its owner (row-level security). Writes
go through the `merge_results` database function: per puzzle the **earliest
finish wins**,
so replaying a puzzle on a second device never overwrites the first result.
Half-played boards and the local profile stay on their
device. Signing out clears this device's results (they are in the account).
The schema is in `supabase/migrations/`; the merge rules are `planSync` in
`packages/core/src/sync.ts`.

### Two projects: staging and production

Staging and production are separate Supabase projects, so staging's accounts,
results and test payments never touch production data. The code (schema,
Edge Functions, billing logic) is the same; only the configuration differs.

| | Production | Staging |
| --- | --- | --- |
| Site | https://purrhaps.io | https://staging.purrhaps.io |
| Supabase project | `purrhaps` (`qvskhrntyactrowgazqv`) | `purrhaps-staging` (`sunqrwhsspopwxajppuk`) |
| Build settings (repository variables) | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (production.yml) | `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_PUBLISHABLE_KEY` (staging.yml) |
| Stripe | live mode | sandbox: pay with test card `4242 4242 4242 4242` |
| Auth Site URL and redirect | `https://purrhaps.io/auth/callback/` | `https://staging.purrhaps.io/auth/callback/` |

Each project has its own Edge Function secrets: `SITE_ORIGINS` (its site
plus `http://localhost:3000`), `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` from
its Stripe mode, and `STRIPE_WEBHOOK_SECRET` from a webhook endpoint in that
mode pointing at `https://<project ref>.supabase.co/functions/v1/stripe-webhook`.
The live setup, key permissions and switch-over steps are in
[docs/stripe-go-live.md](docs/stripe-go-live.md).

**Tax.** Every checkout uses Stripe
[Managed Payments](https://docs.stripe.com/payments/managed-payments): Link, a
Stripe company, is the merchant of record and handles sales tax and VAT, inside
the $3. The price must stay tax-inclusive.

**The admin dashboard's payments** open on Live and have a Test switch.
`admin-insights` picks the key by its prefix: Live only ever reads
`STRIPE_SECRET_KEY`, and only when that is a live key; Test reads
`STRIPE_TEST_SECRET_KEY` (production only: a Stripe **sandbox** key), or
`STRIPE_SECRET_KEY` while that is still a sandbox key. A missing key is
said on the page, never filled in from the other mode. Never store a live key
as the test one. Sales abroad show in US dollars: the invoice stays in the
price's currency, whatever the buyer paid in. A price in another currency would
get its own chart; currencies are never added together.

**One subscription per player.** The `billing` function asks Stripe, not our
table, before it opens a checkout: with a subscription that is active, on trial
or failing to collect (`past_due`, `unpaid`, `paused`) there is nothing to buy.
It takes one checkout request per player at a time and leaves at most one
payable Checkout page, so two tabs can't both pay. When a renewal fails,
Premium turns off and the account screen offers to update the card (Stripe's
customer portal) or cancel. Cancelling happens in the app, ends the
subscription at once and voids the failed invoice. Cancelling on Stripe's own
pages while a payment is owed only sets an end date, so the webhook finishes the
job the same way. The portal needs payment method updates and
invoice history turned on, and cancelling set to the end of the period.

**Schema and function changes go to both projects**, staging first:
`pnpm supabase:push` (needs `npx supabase login`; `--dry-run` lists pending
migrations). An account on one site does not exist on the other.

### Setting it up

1. Create a Supabase project. Apply the schema with the
   [Supabase CLI](https://supabase.com/docs/guides/cli): `supabase link`, then
   `supabase db push` (or paste the migration into the SQL editor).
2. **Auth → URL configuration:** set the Site URL to the live site
   (`https://purrhaps.io`), and add redirect URLs for every place the site
   runs, ending in `/auth/callback/`: `http://localhost:3000/auth/callback/`,
   `https://purrhaps.io/auth/callback/` (on the staging project, its Site URL
   and redirect are `https://staging.purrhaps.io` instead).
3. **Auth → Providers:** enable Google (an OAuth client from Google Cloud) and
   Apple (a Services ID and key from an Apple Developer account), following
   Supabase's guide for each. Email is on by default.
   In Google Cloud → **Google Auth Platform → Branding**, set the app name
   (Purrhaps), logo, home page `https://purrhaps.io/`, privacy policy
   `https://purrhaps.io/privacy/`, terms `https://purrhaps.io/terms/` and the
   authorized domain `purrhaps.io`, then submit it for brand verification:
   until Google verifies it, its sign-in screen names the
   `<project>.supabase.co` domain instead of Purrhaps. A Supabase custom domain
   (such as `auth.purrhaps.io`, a paid add-on) replaces that domain everywhere.
4. **Auth → SMTP, then Auth → Email templates:** the site asks for the code
   in the email, so both **Magic link or OTP** and **Confirm sign up** must show
   `{{ .Token }}`: paste `supabase/templates/sign-in-code.html` into each, with
   the subject "Your Purrhaps sign-in code". On the Free plan, Supabase only
   allows template changes once custom SMTP (step 5) is set up, so do that
   first. A code works on any device, unlike a link (which needs the PKCE
   verifier in the browser that asked for it). If an email still carries a
   link, it lands on `/auth/callback/` and works in the same browser.
   Players can ask for a new code after 60 seconds.
5. **Auth → SMTP:** connect an email provider (Resend, Postmark or similar),
   sending from a purrhaps.io address. Supabase's built-in email is
   rate-limited, meant for testing, and blocks custom templates (step 4).
6. Give the site the project URL and publishable key. Locally, in
   `apps/web/.env.local`:
   ```sh
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   For production, add repository variables `SUPABASE_URL` and
   `SUPABASE_PUBLISHABLE_KEY`; for staging, `STAGING_SUPABASE_URL` and
   `STAGING_SUPABASE_PUBLISHABLE_KEY`. Both values are public by design; never put the
   secret (service role) key in the site.
7. **Invite players to sign in** once a method works for everyone (step 5, or
   Google): set the repository variable `ACCOUNT_PROMPTS` to `on` (locally,
   `NEXT_PUBLIC_ACCOUNT_PROMPTS=on`). That shows guests with a streak of 2+
   days a "save my streak" card that "Not now" hides for a week on that
   device. Whenever accounts are on, the home header shows guests only a
   Sign in button (no name, cat or profile), and marks a signed-in player's
   cat with a ring, a check badge and "Signed in" under the name. The profile
   opens with a "Signed in as" card, and the results dialogs link to sign-in
   too.

### Bot check and sign-in limits

Every emailed code costs one email from a shared allowance, so a guest who
asks for one passes a bot check first: Cloudflare Turnstile, verified by
Supabase Auth. It starts when sign-in opens, takes a few seconds in the
background, and shows a box to tick only if Cloudflare isn't sure. Checking a
code, Google sign-in and staying signed in never need it, and playing never does.
Checking a code has no bot check, so codes are long and short-lived instead.

| Limit | Production | Staging |
| --- | --- | --- |
| Emails an hour, whole site (`rate_limit_email_sent`) | 100 | 10 |
| Code requests from one IP address (`rate_limit_otp`) | 5 per 5 minutes after a burst of 30 | same |
| Codes to one address (`smtp_max_frequency`) | 1 a minute | same |
| A code (`mailer_otp_length`, `mailer_otp_exp`) | 8 digits, 15 minutes | same |
| Code checks from one IP address (`rate_limit_verify`) | 10 per 5 minutes after a burst of 30 | same |
| Resend, both sites together | Free plan: 100 a day (resets at 00:00 UTC), 3,000 a month | |

The tightest is Resend's daily limit. On a paid Resend plan, raise the hourly
one: `pnpm sign-in-limits production on --emails 500`.

- **Settings:** `pnpm sign-in-limits <staging|production>` shows them, `on`
  applies the table above and the email from `supabase/templates/`, and `off` rolls
  back to no check and the old sending limits (30 an hour) with no deploy.
- **Order:** Supabase refuses emailed codes to a build that sends no token. Deploy
  first, then `on`; run `off` before deploying a ref from before the check.
- **Keys:** the widgets are in `npx wrangler turnstile widget list`. Site keys are the
  repository variables `TURNSTILE_SITE_KEY` and `STAGING_TURNSTILE_SITE_KEY`;
  secrets live in Supabase, and in the Keychain of whoever set them up.
- **Local:** only the staging widget works on localhost. Use the staging project with
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` set to its site key in `apps/web/.env.local`.

## Adding a game

See [docs/creating-a-game.md](docs/creating-a-game.md).

## Writing a day

Run the `mewtex-daily` skill (`/mewtex-daily` in Claude Code). It reads
`pnpm mewtex status`, picks three eligible games from different mechanic
families, writes new content for each, and validates the day with
`pnpm mewtex check`. See [docs/content.md](docs/content.md) for the format.

## Playtest feedback

Every game counts as a keep unless a tester flags it. Wherever Supabase is
configured, the results screen has a small "Something off? Tell us" control; what
players flag goes to a small insert-only `feedback` table, and `pnpm feedback`
summarizes it (with any manual GitHub issues) per game. See
[docs/playtest-feedback.md](docs/playtest-feedback.md).
