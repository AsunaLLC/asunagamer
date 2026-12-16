# asunagamer: Daily Guesser

One shared guessing game a day, for everyone. Players around the world get the
same puzzle on their local calendar day, with a limited number of tries, in the
spirit of daily word, map and number games.

It is built as a **platform**: the site is a host shell, and each day's game
is a separate sandboxed bundle that talks to the host through a small SDK. Any
guessing format can be added (and eventually AI-generated) without changing the
host. The first game is **Word Hunt**, a five-letter word guesser.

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

Play an earlier puzzle with `?n=<puzzle number>`.

Open `/play/` to playtest Runout, Time Warp and Price Check without changing
the daily schedule or streak. Use the game and puzzle number menus to switch,
or link directly, e.g. `/play/?game=runout&n=1`. Each game saves one run per
version and puzzle on this device. A new local date unlocks the same seeded
challenge for everyone. The playtest catalog is `cdn/play/{n}.json`.

## Checks

```sh
pnpm check      # typecheck + unit tests + full build
pnpm e2e        # Playwright against the built site (run `pnpm build` first;
                # first time: pnpm --filter @dg/web exec playwright install chromium)
```

## How it fits together

```
apps/web            Next.js host shell (static export). Picks the puzzle number,
                    loads the manifest, runs the game iframe, owns stats/streaks/share.
packages/core       Puzzle numbering, manifest contract, results & stats (no DOM, no React).
packages/sdk        Host↔game postMessage protocol: game side + host side.
games/word-hunt     Word Hunt bundle (Vite → one self-contained index.html).
content/            Source content (Word Hunt answer pool).
scripts/            assemble-cdn.ts (publishes games + daily manifests),
                    serve-static.mjs (local GitHub Pages-like server).
```

A day works like this:

1. The host computes the **puzzle number** from the player's local date (#1 = 2026-12-01).
2. It fetches `cdn/daily/{n}/manifest.json`, which names a game bundle and carries the puzzle payload.
3. It loads `cdn/games/{id}/{version}/index.html` in an iframe with `sandbox="allow-scripts"` (an opaque origin, so the game cannot touch the host's storage or DOM).
4. The game reports state, guesses and its final result through the SDK. The host validates them, stores them in localStorage, and shows the result and share card.

`pnpm assemble` generates the `cdn/` tree into `apps/web/public/cdn/` (gitignored).
That makes it part of the static site, so GitHub Pages hosts everything. The tree
has the same layout a real CDN would hold, so moving it to Azure later means
setting `NEXT_PUBLIC_CDN_BASE_URL`.

Answers are client-side by design (the same trade-off the classic daily word games
make): the manifest contains the answer. Puzzles are only published through
"UTC date + 1", so a future answer leaks at most about a day early.

## Deployment

`.github/workflows/pages.yml` deploys to GitHub Pages on every push to `main` and
daily at 00:05 UTC, so tomorrow's puzzle is always published in time. In the
repository settings, Pages → Source must be **GitHub Actions**.

Note: GitHub pauses scheduled workflows in public repos after 60 days without
activity. If the site stops getting new puzzles, re-enable the workflow.

## Adding a game

See [docs/creating-a-game.md](docs/creating-a-game.md).
