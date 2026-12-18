# Shelf Esteem playtest levels

Three fresh shelves for the level library (random spin), in
[`content/levels/shelf-esteem.json`](../../content/levels/shelf-esteem.json).
None of them is the queued daily, and their shelves and sets of things never
repeat the queue's (`contentKeys` and `findRepeats`), so any of them could be
promoted to a real day. `src/playtest.test.ts` checks that every level passes
`parsePuzzle`, that colour twins also differ in finish (spots or stripes), and
that every level passes the skill's difficulty gates. All three were
rendered through the host at 320×560 and 390×780 (study, floor, check and
review screens): no overflow, no overlap, every target at least 44 px.

| Level | Things | Look | Decoys | Feel |
| --- | --- | --- | --- | --- |
| Tidy shelf | 6 | 15 s | 5: 2 colour twins (vase, sock), 3 strangers | Approachable: few things, but plenty of floor clutter |
| Odd socks | 7 | 15 s | 4: 2 colour twins (sock, cardboard box), 2 strangers | Typical: one thing short of the daily shelf, two odd socks to tell apart |
| Packed shelf | 9 | 20 s | 3: all colour twins (mug, fish, vase) | Hard: a full shelf, and every decoy is a near miss |

## Bot simulations

Bots from `src/sim.ts`, 400 runs per bot on each level (fixed seeds). Win =
whole shelf restored within 4 checks. Recall scales with the shelf's load,
in proportion to 8 / things and to the square root of seconds / 15, clamped
to 0.5–1.5. This is a modelling assumption, not a measurement. At the daily
size (8 things, 15 s) the scale is exactly 1.

| Level | Random | Naive glance | Never looks | Typical | Strong | Strong: median checks | Strong: Purrfect | Typical: Purrfect |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tidy shelf | 0.0% | 35.3% | 0.5% | 99.3% | 100% | 1 | 64.8% | 10.0% |
| Odd socks | 0.0% | 22.8% | 0.5% | 93.5% | 100% | 2 | 44.8% | 6.3% |
| Packed shelf | 0.8% | 23.5% | 0.5% | 82.0% | 99.5% | 2 | 22.5% | 1.0% |
| Daily (generated, for reference) | 0.0% | 20.7% | 0.3% | 83.0% | 99.7% | 2 | 27.0% | 2.3% |

Median scores (naive / typical / strong): Tidy 52 / 79 / 100, Odd socks
46 / 75 / 93, Packed 43 / 69 / 89. Every level spreads across all five Score
tiers. Gates: random ≤ 5%, naive ≤ 40%, strong at least 25 points ahead of
never looking, strong ≥ 99% with 2 checks to spare and some Purrfects,
perfect memory always Purrfect, three or more tiers.

### Tuning notes

- Tidy shelf first had a 20 s look and 3 decoys: the naive glance won 55%.
  Cutting the look to 15 s and adding decoys brought it to 35%.
- Packed shelf first had a 12 s look: even strong memory won only 88%, and
  16 s still gave 95–98%. At 20 s it passes, and making all three decoys twins
  keeps it the hardest of the three for typical players (82%).
