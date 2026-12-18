# Wiki Pulse levels

Three levels in `content/levels/wiki-pulse.json` (`l1` to `l3`, easiest
first), played by the random spin. None of them is the queued daily (Matthew
Perry, Ramadan, Elizabeth II, Daylight saving time, Oppenheimer, decoy
Barbie), and none reuses a subject from it, from another level or from the
how-to-play demo (`contentKeys` repeats are checked in `src/logic.test.ts` and
by `pnpm assemble`).

Same rules as the daily: five graphs answered in order (A, then B, ...), six
names (one decoy with no graph). Since 0.5.0 each graph has its own two tries
and scores 2 / 1 / 0 points (right first try / second try / answer shown), the
score is the average of the five, and 7 of 10 points wins. Under those rules
`l2` (Typical) played like `l1`, so its decoy changed from Wimbledon to
Severance (2026-12-18); the graphs didn't change. Every series is real
English Wikipedia traffic (all access,
`user` agent, so known bots are excluded) for 2019-12-30 to 2025-12-28
(313 weeks), fetched 2026-12-16 and re-checked against the Wikimedia
pageviews API with:

```sh
pnpm --filter @purrhaps/game-wiki-pulse pageviews content/levels/wiki-pulse.json --check
```

Move logs were checked for every graph's title: Squid Game, Wednesday and The
Last of Us only had brief vandalism or draft-swap moves, and Aurora's
March 2023 event was a history merge on its disambiguation page.

## The levels

| Level | Graphs A to E | Decoy | What makes it that hard |
| --- | --- | --- | --- |
| Approachable: holidays and headlines | Thanksgiving, Squid Game, Leap year, Wednesday, Kobe Bryant | Valentine's Day | Mostly distinct shapes: one yearly spike, a four-yearly spike, one January 2020 death spike. The only look-alikes are the two Netflix shows (2021 vs 2022 launches), and the decoy only fits the yearly graph if you forget which month it spikes. |
| Typical: farewells, finals and streaming | Ozzy Osbourne, Eurovision, The Last of Us, Pope Francis, Stranger Things | Severance | Two look-alike pairs, like the daily: two 2025 deaths (spring vs summer) and two streaming series with two big seasons each (2023 and 2025 vs 2022 and 2025). The decoy is a third streaming show whose seasons began in February 2022 and January 2025, close to both streaming graphs' spikes: only dates rule it out. |
| Hard: football legends and the sky | Pelé, Solar eclipse, Lionel Messi, Aurora, Diego Maradona | Cristiano Ronaldo | Three footballers and a decoy footballer: Pelé and Messi both peak in December 2022, two weeks apart, each death also bumps the other legend's page, and the decoy's busiest weeks fall in the same months as Messi's. The two sky graphs both spike in spring 2024 (April vs May). |

## Simulations

`src/difficulty.test.ts` plays every level 3,000 times per bot with the real
rules and asserts the depth gates for a points game (random at most 10% at
the pass bar, naive at most 40% with a median under 60, skipping the graphs
at least 25 points worse than strong, strong always Purrfect, at least three
Score tiers) and that the levels get harder in order.
`SIM_TABLE=1 pnpm --filter @purrhaps/game-wiki-pulse test` prints the tables.
Random answers reach the pass bar exactly 1 time in 12 (8.3%) on any puzzle;
`src/logic.test.ts` checks that by walking every answer.

The bots answer the graph on screen, in order, and always reach graph E:

- **random**: any legal answer.
- **naive**: knows the most famous pair (Kobe Bryant, Pope Francis, Lionel Messi), then guesses.
- **skipper**: never reads a graph; guesses among the names still possible.
- **reader**: reads shapes but no dates. It can tell which look-alike family a graph is in, then guesses within it, where the decoy hides.
- **player**: a typical player who can date the subjects most people can place, always including the naive bot's famous pair (Approachable: Thanksgiving, Leap year, Kobe Bryant; Typical: Eurovision, Pope Francis; Hard: Messi's World Cup final), reads shapes for the rest, and never guesses a name it knows belongs to a later graph.
- **strong**: reads shapes and dates, so it knows every answer.

The families, the decoy's family and the player's knowledge are judgement
calls, written per level in `LEVELS` in `src/difficulty.test.ts`.

Win rate (Purrfect rate), 0.5.0 rules:

| Bot | Approachable (`l1`) | Typical (`l2`) | Hard (`l3`) |
| --- | --- | --- | --- |
| random | 8.3% (0.1%) | 8.7% (0.2%) | 7.7% (0.0%) |
| naive | 15% (0.2%) | 17% (0.3%) | 19% (0.5%) |
| skipper | 9.3% (0.2%) | 8.5% (0.2%) | 8.9% (0.1%) |
| reader | 100% (25%) | 75% (9%) | 44% (2.5%) |
| player | 100% (50%) | 83% (17%) | 75% (9%) |
| strong | 100% (100%) | 100% (100%) | 100% (100%) |

Mean score for the typical player: 95, 80, 75. Its tiers: Approachable 50%
Purrfect / 50% Great; Typical 17% Purrfect / 49% Great / 17% Good / 17%
Knocked off; Hard 9% Purrfect / 42% Great / 25% Good / 25% Knocked off.
The test requires the typical player's win rate, Purrfect rate and mean
score, and the shape reader's win rate, to fall from level to level.

For comparison, the queued daily: random 7.5%, naive 21%, skipper 7.9%,
reader 85% (13% Purrfect), strong 100% Purrfect.

## What to judge when playing them

- Is reading dates off a graph fun, or does it feel like a trivia lookup?
- Does the decoy add tension, or just a wasted try? (On graph E it is the only other name left.)
- Is the Hard level's football cluster fair without being a football fan?
- Do the stories in the review make the spikes satisfying to see explained?
