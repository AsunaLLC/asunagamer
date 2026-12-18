# Ranked playtest levels

Three fresh shelves for the level library (random spin), in `content/levels/ranked.json`.
None is a queued daily, and none repeats a queued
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
  a tempting stand-in: population (countries by area), land area (countries
  by highest point), density, as in "heavy means hard
  to melt" (metals), host planet size (moons), the rote order from the Sun
  (planets).
- **rough / typical / strong**: remember each value within a factor of 3,
  ±35% and ±10% (one standard deviation of noise on log value).

Players see one number, the score: the closer to the real order, the higher
it is, and a perfect order scores 100. Internally it comes from how many items
you'd have to move to fix the order (0 → 100, 1 → 90, 2 → 80, 3 → 60, then
30 and below), and 60 or more beats Mewtex. Tiers: Purrfect 100, Great 80–90,
Good 60, Knocked off below 60. 4,000 runs per bot and shelf.

| Shelf | random win | naive (proxy) | rough win · median score | typical win · median score | strong win · Purrfect |
| --- | --- | --- | --- | --- | --- |
| Daily: planets by diameter | 17.7% | loses (30) | 75.7% · 60 | 97.3% · 80 | 100% · 33.6% |
| Daily: countries by highest point | 17.7% | loses (30) | 47.4% · 30 | 92.4% · 80 | 100% · 35.2% |
| 1 Room to roam | 17.7% | loses (30) | 96.5% · 80 | 100% · 90 | 100% · 96.9% |
| 2 Hot paws | 17.7% | loses (20) | 61.4% · 60 | 98.0% · 80 | 100% · 35.7% |
| 3 Moonstruck | 17.7% | loses (30) | 39.3% · 30 | 79.3% · 60 | 98.5% · 11.6% |

Every shelf passes the gates in `difficulty.test.ts`: random play wins at most
20% (about 17.7% of all orders of eight are close enough), proxy play always
loses, strong knowledge wins at least 98% and sometimes scores 100, and
results cover at least three Score tiers.

## Borderline: rough knowledge clears spread-out shelves

A player who knows each value only within a factor of 3 still wins 96.5% of
Room to roam and 75.7% of the planets daily; only close values (Moonstruck,
the highest-point daily) hold that player under 50%. So difficulty comes from
how close the values sit, and a score of 100 is where good players separate.
That suits an approachable level. Levers for a harder version: pick shelves
with more close calls, or raise the winning score.
