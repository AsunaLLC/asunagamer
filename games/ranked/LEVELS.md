# Ranked levels

Ranked's level library for the random spin, in `content/levels/ranked.json`
(`l1`–`l3`, easiest first). Each level passes `parsePuzzle`, uses a canonical
metric unit (so imperial players see converted values) and repeats no answer
or option set from a daily puzzle or another level (`src/logic.test.ts`).
`src/difficulty.test.ts` replays the sims below on every `pnpm check` and
checks the levels get harder in order.

| Id | Name | Shelf | Close calls | Source (checked 2026-12-18) |
| --- | --- | --- | --- | --- |
| l1 | Room to roam (approachable) | Canada, Australia, India, Argentina, Mexico, Egypt, Japan, United Kingdom by surface area | Canada/Australia, India/Argentina, Japan/UK | UN Statistical Yearbook 2024 (SYB67), 2022 surface area. (The CIA World Factbook was retired in Feb 2026.) |
| l2 | Hot paws (typical) | Tungsten, iron, copper, gold, silver, aluminum, lead, tin by melting point | Copper/gold (2%), gold/silver | PubChem periodic table (NIH) melting points, kelvin to °C, rounded |
| l3 | Moonstruck (hard) | Ganymede, Titan, Io, the Moon, Europa, Triton, Titania, Rhea by mean diameter | Ganymede/Titan (2%), Io/Moon (5%), Titania/Rhea (3%) | NASA JPL SSD Planetary Satellite Physical Parameters, twice the mean radius |

## Bots

Ranked is one-shot ordering by knowledge, so bots sort by what they remember
rather than search:

- **random**: any order (the same as locking in the shuffled shelf).
- **naive (proxy)**: the obvious heuristic that skips the measure. It sorts by
  a tempting stand-in: population (countries by area), land area (countries by
  highest point), density, as in "heavy means hard to melt" (metals), host
  planet size (moons), the rote order from the Sun (planets).
- **rough / typical / strong**: remember each value within a factor of 3,
  ±35% and ±10% (one standard deviation of noise on log value).

Players see one number, the score: the closer to the real order, the higher
it is, and a perfect order scores 100. Internally it comes from how many items
you'd have to move to fix the order (0 → 100, 1 → 85, 2 → 65, then 30 and
below), and 65 or more (2 or fewer out of place) beats Mewtex. 4,000 runs per
bot and shelf.

| Shelf | random win | naive (proxy) | rough win | typical win · median score | strong win · scores 100 |
| --- | --- | --- | --- | --- | --- |
| l1 Room to roam | 2.2% | loses | 37.7% | 93.0% · 85 | 100% · 84.2% |
| l2 Hot paws | 2.2% | loses | 20.5% | 79.5% · 65 | 100% · 35.7% |
| l3 Moonstruck | 2.2% | loses | 8.7% | 37.3% · 30 | 84.1% · 11.6% |
| Daily: planets by diameter (reference) | 2.2% | loses | 33.7% | 80.7% · 65 | 98.2% · 33.6% |
| Daily: countries by highest point (reference) | 2.2% | loses | 11.7% | 54.4% · 65 | 99.4% · 35.2% |

## Notes

- l1 was rewritten on 2026-12-18. Under the stricter pass line (2 out of
  place) the old shelf (with Iceland and Jamaica) was won by 99.8% of typical
  players and scored 100 for 97% of strong ones; Argentina and Mexico add two
  close calls among familiar countries.
- l3's three near-ties make it a hard level even for a sharp player: the
  strong bot still loses 16%. Difficulty comes from how close the values sit.
