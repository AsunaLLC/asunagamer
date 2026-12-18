# Pecking Order playtest levels

Three fresh levels for the level library (random spin) live in
[`content/levels/pecking-order.json`](../../content/levels/pecking-order.json).
None of them is the queued daily (landmarks by opening year), and each passes
`parsePuzzle` and repeats no queued answer or item set (`src/logic.test.ts`),
so any of them could later become a real day. In every level the starting
order puts no card in its correct slot.

| Level | Items | Sorted (top to bottom) | The catch |
| --- | --- | --- | --- |
| Approachable: Founders | 6 | Nintendo 1889, Ford Motor Company 1903, LEGO 1932, IKEA 1943, Apple 1976, Google 1998 | Nintendo is older than Ford |
| Typical: Peaks | 6 | Ben Nevis 1,345 m, Matterhorn 4,478 m, Mont Blanc 4,806 m, Kilimanjaro 5,895 m, Aconcagua 6,961 m, Mount Everest 8,849 m | The Matterhorn is lower than Mont Blanc; Aconcagua sits between Kilimanjaro and Everest |
| Hard: Due north | 7 | Tokyo 35.7, New York City 40.7, Rome 41.9, Toronto 43.7, Montreal 45.5, Seattle 47.6, Paris 48.9 (degrees north) | Rome is north of New York; Paris is north of Seattle and Montreal |

Facts were checked against published references: founding dates (Nintendo
23 Sep 1889, Ford 16 Jun 1903, LEGO 10 Aug 1932, IKEA 1943, Apple 1 Apr 1976,
Google 4 Sep 1998), summit heights (Everest 8,848.86 m from the 2020 survey;
Mont Blanc 4,805.59 m in 2021, which older sources give as 4,808 m; the order is
the same either way) and city-centre latitudes. All neighbouring values are at
least 1.1 degrees, 11 years or 300 m apart, so no pair is arguable.

## Bot simulations

`src/difficulty.test.ts` plays the real rules from `logic.ts` and asserts the
targets in the purrhaps-game-generation skill
(`references/depth-and-difficulty.md`). The numbers below are from 2,000 runs
per bot per level:
`SIM_RUNS=2000 SIM_REPORT=1 npx vitest run src/difficulty.test.ts --silent=false`.
CI runs 300.

Knowledge model: a player's hunch about each item is its true place in the
level's value range (0 to 1) plus Gaussian noise with a standard deviation of
0.2, drawn once per player. Close values are easy to confuse, and more items
give more chances to.

- **random**: a random order every try.
- **naive**: no knowledge and no inference; keeps the purple cards in place and shuffles the rest.
- **skipper**: Strong's knowledge, but never reads the colours. Each try it re-sorts by its hunch, second-guessed with 0.1 of extra noise.
- **strong**: hunch plus every mark; plays the order closest to its hunch that fits all the marks so far.
- **blind**: no knowledge at all, reads every mark; plays any order that fits.

| Level | Bot | Win | Median score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Founders | random | 1% | 7 | 0% | 0% | 0% | 0% | 99% |
| | naive | 30% | 26 | 0% | 0% | 3% | 27% | 70% |
| | skipper | 36% | 26 | 14% | 9% | 5% | 8% | 64% |
| | strong | 100% | 85 | 16% | 83% | 1% | 0% | 0% |
| | blind | 100% | 70 | 0% | 8% | 92% | 0% | 0% |
| Peaks | random | 0% | 7 | 0% | 0% | 0% | 0% | 100% |
| | naive | 30% | 26 | 0% | 0% | 4% | 26% | 70% |
| | skipper | 28% | 20 | 9% | 7% | 4% | 8% | 72% |
| | strong | 100% | 85 | 11% | 87% | 2% | 0% | 0% |
| | blind | 100% | 70 | 0% | 6% | 91% | 3% | 0% |
| Due north | random | 0% | 6 | 0% | 0% | 0% | 0% | 100% |
| | naive | 15% | 22 | 0% | 0% | 1% | 14% | 85% |
| | skipper | 13% | 17 | 4% | 3% | 2% | 5% | 87% |
| | strong | 100% | 85 | 5% | 90% | 5% | 0% | 0% |
| | blind | 100% | 70 | 0% | 0% | 82% | 17% | 0% |

Strong wins every run with a median of 2 tries (3 paws to spare). Blind
always wins too, in a median of 3 tries, so the levels are fair without any
trivia: the colours alone sort any of them within five tries. Reading the
colours is what wins. Ignoring them costs 64 to 87 points of win rate against
Strong, and random play never clears 1%.

Difficulty rises from Founders to Due north on every measure: Strong's perfect
rate (16%, 11%, 5%), the skipper's win rate (36%, 28%, 13%), and Blind sliding
from Good into Cleared (0%, 3%, 17%). The model treats every topic as equally
familiar, so for a real player Founders should feel easier still: Apple and
Google are widely known to the year, while mountain heights and latitudes are
not.
