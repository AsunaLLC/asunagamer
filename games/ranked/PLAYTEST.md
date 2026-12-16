# Ranked playtest levels

Three fresh shelves for the local speedrun, in `content/playtest/ranked.json`.
None is the queued daily (planets by diameter), and none repeats a queued
answer or option set, so any of them could later be promoted to a real day.
Each passes `parsePuzzle` (tested in `src/logic.test.ts`), and
`src/difficulty.test.ts` replays the sims below on every `pnpm check`.

| # | Level | Shelf | Close calls | Source (checked 2026-12-16) |
| --- | --- | --- | --- | --- |
| 1 | Room to roam (approachable) | Canada, Australia, India, Egypt, Japan, United Kingdom, Iceland, Jamaica by surface area | Canada/Australia, Japan/UK | UN Statistical Yearbook 2024 (SYB67), 2022 surface area. The CIA World Factbook was retired in Feb 2026. |
| 2 | Hot paws (typical) | Tungsten, iron, copper, gold, silver, aluminum, lead, tin by melting point | Copper/gold (2%), gold/silver | PubChem periodic table (NIH) melting points, kelvin to °C, rounded |
| 3 | Moonstruck (hard) | Ganymede, Titan, Io, the Moon, Europa, Triton, Titania, Rhea by mean diameter | Ganymede/Titan (2%), Io/Moon (5%), Titania/Rhea (3%) | NASA JPL SSD Planetary Satellite Physical Parameters, twice the mean radius |

## Bots

Ranked is one-shot ordering by knowledge, so bots sort by what they remember
rather than search:

- **random**: any order (the same as locking in the shuffled shelf).
- **naive (proxy)**: the obvious heuristic that skips the measure. It sorts by
  a tempting stand-in: population (countries), density, as in "heavy means hard
  to melt" (metals), host planet size (moons), the rote order from the Sun
  (planets).
- **rough / typical / strong**: remember each value within a factor of 3,
  ±35% and ±10% (one standard deviation of noise on log value).

Pass is 20/28 pairs. Tiers: Purrfect 28, Great 23–27 (score 80+), Good 20–22.
4,000 runs per bot and level.

| Level | random win | naive (proxy) pairs | rough win · perfect | typical win · perfect | strong win · perfect | typical median pairs |
| --- | --- | --- | --- | --- | --- | --- |
| Daily: planets (for reference) | 8.3% | 8 (loses) | 88.6% · 0.3% | 100% · 9.3% | 100% · 33.6% | 26 |
| 1 Room to roam | 8.3% | 18 (loses) | 99.9% · 3.5% | 100% · 49.0% | 100% · 96.9% | 27 |
| 2 Hot paws | 8.3% | 17 (loses) | 63.6% · 0.1% | 99.9% · 3.9% | 100% · 35.7% | 25 |
| 3 Moonstruck | 8.3% | 19 (loses) | 35.1% · 0.0% | 92.2% · 0.5% | 100% · 11.6% | 23 |

All three levels pass the gates in `difficulty.test.ts`: random ≤ 10%, proxy
play loses and is ≥ 25 points below strong, strong wins every run and
sometimes goes purrfect, and results cover at least three Score tiers.

## Borderline: rough knowledge clears spread-out shelves

The skill's naive target (≤ 40% wins) is met only by Moonstruck. With the
20/28 bar, a player who knows each value only within a factor of 3 clears any
shelf whose values sit far apart: 89% on the live planets daily, 99.9% on Room
to roam. So difficulty comes entirely from how close the values sit, and
Purrfect is where good players separate. That's fine for an approachable
level but worth judging in the speedrun. Possible levers for the next version:
a higher bar (e.g. 22/28), or scoring close calls more heavily.
