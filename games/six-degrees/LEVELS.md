# Reel Prowl levels

The random spin plays three levels from `content/levels/six-degrees.json`,
easiest first. Each `puzzle` is a normal daily payload (`start`, `goal`,
`cast`). `src/levels.test.ts` checks that every level passes `parsePuzzle`,
repeats no daily or other level's answer or cast list, meets the difficulty
gates below and gets harder from l1 to l3. The same test runs the gates on
every queued Reel Prowl day. `qualityProblems` in `src/content.ts` makes
`pnpm mewtex check` enforce the gates on levels and future days.

## Rules (0.7.x)

- After every pick the game says how many links away the goal is ("Closer!",
  "Not closer", or "Dead end").
- **Undo last pick** takes a wrong turn back. Undo is free, but the undone pick
  still counts.
- 5 picks. The shortest trail is always 4 links, so there is one spare pick:
  one wrong turn still wins, two lose.
- Score: 100 for the shortest trail, 85 with one extra pick. Running out of
  picks scores 0.

## Levels

| Id | Level | Shortest trail (4 links) | Start movies | Movies |
| --- | --- | --- | --- | --- |
| l1 | Approachable: Home Alone to Iron Man | Beetlejuice (Catherine O'Hara) → The Departed (Alec Baldwin) → Oppenheimer (Matt Damon) → Iron Man (Robert Downey Jr.) | 3 | 14 |
| l2 | Typical: Mean Girls to The Dark Knight | Baby Mama (Tina Fey) → Little Miss Sunshine (Greg Kinnear) → The Big Short (Steve Carell) → The Dark Knight (Christian Bale) | 4 | 16 |
| l3 | Hard: The Lion King to Titanic | Ghost (Whoopi Goldberg) → A Few Good Men (Demi Moore) → The Departed (Jack Nicholson) → Titanic (Leonardo DiCaprio) | 5 | 16 |

Only one start movie leads toward the goal in each level. Difficulty rises with
the number of start movies to choose from, since the first pick is the hardest
to read. Every listed credit is a real featured role, and movies link only
through listed actors, as the rules say. Leads shared by two listed movies are
listed in both. Some supporting players are not listed, for example Romany
Malco in Baby Mama and The 40-Year-Old Virgin.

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
- **fan** (the typical player): sees two links ahead, reads the distance and
  undoes wrong turns.
- **strong**: knows the whole cast list.

| Level | random win | naive win | skipper win | prober win | fan win (typical) | strong win / Purrfect |
| --- | --- | --- | --- | --- | --- | --- |
| l1 Approachable | 0.9 | 7.4 | 24.3 | 9.7 | 67.3 | 100 / 100 |
| l2 Typical | 1.0 | 7.5 | 19.0 | 7.4 | 51.5 | 100 / 100 |
| l3 Hard | 0.9 | 3.6 | 10.1 | 9.9 | 40.7 | 100 / 100 |
| Live daily (Toy Story to Barbie) | 0.6 | 4.5 | 19.3 | 5.4 | 51.5 | 100 / 100 |

Gates (all pass):

- Random play wins at most 5%.
- Naive play wins at most 40%, and its median result is a loss.
- The skipper wins at least 25 points less often than the strong bot.
- The strong bot is always Purrfect, with a spare pick.
- The fan wins between 30% and 85%.
- Outcomes cover at least 3 Score tiers.

## Borderline

- With one spare pick, the fan's odds come almost entirely from the first
  pick: about 2/3 with three start movies, 1/2 with four, 2/5 with five. Once
  on the trail it reads the rest correctly.
- Naive play is about the same on l1 and l2 (7.4% and 7.5%). The ramp shows in
  the fan and the skipper.
