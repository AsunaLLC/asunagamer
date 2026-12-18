# Rule Breaker levels

Speedrun feedback on 0.3.0, verdict Fix: "Not fun, Confusing rules, Too easy"
(Purrfect on Warm-up after 2 tests). 0.4.0 answers it:

- **Testing is the only way in.** A sort now says just right or wrong, never
  how many tiles were right, and a wrong sort costs 3 tries. A sort can't be
  used as a cheap test any more.
- **The examples don't give the sort away.** Every puzzle must pass
  `qualityProblems` (in `src/content.ts`, run by `pnpm mewtex check`): the
  likeliest sort from the examples alone is at most 50% likely, the true sort
  is not among the first two guesses, and a careful tester wins with 2 tries
  to spare.
- **Clear rules.** One page with two numbered steps, "1 Test a tile" and "2 Sort
  the mystery tiles", each explaining itself and showing its latest result under
  its button. Mystery tiles are dragged (or tapped, then a bin tapped) into
  Follows or Breaks; "Check sort" checks them. A "5 tries left" counter sits
  under the paw icons.

Three levels for the level library (the random spin) are in
`content/levels/rule-breaker.json`, easiest first: `l1` Warm-up, `l2` Second
look, `l3` Sore loser. Each passes `parsePuzzle`,
`qualityProblems` and `findRepeats` against the queue, so any of them could
become a real day. The queued daily (day #4, slot 3) was replaced by a new
puzzle under the same gates. Level names don't give the rule away (the rules
are in the JSON, so testers shouldn't open it).

| Level | Difficulty | Sorts still possible from the examples | Likeliest | True sort's rank |
| --- | --- | --- | --- | --- |
| Warm-up | approachable | 15 | 29% | 5th |
| Second look | typical | 32 | 24% | 11th |
| Sore loser | hard | 12 | 33% | 8th |
| daily (day #4) | typical | 36 | 34% | 6th |

## Bot simulations

`src/difficulty.test.ts`: 100 runs per bot, fixed seeds, 8 tries, par 3. The
bots (`src/sim.ts`) reason over 3,764 distinct rules of one, two or three
features, favouring simple ones.

- **random**: a coin flip between testing any legal tile and checking any sort.
- **naive**: tests two random tiles, then sorts each mystery tile like the
  evidence tile it most resembles; learns nothing from a wrong sort.
- **skipper**: perfect reasoning, never tests (skips the core mechanic).
- **intuitive**: a good human-like player: considers only one- or two-feature
  rules until they're ruled out, picks one of its three most useful tests and
  sorts once it feels 60–90% sure.
- **strong**: near-optimal: always the most informative test, sorts at 80% sure.

| Level | Bot | Win | Median tries | Median score | Purrfect |
| --- | --- | --- | --- | --- | --- |
| Warm-up | random | 1% | 8 | 20 | 0% |
| | naive | 11% | 8 | 25 | 9% |
| | skipper | 0% | 8 | 25 | 0% |
| | intuitive | 100% | 4 | 90 | 33% |
| | strong | 100% | 4 | 90 | 0% |
| Second look | random | 0% | 8 | 20 | 0% |
| | naive | 0% | 8 | 20 | 0% |
| | skipper | 0% | 8 | 25 | 0% |
| | intuitive | 80% | 7 | 60 | 0% |
| | strong | 100% | 5 | 80 | 0% |
| Sore loser | random | 2% | 8 | 20 | 1% |
| | naive | 0% | 8 | 15 | 0% |
| | skipper | 0% | 8 | 25 | 0% |
| | intuitive | 69% | 8 | 50 | 0% |
| | strong | 100% | 6 | 70 | 0% |
| daily (day #4) | random | 2% | 8 | 20 | 1% |
| | naive | 0% | 8 | 15 | 0% |
| | skipper | 0% | 8 | 20 | 0% |
| | intuitive | 100% | 7 | 60 | 4% |
| | strong | 100% | 5 | 80 | 0% |

Every gate passes on every level and the daily: random wins 5% or less; naive
wins 11% or less with a median in Knocked off; never testing loses every time
(0.3.0: it won every time); a careful tester always wins with 2–3 tries to
spare; Purrfect is rare (strong 0%, intuitive 0–4% outside the Warm-up's 33%);
results cover at least three Score tiers; and the levels get harder in order
(intuitive median 90 → 60 → 50, wins 100% → 80% → 69%).

Re-checked on 0.4.6 (rules unchanged since 0.4.0). The old Second look was
won 99% of the time by the typical bot, no real step up from Warm-up, so l2
was rewritten ("Anything tangerine, or any square", with examples that point
elsewhere). The typical (intuitive) bot over 400 runs per level now wins
100% / 79% / 69% (median score 90 / 60 / 50, Purrfect 35% / 0% / 0%), and
`difficulty.test.ts` requires l2 to win at least 10 points less than l1.

A Purrfect now needs a lucky or inspired two tests: the strong bot never
risks a sort that early, because a wrong sort costs as much as three tests.
