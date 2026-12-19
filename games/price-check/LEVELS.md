# Price Check levels

Twelve levels in `content/levels/price-check.json` for the random spin,
listed easiest first (players see "Level N" by position; ids are stable and
never renumbered). None is the queued daily (Dec 2024: ground beef, whole
chicken, bacon, white flour, bananas). Each passes `parsePuzzle` and repeats
no queued answer or content (`src/logic.test.ts`, "levels"), and
`pnpm assemble` / `pnpm mewtex check` check the same against every daily and
level. Price Check has no `qualityProblems` gate.

| # | Id | Name | Market | Items (actual price) |
| --- | --- | --- | --- | --- |
| 1 | l1 | Recent staples | Nov 2026 | Large eggs (dozen) $2.30, Whole milk (1 gal) $4.19, White bread (1 lb) $1.88, Ice cream (0.5 gal) $5.74, Tomatoes (1 lb) $2.53 |
| 2 | l4 | Breakfast table | Nov 2026 | Ground coffee (1 lb) $9.33, Butter (1 lb, sticks) $3.73, Bananas (1 lb) $0.65, Yogurt (8 oz) $1.65, Bacon (1 lb) $6.36 |
| 3 | l5 | Summer cookout | Jul 2026 | Ground beef (1 lb) $6.89, Chicken legs (1 lb) $1.72, Potato chips (1 lb) $6.56, Beer (16 fl oz) $1.88, Tomatoes (1 lb) $2.00 |
| 4 | l2 | Before the price spike | Dec 2019 | Gasoline (1 gal) $2.59, Chicken breast (1 lb) $3.11, Navel oranges (1 lb) $1.33, Pork chops (1 lb) $3.39, White potatoes (1 lb) $0.78 |
| 5 | l8 | Pandemic pantry | Apr 2020 | Dry pasta (1 lb) $1.27, Large eggs (dozen) $2.02, Whole milk (1 gal) $3.27, White bread (1 lb) $1.41, Whole chicken (1 lb) $1.57 |
| 6 | l6 | Fill up and switch on | Nov 2026 | Gasoline (1 gal) $3.95, Premium gasoline (1 gal) $4.95, Diesel fuel (1 gal) $6.25, Electricity (1 kWh) $0.19, Natural gas (1 therm) $1.70 |
| 7 | l10 | New Year's Eve 1999 | Dec 1999 | Potato chips (1 lb) $3.33, Beer (16 fl oz) $0.87, Ice cream (0.5 gal) $3.40, Chocolate chip cookies (1 lb) $2.67, Boneless ham (1 lb) $2.77 |
| 8 | l12 | Back in 1980 | Dec 1980 | White bread (1 lb) $0.52, Ground coffee (1 lb) $2.82, Whole chicken (1 lb) $0.76, Potato chips (1 lb) $2.18, Ground chuck (1 lb) $1.86 |
| 9 | l7 | Holiday dinner | Nov 2019 | Frozen turkey (1 lb) $1.41, Boneless ham (1 lb) $4.25, White flour (1 lb) $0.42, Whole milk (1 gal) $3.19, White bread (1 lb) $1.36 |
| 10 | l9 | Produce aisle, 2008 | Jul 2008 | Tomatoes (1 lb) $1.71, White potatoes (1 lb) $0.67, Grapefruit (1 lb) $1.05, Strawberries (12 oz) $1.88, Grapes (1 lb) $1.88 |
| 11 | l11 | Back in 1985 | Dec 1985 | Gasoline (1 gal) $1.21, Large eggs (dozen) $0.91, Sugar (1 lb) $0.35, Chocolate chip cookies (1 lb) $1.97, Bacon (1 lb) $1.92 |
| 12 | l3 | Back in 1995 | Dec 1995 | Cheddar cheese (1 lb) $3.39, Potato chips (1 lb) $3.03, Ground coffee (1 lb) $3.75, Red Delicious apples (1 lb) $0.83, Peanut butter (1 lb) $1.78 |

