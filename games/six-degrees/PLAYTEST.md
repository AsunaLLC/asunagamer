# Reel Prowl playtest levels

Three playtest levels for the level library (random spin), in `content/levels/six-degrees.json`.
Each `puzzle` is a normal daily payload (`start`, `goal`, `cast`), so it could
later become a real day. `src/playtest.test.ts` checks that every level passes
`parsePuzzle`, repeats no queued answer or cast list, and meets the difficulty
gates below. The same test runs the gates on every queued Reel Prowl day, and
`qualityProblems` in `src/content.ts` makes `pnpm mewtex check` enforce them
on future days.

## Rules since 0.6.0 (speedrun feedback: "if you get off track it is unplayable")

- After every pick the game says how many links away the goal is ("Closer!",
  "Not closer", or "Dead end").
- **Undo last pick** takes a wrong turn back. Undo is free, but the undone pick
  still counts, so a wrong turn costs 15 points instead of the game.
- 7 picks. The shortest trail is always 4 links: three real choices before the
  goal is offered, plus three spare picks.
- Score: 100 for the shortest trail, minus 15 per extra pick (4 picks → 100,
  5 → 85, 6 → 70, 7 → 55). Running out of picks scores 0.

## Levels

| Level | Shortest trail (4 links) | Movies |
| --- | --- | --- |
| Live daily | Toy Story → Galaxy Quest (Tim Allen) → Love Actually (Alan Rickman) → About Time (Bill Nighy) → Barbie (Margot Robbie) | 14 |
| Approachable | Home Alone → Beetlejuice (Catherine O'Hara) → The Departed (Alec Baldwin) → Oppenheimer (Matt Damon) → Iron Man (Robert Downey Jr.) | 15 |
| Typical | Mean Girls → Baby Mama (Tina Fey) → Little Miss Sunshine (Greg Kinnear) → The Big Short (Steve Carell) → The Dark Knight (Christian Bale) | 16 |
| Hard | The Lion King → Ghost (Whoopi Goldberg) → A Few Good Men (Demi Moore) → The Departed (Jack Nicholson) → Titanic (Leonardo DiCaprio) | 15 |

Every listed credit is a real featured role. Whenever two listed movies share
a notable actor in real life, both list that actor, so a fan's plan never
relies on a link the game won't offer. "Approachable" and "Typical" differ
mainly in how familiar the movies are; the bots, which know no films, find
them about equally hard.

## Bot simulations

Bots play the real rules (`src/sim.ts`). Each figure comes from 2,000 seeded
runs per bot. Rates are percentages.

- **random**: any legal move, undo included.
- **naive**: takes the goal when offered, otherwise picks blindly. Undoes only
  at a dead end.
- **skipper**: knows the goal's cast but never reads the distance or undoes a
  pick that went the wrong way.
- **prober**: knows no films at all. Tries movies and keeps one only if the
  distance drops.
- **fan**: sees two links ahead, reads the distance and undoes wrong turns.
- **strong**: knows the whole cast list.

| Level | random win | naive win | skipper win | prober win | fan win / median score | strong win / Purrfect |
| --- | --- | --- | --- | --- | --- | --- |
| Live daily (was 55.6 / 71.5) | 4.3 | 20.8 | 59.5 | 25.6 | 100 / 85 | 100 / 100 |
| Approachable | 4.5 | 20.7 | 40.1 | 33.0 | 100 / 85 | 100 / 100 |
| Typical | 4.8 | 27.5 | 39.9 | 51.4 | 100 / 85 | 100 / 100 |
| Hard | 2.8 | 14.1 | 25.2 | 50.9 | 100 / 85 | 100 / 100 |

Gates (all four pass):

- Random play wins at most 5%.
- Naive play wins at most 40%, and its median result is a loss.
- The skipper wins at least 25 points less often than the strong bot.
- The strong bot is always Purrfect, with 3 spare picks.
- The fan always wins (at least 95%), so wrong turns are recoverable.
- Outcomes cover at least 3 Score tiers.

## Borderline

- Random play sits just under the 5% bar on Typical (4.8%) and Approachable
  (4.5%). Fewer than four choices per step, or a missing dead end, would tip
  it over.
- Players who know no films at all (prober) win only 26–51%. The game still
  rests on film knowledge; the distance and undo turn a wrong guess into lost
  points instead of a lost game.
