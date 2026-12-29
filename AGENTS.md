# AGENTS.md

Instructions for AI coding assistants (Claude Code, GitHub Copilot, Codex,
Cursor, and others) working in this repository. `CLAUDE.md` and
`.github/copilot-instructions.md` point here, so keep this file the single
source of truth.

## What this is

Purrhaps: a cat-themed website (later a mobile app) where everyone plays the
same puzzles each day. The site is a **host shell**. Each
day's game is a **sandboxed bundle** that talks to the host only through
`@purrhaps/sdk`. Games will eventually be AI-generated and tested continuously, so the
host must treat every game as untrusted.

Read `README.md` for the architecture and `docs/creating-a-game.md` for the game
contract.

**Making a new game?** Follow `.claude/skills/purrhaps-game-generation/SKILL.md`
(Claude Code loads it as a skill; other tools should read it directly). It
covers the originality/legal gate, the depth bar with bot simulations,
intuitive interactions, theme and Mewtex, and testing.

**Writing a puzzle day?** Use the `mewtex-daily` skill (`/mewtex-daily`, run
manually; `.claude/skills/mewtex-daily/SKILL.md`). It picks three existing
games, writes new content for each, and validates the day.

**Making a manga chapter?** Read `manga/README.md` and follow the four skills in
order: `manga-script`, `manga-panel-art`, `manga-in-world-text`, `manga-page-layout`
(`.claude/skills/manga-*/SKILL.md`). Only text is committed; panel art, model sheets
and rendered pages stay local and are gitignored.

## Commands

```sh
pnpm install      # also checks out content/ (the private content submodule) when you have access
pnpm supabase:push # apply migrations + deploy Edge Functions to the staging, then production Supabase project
pnpm sign-in-limits <staging|production> [on|off] # sign-in bot check + email limits; `off` is the rollback (README: Bot check and sign-in limits)
pnpm uncovered-sales # live Premium sales where the tax isn't Stripe's; refunds need the owner's OK (docs/stripe-go-live.md)
pnpm content:bump # point content/ at the content repo's latest main (stage it, run pnpm check, commit)
pnpm dev          # build games, assemble cdn/, run Next dev server on :3000
pnpm check        # typecheck + unit tests + full build. Run before you finish.
pnpm e2e          # Playwright against apps/web/out (needs `pnpm build:all` or `pnpm check` first: every queued day)
pnpm start        # production-like local deploy on :3000
pnpm assemble     # regenerate apps/web/public/cdn/ (games + daily manifests)
pnpm lint:scoring # every game grades through @purrhaps/play/grade and has a ladder test (part of pnpm check)
pnpm indexnow     # after a production deploy: ping IndexNow (Bing) with every sitemap URL; see docs/ai-discoverability.md
pnpm ledger       # validate docs/game-ledger.json and regenerate docs/game-ledger.md
pnpm mewtex status   # next day to write, eligible games, answers already used
pnpm mewtex check    # every rule a day must pass (part of pnpm check)
pnpm free-games      # choose the free random game for new or changed days (content/free.json); never prints them
pnpm plan [--fixed <n>] [--through <n>]  # which three games play each upcoming day (unique trios, longest gaps)
pnpm measure      # time landing → play and /games/ → game on a throttled phone (after `pnpm build`; `--url` for live)
pnpm lint:spacing # raw vertical margins/padding/gaps in host, shared and game CSS
pnpm perf         # Lighthouse scoreboard: median of 5 mobile runs per route (after `pnpm build`; `--assert` checks budgets, `--url` for live)
pnpm measure:cls  # layout shift (CLS) per page and the elements that moved, 390x844 and 320x560 (after `pnpm build`; `--url` for live)
pnpm lint:audio   # games never play audio themselves (part of pnpm check)
pnpm release:plan # would a scheduled production run deploy now? (`--now <iso>` for a dry run)
pnpm redact       # pipe CI output through it: hides days not live yet (`--files <dir>` redacts files in place)
pnpm leaks:check <logs|dir>  # do these logs/artifacts show a day that isn't live? (places only, never the text)
pnpm health       # is the live site serving today's and tomorrow's puzzles? (`--url` for staging)
pnpm rollup:health # is production's hourly usage rollup (pg_cron) still working? (part of the health check)
pnpm feedback     # per-game summary of negative playtest feedback; unflagged games are implicit keeps
                  # reads the Supabase feedback table (service-role key from local env or the logged-in CLI) and GitHub issues
                  # the in-site feedback panel shows wherever Supabase is configured (FEEDBACK_ENABLED)
pnpm --filter <pkg> test   # one package, e.g. @purrhaps/core, @purrhaps/game-common-thread
```

