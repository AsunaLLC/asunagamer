# Price Check levels

Three levels in `content/levels/price-check.json` for the random spin, easiest
first. None is the queued daily (Dec 2024: ground beef, whole chicken, bacon,
white flour, bananas). Each passes `parsePuzzle` and repeats no queued answer
or content (`src/logic.test.ts`, "levels"), and `pnpm assemble` checks the
same against every daily and level. Price Check has no `qualityProblems` gate.

| Level | Market | Items (actual price) | Intended |
| --- | --- | --- | --- |
| l1 Recent staples | US city average · Nov 2026 | Large eggs (dozen) $2.30, Whole milk (1 gal / 3.785 L) $4.19, White bread (1 lb / 454 g) $1.88, Ice cream (0.5 gal / 1.893 L) $5.74, Tomatoes (1 lb) $2.53 | Approachable: the latest prices, staples |
| l2 Before the price spike | US city average · Dec 2019 | Gasoline (1 gal) $2.59, Chicken breast (1 lb) $3.11, Navel oranges (1 lb) $1.33, Pork chops (1 lb) $3.39, White potatoes (1 lb) $0.78 | Typical: knock about a quarter off today's prices |
| l3 Back in 1995 | US city average · Dec 1995 | Cheddar cheese (1 lb) $3.39, Potato chips (16 oz) $3.03, Ground coffee (1 lb) $3.75, Red Delicious apples (1 lb) $0.83, Peanut butter (1 lb) $1.78 | Hard: under half of today's prices; the receipt is your deflator |

Sizes are canonical metric in the payload (`size: { value, unit: "g" | "L" }`)
and render in the player's units: every size above shows as 1 lb / 454 g,
1 gal / 3.785 L or 0.5 gal / 1.893 L, matching the BLS series units.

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
500 runs per bot per level, under the current rules: each item scores 100%
minus twice the percentage error, and a 65% average wins. Bots are shoppers
with noisy price memory; what they "know" is the latest BLS price (Nov 2026,
or the last published price scaled by food-at-home CPI for discontinued
series).

- **Random**: any price from $0.25 to $25, log-uniform.
- **Naive**: "groceries are about $3.50" for every item.
- **Skipper**: remembers today's prices within about 15% and ignores the
  market date and the receipt.
- **Typical**: same memory, deflates by food-at-home CPI for the market's
  month (its sense of inflation is off by about 15%), and recalibrates on
  every revealed price.
- **Strong**: the typical strategy with prices known to about 6%.

| Level | Bot | Win rate | Median accuracy | Tiers (of 500) |
| --- | --- | --- | --- | --- |
| l1 Recent staples | random | 0% | 10.9% | missed 500 |
| | naive | 0% | 22.5% | missed 500 |
| | skipper | 89.6% | 77.2% | great 198, good 250, missed 52 |
| | typical | 88.2% | 76.0% | great 162, good 279, missed 59 |
| | strong | 99.8% | 88.7% | great 471, good 28, missed 1 |
| l2 Before the price spike | random | 0% | 8.6% | missed 500 |
| | naive | 0% | 39.6% | missed 500 |
| | skipper | 2.2% | 40.4% | good 11, missed 489 |
| | typical | 63.8% | 68.4% | great 72, good 247, missed 181 |
| | strong | 88.4% | 78.2% | great 219, good 223, missed 58 |
| l3 Back in 1995 | random | 0% | 9.6% | missed 500 |
| | naive | 0% | 49.8% | missed 500 |
| | skipper | 0% | 0% | missed 500 |
| | typical | 39.6% | 62.8% | great 24, good 174, missed 302 |
| | strong | 80.0% | 70.7% | great 23, good 377, missed 100 |
| Daily (Dec 2024), for reference | random | 0% | 9.1% | missed 500 |
| | naive | 0% | 5.2% | missed 500 |
| | skipper | 74.2% | 71.9% | great 108, good 263, missed 129 |
| | typical | 58.0% | 67.5% | great 60, good 230, missed 210 |
| | strong | 89.2% | 75.9% | great 140, good 306, missed 54 |

Gates: random wins at most 10%, naive at most 40%, strong at least 75% with
a median at least 5 points over the 65% bar, typical between 25% and 90%, at
least three Score tiers across bots, and for the two older markets skipping
the date and receipt costs at least 25 win points or 15 accuracy points. The
**ramp** is a gate too: the typical shopper's win rate must drop by more than
5 points from each level to the next (88.2% → 63.8% → 39.6%). Simulations are
seeded by the market, so renaming a level doesn't change its numbers.

Content changed by the gates (Dec 2026, under the earlier 1x-penalty rules): the first drafts used ground coffee in 2019
(up 2.3x since, far more than inflation) and sirloin in 1995 (up 3.5x), and
the strong bot won only 91.6% and 96.0%. No amount of calibration predicts
one item's own spike, so those items were swapped for ones that tracked the
level (2019 strawberries, cookies and rice also failed in combination).

## Borderline

- **Purrfect is out of reach for every bot** (0 of 500 everywhere): it needs a
  99.5% average, i.e. near-exact recall of all five prices. Great is the
  realistic top for good players.
- **l3's strong bot (80.0%) sits near its 75% floor**: one 1995 price can
  still surprise an expert. That is the hard level's job, but watch it if
  the rules get harsher again.
- **The approachable level doesn't use the date** (skipper ≈ typical): by
  design, it's today's prices. The calibration skill only shows on the
  older markets.
- l1 is "recent" rather than current: its prices are fixed at Nov 2026 and
  will drift from what players see in shops over the coming months.
