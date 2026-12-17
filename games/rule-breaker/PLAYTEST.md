# Rule Breaker playtest levels

Three fresh levels for the local speedrun, in
`content/playtest/rule-breaker.json`. None of them uses the queued daily's rule
or tile set, and each one passes `parsePuzzle` and `findRepeats` against the
queue, so any of them could become a real day later. Level names don't give the
rule away. (The rules themselves are in the JSON, so testers shouldn't open it.)

| # | Level | Difficulty | Rule family | After the examples alone |
| --- | --- | --- | --- | --- |
| 1 | Warm-up | approachable | one feature | 30 possible sorts, best guess 34% likely, the true sort 33% |
| 2 | Second look | typical | two features, "or" | 14 possible sorts, best guess 24%, the true sort 12% |
| 3 | Sore loser | hard | three features, "or" plus "and" | 13 possible sorts, best guess 37%, the true sort 5% (the examples point somewhere else) |

For comparison, the queued daily gives its sort away: with the examples alone the
true sort is 58% likely, and a bot that never tests wins it Purrfect every time.

## Bot simulations

Run by `src/difficulty.test.ts`: 100 runs per bot per level with fixed seeds and
8 paws. The bots live in `src/sim.ts` and reason over 3,764 distinct rules (one
feature, two features joined by and/or, and three features in every and/or
shape), with simple rules favoured.

- **random**: a coin flip between testing any legal tile and submitting any sort.
- **naive**: tests two random tiles, then sorts each mystery tile like the
  evidence tile it most resembles, and never uses the sort counts.
- **skipper**: perfect reasoning, but it never tests and only sorts (it skips
  the core mechanic).
- **intuitive**: a good player who only considers one- or two-feature rules
  until the evidence rules them all out.
- **strong**: near-optimal. It spends its two free tests on the most
  informative tiles, then sorts once one sort is 60% likely.

| Level | Bot | Win | Median tries | Median score | Purrfect |
| --- | --- | --- | --- | --- | --- |
| Warm-up | random | 3% | 8 | 20 | 0% |
| | naive | 2% | 8 | 20 | 0% |
| | skipper | 100% | 2 | 80 | 0% |
| | intuitive | 100% | 3 | 100 | 100% |
| | strong | 100% | 3 | 100 | 100% |
| Second look | random | 4% | 8 | 20 | 0% |
| | naive | 13% | 8 | 25 | 10% |
| | skipper | 100% | 3 | 60 | 0% |
| | intuitive | 100% | 3 | 100 | 64% |
| | strong | 100% | 4 | 90 | 45% |
| Sore loser | random | 8% | 8 | 20 | 3% |
| | naive | 1% | 8 | 20 | 0% |
| | skipper | 100% | 3 | 60 | 0% |
| | intuitive | 100% | 4 | 80 | 0% |
| | strong | 100% | 4 | 90 | 4% |

Gates that pass on every level: naive play wins 13% or less with a median score
in Knocked off; strong play wins every time with 4 or 5 paws to spare; results
cover at least three Score tiers; never testing costs 20 to 30 points at the
median and never reaches Purrfect. Difficulty rises from level to level: the
intuitive player's Purrfect rate goes 100% → 64% → 0%.

## Known gaps (rules, not levels)

These come from the game's rules, so no level can fix them. They are levers for
the next version:

1. **Random play wins 3–9%** (skill target: 5% or less). Each random sort wins 1
   time in 64, and 8 paws allow several of them. Lever: 7 paws, or seven mystery
   tiles.
2. **Never testing isn't slower, it just scores worse.** "N of 6 right" can say
   one of seven things, while a test says one of two, so a perfect reasoner who
   only sorts wins in a median 2–3 tries, against the strong player's 3–4. The
   skill wants the skipper to be 2 or more tries slower, or to win 25 points
   less often. Since 0.3.0 a wrong sort costs three paws (a test one), and the
   result is "N paws · par 3", so a skipper is both slower and scores worse:
   60 against the strong player's 90 on Second look and Sore loser. Warm-up
   has only two candidate rules, so one wrong sort settles it and the skipper
   still scores 90 there, 10 under the strong player. Lever left: a sort only
   says right or wrong.

## 0.4.0: three tests, one graded sort

Rule Breaker 0.4.0 replaced the paw budget (a test 1, a wrong sort 3, eight
paws) with three tests and one sort, scored by tiles right (6/6 Purrfect, 5/6
Good, less loses). `difficulty.test.ts` (100 runs each):

| Level | random | naive | skipper | intuitive | strong |
| --- | --- | --- | --- | --- | --- |
| Warm-up | 12% | 12% | 100% (5/6, Good) | 100% | 100% |
| Second look | 15% | 84% (8% Purrfect) | 0% | 98% | 100% |
| Sore loser | 10% | 17% | 0% | 0% | 92% |

Never testing now loses outright on two of three levels (it won 100% before).
The bots reason perfectly within what they imagine, so they split into "cracks
it" and "can't": real players land between. Second look is easy to eyeball;
new days should prefer rules that need a test to tell apart.
