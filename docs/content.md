# Content

The puzzle content is private: it lives in
[AsunaLLC/purrhaps-content](https://github.com/AsunaLLC/purrhaps-content),
checked out here as the git submodule `content/`, so future answers never sit
in this public repository. Each commit of this repo pins the exact content it
builds and tests with.

- **Get it:** `pnpm install` checks it out when you have access (or run
  `pnpm content:init`). Without access, everything that reads puzzle content
  (`pnpm check`, `pnpm test`, `pnpm build`, e2e) stops with a message saying so.
- **Add to it:** commit and push inside `content/` (its own repo, branch
  `main`), then run `pnpm content:bump` here, `pnpm check`, and commit the new
  pointer. Days reach staging and purrhaps.io only once the pointer is on
  `main`. Never add puzzle files to this repo.
- **Keep it out of logs:** Actions logs and artifacts are public. CI steps that
  read content pipe through `pnpm redact`, and the log leak guard
  (`.github/workflows/leak-guard.yml`) checks every run; see AGENTS.md.

`content/daily/` is the **puzzle queue**. Each file is one puzzle day: the **three
puzzles** Mewtex wrote for it, played in order. Days are numbered
automatically: the files are sorted by their `queued` timestamp and numbered
#1, #2, #3, … (#1 = 2026-12-24, Seattle time). You never pick a day by hand.

Write new days with the `mewtex-daily` skill (`/mewtex-daily` in Claude Code;
`.claude/skills/mewtex-daily/SKILL.md` for other tools).

```json
{
  "queued": "2026-12-16T10:05:00Z",
  "note": "Landmarks, three hidden words and five fibbing cats. Bet you crack two at most.",
  "puzzles": [
    { "game": "ranked", "puzzle": { "title": "…", "unit": "m", "source": "…", "entries": [] } },
    { "game": "common-thread", "puzzle": { "rounds": [] } },
    { "game": "purrjury", "tagline": "Optional pitch for this puzzle.", "puzzle": { } }
  ]
}
```

- File name: the `queued` time with `:` replaced by `-`
  (`2026-12-16T10-05-00Z.json`), so the folder lists in queue order unless a
  day has an `order`.
- `queued`: when the day joined the queue, as a UTC timestamp. Use the current
  time (`date -u +%Y-%m-%dT%H:%M:%SZ`) so the day lands at the end of the
  queue. Never change it afterwards: it decides the day's number and names
  its puzzles (results and feedback are kept under those names).
- `order` (optional, a UTC timestamp): places the day in the queue instead of
  `queued`, to move a day that hasn't been published. Its puzzles keep their
  names, so moving a day never touches saved results or feedback. A
  replacement for a removed day takes over that day's `order`. Never move a
  day that is live or past.
- `note` (optional, ≤ 140 characters): Mewtex's dare for the day, shown on the
  landing page. Spoiler-free, no emoji.
- `puzzles`: exactly three, in play order. Players unlock puzzle 2 by
  finishing puzzle 1, and so on. Each has:
  - `game`: the id of a game under `games/` (its `package.json` `purrhaps.id`);
  - `tagline` (optional, ≤ 140): replaces the game's default tagline for this
    puzzle;
  - `puzzle`: the payload handed to that game, validated by the game's own
    `games/<id>/src/content.ts` (`parsePuzzle`). Every payload is explicit:
    games carry no built-in puzzle banks or seeds.

## Rules

`pnpm assemble` (part of every build) rejects:

- a malformed day file, a file not named after its `queued` time, a day
  without exactly three puzzles, or the same game twice in one day;
- a payload the game's `parsePuzzle` rejects;
- **a repeat**: a game may come back on a later day, but never with an answer
  it has used before, or with the same content (`contentKeys` in the game's
  `content.ts` says what counts as each).

`pnpm mewtex check` (part of `pnpm check`) also requires:

- every scheduled game to be `testing`, `live` or `fix` in
  `docs/game-ledger.json`;
- a day's three games to come from three different mechanic families;
- a game to rest two days after it plays;
- each game's slow quality gate (`qualityProblems`, for the physics games) to
  pass for today and every later day.

`pnpm mewtex status` shows the next day to write, recent days, eligible games
and every answer already used.

Days past the end of the queue have no manifest, and players see
"not ready yet". A day counts toward a player's streak once all three of its
puzzles are finished, won or lost.

**Before a real launch**, days that players have already played must be
locked: today, removing a day renumbers later days. The host keeps results and
boards by puzzle id (a game's first puzzle is its game id; later ones add the
day's `queued` time), but day numbers in old links can still become stale.
Pin published days (or only ever append) before this goes live.

These files are the stand-in for the future AI generation pipeline.

## Retired days

A day players could already see (an old deployment, the public history) can
be taken out of the queue: move its file from `daily/` to `retired/`, and give
its replacement the old day's `order` so the days after it keep their places.
A retired day is never published, but its answers and content still count as
used, so no later puzzle or level can repeat them (`pnpm mewtex check`).

To replace one puzzle of an unpublished day, or to take levels out of the
spin, edit the day or level file in place and copy the old payload into
`content/retired-puzzles.json` (`{ "puzzles": [{ "game", "note", "puzzle" }] }`).
Its puzzles also count as used. Levels taken out keep their ids retired.

## Free random games

`content/free.json` holds one level per queued day: that day's free random game,
the same for everyone, by the day's `queued` time. Don't write it by hand. Run
`pnpm free-games` after adding, moving or retiring days, or changing levels, and
commit it with them. It never repeats a level until all have been used, keeps a
game apart from its last turn and from that day's three, and leaves today and
earlier alone. It doesn't print its choices. `pnpm mewtex check` fails while a day
has none or no longer fits.

## Levels

`content/levels/` is every game's **level library**: puzzles outside the daily queue,
played by the random spin on the home page (`/spin/?game=<id>&level=<level>`).
One file per game, `content/levels/<game-id>.json`:

```json
{
  "game": "common-thread",
  "levels": [
    { "id": "l1", "name": "Loose knot", "puzzle": { "rounds": [] } },
    { "id": "l2", "name": "Double knot", "puzzle": { } },
    { "id": "l3", "name": "Tangled yarn", "puzzle": { } }
  ]
}
```

- `game`: the game id; the file must be named after it.
- `levels`: at least 3 (at most 100), easiest first. Each has:
  - `id`: a short lowercase slug, unique in the file (`l1`, `l2`, …). A
    level's full id is `<game-id>/<id>` (`common-thread/l2`); spin progress is
    saved under it. **Ids are stable:** append new levels with new ids, give a
    rewritten puzzle a new id, and never reuse a retired one.
  - `name` (1 to 60 characters, unique in the file): a short label for
    maintainers. Players see "Level 2", so it may hint at difficulty.
  - `puzzle`: the same payload shape as the game's daily puzzle.

**Every testing, live or fix game needs at least 3 levels**, and a new game
ships with its three (`pnpm mewtex check`, part of `pnpm check`; the
`LEVELS_PENDING` list in `scripts/mewtex.ts` lets off the games still waiting
for theirs). Only those games may have a level file.

`pnpm assemble` checks every payload with the game's `parsePuzzle` and
`contentKeys`, and **rejects a level that shares an answer or content with a
queued daily puzzle or another level of its game**; a new day must avoid
level answers too (`pnpm mewtex status` lists both). `pnpm mewtex check` also
runs the slow `qualityProblems` gate on every level. Levels are published
under `cdn/levels/` (`levels/catalog.json` plus `levels/<game>/<id>.json`).

## Simulation data

Some games' difficulty tests need per-puzzle data their bots can't derive from
the payload: Ranked's proxy order (`proxies`), Fat Cat's knowledge gap per
question (`sigma`), Common Thread's clue partners (`lexicon`), Price Check's
current prices and inflation (`now`, `level`), Shedding Season's extra words
(`lexicon`), Odd One Out's lures (`annotations`). For published days it sits
in the test file; for days still private it goes in `content/sim/<game-id>.json`,
which each test merges in, so a future answer never lands in this public repo.
Ranked, Fat Cat, Common Thread and Price Check fail, naming what is missing,
if a queued day has no data.
