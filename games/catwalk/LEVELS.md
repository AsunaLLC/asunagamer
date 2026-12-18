# Catwalk levels

Three walks for the level library (the random spin), in
[`content/levels/catwalk.json`](../../content/levels/catwalk.json), easiest
first. None of them is a queued daily or the how-to-play demo, and all three
pass `parsePuzzle` and the queue's `findRepeats` rule, so any of them could
become a real day. `src/levels.test.ts` checks all of this and reruns the
numbers below.

Rewritten for 0.4.0 (four tries): under the new rules the old Morning stroll
and Afternoon prowl were equally hard for a typical player (84% and 83%), so
both were replaced. Midnight patrol is unchanged. The new walks were drawn the
way `difficulty.test.ts` generates routes (random flap, bowl and length, then a
random walk with at least four turns). Of 86 candidates, 48 passed every
depth gate; these three give the clearest ramp, confirmed at 600 runs.

| Level | Id | Tiles | Turns | Walks that fit before any clue |
| --- | --- | --- | --- | --- |
| Morning stroll | l1 | 20 | 10 | 35,869 |
| Afternoon prowl | l2 | 18 | 9 | 16,709 |
| Midnight patrol | l3 | 18 | 10 | 17,952 |
| Queued daily (reference) | | 19 | 14 | 26,406 |

## Bot simulation

Bots are in `src/sim.ts`. The **typical** bot plays like the strong one but
overlooks each lit or dark tile with probability 0.2 (`TYPICAL_SLIP`) while
planning a walk, the way a person misses a clue on a busy garden. Each cell
is win rate · mean tries · Purrfect rate (won in 1 or 2 tries), 600 runs
(300 for the daily):

| Bot | Morning stroll | Afternoon prowl | Midnight patrol | Queued daily |
| --- | --- | --- | --- | --- |
| Random walk | 0% | 0% | 0% | 0% |
| Ignores dark tiles | 11.5% · 3.51 · 1% | 15.5% · 3.56 · 1% | 11% · 3.42 · 1.2% | 14% · 3.46 · 1% |
| Only the latest try | 72.5% · 2.39 · 49% | 61.3% · 2.76 · 23.5% | 48.2% · 3.02 · 11.7% | 59% · 3.08 · 10% |
| Typical | **95.5%** · 2.94 · 23.7% | **82.7%** · 3.23 · 11.2% | **67.3%** · 3.45 · 4.2% | 76% · 3.38 · 5% |
| Every clue (strong) | 100% · 2.54 · 47.8% | 97% · 2.96 · 21% | 93.7% · 3.20 · 9.8% | 97% · 3.02 · 15% |

The test reruns 200 seeded runs per bot and level (typical 95%, 85% and 74%;
strong 99.5%, 98.5% and 92.5%) and checks, per level, the game's own gates:
random wins at most 5%, ignoring dark tiles at most 40%, combining tries wins
at least 20 points more than using only the latest try, a strong player wins
at least 90% with a try to spare at the median and sometimes goes Purrfect,
and a typical player wins at least half the time. It also checks the ramp:
the typical win rate falls by at least 5 points per level, and the strong
bot's Purrfect rate falls and its mean tries rise.