Node 22+, pnpm 9. Package manager is **pnpm only**: never add npm or yarn lockfiles.

## Layout

| Path | Purpose |
| --- | --- |
| `apps/web` | Next.js 16 App Router, `output: "export"` (static only). `/` landing, `/play/` game, `/spin/` random game. |
| `packages/core` | Puzzle numbering, manifest schema, results/stats. Pure TS, no DOM or React. |
| `packages/sdk` | postMessage protocol. `@purrhaps/sdk/game` (in games), `@purrhaps/sdk/host` (in web). |
| `packages/theme` | Brand kit shared by host and games: `tokens.css`, `font.css` (host only; games get the font in `init`), mascot SVGs, voice lines, share emoji. DOM-free. |
| `packages/game-kit` | DOM helpers for games only: the how-to-play intro and its demo player, paw lives, `kit.css`. |
| `packages/play` | Shared game engines/helpers (`orderGame`, `course`, `aim`, `motion`, `pairs`) with structured result builder hooks. |
| `games/*` | Game bundles. Vite, single-file output. |
| `apps/web/edge/`, `functions/` | The Premium lock: its rules (tested, no Cloudflare types) and the Pages Function that runs them. See `docs/premium-lock.md`. |
| `content/` | **Private submodule**, AsunaLLC/purrhaps-content: the puzzle queue and level libraries (future answers stay out of this public repo). Commit inside it, push, then `pnpm content:bump` here. |
| `content/daily/` | The puzzle queue: one `<queued>.json` per day, holding its three puzzles. See `docs/content.md`. |
| `content/free.json` | The free random game of each queued day, written by `pnpm free-games`. |
| `content/levels/` | Every game's level library for the random spin, one `<game-id>.json` each (3+ levels, stable ids); never part of the queue. See `docs/content.md`. |
| `supabase/migrations/` | Database schema for optional accounts (results table, merge and delete functions). |
| `scripts/assemble-cdn.ts` | Numbers the queue into days, validates every payload and builds the `cdn/` tree; stand-in for the future AI pipeline. |
| `scripts/mewtex.ts` | `pnpm mewtex status / check`: the tool behind the `mewtex-daily` skill. |
| `scripts/serve-static.mjs` | Local static server for the export (`pnpm start`, e2e). |
| `docs/game-ledger.*` | Every game and pitched idea with its verdict and lessons (`scripts/game-ledger.ts` checks it). |

Workspace packages are consumed **as TypeScript source** (`exports` points at
`src/*.ts`). There is no per-package build step except for games and the web app.

## Invariants: do not break these

- **Never change `EPOCH_DATE` or `PUZZLE_TIME_ZONE`** in `packages/core/src/day.ts`.
  They renumber or re-time every puzzle. Day #1 is **2026-12-24** (Seattle),
  moved once for the public launch (it was 2026-12-16 in pre-launch testing).
  `PROGRESS_RESET_AT` beside it marks that reset: browsers clear older
  progress once and account sync ignores results finished before it.
- **There is one global puzzle day: Seattle's** (`America/Los_Angeles`, with DST).
  Everyone switches puzzles at midnight Pacific. Use `puzzleNumberAt()` /
  `msUntilNextPuzzle()`. Never derive puzzle numbers from the player's local date.
  In the web app use `currentPuzzleNumber()`.
- **Today's puzzles and one random game a day are free; past days, All days and
  unlimited random games are Purrhaps Premium.** With
  `NEXT_PUBLIC_PREMIUM=on`, an unplayed past day needs Premium (`dayAccess` in
  `apps/web/src/lib/access.ts`); days a player already started or finished stay
  open. All days (`/games/`) and unlimited random games need Premium
  (`premiumOnlyAccess`); All days' buttons are greyed out with a lock
  (`usePremiumLocked`) and open the Premium sheet. Premium comes only from the database (`is_premium()`: an active Stripe
  subscription in `entitlements`, or the staff emails listed in that function).
  The client never grants it, and treats "still checking" as locked.