Every market is the U.S. city average. Sizes are canonical metric in the
payload (`size: { value, unit: "g" | "L" | "mL" }`) and render in the
player's units: 454 g / 1 lb, 227 g / 8 oz, 340 g / 12 oz, 3.785 L / 1 gal,
1.893 L / 0.5 gal and 473 mL / 16 fl oz, matching the BLS series units.
Electricity (per kWh) and natural gas (per therm) carry their unit as text.

## Fact check

Every price is the BLS Average Price Data value for that month and series,
read from the BLS data files (`download.bls.gov/pub/time.series/ap/`,
`ap.data.1.HouseholdFuels`, `ap.data.2.Gasoline`, `ap.data.3.Food`) on
2026-12-19 and rounded half-up to the cent; l1 to l3 were first read from
FRED on 2026-12-16 and agree with those files. Each level's `source` names
the month. Item names and sizes follow the series titles (series ids are
`APU0000` plus the code):

- Eggs 708111 (grade A large, per dozen); whole milk 709112 (per gallon);
  white bread 702111; ice cream 710411 (per 1/2 gallon); tomatoes 712311
  (field grown); ground coffee 717311 (100%, ground roast); butter FS1101
  (stick); bananas 711211; yogurt FJ4101 (per 8 oz); bacon 704111 (sliced).
- Ground beef 703112 (100% beef); chicken legs 706212 (bone-in); potato chips
  718311 (per 16 oz); beer 720111 (malt beverages, per 16 oz); ground chuck
  703111; whole chicken 706111; chicken breast FF1101 (boneless); pork chops
  FD3101 (all pork chops); boneless ham 704312 (excluding canned); frozen
  turkey 706311 (whole).
- Gasoline 74714 (unleaded regular); premium gasoline 74716; diesel 74717
  (automotive); electricity 72610 (per kWh); natural gas 72620 (utility,
  piped, per therm).
- White flour 701111; dry pasta 701322 (spaghetti and macaroni); sugar
  715211 (white); chocolate chip cookies 702421; white potatoes 712112;
  navel oranges 711311; grapefruit 711411; strawberries 711415 (dry pint, per
  12 oz); grapes 711417 (Thompson Seedless); cheddar 710212; Red Delicious
  apples 711111; peanut butter 716141.

## Bot simulations

`src/difficulty.test.ts` (committed; `pnpm --filter @purrhaps/game-price-check test`).
500 runs per bot per level, under the current rules: each item scores 100%
minus twice the percentage error; over 30% clears and 65% is Good. Bots are
shoppers with noisy price memory; what they "know" is the latest BLS price
(Nov 2026, or the last published price scaled by food-at-home CPI for
discontinued series: turkey from Feb 2020, grapes from Sep 2021, apples and
peanut butter from 2017).

- **Random**: any price from $0.25 to $25, log-uniform.
- **Naive**: "groceries are about $3.50" for every item.
- **Skipper**: remembers today's prices within about 15% and ignores the
  market date and the receipt.
- **Typical**: same memory, deflates by food-at-home CPI (CUUR0000SAF11) for
  the market's month (its sense of inflation is off by about 15%), and
  recalibrates on every revealed price.
- **Strong**: the typical strategy with prices known to about 6%.
- **Hazy items**: diesel, electricity, natural gas and a whole frozen turkey
  are bought rarely or priced by an odd unit, so every shopper remembers them
  1.6x more vaguely. This is what makes the energy level harder than its
  recent date suggests.

