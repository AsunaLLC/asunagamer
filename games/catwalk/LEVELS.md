# Catwalk levels

Three walks for the level library (the random spin), in
[`content/levels/catwalk.json`](../../content/levels/catwalk.json), easiest
first. None of them is a queued daily or the how-to-play demo, and all three
pass `parsePuzzle` (one walk fits the row counts, column counts and paw
prints) and the queue's `findRepeats` rule. `src/levels.test.ts` checks all
of this and reruns the numbers below.

Rewritten for 0.6.0, the edge-count rework. The user's feedback on the old
"draw a walk, see which tiles light up" loop was "Takes no skill, is just
guess and try again". Now the numbers along the top and left say how many
tiles the walk uses in each column and row, and exactly one walk fits them, so
the walk is worked out, not guessed. Make candidates with
`pnpm --filter @purrhaps/game-catwalk exec tsx scripts/generate.ts 60 11`.

## Bot simulation

Bots are in `src/sim.ts`. **rows** and **cols** use only half the clues (and
the paw prints); **typical** plans each walk from the clues it noticed,
overlooking each with probability 0.5 (`TYPICAL_SLIP`), but never one a wrong
try turned pink. The game has no limit on tries; a bot that isn't done in
three gives up (`PATIENCE`). Win rate · Purrfect rate (first try), 200 runs:

| Bot | Morning stroll | Afternoon prowl | Midnight patrol |
| --- | --- | --- | --- |
| Random walk | 0.5% · 0% | 0% · 0% | 0% · 0% |
| Row counts only | 14.5% · 3.5% | 16.5% · 4% | 3% · 2% |
| Column counts only | 32% · 11% | 24.5% · 9.5% | 2.5% · 0.5% |
| Typical | 99% · **46%** | 98.5% · **36.5%** | 94.5% · **21.5%** |

Gates: random 2% or less, each half of the clues 50% or less, typical 90% or
more, and the typical Purrfect rate falls at least 5 points per level.