- **The real lock is on the server; the interface only mirrors it.** With
  Premium on, no puzzle is ever a public file: `pnpm assemble` puts every queued
  day and level inside the Pages Function (`functions/cdn/`, rules in
  `apps/web/edge/lock.ts`), which decides by its own clock and the database.
  Never write a payload to `public/`, a log or an artifact, never commit
  `apps/web/edge/generated/` or `.wrangler/`, and never cache a puzzle
  response. Keep the Function free of anything today's puzzles don't need: it
  shares 100,000 free requests a day. Read `docs/premium-lock.md` before
  touching any of it.
- **Every day is three puzzles, written by Mewtex and played in order.** Each
  day is one `content/daily/<queued>.json` (`queued` UTC timestamp, `note`,
  three `puzzles` of `game` + payload). `assemble` numbers the files from #1
  in `queued` order, so a new day joins the end. Never hand-number days, never
  change a `queued` time, never edit a published day. An unpublished day can
  move with an optional `order` timestamp; puzzle ids come from `queued` (and
  `FIRST_PUZZLES` in `packages/core/src/queue.ts`), so moving or removing a
  day never changes another puzzle's id. **A game may come back,
  but never with an answer or content it has used before**: every game has a
  DOM-free `src/content.ts` (`parsePuzzle`, `contentKeys`) and `assemble`
  rejects repeats. Payloads are explicit: no built-in puzzle banks or seeds.
  Puzzle 2 unlocks when puzzle 1 is finished, and so on; a streak day needs
  all three finished. Days past the queue show "not ready yet".
- **Puzzle content is private.** `content/` is the submodule
  AsunaLLC/purrhaps-content (`docs/content.md`). Never add day or level files
  to this public repo; commit them in the content repo, push, then move the
  pointer with `pnpm content:bump` and commit it. Each code commit pins its
  content, so CI, staging and production build exactly what it names. Without
  access, `pnpm check`, `pnpm test`, builds and e2e stop with a message; forks'
  CI runs only the lints. Never rewrite the old public history.
  **Actions logs and artifacts are public too:** workflow steps that read
  content pipe their output through `pnpm redact` (`scripts/redact-log.ts`),
  which hides any day not live on purrhaps.io yet, and failure artifacts are
  redacted before upload; `.github/workflows/leak-guard.yml` scans every
  run's logs and artifacts afterwards (`pnpm leaks:check`) and opens an issue
  on a find. Keep new content-reading steps behind `| pnpm -s redact`, and
  never print a queued day's games or content from scripts that run in CI.
  **Never commit an older content pointer:** after a rebase or pull, run
  `git submodule update content` before committing (`git add -A` otherwise
  stages the stale checkout and unpublishes every day queued since). CI
  fails a commit whose pointer isn't a descendant of its base's
  (`scripts/check-content-pointer.mjs`).
- **Every playable game has a level library of at least 3 levels**
  (`content/levels/<game-id>.json`, stable ids like `fat-cat/l2`), and new
  games ship with theirs. Levels never repeat a daily answer or each other.
  The home page's **Random game** spin plays a random game and level (never
  today's three puzzles); spin results live apart from daily results
  (`apps/web/src/lib/spin.ts`) and never touch streaks, stats, tiers or the day
  list. **With `NEXT_PUBLIC_PREMIUM=on`, players without Premium get one free
  random game a day, the same for everyone;** Premium spins freely. Every way in
  asks `useSpinOffer` (`apps/web/src/lib/spin.ts`) and uses `SpinBanner`'s words.
  Picks are drawn ahead by `pnpm free-games` (rules in
  `packages/core/src/freeLevel.ts`) into the private `content/free.json`: run it
  after adding or moving days or changing levels (`pnpm mewtex check` fails until
  you do). The server adds the level to a day's manifest only while that day is
  today (`withFreeLevel`, `apps/web/edge/lock.ts`). Never work out a pick in
  public code, print one in CI, or change today's.
  **Keep results and boards keyed by puzzle id** (`SlotSummary.puzzleId`): a
  game's first puzzle is its game id (so `dg:v2` and older `dg:v3` data stays
  attached), a returning game's puzzles are `<game-id>@<queued>`.
  `forgetStale` places results on the current queue without deleting history.
  **TEMPORARY (pre-launch):** removing a day renumbers already-played days;
  lock published days before a real launch.
