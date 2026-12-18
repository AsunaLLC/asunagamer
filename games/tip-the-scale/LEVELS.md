# Tip the Scale levels

Three levels for the level library (random spin), in
`content/levels/tip-the-scale.json`, easiest first. They use the current rules
(0.5.0: weights 1 to 5, a wrong answer costs 3 tries, 7 tries, par 6) and are
different from every queued day (`51243`, `35124`) and the intro demo (`31452`).
`src/levels.test.ts` checks validation, uniqueness and the ramp;
`src/difficulty.test.ts` checks the gates on all 120 possible puzzles.

| Id | Name | Weights (circle, triangle, square, diamond, star) | Intended |
| --- | --- | --- | --- |
| `l1` | Featherweight | 4, 5, 2, 1, 3 | Approachable |
| `l2` | Middleweight | 4, 3, 1, 5, 2 | Typical |
| `l3` | Heavyweight | 3, 4, 5, 1, 2 | Hard |

## How they were picked (Dec 2026, 7 tries)

All 120 puzzles were run through the bots in `src/bots.ts`. Under seven
tries the typical player wins 66% to 80% everywhere, and at 2,000 runs the
finalists all sit between 72% and 75%, so puzzles differ in steadier ways:

- how many weighings the best route needs (5 on a few puzzles, 6 on the rest);
- whether that route ever ends on a 50/50 between two weight sets (a player who
  guesses then loses half the time, since a wrong answer costs 3 of 7 tries);
- whether weighing one shape against one other is fast enough to win.

`l1` is one of only two puzzles where all three go the player's way (the other,
`21435`, is harder for the naive player). `l2` needs 6 but never forces a guess;
`l3` needs 6 and the usual route ends on a 50/50. The 0.4.0 `l2` and `l3`
(`41532`, `52314`) were both in the 50/50 class, so they didn't ramp and were
replaced in place (pre-launch).

## Bots

- **Random:** any legal weighing or answer.
- **Naive:** weighs four fixed pairs, then answers with anything that fits.
- **Skipper:** never weighs; answers with anything that fits earlier answers.
- **Strong / Careful:** the best weighing (worst case / on average), answers when sure.
- **Gambler:** like Careful, but takes a 50/50 guess when two sets are left.
- **Typical:** a weighing from the better quarter of useful ones (good, rarely
  the best), and a 50/50 guess when two sets are left.
- **Pairwise:** only ever weighs one shape against one other.

## Results

Win rate (random and typical 2,000 runs; naive, skipper and gambler 400; the
others are deterministic):

| Bot | l1 Featherweight | l2 Middleweight | l3 Heavyweight |
| --- | --- | --- | --- |
| Random | 1.5% | 1.7% | 1.6% |
| Skipper | 2.5% | 2.8% | 3.3% |
| Naive | 21.7% | 10.5% | 8.0% |
| Pairwise | wins (Purrfect) | loses | loses |
| Gambler | 100% | 100% | 41% |
| **Typical** | **75.1%** | **73.0%** | **71.9%** |
| Strong / Careful | 100%, 5 tries | 100%, 6 tries | 100%, 6 tries |

Typical's tiers: about two thirds Purrfect on every level, the rest split
between Cleared (a win on the 7th try) and Knocked off.

## Gates (purrhaps-game-generation)

| Gate | Result |
| --- | --- |
| Random wins ≤ 5% | Pass (≤ 1.7%) |
| Naive wins ≤ 40% | Pass (≤ 21.7%) |
| Weighing is necessary (skipper clearly worse) | Pass (≤ 3.3% vs 100%) |
| Strong wins with tries to spare | Pass, with one spare at most (6 of 7) |
| Spread across ≥ 3 Score tiers | Pass (Purrfect, Cleared, Knocked off) |

With seven tries, par 6 and only two possible win scores (100 at 6 or fewer,
40 at 7), a level can't be made much easier for a typical player: even l1
leaves them about one loss in four.
