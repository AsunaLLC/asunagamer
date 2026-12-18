# Purrtent Pending playtest levels

Three fresh puzzles for the level library (random spin), in
[`content/levels/purrtent-pending.json`](../../content/levels/purrtent-pending.json),
spread approachable, typical and hard. None of them reuses a machine (patent)
from the queued daily or the how-to-play demo. All three pass `parsePuzzle` and
the queue's `findRepeats` rule, so any of them could later become a real day.
`src/difficulty.test.ts` checks all of this and reruns the numbers below on
every `pnpm check`.

Each level is authored in [`tools/machines.json`](tools/machines.json) and
built by `tools/prepare-drawings.py` (crops, 1-bit WebP, part markers).

| Level | Spread | Machines (US patent, year) | Links | Decoys | Paws |
| --- | --- | --- | --- | --- | --- |
| Junior clerk | approachable | Ice-cream freezer (3,254, 1843), moving stairway (470,918, 1892) | 2 + 2 | 4 + 3 | 6 |
| Senior examiner | typical | Pencil sharpener (594,114, 1897), apple parer (633,243, 1899), ice-cream disher (576,395, 1897) | 2 + 2 + 3 | 4 + 3 + 4 | 9 |
| Chief of patents | hard | Rotary egg beater (892,856, 1908), Edison's tinfoil phonograph (200,521, 1878), streetcar window wiper (743,801, 1903) | 3 + 3 + 3 | 4 + 4 + 3 | 9 |
| Queued daily (reference) | | Coffee mill (351,290, 1886), geared egg beater (955,672, 1910), rocking churn (502,628, 1893) | 2 + 3 + 3 | 4 + 3 + 4 | 9 |

## How the bots play

The core mechanic is reading the drawing. A run only says how far the motion
got before it jammed, so a player who can't read the machine has to brute
force it. Bots are in `src/sim.ts`:

- **Random:** any layout it hasn't run, with no memory.
- **Naive:** follows the drawing by proximity, each part to the nearest one,
  then shuffles, never reasoning about where runs jammed.
- **Skipper:** never reads the drawing but reasons perfectly from every jam
  (the mechanic-skipper).
- **Typical / Sharp / Solver:** read each link of a chain with probability
  60% / 90% / 100%, guess the rest, and reason perfectly from jams.

## Bot simulation

Each cell is 400 games of one bot on one puzzle: win rate · median runs ·
Purrfect rate (every machine on its first run).

| Bot | Junior clerk | Senior examiner | Chief of patents | Queued daily |
| --- | --- | --- | --- | --- |
| Random | 2.3% · 6 · 0.3% | 0.3% · 9 · 0% | 0% · 9 · 0% | 0.3% · 9 · 0% |
| Naive (nearest part) | 9.8% · 6 · 0% | 0.3% · 9 · 0% | 0% · 9 · 0% | 1.3% · 9 · 0% |
| Skipper (jams only) | 12.5% · 6 · 0.3% | 2% · 9 · 0% | 0% · 9 · 0% | 0.5% · 9 · 0% |
| Typical (reads 60%) | 72% · 5 · 21.5% | 64.8% · 8 · 6.8% | 43.3% · 9 · 3.3% | 55.3% · 9 · 5.8% |
| Sharp (reads 90%) | 98% · 2 · 72.3% | 98% · 3 · 56.3% | 95.3% · 3 · 50.5% | 97.5% · 3 · 51.5% |
| Solver (reads all) | 100% · 2 · 100% | 100% · 3 · 100% | 100% · 3 · 100% | 100% · 3 · 100% |

Typical bot Score tiers (Purrfect / Great / Good / Cleared / missed, of 400):

| Level | Purrfect | Great | Good | Cleared | Missed |
| --- | --- | --- | --- | --- | --- |
| Junior clerk | 86 | 50 | 55 | 97 | 112 |
| Senior examiner | 27 | 56 | 86 | 90 | 141 |
| Chief of patents | 13 | 34 | 54 | 72 | 227 |
| Queued daily | 23 | 41 | 74 | 83 | 179 |

## Gates (all pass on every level)

- Random wins at most 5%; naive at most 40%.
- The core mechanic is necessary: solver and sharp both beat the skipper by
  more than 25 points of win rate (smallest gap: 85.5 points, Junior clerk).
- Fair: the solver always wins on one run per machine, with at least two paws
  to spare; a sharp reader wins at least 90%.
- Results spread over at least three Score tiers.

The levels get harder through longer chains and more convincing decoys (the
fixed rack of teeth in the pencil sharpener, the bearing the phonograph's
screw runs through, the wire loop the egg beater spins round), not obscurity:
every chain is described in its patent, and the zoom view names every part.
