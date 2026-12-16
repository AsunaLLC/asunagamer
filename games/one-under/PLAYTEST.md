# One Under playtest holes

Three fresh holes for the local speedrun, in
[`content/playtest/one-under.json`](../../content/playtest/one-under.json),
ordered approachable → typical → hard. None is in the daily queue, and each
passes `parsePuzzle` and `qualityProblems`, so any of them could be promoted to
a real day. `src/playtest.test.ts` checks that, plus a fast seeded sample of
the depth gate. No bundle change was needed: the hole has been in the payload
since 0.3.0.

## Why these pass the depth gate

The skill measured the queued course at **65.5%** wins for a "point roughly
at the cup" bot (this repo's naive bot gets 71.8% there, and 27.2% for
random putts). An open green lets any putt that reaches the cup drop. So every
playtest hole tucks the cup in a yarn **fort** with one mouth, which faces away
from the tee. A straight putt only bounces off the wall. To drop it you have
to plan a bank or a lay-up into the mouth first. Holes were picked from 1,050
generated forts on these numbers and on how they look.

## Bots (`src/sim.ts`, real physics, seeded)

- **Random**: any angle, any power.
- **Naive**: aims at the cup ±5°, random power. Never plans.
- **Skipper**: aims exactly at the cup and picks the best power, but never
  banks or plays around the yarn. It skips the core mechanic.
- **Strong**: searches about 18,000 putts per stroke for the most forgiving
  hole-out. If none is forgiving, it lays up where a straight putt is most open,
  then executes with ±1° of aim and ±2 power of error.
- **Sloppy planner**: the strong bot's plan, with ±2.5° and ±5 power of error.
  This is closer to a person who has read the hole.

Win = holed within 6 strokes; par 3; two strokes or fewer is Purrfect.

| | The tuck (approachable) | Yarn fort (typical) | Cellar cup (hard) | Gate |
| --- | --- | --- | --- | --- |
| Tee → cup | top right → bottom left | bottom right → right side | left → bottom middle | |
| Yarn balls | 4 | 5 | 4 | |
| **Random** (4,000 runs) | **4.9%** | **1.0%** | **1.6%** | ≤ 5% |
| **Naive** (2,000) | **27.5%**, 5.5% par or better | **21.1%**, 6.5% | **5.6%**, 1.0% | ≤ 40% |
| Naive median score | 0 (Knocked off) | 0 | 0 | Cleared or Knocked off |
| **Skipper** (300) | 42.3%, median miss | 37.0%, median miss | 11.7%, median miss | ≥ 25 pts below Strong |
| **Strong** (100) | **100%**, median 2, 95% par or better | **99%**, median 3, 82% | **99%**, median 2, 88% | ≥ 99%, ≥ 2 lives spare |
| Strong tiers | 74 Purrfect · 21 Great · 5 Good | 34 · 48 · 14 Good · 3 Cleared · 1 miss | 66 · 22 · 8 Good · 3 Cleared · 1 miss | some Purrfect |
| Sloppy planner (60) | 95%, median 3 | 91.7%, median 4 | 91.7%, median 3 | |
| Sloppy tiers | 26 · 16 · 11 · 4 · 3 miss | 10 · 14 · 22 · 9 · 5 miss | 16 · 17 · 12 · 10 · 5 miss | |

All three meet every row of the gate, and across the bots the results span all
five Score tiers. Strong beats Skipper by 58, 62 and 87 points.

## Borderline

- **The tuck's random rate is 4.9%**, just under the 5% bar. It's the
  approachable hole on purpose, but promote it with that in mind.
- **The order depends on who's playing.** Cellar cup is the hardest if you
  don't plan (naive 5.6%, skipper 11.7%). Yarn fort is the hardest to finish
  under par once you do plan (the strong median is 3, and the sloppy planner
  makes par or better only 40% of the time).
- Yarn touching a rail pokes a few pixels into the rail frame (2 px on The tuck,
  4 px on Cellar cup). That's cosmetic; the ball can't pass there anyway.
- One Under is still about a single plan per hole: once you've read the fort,
  the bank or lay-up is the whole puzzle. That's the thing to judge in the
  playtest.

Re-measure with `pnpm --filter @purrhaps/game-one-under sim` (a few minutes;
same seeds, same numbers).

<details>
<summary>Spoilers: the strong bot's lines</summary>

Angles are screen angles: 0° points right, 90° points down.

- The tuck: −32° (up and right), power 80. It stops at (62, 376), in the
  fort's mouth; tap it in.
- Yarn fort: 144° (down and left), power 96. The rails bring it round to
  (201, 210), under the fort's mouth; putt it in.
- Cellar cup: 122° (down and left), power 64. It comes off the left rail to
  (171, 443) on the cellar floor; putt it in.

</details>