- **Check the game ledger before pitching or building a game.** Read
  `docs/game-ledger.md`: never remake a `cut` or `rejected` game (even renamed
  or re-themed), and apply its standing rules and lessons. Every game needs an
  entry in `docs/game-ledger.json` (`building` when you start), ideas the user
  passes on get a `rejected` entry with their words, then run `pnpm ledger`.
  `pnpm check` fails on a game folder or scheduled game without an entry, or a cut one.
- **Game iframes use `sandbox="allow-scripts"` only.** Never add
  `allow-same-origin`, `allow-top-navigation`, `allow-popups` or `allow-forms`
  without an explicit decision from the maintainers.
- **Validate everything that crosses a trust boundary.** Manifests go through
  `parseManifest`; game messages go through `attachGame` / `parseCompleteResult`.
  Games validate their own `init.puzzle`.
- **Published game versions are immutable.** Change a live game → bump its
  `package.json` version.
- **SDK protocol changes are versioned.** A breaking change bumps `PROTOCOL_VERSION`,
  and the host must keep supporting versions still referenced by scheduled manifests.
- **The web app must stay a static export.** No API routes, server actions,
  `headers()`, middleware or runtime-only Next features. The one piece of
  server code on the site is the Premium lock's Pages Function (above; staging
  also has `/api/access-token`); don't add others. Cloudflare Pages serves
  it, and an optional `basePath` comes from `NEXT_PUBLIC_BASE_PATH`.
- **Anything that depends on the current time or on localStorage runs in
  `useEffect`.** Never compute it during render: pages are prerendered at build
  time, and doing so causes hydration mismatches. (`Countdown` is the example.)
- **Accounts are optional; guest play must always work.** Results always live
  on the device via `ResultStore`. Signed-in players also sync finished results
  to Supabase (`apps/web/src/lib/account.ts`, `sync.ts`), straight from the
  browser. Accounts' only server code is two Supabase Edge Functions for Stripe
  (`supabase/functions/billing`, `stripe-webhook`); the web app stays static
  and reaches Stripe by redirect only (no Stripe script on our pages). Stripe
  keys live in Supabase function secrets, never in the repo or `NEXT_PUBLIC_*`.
  Deleting an account cancels its subscription first. With no `NEXT_PUBLIC_SUPABASE_*` settings the site
  is guest-only. Results are keyed by puzzle id (`puzzleIdOf`); per puzzle the
  **earliest finish wins** (`planSync` and the `merge_results` SQL function
  must agree). Half-played boards are not synced.
  Rows from the server are validated with `parsePuzzleResult`. Schema changes
  are new files in `supabase/migrations/`, never edits to applied ones, and
  go to **both** Supabase projects (staging, then production) with
  `pnpm supabase:push`, which also deploys the Edge Functions. Games
  never learn who is signed in. Don't add third-party scripts unless asked.
  The one we load is Cloudflare Turnstile, when a guest opens sign-in: the bot
  check before a code is emailed (`apps/web/src/lib/botCheck.ts`). Supabase
  refuses emailed codes from a build without `NEXT_PUBLIC_TURNSTILE_SITE_KEY`,
  so roll it back (`pnpm sign-in-limits production off`) **before** deploying
  a ref older than it.
