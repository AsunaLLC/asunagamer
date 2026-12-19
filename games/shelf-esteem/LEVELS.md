# Shelf Esteem levels

The level library for the random spin, in
[`content/levels/shelf-esteem.json`](../../content/levels/shelf-esteem.json),
easiest first. No level repeats a daily shelf, its set of things, or another
level (`contentKeys` and `findRepeats`), so any of them could become a real
day. `src/levels.test.ts` checks that every level passes `parsePuzzle`, that
colour twins also differ in finish (spots or stripes), that every level passes
the skill's difficulty gates, and that they get harder in order. All three
render cleanly at 320×560 and 390×780.

| Id | Level | Things | Look | Decoys | Feel |
| --- | --- | --- | --- | --- | --- |
| l1 | Tidy shelf | 6 | 15 s | 5: 2 colour twins (vase, sock), 3 strangers | Approachable: few things, but plenty of floor clutter |
| l2 | Odd socks | 7 | 15 s | 4: 2 colour twins (sock, cardboard box), 2 strangers | Typical: one thing short of the daily shelf, two odd socks to tell apart |
| l3 | Packed shelf | 9 | 20 s | 3: all colour twins (mug, fish, vase) | Hard: a full shelf, and every decoy is a near miss |

## Bot simulations

Bots from `src/sim.ts`, 400 runs per bot on each level (fixed seeds), with the
0.3.3 rules and item set. Win = whole shelf restored within 4 checks. Recall
scales with the shelf's load, in proportion to 8 / things and to the square
root of seconds / 15, clamped to 0.5–1.5. This is a modelling assumption, not
a measurement. At the daily size (8 things, 15 s) the scale is exactly 1.

| Level | Random | Naive glance | Never looks | Typical | Strong | Strong: median checks | Strong: Purrfect | Typical: Purrfect |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| l1 Tidy shelf | 0.0% | 33.5% | 0.0% | 99.5% | 100% | 1 | 64.0% | 12.8% |
| l2 Odd socks | 0.0% | 24.5% | 0.8% | 95.0% | 100% | 2 | 48.0% | 4.3% |
| l3 Packed shelf | 0.8% | 20.5% | 1.5% | 82.0% | 100% | 2 | 23.0% | 0.0% |
| Daily (generated, for reference) | 0.0% | 20.7% | 0.3% | 83.0% | 99.7% | 2 | 27.0% | 2.3% |

Median scores (naive / typical / strong): Tidy 50 / 79 / 100, Odd socks
46 / 75 / 93, Packed 42 / 69 / 89. Gates: random ≤ 5%, naive ≤ 40%, strong at
least 25 points ahead of never looking, strong ≥ 99% with 2 checks to spare
and some Purrfects, perfect memory always Purrfect, three or more tiers.

### Tuning notes

- Tidy shelf first had a 20 s look and 3 decoys: the naive glance won 55%.
  Cutting the look to 15 s and adding decoys brought it down.
- Packed shelf first had a 12 s look: even strong memory won only 88%, and
  16 s still gave 95–98%. At 20 s it passes, and making all three decoys twins
  keeps it the hardest of the three for typical players.
- 0.3.0 renamed seven kinds in place (plant, book, candle, lamp, hourglass,
  trophy and apple became catnip, bowl, brush, feather, post, milk and box);
  the numbers moved by a point or two because the floor's shuffle is seeded
  from the item ids.
