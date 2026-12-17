# Ricochet playtest boards

Three fresh boards for the local speedrun, in
[`content/playtest/ricochet.json`](../../content/playtest/ricochet.json).
None of them is in the daily queue. `src/playtest.test.ts` checks that each
one passes `parsePuzzle`, `qualityProblems` (a full clear exists) and a fast
seeded version of the depth gate below.

## What changed to make the depth gate passable

On the standard felt (friction 132) a full-power ball rolls about 2,200 px
with a 58 px hit band, sweeping most of the table. Placing the prints well
can't fix that: the best of 120 optimized placements still let **16%** of
random shots win, and full power in a random direction won **41–49%** even
with the win bar raised to 7. Today's queued board measures **28.9%** random
and **90.3%** full-power.

So payloads may now set an optional **`friction`** (whole number, 132–400;
omitted = 132). Boards without it behave exactly as before, and their saved
shots replay the same. Thick felt (≥ 200) shortens rolls, so spraying at
full power stops working and the bank route has to be planned. The game
shows "Thick felt: the ball stops sooner." in the hint.

## Bots (exact, every quarter-degree angle × every power 1–100 = 144,000 shots)

Win = 5 of 12 prints. "Planned" bots aim near the board's designed route
(the shot a player reads off the print layout), with uniform error.

| Bot | Corner pocket (approachable) | Side door (typical) | Center ring (hard) | Today's queued board |
| --- | --- | --- | --- | --- |
| Felt (friction) | 260 | 260 | 330 | 132 |
| Start | bottom left (60, 445) | left wall (40, 300) | mid table (150, 250) | bottom centre (150, 432) |
| Designed route | 3 banks, −113°, power 89 | 3 banks, −108°, power 94 | 4 banks, −56°, power 100 | – |
| **Random** shot wins (gate ≤ 10%) | **5.6%** | **4.1%** | **2.8%** | 28.9% |
| **Naive**: full power, random direction (≤ 40%) | 35.9% | 28.4% | 18.5% | 90.3% |
| **Naive**: aim at a print, any power (≤ 40%) | 6.6% (median 1 print) | 2.3% (median 2) | 6.0% (median 2) | 27.4% |
| **Mechanic-skipper**: best straight shot, no banks | 3 prints, never wins | 3, never wins | 3, never wins | 3 |
| **Strong**: exhaustive search | 12/12, wins 100% | 12/12, 100% | 12/12, 100% | 12/12 (at −104.25°) |
| Shots that are Purrfect | 278 (0.19%) | 82 (0.057%) | 41 (0.028%) | – |
| Shots that are Great or better (≥ 10) | 0.49% | 0.19% | 0.14% | – |
| Planned ±1.5°, ±5 power | 100%, median 12 | 100%, median 12 | 100%, median 12 | – |
| Planned ±3°, ±10 | 100%, median 11 | 100%, median 10 | 98%, median 10 | – |
| Planned ±4°, ±15 | 100%, median 9 | 97.5%, median 9 | 92.8%, median 9 | 100%, median 8 |
| Planned ±6°, ±20 | 93.5%, median 7 | 84.3%, median 7 | 87.3%, median 7 | – |

Spread: the naive bots land in Knocked off (median 1–2 prints), rough
planning in Good (9 = 75), close planning in Great (10–11) and exact
planning in Purrfect, so results span at least four Score tiers. Difficulty
grows mainly through the Purrfect window (about 7× narrower from Corner
pocket to Center ring) and a longer, mid-table route on the hard board.

## Still borderline

Ricochet is still one decision per day. The bots show that reading the bank
route now matters and that random or full-power play rarely wins, but the
depth bar's "≥ 4 meaningful decisions" and "inference" rows are not met by
the format itself. That's the thing to judge in the playtest.

Boards were found by optimizing print placement along a planned route
against 3,000 random shots, then re-measured exactly as above.
