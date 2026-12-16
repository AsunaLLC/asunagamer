# Content

`daily/` is the **puzzle queue**. Each game has exactly one puzzle file,
`daily/<game-id>.json`, and puzzle days are assigned automatically: the files
are sorted by their `queued` timestamp (ties broken by game id) and numbered
#1, #2, #3, … (#1 = 2026-12-16, Seattle time). You never pick a day by hand.

```json
{
  "game": "common-thread",
  "queued": "2026-12-16T10:05:00Z",
  "puzzle": { "clues": ["CEASE", "BRAND", "FLY", "CAMP"], "answer": "FIRE" }
}
```

- `game`: the id of a game under `games/` (its `package.json` `purrhaps.id`).
  It must match the file name.
- `queued`: when the game joined the queue, as a UTC timestamp. Use the
  current time (`date -u +%Y-%m-%dT%H:%M:%SZ`) so the game lands at the end of
  the queue. Never change it afterwards: it decides the game's day.
- `puzzle`: the payload handed to that game. Only the game interprets it.
  Seeded games built on `@purrhaps/play` take `{ "seed": <positive integer> }`;
  the seed picks the content and is independent of the day.

How the queue behaves:

- **Adding a game** appends it after every game already queued.
- **Removing a game** (deleting its file) shifts every later game one day
  earlier, so there are never gaps.
- **Every day is a brand-new game**: one file per game means a game can only
  ever hold one day. `pnpm assemble` rejects unknown games, mismatched names,
  hand-numbered files like `15.json`, and invalid fields.
- Days past the end of the queue have no manifest, and players see
  "not ready yet".

**Before a real launch**, days that players have already played must be
locked: today, removing a game renumbers past days, and players' results are
keyed by puzzle number (the host drops results left by a different game).
Pin published days (or only ever append) before this goes live.

These files are the stand-in for the future AI generation pipeline.
