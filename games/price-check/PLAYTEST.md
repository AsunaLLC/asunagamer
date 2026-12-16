# Price Check playtest levels

Three fresh levels in `content/playtest/price-check.json`, none of them the
queued daily (Dec 2024: ground beef, whole chicken, bacon, white flour,
bananas). Each passes `parsePuzzle` and repeats no queued answer or content
(`src/logic.test.ts`, "playtest levels"), so any of them can become a real day.

| Level | Market | Items (actual price) | Intended |
| --- | --- | --- | --- |
| Shopping this month | US city average · Nov 2026 | Large eggs $2.30, Whole milk $4.19, White bread $1.88, Ice cream $5.74, Tomatoes $2.53 | Approachable: today's prices, staples |
| Before the price spike | US city average · Dec 2019 | Gasoline $2.59, Chicken breast $3.11, Navel oranges $1.33, Pork chops $3.39, White potatoes $0.78 | Typical: knock about a quarter off today's prices |
| Back in 1995 | US city average · Dec 1995 | Cheddar cheese $3.39, Potato chips $3.03, Ground coffee $3.75, Red Delicious apples $0.83, Peanut butter $1.78 | Hard: under half of today's prices; the receipt is your deflator |

## Fact check

Every price is the BLS Average Price Data value for that month (U.S. city
average), read from FRED on 2026-12-16 and rounded half-up to the cent. Item
names and units match the series titles:

- Nov 2026: eggs APU0000708111, milk APU0000709112, bread APU0000702111,
  ice cream APU0000710411 (per 1/2 gallon), tomatoes APU0000712311.
- Dec 2019: gasoline APU000074714, chicken breast APU0000FF1101, navel
  oranges APU0000711311, pork chops APU0000FD3101 ("All pork chops"),
  potatoes APU0000712112.
- Dec 1995: cheddar APU0000710212, potato chips APU0000718311 (per 16 oz),
  coffee APU0000717311, Red Delicious apples APU0000711111, peanut butter
  APU0000716141.

## Bot simulations

`src/difficulty.test.ts` (committed; `pnpm --filter @purrhaps/game-price-check test`).
500 runs per bot per level. Bots are shoppers with noisy price memory; what
they "know" is the latest BLS price (Nov 2026, or the last published price
scaled by food-at-home CPI for discontinued series).

- **Random**: any price from $0.25 to $25, log-uniform.
- **Naive**: "groceries are about $3.50" for every item.
- **Skipper**: remembers today's prices within about 15% and ignores the
  market date and the receipt.
- **Strong**: same memory, deflates by food-at-home CPI for the market's month
  (its sense of inflation is off by about 15%), and recalibrates on every
  revealed price.

| Level | Bot | Win rate | Median accuracy | Tiers (of 500) |
| --- | --- | --- | --- | --- |
| Shopping this month | random | 1.8% | 27.7% | missed 491, good 9 |
| | naive | 0% | 53.6% | missed 500 |
| | skipper | 100% | 88.0% | great 479, good 21 |
| | strong | 100% | 88.0% | great 472, good 28 |
| Before the price spike | random | 0.8% | 25.2% | missed 496, good 4 |
| | naive | 0% | 49.8% | missed 500 |
| | skipper | 78.8% | 66.7% | good 371, missed 106, great 23 |
| | strong | 99.6% | 84.0% | great 389, good 109, missed 2 |
| Back in 1995 | random | 0.8% | 26.9% | missed 496, good 4 |
| | naive | 0% | 55.6% | missed 500 |
| | skipper | 0% | 10.7% | missed 500 |
| | strong | 99.8% | 81.9% | great 328, good 171, missed 1 |
| Daily (Dec 2024), for reference | random | 0.6% | 24.8% | missed 497, good 3 |
| | naive | 0% | 28.6% | missed 500 |
| | skipper | 100% | 85.6% | great 450, good 50 |
| | strong | 100% | 83.6% | great 376, good 124 |

Gates (accuracy model): random wins at most 10%, naive at most 40%, strong at
least 99% with a median at least 10 points over the 60% bar, at least three
Score tiers across bots. For the two older markets, skipping the date and
receipt must cost at least 25 win points or 15 accuracy points: 2019 costs
17.3 points, 1995 costs 71.2. All pass.

Content changed by the gates: the first drafts used ground coffee in 2019
(up 2.3x since, far more than inflation) and sirloin in 1995 (up 3.5x), and
the strong bot won only 91.6% and 96.0%. No amount of calibration predicts
one item's own spike, so those items were swapped for ones that tracked the
level (2019 strawberries, cookies and rice also failed in combination).

## Borderline

- **Purrfect is out of reach for every bot** (0 of 500 everywhere): it needs a
  99.5% average, i.e. near-exact recall of all five prices. Great is the
  realistic top for good players. Worth judging in play.
- **The approachable level doesn't use the date** (skipper = strong): by
  design, it's today's prices. The calibration skill only shows on the
  older markets.
- Prices vary from month to month: the older markets are fixed history, but
  the Nov 2026 level is only "this month" until December's data comes out.
