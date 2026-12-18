# Tip the Scale playtest levels

Three fresh levels for the level library (random spin), in `content/levels/tip-the-scale.json`,
ordered from easiest to hardest. They use the 0.4.0 rules and are different
from every set played so far: the queued days (`51243` and `35124`), the
intro demo (`31452`) and the 0.3.0 levels. `src/playtest.test.ts` checks validation,
uniqueness and the ordering; `src/difficulty.test.ts` checks the gates on all
120 possible puzzles.

| Level | Weights (circle, triangle, square, diamond, star) | Intended |
| --- | --- | --- |
| Featherweight | 4, 5, 2, 1, 3 | Easiest |
| Middleweight | 4, 1, 5, 3, 2 | Typical (median) |
| Heavyweight | 5, 2, 3, 1, 4 | Hardest 10% |

## 0.4.0 rules (after the speedrun)

User feedback, verdict Fix: "why do we have 6 weights and only 5 shapes?"
The bot sims for 0.3.0 also found that answers out-informed the scale: a bot
that never weighed won Purrfect in about 3 tries on every puzzle. So now:

- The five shapes weigh 1, 2, 3, 4 and 5, one weight each, matching the five
  answer buttons. No weight is left over.
- An answer only says right or wrong. The per-shape colours appear only in
  the review after the game.
- A weighing or a right answer uses 1 try; a wrong answer uses 3. You still
  have 10 tries. Par is 6 (Purrfect), then 85, 70, 55 and 40 points for 7 to 10 tries.

## Bots

- **Random:** any legal weighing or answer.
- **Naive:** weighs four fixed pairs, then answers with anything that fits.
- **Skipper:** never weighs; answers with anything that fits earlier answers.
- **Strong:** the weighing with the best worst case, answers when sure.
- **Careful:** the weighing that splits best on average, answers when sure.
- **Gambler:** like Careful, but takes a 50/50 guess when two sets are left.
- **Pairwise:** only ever weighs one shape against one other (how most people start).

## Results

All 120 possible puzzles (win rate; median tries out of 10):

| Bot | Win | Median | Tiers |
| --- | --- | --- | --- |
| Random | 2.4% | 10 | almost all Knocked off |
| Naive | 26.2% | 10 | mostly Knocked off, some Purrfect/Good |
| Skipper | 4.0% | 10 | almost all Knocked off |
| Strong | 100% | 6 (5 to 6) | all Purrfect |
| Careful | 100% | 6 (5 to 6) | all Purrfect |
| Gambler | 100% | 5 (mean 5.9) | Purrfect, Great, Good |
| Pairwise | 100% | 8 (7 to 8) | Good, some Great |

Per level (random 2,000 runs; naive, skipper and gambler 200; the others are deterministic):

| Bot | Featherweight | Middleweight | Heavyweight | Queued day `51243` |
| --- | --- | --- | --- | --- |
| Random | 1.9% win | 2.4% win | 2.5% win | 2.2% win |
| Naive | 49% win | 20.5% win | 18.5% win | 9.5% win |
| Skipper | 3.5% win | 2% win | 4.5% win | 3% win |
| Strong | 5 tries | 6 | 6 | 6 |
| Careful | 5 | 6 | 6 | 6 |
| Gambler | 5 every run | mean 6.3 | mean 6.7 | mean 6.3 |
| Pairwise | 7 (Great) | 8 (Good) | 8 (Good) | 8 (Good) |

The second queued day (`35124`) is also a median puzzle: strong and careful 6,
pairwise 8, gambler mean 5.75, naive 15% win.

## Gates (purrhaps-game-generation)

| Gate | 0.3.0 | 0.4.0 |
| --- | --- | --- |
| Random wins ≤ 5% | Pass | Pass (2.4%) |
| Naive wins ≤ 40% | Fail (100%) | Pass (26%) |
| Weighing is necessary (skipper clearly worse) | Fail (skipper Purrfect in 3) | Pass (4% vs 100%) |
| Strong wins with ≥ 2 tries to spare | Pass | Pass (6 of 10 at worst) |
| Spread across ≥ 3 Score tiers | Pass | Pass (all five appear) |

Under the new rules, puzzles differ less than they did: a careful weigher needs
5 or 6 tries on every one. The levels differ mostly in how often a 50/50 guess
fails and how many comparisons a one-against-one weigher needs. Using groups
on the pans (circle + triangle against the square) is what turns a Good into a
Purrfect.
