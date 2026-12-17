# Wiki Pulse playtest levels

Three fresh levels in `content/playtest/wiki-pulse.json`, for the local
speedrun. None of them is the queued daily (Matthew Perry, Ramadan,
Elizabeth II, Daylight saving time, Oppenheimer, decoy Barbie), and none
reuses a subject from it or from the how-to-play demo, so any level could be
promoted to a real day (`contentKeys` repeats are checked in `src/logic.test.ts`).

Same rules as the daily: five graphs answered in order (A, then B, ...), six
names (one decoy with no graph), three tries. Since 0.3.0 the graphs are five
sequential questions with a Next button, per the speedrun feedback; the
levels didn't need to change, and the numbers below are re-run under those rules. Every series is real English Wikipedia traffic (all access,
`user` agent, so known bots are excluded) for 2019-12-30 to 2025-12-28
(313 weeks), fetched 2026-12-16 and re-checked against the Wikimedia
pageviews API with:

```sh
pnpm --filter @purrhaps/game-wiki-pulse pageviews content/playtest/wiki-pulse.json --check
```

Move logs were checked for every graph's title: Squid Game, Wednesday and The
Last of Us only had brief vandalism or draft-swap moves, and Aurora's
March 2023 event was a history merge on its disambiguation page.

## The levels

| Level | Graphs A to E | Decoy | What makes it that hard |
| --- | --- | --- | --- |
| Approachable: holidays and headlines | Thanksgiving, Squid Game, Leap year, Wednesday, Kobe Bryant | Valentine's Day | Mostly distinct shapes: one yearly spike, a four-yearly spike, one January 2020 death spike. The only look-alikes are the two Netflix shows (2021 vs 2022 launches), and the decoy only fits the yearly graph if you forget which month it spikes. |
| Typical: farewells, finals and streaming | Ozzy Osbourne, Eurovision, The Last of Us, Pope Francis, Stranger Things | Wimbledon | Two look-alike pairs, like the daily: two 2025 deaths (spring vs summer) and two streaming series with two big seasons each (2023 and 2025 vs 2022 and 2025). The decoy is a yearly event that, like Eurovision, was cancelled in 2020. |
| Hard: football legends and the sky | Pelé, Solar eclipse, Lionel Messi, Aurora, Diego Maradona | Cristiano Ronaldo | Three footballers and a decoy footballer: Pelé and Messi both peak in December 2022, two weeks apart, each death also bumps the other legend's page, and the decoy's busiest weeks fall in the same months as Messi's. The two sky graphs both spike in spring 2024 (April vs May). |

## Simulations

`src/difficulty.test.ts` plays every level 3,000 times per bot with the real
rules and asserts the depth gates (random at most 5%, naive at most 40%,
skipping the graphs at least 25 points worse than strong, strong always wins
Purrfect, at least three Score tiers) and that the levels get harder in order.
`SIM_TABLE=1 pnpm --filter @purrhaps/game-wiki-pulse test` prints the tables.

The bots answer the graph on screen, in order:

- **random**: any legal answer.
- **naive**: knows the most famous pair (Kobe Bryant, Pope Francis, Lionel Messi), then guesses.
- **skipper**: never reads a graph; guesses among the names still possible.
- **reader**: reads shapes but no dates. It can tell which look-alike family a graph is in, then guesses within it, where the decoy hides.
- **player**: a typical player who can date the subjects most people can place (Approachable: Thanksgiving, Leap year, Kobe Bryant; Typical: Eurovision; Hard: Messi's World Cup final), reads shapes for the rest, and never guesses a name it knows belongs to a later graph.
- **strong**: reads shapes and dates, so it knows every answer.

The families, the decoy's family and the player's knowledge are judgement
calls, written per level in `LEVELS` in `src/difficulty.test.ts`.

Win rate (Purrfect rate), 0.3.0 rules:

| Bot | Approachable | Typical | Hard |
| --- | --- | --- | --- |
| random | 3.1% (0.2%) | 2.9% (0.2%) | 2.7% (0.2%) |
| naive | 4.2% (0.4%) | 6.0% (0.4%) | 7.0% (0.3%) |
| skipper | 3.3% (0.1%) | 2.7% (0.1%) | 2.7% (0.2%) |
| reader | 100% (25%) | 88% (13%) | 27% (2.5%) |
| player | 100% (50%) | 100% (26%) | 67% (8%) |
| strong | 100% (100%) | 100% (100%) | 100% (100%) |

Median score for the typical player: 85 (Great), 85 (Great), 70 (Good).
Its tiers: Approachable 50% Purrfect / 50% Great; Typical 26% Purrfect /
48% Great / 26% Good; Hard 8% Purrfect / 26% Great / 32% Good / 33%
Knocked off.

For comparison, the queued daily: random 2.2%, naive 7.0%, skipper 2.6%,
reader 87% (13% Purrfect), strong 100%.

## What to judge in the speedrun

- Is reading dates off a graph fun, or does it feel like a trivia lookup?
- Does the decoy add tension, or just a wasted try?
- Is the Hard level's football cluster fair without being a football fan?
- Do the stories in the review make the spikes satisfying to see explained?
