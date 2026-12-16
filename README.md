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
play page opens the next unfinished puzzle.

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
packages/theme      Purrhaps brand kit: design tokens, mascot, voice (host + games).
packages/game-kit   Game-side DOM helpers: how-to-play intro + demo player, lives, kit.css.
games/*            One bundle per game (Vite → one self-contained index.html).
content/daily/      The puzzle queue: one <queued>.json per day of three puzzles; numbered in order.
scripts/            assemble-cdn.ts (validates content, publishes games + daily manifests),
                    mewtex.ts (status/check for the mewtex-daily skill),
                    serve-static.mjs (local GitHub Pages-like server).
```

A day works like this:

1. The host computes the **puzzle number** from the current date in Seattle (`America/Los_Angeles`; #1 = 2026-12-16).
2. It fetches `cdn/daily/{n}/manifest.json`, which lists the day's three puzzles: each names a game bundle and carries its puzzle payload.
3. For the puzzle being played (the next unfinished one, unless `?p=` picks a finished one), it loads `cdn/games/{id}/{version}/index.html` in an iframe with `sandbox="allow-scripts"` (an opaque origin, so the game cannot touch the host's storage or DOM).
4. The game reports state, guesses and its final result through the SDK. The host validates them, stores them in localStorage per puzzle, unlocks the next puzzle, and once all three are done offers one combined share card.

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

## Writing a day

Run the `mewtex-daily` skill (`/mewtex-daily` in Claude Code). It reads
`pnpm mewtex status`, picks three eligible games from different mechanic
families, writes new content for each, and validates the day with
`pnpm mewtex check`. See [content/README.md](content/README.md) for the format.

## Playtest feedback

Finished games show a playtest panel on the results screen; testers send their
ratings as prefilled GitHub issues and `pnpm feedback` summarizes them per game. See
[docs/playtest-feedback.md](docs/playtest-feedback.md).
