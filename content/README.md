# Content

`daily/<n>.json` is the game for puzzle number `n` (#1 = 2026-12-16, Seattle
time). Every day is a **brand-new game**: a game id is used for exactly one day
and is never scheduled again. A day without a file shows players
"not ready yet".

```json
{
  "game": "word-hunt",
  "puzzle": { "answer": "chalk" }
}
```

- `game`: the id of a game under `games/` (its `package.json` `dailyGuesser.id`).
- `puzzle`: the payload handed to that game. Only the game interprets it.

Once a day has been published, never edit its file: players may already have
played it. These files are the stand-in for the future AI generation pipeline.
