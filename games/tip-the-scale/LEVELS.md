# Tip the Scale levels

Three levels for the level library (random spin), in
`content/levels/tip-the-scale.json`, easiest first. Same rules as the daily
game (weights 1 to 5, a wrong answer costs 3 tries, 7 tries, par 6), plus two
optional payload knobs that only levels use (0.6.0):

- `clues`: up to 2 weighings shown for free before the first move, in the log
  (dashed "Clue" row), on the scale and in the opening line.
- `tries`: fewer tries than the game's 7. The paws, counter, intro and opening
  line all show the level's number.

No level shares weights with a queued day (`51243`, `35124`), the intro demo
(`31452`) or another level. `src/levels.test.ts` checks validation, uniqueness
and the ramp; `src/difficulty.test.ts` checks the gates on all 120 plain puzzles.

| Id | Name | Weights (circle, triangle, square, diamond, star) | Knobs | Typical wins |
| --- | --- | --- | --- | --- |
| `l1` | Featherweight | 4, 1, 3, 5, 2 | clue: circle vs triangle | 88.1% |
| `l2` | Middleweight | 4, 3, 1, 5, 2 | none | 73.0% |
| `l3` | Heavyweight | 3, 5, 4, 1, 2 | 5 tries; clue: circle + square vs star | 49.6% |

## Why knobs (Dec 2026)

With weights alone, the typical player wins 66% to 80% on every one of the 120
puzzles, so no choice of weights makes a ramp a player would feel. Measured
across all 120 with the typical bot:

- one pair clue: 84% on average (77% to 92% by puzzle);
- 6 tries: 64% to 67% on the hardest puzzles;
- 5 tries (only on puzzles the best route solves in 5): 37% to 39%.

So l1 takes a pair clue on a puzzle where it helps most, and l3 sits between 5
and 6 tries: 5 tries plus a weak clue. "Circle + square are heavier than star"
is obvious and rules out only 28 of the 120 weight sets, so it adds just enough
slack. The best weighings still solve every level: l3 in exactly 5, with no
spare try, so any win there is Purrfect.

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
| Random | 1.8% | 1.7% | 1.5% |
| Skipper | 3.3% | 2.8% | 1.0% |
| Naive | 5.0% | 10.5% | 7.5% |
| Pairwise | wins in 7 | loses | loses |
| Gambler | 100% | 100% | 100% |
| **Typical** | **88.1%** | **73.0%** | **49.6%** |
| Strong / Careful | 100%, 5 tries | 100%, 6 tries | 100%, 5 tries |

Typical's tiers: l1 73% Purrfect, 15% Cleared, 12% Knocked off; l2 66% / 7% /
27%; l3 50% Purrfect, 50% Knocked off (no Cleared: every win is within par).

## Gates (purrhaps-game-generation)

| Gate | Result |
| --- | --- |
| Random wins ≤ 5% | Pass (≤ 1.8%) |
| Naive wins ≤ 40% | Pass (≤ 10.5%) |
| Weighing is necessary (skipper clearly worse) | Pass (≤ 3.3% vs 100%) |
| Strong always wins | Pass (l3 with no try to spare, by design) |
| Spread across ≥ 3 Score tiers | Pass (Purrfect, Cleared, Knocked off) |
