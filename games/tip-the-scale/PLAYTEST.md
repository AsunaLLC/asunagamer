# Tip the Scale playtest levels

Three fresh levels for the local speedrun, in `content/playtest/tip-the-scale.json`,
ordered from approachable to hard. None of them is a queued daily answer
(`41625`) or the intro demo (`31462`), and each uses a different spare weight, so
any of them could later be promoted to a real day. `src/playtest.test.ts`
checks validation, uniqueness and the difficulty ordering.

| Level | Weights (circle, triangle, square, diamond, star) | Spare | Intended |
| --- | --- | --- | --- |
| Kitten scale | 5, 6, 2, 1, 3 | 4 | Approachable |
| House cat | 6, 2, 5, 4, 3 | 1 | Typical |
| Big cat | 3, 4, 1, 5, 2 | 6 | Hard |

## How they were picked

All 720 possible weight sets were run through the bots below, then ranked by
how many lives the two human-like weighing bots needed. The levels sit at the
easy end (bottom 1%), the median (36th to 55th percentile) and the hard end
(top 1%) of that ranking. The hard end was limited to sets the
strong bot still solves with at least two lives to spare.

## Bots

- **Random:** any legal weighing or answer (2,000 runs per level).
- **Naive:** weighs four fixed pairs, then submits answers consistent with everything seen (200 runs).
- **Skipper:** never weighs; submits answers consistent with earlier marks (200 runs).
- **Strong:** the weighing that minimises the worst case, until one set is left (deterministic).
- **Pairwise:** a person comparing one shape against another, answering once two or fewer sets remain (200 runs).
- **Careful:** a person using any weighing that splits best on average, answering once two or fewer sets remain (200 runs).

## Results

Lives used out of 10 (win rate, median, mean). Purrfect means a win within 4 lives.

| Bot | Kitten scale | House cat | Big cat |
| --- | --- | --- | --- |
| Random | 0.9% win | 0.7% win | 0.6% win |
| Naive | 100%, median 6 (Great/Good) | 100%, median 6 (Great/Good) | 100%, median 6 (Great/Good) |
| Skipper | 100%, median 3, all Purrfect | 100%, median 3, all Purrfect | 100%, median 3, all Purrfect |
| Strong | wins in 7 (Good) | wins in 8 (Good) | wins in 8 (Good) |
| Pairwise | 100%, median 8, mean 8.4 (Good/Cleared) | 100%, median 9, mean 9.4 (Cleared) | 100%, median 10, mean 9.6 (Cleared) |
| Careful | 100%, 6 every run (Great) | 100%, median 7, mean 7.4 (Good) | 100%, median 9, mean 8.6 (Cleared/Good) |

## Gates (purrhaps-game-generation)

| Gate | Result |
| --- | --- |
| Random wins ≤ 5% | Pass on every level (≤ 0.9%) |
| Strong wins with ≥ 2 lives to spare | Pass (7, 8, 8 of 10) |
| Spread across ≥ 3 Score tiers | Pass (Purrfect, Great, Good, Cleared all appear) |
| Naive wins ≤ 40% | **Fail on every level** (100%) |
| Core mechanic necessary (skipper clearly worse than strong) | **Fail on every level**: skipping the scale is Purrfect in 3 |

The two failures come from the rules, not the levels. They are the same on all
720 weight sets: the skipper needs a mean of 2.5 to 3.1 lives on every one. Per-shape
answer marks (right / off by one / further off) carry more information than a
weighing, so guessing beats weighing. Payloads only change how hard the
*weighing* route is, which is what these three levels vary. Fixes for the next
version, in the skill's order: answers say only "N of 5 right", answers cost
more than weighings, or one answer only. Re-run these bots after any rules change.
