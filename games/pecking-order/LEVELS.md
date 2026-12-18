# Purrecedence levels

The three levels for the home page's random spin live in
[`content/levels/pecking-order.json`](../../content/levels/pecking-order.json),
easiest first. Each one passes `parsePuzzle`, repeats no daily answer or item
set and no other level (`src/logic.test.ts`), and starts with no row in its
right place.

| Level | Items | Sorted (top to bottom) | The catch |
| --- | --- | --- | --- |
| l1 Founders | 6 | Nintendo 1889, Ford Motor Company 1903, LEGO 1932, IKEA 1943, Sony 1946, Google 1998 | Nintendo is older than Ford; IKEA and Sony are three years apart |
| l2 Peaks | 7 | Ben Nevis 1,345 m, Mount Olympus 2,918 m, Mount Fuji 3,776 m, Matterhorn 4,478 m, Kilimanjaro 5,895 m, Aconcagua 6,961 m, Mount Everest 8,849 m | Olympus sits between Ben Nevis and Fuji; Aconcagua is taller than Kilimanjaro |
| l3 Due north | 7 | Tokyo 35.7, New York City 40.7, Rome 41.9, Toronto 43.7, Montreal 45.5, Seattle 47.6, Paris 48.9 (degrees north) | Rome is north of New York; Paris is north of Seattle and Montreal |

Peaks carries `"unit": "m"`, so players who use feet see feet. Founders and
Due north show their own text (years and degrees north) and don't convert.

Facts were checked against published references:

- Founding dates: Nintendo 23 Sep 1889; Ford 16 Jun 1903; the LEGO Group 1932; IKEA 1943; Sony (as Tokyo Tsushin Kogyo) 7 May 1946; Google 4 Sep 1998.
- Summit heights: Everest 8,848.86 m (2020 survey); Mount Olympus (Mytikas) 2,917.7 m; Matterhorn 4,478 m; Fuji 3,776 m; Kilimanjaro 5,895 m; Aconcagua 6,961 m; Ben Nevis 1,345 m.
- Latitudes are for the city centres.

The closest neighbours are 3 years, 702 m and 1.2 degrees apart, so no pair is
arguable.

## Bot simulations

`src/difficulty.test.ts` plays the real rules from `logic.ts` (three tries;
each row is marked only right place or not) and asserts the targets in the
purrhaps-game-generation skill (`references/depth-and-difficulty.md`). The
numbers below are from 2,000 runs per bot per level:
`SIM_RUNS=2000 SIM_REPORT=1 npx vitest run src/difficulty.test.ts --silent=false`.
CI runs 300.

Knowledge model: a player's hunch about each item is its true place in the
level's value range (0 to 1) plus Gaussian noise, drawn once per player. Close
values are easy to confuse, and more items give more chances to.

- **random**: a random order every try.
- **naive**: no knowledge and no inference; keeps the purple rows and shuffles the rest.
- **skipper**: Strong's knowledge, but never reads the marks; re-sorts by a second-guessed hunch each try.
- **typical**: a rougher hunch (noise 0.3 of the range, against Strong's 0.2, much as Ranked's typical bot is ±35% against ±10%). Reads only the marks on screen, which are the last submission's. Keeps the purple rows, re-sorts the grey ones by hunch, and won't put a row back where it was just marked grey. It doesn't search every possible order.
- **strong**: hunch noise 0.2; remembers every mark and plays the order closest to its hunch that fits them all.
- **blind**: no knowledge, remembers every mark; plays any order that fits. It shows that winning needs some sense of the topic.

| Level | Bot | Win | Median score | Purrfect | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Founders | random | 0% | 7 | 0% | 0% | 0% | 100% |
| | naive | 3% | 13 | 0% | 0% | 3% | 97% |
| | skipper | 17% | 20 | 7% | 5% | 5% | 83% |
| | **typical** | **73%** | 40 | 4% | 43% | 26% | 27% |
| | strong | 99% | 70 | 11% | 72% | 16% | 1% |
| | blind | 18% | 20 | 0% | 0% | 18% | 82% |
| Peaks | random | 0% | 6 | 0% | 0% | 0% | 100% |
| | naive | 1% | 11 | 0% | 0% | 1% | 99% |
| | skipper | 9% | 17 | 4% | 3% | 3% | 91% |
| | **typical** | **64%** | 40 | 2% | 32% | 31% | 36% |
| | strong | 97% | 70 | 6% | 59% | 32% | 3% |
| | blind | 6% | 11 | 0% | 0% | 6% | 94% |
| Due north | random | 0% | 6 | 0% | 0% | 0% | 100% |
| | naive | 1% | 11 | 0% | 0% | 1% | 99% |
| | skipper | 10% | 17 | 4% | 3% | 3% | 90% |
| | **typical** | **63%** | 40 | 2% | 30% | 31% | 37% |
| | strong | 95% | 70 | 4% | 58% | 33% | 5% |
| | blind | 5% | 11 | 0% | 0% | 5% | 95% |

(No bot scores Great: with three tries the scores are 100, 70 and 40.)

How to read it:

- **Difficulty gate.** Typical wins 63–73%, and only 3–6% of its wins are Purrfect. Strong wins 95–99%.
- **Approachable level.** Founders sits slightly above the 40–70% daily band on purpose, as the warm-up. The test allows up to 80% there and 70% on the others.
- **The marks matter.** Ignoring them (skipper) costs 82–88 points of win rate against Strong. Random and Naive almost never win.
- **Why Due north is the hardest the gates allow.** In this model Strong and Typical rise and fall together. Seven items with Strong at 95% is as hard as a level can get before Strong drops below its gate (eight items fall to 65–89%). Its extra difficulty against Peaks shows in Strong (95% against 97%) and in Purrfect (4% against 6%).
- **The model treats every topic as equally familiar.** Real players know company founding years better than latitudes, so the ramp from Founders to Due north should feel steeper than these numbers.