- **Usage events are anonymous and host-only.** `apps/web/src/lib/events.ts`
  sends batched events to the `log_events` SQL function (behind
  `NEXT_PUBLIC_EVENTS=on`; never from localhost; nothing under Global Privacy
  Control or Do Not Track). Never add a user id, device id, cookie, email,
  free text the player typed, or a full URL to an event; games never send
  events or learn about them. A new event name or prop is a new migration
  that replaces `event_props()` / the `events` checks, plus the `EventProps`
  type, plus the privacy page. Call `track()` from effects and handlers only.
  Raw events live 90 days; `event_daily` keeps the totals (pg_cron, hourly).
  Traffic numbers come from Cloudflare Web Analytics on the `purrhaps` Pages
  project. **Current setup (user's decision):** Cloudflare injects the beacon
  automatically, with EU, UK and Swiss visitors excluded, so it also lands in
  the sandboxed game pages and logs two console errors there (accepted).
  The `CF_BEACON_TOKEN` repository variable stays unset. Setting it makes the
  host layout load the beacon itself (`lib/config.ts`), which only makes sense
  after switching the Web Analytics site to JS Snippet installation, or every
  host visit counts twice. `pnpm health` (`.github/workflows/health.yml`: after every scheduled
  production run, after midnight Pacific and after tomorrow's deadline) checks
  that today's puzzles are live, tomorrow's once due, and nothing early.
- **The admin dashboard is staging-only and dev-only.** `/admin/` is
  `app/admin/page.staging.tsx`, a page extension only staging builds use
  (`next.config.ts`), so production has no such page or code, and it is linked from the
  landing page's "Dev tools" group, which only dev accounts see. The real lock
  is in the backend: `admin_dashboard()` and `admin_day()` (SQL) and the `admin-insights` Edge
  Function (Cloudflare Web Analytics + Stripe MRR and revenue) all refuse
  anyone `is_dev()` rejects. Production's numbers come from production's
  `admin-insights` (`NEXT_PUBLIC_ADMIN_API_URL` in `staging.yml`), which
  verifies the staging session with the staging project and checks staging's
  `is_dev()` before reading production with its own key; production keys never
  leave production. Payments open on Live every time; the function decides
  live or test from its key's prefix and returns it, and sandbox money never
  shows under Live (`readPayments` in `supabase/functions/_shared/insights.ts`).
  Never add an admin read that skips that check,
  never send personal data (emails, ids) to the page, and keep every new dev
  tool inside the "Dev tools" group with its banner.
- **Staging signs devs in through Cloudflare Access.** On staging only,
  `lib/access-sso.ts` gets the Access login token from `/api/access-token`
  (`functions/api/access-token.ts`, routed in staging builds only) and sends it to the `access-session` Edge Function,
  which verifies it against the Access team's keys and audience
  (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` secrets in the staging project) and signs
  in an **existing** account with that email; it never creates one. Signing
  out pauses it on that device until the next manual sign-in.
- **Playtest feedback goes to one insert-only table.** The results screen's
  "Something off? Tell us" panel (`apps/web/src/feedback/`) inserts one row per
  puzzle per device into `public.feedback` with `feedbackRow()`, loading
  supabase-js only on Send. The database sets `user_id`, checks every column,
  rate-limits in a trigger and deletes rows after 180 days; clients can't read.
  New answer options need a migration as well as `FEEDBACK_PROBLEMS`. Comments
  are private: never commit them (`pnpm feedback --ledger` leaves them out).
- **Keep the `dg:` localStorage keys.** They predate the Purrhaps rename;
  changing them wipes every player's results and streaks.

## Conventions

- TypeScript strict with `noUncheckedIndexedAccess`. No `any`; use `unknown` plus validation.
- Keep game rules in DOM-free modules with Vitest tests beside them (`*.test.ts`).
- Plain CSS (`globals.css` in web, `style.css` per game). No CSS framework yet.
- **Everything is cat-themed, with plain gameplay language.** The host and
  every game use `@purrhaps/theme`: its `tokens.css` (cream, ink, tangerine,
  pink, purple, plus the unified WCAG-AA `--pp-tier-*` score-tier palette and
  `tierColor(tier)` export; thick outlines and hard shadows; Nunito), its
  mascot and its voice. The mascot is **Mewtex**, a calico in round glasses
  with a purple scarf. It writes each day's puzzles and dares the player to beat them
  (smug when you struggle, a sore loser when you win). Its moods are
  `smug`, `won`, `lost`, `napping`, `error`. Buttons, rules, status lines, and
  counters must use plain words that say what they do (`Submit`, `Check`,
  `Guess`, `Lock in`, `Next`, `Undo`; `"3 tries left"` / `"lives left"`) —
  never cat jargon like `"Pounce"` on a button or `"paws"` alone for lives in
  text (paw icons are fine visually). Keep cat flavour in titles, Mewtex lines,
  intro character lines, results flavour text, and `shareBody`. Games must
  follow the "Purrhaps style" rules in `docs/creating-a-game.md`.
- **No emoji outside share text (strict rule).** Emoji are banned everywhere
  except copied/shared result text (`shareBody` and host share text). Never put
  emoji in host pages, `scoreLabel` (rejected by `@purrhaps/sdk`), rules,
  taglines, intros, demos, results reviews, buttons, CSS, HTML, or `content/`.
  Use inline SVG/CSS (such as `PAW_SVG` from `@purrhaps/theme`) instead.
  Enforced automatically by `pnpm lint:emoji` (part of `pnpm check`).
- **Purrhaps Game Standard.** Every game must include an animated how-to-play
  intro (shown before a fresh puzzle, reopenable), a results review view after
  finishing and on reopen (where relevant), mechanic-standard interactions
  (ordering = drag-to-reorder with live reflow + accessible move/keyboard
  fallback, never tap-to-swap; aim = drag + fine-tune; picks = single tap with
  clear selected state; ≥ 44px touch targets; 320×560 minimum; reduced motion),
  and standardized scoring via one of 3 models (attempts, points,
  accuracy/partial-credit) reporting `scoreLabel` (single line, ≤ 80 chars),
  cat-themed spoiler-free `shareBody` (≤ 600 chars), integer `score` (`0..100`),
  and `perfect` (`boolean`) for cross-game **Score tiers** (`Purrfect` 100 /
  `Great` 80–99 / `Good` 60–79 / `Cleared` <60 / `Knocked off` missed).
  **Result lines are one number** in one of five formats (tries, par, count,
  percent, or `scoreOnlyLabel` for ordering/ranking games) built with
  `@purrhaps/play/labels`, and the score comes only from that number: no
  suffixes, "Out of tries" (`OUT_OF_TRIES`) on a tries/par loss
  (`pnpm lint:labels`).
  **The score ladder:** the score decides the outcome (0 is Knocked off, 1 or
  more is a win) through `grade()` from `@purrhaps/play/grade`; every loss
  scores 0; Knocked off means no better than random guessing (at least 90% of
  random-bot runs), and anything above that chance line is at least Cleared.
  Every game has a `src/ladder.test.ts` (`describeLadder` from
  `@purrhaps/play/testing`); `pnpm lint:scoring` enforces it and the host
  rejects results that break it. Never exact-penny or all-or-nothing traps.
  **Open-ended puzzles** (Purrflip, Purrhop, Milk Measure, Slippurry, Purrcel,
  Catwalk: work it out by making moves) have unlimited moves and every solve
  earns points, at least 50: `openSolveScore` on the board's real
  `routeLengths`, never a curve of their own. The only loss is "Show answer"
  (`giveUpControl`, label `GAVE_UP`). Players never
  read "par": it's "Purrfect in N".
  See `docs/creating-a-game.md` ("The score ladder") for the full standard and
  QA checklist.
- **The host owns all sound.** Games call `playSound(cue)` (`SOUND_CUES` in
  `@purrhaps/sdk`) and never open their own audio (`pnpm lint:audio`; Biscuit
  Beat is the one exception). Everything Purrhaps sounds like, including the
  theme song "Mewtex's Desk", is data in `@purrhaps/theme/sound`, synthesized
  by `apps/web/src/lib/audio.ts`: no audio files. Nothing plays before the
  player's first tap, sound never carries information the screen doesn't, and
  the player's switches live under the `dg:sound` key. See "Sound" in
  `docs/creating-a-game.md`.
- **Keep games opening fast.** Games don't bundle the font (the host sends it
  in `init`); the boot script, the manifest/catalog cache and prefetching live
  in `apps/web/src/lib/boot.ts` and `cdn.ts`. Run `pnpm measure` before and
  after changes that touch loading. `.github/workflows/lighthouse.yml` runs
  `pnpm perf --assert`: every route's Lighthouse scores, LCP/TBT/CLS/FCP and
  JS/total transfer must stay within `apps/web/perf/lighthouse-budgets.json`.
  Raise a budget when you improve its number; never loosen one to pass.
  supabase-js loads lazily (`getSupabase()` is async): keep it off the
  critical path, and start prefetches after the first paint.
- **Every vertical space comes from a spacing token, chosen by relationship.**
  Inline, related, group, section and page (`--pp-space-*` in
  `@purrhaps/theme/tokens.css`); containers own the space between children
  with `gap`. See `docs/spacing.md`. Enforced in host and shared CSS by
  `pnpm lint:spacing` (part of `pnpm check`).
- **Keep layout shift near zero.** Pages render the shape of what is loading
  (skeletons, reserved heights) and keep anything below a loading card hidden
  until it settles; `e2e/layout-shift.spec.ts` fails over 0.1 CLS. Games never
  size from the frame's height (`vh` units, height media queries): the frame
  grows to fit the game, so they reflow it (`pnpm lint:units`).
- Keep `packages/core` free of DOM and React, so the future Expo app can reuse it.
  Storage goes through the `KeyValueStore` interface.
- Prefer small, focused files. Add a dependency only when it clearly pays for itself.
- Don't recreate a specific existing commercial game's name, branding or look.
  Genre mechanics are fine; our games have their own names and visual identity.
  Every new game and title must pass the prior-art search and title clearance
  in the game-generation skill (`references/originality-and-legal.md`) before
  it is built: matching another game's core loop, exact rules or a protected
  name is how we get sued.

## Deployment

Two static deployments of the same build:

- **Production: `https://purrhaps.io`** on Cloudflare Pages (project
  `purrhaps`), via `.github/workflows/production.yml`. Scheduled
  runs go hourly through tomorrow's **release window** (the last 8 hours
  before midnight Seattle time); each deploys `main` only if a queued day is
  missing from purrhaps.io, so the first one ships `main` once a day and
  publishes tomorrow, and a late, dropped or failed run is covered by the
  next (`releasePlan` in `packages/core/src/publish.ts`; never one fixed
  cron time). **Anything merged to `main` is live on purrhaps.io within a
  day.** Deploy sooner (or roll back to an older ref) by running the workflow
  by hand: Actions → "Deploy production" → Run workflow, or
  `gh workflow run production.yml -f ref=main`. Every deploy moves the
  `production` branch to the commit it deployed. A rollback only lasts until
  the next release window, so fix or revert on `main`. No base path. The domain is registered at Spaceship; its DNS is
  on Cloudflare.
- **Staging: `https://staging.purrhaps.io`** on Cloudflare Pages (project
  `purrhaps-staging`) via `.github/workflows/staging.yml`: every push to
  `main`, and on manual dispatch. **Dev accounts only:** Cloudflare Access
  (app "Purrhaps staging", policy "Dev accounts", one-time PIN) covers
  `staging.purrhaps.io` and every `purrhaps-staging.pages.dev` URL, so agents
  and scripts can't fetch it anonymously: test against a local build
  (`NEXT_PUBLIC_SITE_ENV=staging pnpm build:all`) or purrhaps.io. Uploads need
  the repository variable `STAGING_ACCESS=on`, so staging never deploys
  unprotected. No base path. It builds with `NEXT_PUBLIC_SITE_ENV=staging`,
  which shows a "Staging" badge, publishes every queued day and sets
  `noindex` (`IS_STAGING` in `apps/web/src/lib/config.ts`). Never put
  purrhaps.io itself behind Access.
  Staging publishes every queued day for testing; production publishes today,
  plus tomorrow only inside its release window, so a day's answers are public
  for at most 8 hours before it starts (the health check fails otherwise). That rule lives in
  `packages/core/src/publish.ts` (`publishTierOf`, `publishCutoff`): extend it
  there, never in the workflows.

Each has its own Supabase project and Stripe mode: production `purrhaps`
(`SUPABASE_*` repository variables, live Stripe), staging `purrhaps-staging`
(`STAGING_SUPABASE_*`, Stripe sandbox). See README → Accounts → "Two
projects". localStorage is per origin: guest results
on staging do not carry over to purrhaps.io. Never hard-code either origin in
the app; links come from `window.location.origin` plus `BASE_PATH`. CI
(`.github/workflows/ci.yml`) runs `pnpm check` and the e2e suite. Azure is
the planned home for the future content pipeline and CDN. Keep the CDN layout
(`games/{id}/{version}/`, `daily/{n}/manifest.json`) stable so that move is
config-only.
