# Content

`daily/` is the **puzzle queue**. Each file is one puzzle day: the **three
puzzles** Mewtex wrote for it, played in order. Days are numbered
automatically: the files are sorted by their `queued` timestamp and numbered
#1, #2, #3, … (#1 = 2026-12-16, Seattle time). You never pick a day by hand.

Write new days with the `mewtex-daily` skill (`/mewtex-daily` in Claude Code;
`.claude/skills/mewtex-daily/SKILL.md` for other tools).

```json
{
  "queued": "2026-12-16T10:05:00Z",
  "note": "Landmarks, a hidden word and a secret rule. Bet you crack two at most.",
  "puzzles": [
    { "game": "pecking-order", "puzzle": { "prompt": "…", "top": "Earliest", "bottom": "Latest", "items": [] } },
    { "game": "common-thread", "puzzle": { "clues": ["CEASE", "BRAND", "FLY", "CAMP"], "answer": "FIRE", "links": [] } },
    { "game": "rule-breaker", "tagline": "Optional pitch for this puzzle.", "puzzle": { } }
  ]
}
```

- File name: the `queued` time with `:` replaced by `-`
  (`2026-12-16T10-05-00Z.json`), so the folder lists in queue order.
- `queued`: when the day joined the queue, as a UTC timestamp. Use the current
  time (`date -u +%Y-%m-%dT%H:%M:%SZ`) so the day lands at the end of the
  queue. Never change it afterwards: it decides the day's number.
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

## Playtest levels

`playtest/` holds fresh, unseen levels for the local speedrun (`pnpm speedrun`,
`/speedrun/`). They never join the queue. One file per game,
`playtest/<game-id>.json`:

```json
{
  "game": "common-thread",
  "levels": [
    { "name": "Loose knot", "puzzle": { "clues": ["…"], "answer": "…", "links": ["…"] } },
    { "name": "Double knot", "puzzle": { } }
  ]
}
```

- `game`: the game id; the file must be named after it.
- `levels`: 2 to 20, played in this order (level 1 is the speedrun's default;
  the rest are in its level switcher). Each has a `name` (1 to 60 characters,
  unique in the file) and a `puzzle` in the same shape as the game's daily
  payload.

`pnpm assemble` checks every payload with the game's `parsePuzzle` and fails
on any invalid file. It warns (without failing) when a level reuses an answer
or content already in the queue or in an earlier level. It doesn't run the
slow `qualityProblems` sims: check those when writing the levels. Levels are published under `cdn/playtest/` with puzzle
numbers from 9001, so they never collide with a real day. A game without a
playtest file falls back to its published daily puzzles, marked "Daily (seen)".
