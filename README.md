# asunagamer: Purrhaps

One shared guessing game a day, for everyone, hosted by a smug cat who is
usually wrong. Every player in the world gets the
same puzzle, with a limited number of tries, in the spirit of daily word, map and
number games. The puzzle day is Seattle's: a new puzzle unlocks for everyone at
midnight Pacific time.

It is built as a **platform**: the site is a host shell, and each day's game
is a separate sandboxed bundle that talks to the host through a small SDK.
**Every day is a brand-new game** (eventually AI-generated): a game is played on
exactly one day and never comes back. Games join a queue in `content/daily/`
and are assigned days automatically, in order, from #1. Days past the end of
the queue show "not ready yet".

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

`/` is the landing page with today's game and your streak; `/games/` is the
game browser listing all published games; the game itself is at `/play/` (or
`/play/?n=<puzzleNumber>` when launched from the game browser).

**Temporary testing aid:** the landing page's **Next day →** button makes the whole
site act as if it were the next day (a yellow banner shows while it's active,
with "Back to real today"). Days with no game show "not ready yet". Remove it
with `apps/web/src/lib/day.ts`, `SimulationBanner` and the button in `Landing.tsx`.

**Temporary publish-all mode:** `scripts/assemble-cdn.ts` currently disables the
1-day `PUBLISH_AHEAD_DAYS` cutoff (`PUBLISH_ALL_SCHEDULED = true`) so every
queued game in `content/daily/` is published together and playable via
`/games/`. Pass `pnpm assemble --through <n>` to cap publication explicitly.

**Temporary unlocked queue:** removing a game shifts every later day earlier,
including days already played. Lock published days before a real launch (see
`content/README.md`).

## Your local profile

A guest name, avatar and color are created in this browser on first visit.
Select **Profile** to change your name or color. Existing Seattle-day scores and
unfinished boards stay in the same `ResultStore`; no sign-in or server is involved.
**Stats & history** includes every finished game, with totals, tiers, and each
game's score. The game browser shows unfinished boards and best results. Each
game can be finished once, so its first result is also its best. Daily streaks
and yesterday's read-only comparison use only the current queue through today.

**Profile → Save or restore progress** downloads a JSON file with your saved
profile and all completed results. Treat it as private.
Restoring adds only missing scores, skips games in progress and keeps the current
profile unless you explicitly replace it. Boards are not transferred: a restored
score is viewable but does not let you play again. Clearing browser data removes
local progress; if storage is blocked, changes only last until reload.

**Storage schema and swap point:** `apps/web/src/lib/storage.ts` supplies the
`KeyValueStore` used by `ResultStore` in `packages/core/src/results.ts`.
`dg:v3:results` maps game IDs to validated results (including original puzzle
number and completion time); `dg:v3:state:<gameId>` holds each board as JSON.
The store reads old `dg:v2:results` and associates a `dg:v2:state:<n>` board
only with its recorded `dg:v2:game:<n>` owner or matching historical result.
New writes use v3 without deleting v2. Unidentified boards stay untouched.
Profile and social keys remain `dg:v2:profile` and `dg:v2:social:<profileId>`.
For a database, replace the storage adapter with a synchronized local cache
behind the same interface; games still exchange state only through the SDK.

## Local challenges and groups

After finishing today's game, **Share** includes your score and a challenge link.
Emoji grids are only included in copied or shared results, not displayed in the app.
Other games in the browser share a result without opening a daily challenge.
The browser tracks all games, but daily stats only include days through today. Open a
friend's link on the same puzzle day to save their challenge in this browser.
The app hides their score and rank until you finish. **Add friend** keeps them
in your standings; **Head-to-head** compares days with both results on file.

Create a group under **Friends & groups** and exchange **Share invite** links.
Joining adds the inviter to your local group, not a live roster. Send an invite
back to be added on their device. Swap challenge links each day to update scores.
Wins rank by fewest tries, losses tie and missing scores have no rank.

Links contain your display name, color and random profile ID plus either the
group ID and name or the puzzle and score. Anyone with the link can read it;
scores are not verified. No service syncs results or contacts. Friends and
groups are specific to a profile in this browser and not included in backups.

## Checks

```sh
pnpm check      # typecheck + unit tests + full build
pnpm e2e        # Playwright against the built site (run `pnpm build` first;
                # first time: pnpm --filter @purrhaps/web exec playwright install chromium)
```

## How it fits together

```
apps/web            Next.js host shell (static export). `/` landing page, `/play/` game page:
                    picks the puzzle number, loads the manifest, runs the game iframe,
                    owns stats/streaks/share.
packages/core       Puzzle numbering, manifest contract, results & stats (no DOM, no React).
packages/sdk        Host↔game postMessage protocol: game side + host side.
packages/theme      Purrhaps brand kit: design tokens, font, mascot, voice (host + games).
packages/game-kit   Game-side DOM helpers: how-to-play intro + demo player, lives, kit.css.
games/*            One bundle per game (Vite → one self-contained index.html).
content/daily/      The puzzle queue: one <game-id>.json per game; days are assigned in order.
scripts/            assemble-cdn.ts (publishes games + daily manifests),
                    serve-static.mjs (local GitHub Pages-like server).
apps/web/perf/      measure-load.ts (`pnpm measure`: how fast games open on a throttled phone).
```

A day works like this:

1. The host computes the **puzzle number** from the current date in Seattle (`America/Los_Angeles`; #1 = 2026-12-16).
2. It fetches `cdn/daily/{n}/manifest.json`, which names a game bundle and carries the puzzle payload.
3. It loads `cdn/games/{id}/{version}/index.html` in an iframe with `sandbox="allow-scripts"` (an opaque origin, so the game cannot touch the host's storage or DOM).
4. The game says `ready`; the host answers with `init` (the puzzle, any saved state, and the brand font, so bundles don't each carry a copy).
5. The game reports state, guesses and its final result through the SDK. The host validates them, stores them in localStorage, and shows the result and share button.

Opening a game is kept fast on purpose:

- An inline script in every page's `<head>` (`apps/web/src/lib/boot.ts`) starts
  today's manifest request before the app's JavaScript has downloaded (and, on
  `/play/`, the game bundle too).
- Manifests and the catalog are reused from memory and `sessionStorage` for up
  to 10 minutes (Pages' own `max-age`), then rechecked in the background
  (`apps/web/src/lib/cdn.ts`).
- The landing page prefetches today's bundle, and `/games/` prefetches each
  game's manifest and bundle when its card scrolls into view or is touched.
  Bundle paths are versioned, so the sandboxed frame reuses the cached copy.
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

`.github/workflows/pages.yml` deploys to GitHub Pages on every push to `main` and
daily, so upcoming puzzles are always published before midnight Seattle time. In the
repository settings, Pages → Source must be **GitHub Actions**.

Note: GitHub pauses scheduled workflows in public repos after 60 days without
activity. If the site stops getting new puzzles, re-enable the workflow.

## Adding a game

See [docs/creating-a-game.md](docs/creating-a-game.md).

## Playtest feedback

Every game counts as a keep unless a tester flags it. The results screen has a
small "Something off? Tell us" control; what testers flag arrives as prefilled GitHub
issues, and `pnpm feedback` summarizes them per game. See
[docs/playtest-feedback.md](docs/playtest-feedback.md).
