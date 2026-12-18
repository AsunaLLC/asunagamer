# Catwalk playtest levels

Three fresh walks for the level library (random spin), in
[`content/levels/catwalk.json`](../../content/levels/catwalk.json),
spread approachable, typical and hard. None of them is the queued daily or the
how-to-play demo. All three pass `parsePuzzle` and the queue's `findRepeats`
rule, so any of them could later become a real day. `src/playtest.test.ts`
checks all of this and reruns the numbers below. The levels needed no rule
change; 0.3.0 only changed the controls and wording (the rules are the same).

The walks were drawn the way `difficulty.test.ts` generates routes (a random
flap, bowl and length, then a random walk with at least four turns among every
walk that fits). From 115 candidates of 15 to 21 tiles, 26 passed every depth
gate per level. These three were then picked for the spread, confirmed at
1,000 runs.

| Level | Spread | Tiles | Turns | Walks that fit before any clue |
| --- | --- | --- | --- | --- |
| Morning stroll | approachable | 17 | 7 | 10,560 |
| Afternoon prowl | typical | 16 | 6 | 6,285 |
| Midnight patrol | hard | 18 | 10 | 17,952 |
| Queued daily (reference) | | 19 | 14 | 26,406 |

Longer walks are not harder: they light more of the 36 tiles on every try,
which leaves fewer walks that fit.

## Bot simulation

Each cell is 200 runs of one bot (`src/sim.ts`) on one level, seeded as in
`playtest.test.ts`: win rate · median tries · Purrfect rate (won in 1 or 2).

| Bot | Morning stroll | Afternoon prowl | Midnight patrol | Queued daily |
| --- | --- | --- | --- | --- |
| Random walk | 0% | 0% | 0% | 0% |
| Ignores dark tiles | 31% · 4 · 1.5% | 17.5% · 4 · 1% | 22% · 5 · 0% | 21.5% · 4 · 1% |
| Only the latest try | 68% · 3 · 28.5% | 48% · 2 · 25% | 55.5% · 3 · 8.5% | 72.5% · 3 · 8% |
| Every clue (strong) | 100% · 3 · 28% | 100% · 3 · 20.5% | 99.5% · 3 · 11.5% | 100% · 3 · 17.5% |
| Strong: mean tries | 2.96 | 3.13 | 3.30 | 3.02 |

Strong bot Score tiers (Purrfect / Great / Good / Cleared / missed, of 200):

- Morning stroll: 56 / 103 / 34 / 7 / 0
- Afternoon prowl: 41 / 103 / 45 / 11 / 0
- Midnight patrol: 23 / 108 / 54 / 14 / 1

The gates, per level, are the skill's: random wins at most 5%, ignoring dark
tiles wins at most 40%, combining tries wins at least 25 points more than using
only the latest try, and a strong player wins at least 99% with two tries to
spare at the median and goes Purrfect sometimes. The test also checks the
spread: the strong bot's Purrfect rate falls and its mean tries rise from
Morning stroll to Midnight patrol.
