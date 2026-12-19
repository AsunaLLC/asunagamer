# Purrecedence levels

The three levels for the home page's random spin live in
[`content/levels/pecking-order.json`](../../content/levels/pecking-order.json),
easiest first. Each one passes `parsePuzzle`, repeats no daily answer or item
set and no other level (`src/logic.test.ts`), and starts with no row in its
right place.

| Level | Items | Sorted (top to bottom) | The catch |
| --- | --- | --- | --- |
| l1 Founders | 5 | Nintendo 1889, LEGO 1932, IKEA 1943, Apple 1976, Google 1998 | Nintendo is the oldest by decades |
| l2 Peaks | 6 | Ben Nevis 1,345 m, Mount Olympus 2,918 m, Mount Fuji 3,776 m, Matterhorn 4,478 m, Kilimanjaro 5,895 m, Mount Everest 8,849 m | Olympus sits between Ben Nevis and Fuji; the Matterhorn is lower than Kilimanjaro |
| l3 Due north | 7 | Tokyo 35.7, New York City 40.7, Rome 41.9, Toronto 43.7, Montreal 45.5, Seattle 47.6, Paris 48.9 (degrees north) | Rome is north of New York; Paris is north of Seattle and Montreal |

Peaks carries `"unit": "m"`, so players who use feet see feet. Founders and
Due north show their own text (years and degrees north) and don't convert.

Facts were checked against published references:

- Founding dates: Nintendo 23 Sep 1889; the LEGO Group 1932; IKEA 1943; Apple 1 Apr 1976; Google 4 Sep 1998.
- Summit heights: Everest 8,848.86 m (2020 survey); Mount Olympus (Mytikas) 2,917.7 m; Matterhorn 4,478 m; Fuji 3,776 m; Kilimanjaro 5,895 m; Ben Nevis 1,345 m.
- Latitudes are for the city centres.

The closest neighbours are 11 years, 702 m and 1.2 degrees apart, so no pair
is arguable.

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
| Founders | random | 2% | 8 | 1% | 1% | 1% | 98% |
| | naive | 10% | 16 | 0% | 1% | 9% | 90% |
| | skipper | 46% | 23 | 27% | 13% | 7% | 54% |
| | **typical** | **86%** | 70 | 16% | 60% | 10% | 14% |
| | strong | 100% | 70 | 32% | 60% | 8% | 0% |
| | blind | 48% | 23 | 0% | 2% | 45% | 52% |
| Peaks | random | 0% | 7 | 0% | 0% | 0% | 100% |
| | naive | 3% | 13 | 0% | 0% | 3% | 97% |
| | skipper | 21% | 20 | 11% | 6% | 5% | 79% |
| | **typical** | **74%** | 70 | 6% | 44% | 24% | 26% |
| | strong | 97% | 70 | 11% | 71% | 15% | 3% |
| | blind | 21% | 20 | 0% | 0% | 21% | 79% |
| Due north | random | 0% | 6 | 0% | 0% | 0% | 100% |
| | naive | 1% | 11 | 0% | 0% | 1% | 99% |
| | skipper | 10% | 17 | 4% | 3% | 3% | 90% |
| | **typical** | **63%** | 40 | 2% | 30% | 31% | 37% |
| | strong | 94.7% | 70 | 4% | 58% | 33% | 5% |
| | blind | 5% | 11 | 0% | 0% | 5% | 95% |

(No bot scores Great: with three tries the scores are 100, 70 and 40.)

How to read it:

- **The ramp.** Typical wins 86%, then 74%, then 63%. Founders is a true warm-up; Peaks sits between it and the daily band (40–70%) that Due north meets. The test gates each level on its own band (75–95%, 65–82%, 40–70%). Purrfect stays under a fifth of Typical's wins.
- **Warm-up exceptions.** Five items are few enough that careful elimination with no knowledge (blind) wins Founders 48% of the time, so its Blind ceiling is 60%; the other levels keep 30%.
- **The marks matter.** Ignoring them (skipper) costs 54–85 points of win rate against Strong. Random and Naive rarely win.
- **Due north is the hardest the gates allow.** In this model Strong and Typical rise and fall together. Seven items with Strong at the 95% line is as hard as a level can get (eight items fall to 65–89%). Over 2,000 runs Strong wins 94.7%; CI's 300 runs give 95%+.
- **The model treats every topic as equally familiar.** Real players know company founding years better than latitudes, so the ramp from Founders to Due north should feel steeper than these numbers.