| # | Level | Typical: Good | Typical: median | Strong: Good | Strong: median | Skipper: Good | Random: clears | Naive: mean |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | l1 Recent staples | 88.2% | 76.0% | 99.8% | 88.7% | 89.6% | 8.0% | 22.5% |
| 2 | l4 Breakfast table | 88.2% | 75.9% | 99.8% | 88.6% | 89.6% | 7.4% | 19.5% |
| 3 | l5 Summer cookout | 68.0% | 70.0% | 98.2% | 80.2% | 72.4% | 7.4% | 1.7% |
| 4 | l2 Before the price spike | 63.8% | 68.4% | 88.4% | 78.2% | 2.2% | 6.2% | 39.6% |
| 5 | l8 Pandemic pantry | 63.0% | 68.3% | 91.6% | 78.5% | 15.0% | 6.4% | 17.2% |
| 6 | l6 Fill up and switch on | 60.0% | 68.1% | 99.2% | 85.6% | 63.8% | 4.2% | 26.1% |
| 7 | l10 New Year's Eve 1999 | 58.6% | 68.3% | 87.0% | 77.0% | 0% | 7.2% | 53.8% |
| 8 | l12 Back in 1980 | 54.6% | 66.0% | 84.4% | 74.2% | 0% | 5.8% | 10.4% |
| 9 | l7 Holiday dinner | 54.0% | 66.3% | 89.4% | 76.4% | 2.2% | 6.0% | 29.1% |
| 10 | l9 Produce aisle, 2008 | 52.8% | 65.5% | 83.8% | 75.8% | 0% | 5.8% | 0% |
| 11 | l11 Back in 1985 | 49.2% | 64.8% | 86.8% | 73.9% | 0% | 6.4% | 0% |
| 12 | l3 Back in 1995 | 39.6% | 62.8% | 80.0% | 70.7% | 0% | 5.8% | 49.8% |
| | Daily (Dec 2024), for reference | 58.0% | 67.5% | 89.2% | 75.9% | 74.2% | 8.0% | 5.2% |

Gates, per level: random clears at most 10%; a flat $3.50 never reaches
Good; strong reaches Good at least 75% of the time with a median over 70%;
typical clears at least 90% and reaches Good between 25% and 90%; at least
three Score tiers across bots; and for markets where food cost at least 10%
less than today (food-at-home CPI under 0.9 of Nov 2026), skipping the
date and receipt costs at least 25 points of Good or 15 accuracy points. The
**ramp** is a gate too: down the file, the typical shopper's Good rate never
climbs more than 3 points (simulation noise) and falls at least 40 points
from the first level to the last (88.2% to 39.6%). Simulations are seeded by
the market, so renaming or reordering a level doesn't change its numbers.

Content changed by the gates: in Dec 2026, under the earlier 1x-penalty rules,
the first drafts of l2 and l3 used ground coffee in 2019 (up 2.3x since) and
sirloin in 1995 (up 3.5x), and the strong bot won only 91.6% and 96.0%. For
the nine added levels, each basket was picked from a themed pool of series,
keeping items whose price tracked food-at-home inflation. Dropped by the
gates: a "Summer of $4 gas" level (July 2008 gas cost 1.55x what inflation
predicts; the strong bot reached Good only 74% of the time) and a "peak egg
prices" level (March 2025 eggs were 2.8x; even the strong bot almost never
reached Good). Summer cookout swapped lemons for July tomatoes ($2.00 against
$2.53 in November), a real seasonal surprise that moved it from the 90%
ceiling to a clear second step.

## Borderline

- **Purrfect is out of reach for every bot** (0 of 500 everywhere): it needs a
  99.5% average, i.e. near-exact recall of all five prices. Great is the
  realistic top for good players.
- **The bot's sense of inflation is as good for 1980 as for 2019**, so the
  old decades land in the middle of the ramp when their items tracked
  inflation, and 1995 (whose coffee and chips drifted) is the hardest. A
  person's sense of 1980 prices is probably vaguer: judge in play.
- **Recent levels don't use the date** (skipper about equals typical): by
  design, they're today's prices. l1, l4 and l6 are fixed at Nov 2026 and
  will drift from shop prices over the coming months.
- **Discontinued series**: turkey (last Feb 2020), grapes (Sep 2021) and the
  l3 apples and peanut butter (2017) give the bots a CPI-scaled "today"
  price, a modeling stand-in. Their level prices are real BLS values.
- **No other countries' stats**: the game asks for prices in US dollars, so
  every level uses BLS U.S. city averages. April 2020 has no BLS prices for
  flour, rice or dried beans (collection was suspended), so the pandemic
  pantry uses pasta, eggs, milk, bread and chicken.
