# Levels

Three levels for the random spin, easiest first, in
`content/levels/tabby-of-contents.json`. None of them is a queued daily, and
no article appears in the queue, the how-to-play demo or another level. Each
one passes `parsePuzzle` and the queue's repeat check, so it could become a
real day later. `src/levels.test.ts` enforces all of this and reruns the
simulations below.

| Level | Spread | Look-alike groups (judged from the headings alone) |
| --- | --- | --- |
| **l1 Floods and feuds** | approachable | Two pairs: Great Molasses Flood / London Beer Flood, and two food-and-home feuds, Toilet paper orientation / Hawaiian pizza. Cheese-rolling and the exploding whale point at one title each. |
| **l2 Small claims** | typical | Three pairs: Republic of Molossia / Principality of Sealand (micronations), Paul the Octopus / Punxsutawney Phil (forecasting animals), Birds Aren't Real / Bielefeld conspiracy (satirical conspiracy theories). |
| **l3 Space pets and ship's cats** | hard | A triple, Laika / Félicette / Ham (chimpanzee) (space animals), and a pair, Unsinkable Sam / Simon (cat) (ship's cats). Lonesome George points at one title. |

## Simulation

The game has one check, and 4 of 6 right passes (`package.json` `maxTries: 1`).
The bots play those rules (`src/sim.ts`), 1,000 runs per row:

- **skipper**: never reads the contents, so any card could be any title;
- **typical**: spots which look-alike group each card belongs to, then guesses within it;
- **careful**: spots the groups and leans the right way within them from the headings (signal 1.5);
- **strong**: reads the headings like the daily's strong bot (signal 3.5).

| Level | Bot | Win | Purrfect | Median score |
| --- | --- | --- | --- | --- |
| l1 Floods and feuds | skipper | 2.5% | 0.1% | 8 |
| l1 Floods and feuds | typical | 73% | 25% | 70 |
| l1 Floods and feuds | careful | 98% | 78% | 100 |
| l1 Floods and feuds | strong | 100% | 99% | 100 |
| l2 Small claims | skipper | 2.3% | 0.4% | 8 |
| l2 Small claims | typical | 50% | 13% | 70 |
| l2 Small claims | careful | 97% | 70% | 100 |
| l2 Small claims | strong | 100% | 98% | 100 |
| l3 Space pets and ship's cats | skipper | 2.5% | 0.2% | 8 |
| l3 Space pets and ship's cats | typical | 43% | 9% | 25 |
| l3 Space pets and ship's cats | careful | 92% | 63% | 100 |
| l3 Space pets and ship's cats | strong | 99.7% | 97% | 100 |

The typical numbers are exact for a coin flip within each group: two pairs
pass 3 in 4 times (1 in 4 Purrfect); three pairs pass half the time (1 in 8
Purrfect); a triple and a pair pass 5 in 12 times (1 in 12 Purrfect).

What the numbers say:

- **Ramps from approachable to hard** for a typical player: 73% to 50% to
  43% wins, and Purrfects fall from 25% to 13% to 9%. Level 2 sits in the
  game standard's 40 to 70% band, like the daily.
- **Fair:** a strong reader passes every level at least 99.7% of the time,
  and a careful one at least 92%.
- **Reading is the game:** without the contents, every level is under 3%.

## Sources

The headings are Wikipedia text, licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) by the
contributors of each article, read at the revisions below. The results
review credits each card's article and revision. Reference sections and
subheadings below the second level are left out (see `SOURCES.md`).

### l1: Floods and feuds

| Card | Article | Revision | Revision date |
| --- | --- | --- | --- |
| A | [Toilet paper orientation](https://en.wikipedia.org/w/index.php?oldid=1389766004) | 1389766004 | 2026-12-05 |
| B | [Great Molasses Flood](https://en.wikipedia.org/w/index.php?oldid=1390523877) | 1390523877 | 2026-12-09 |
| C | [Hawaiian pizza](https://en.wikipedia.org/w/index.php?oldid=1391961614) | 1391961614 | 2026-12-17 |
| D | [London Beer Flood](https://en.wikipedia.org/w/index.php?oldid=1384634169) | 1384634169 | 2026-11-09 |
| E | [Cooper's Hill Cheese-Rolling and Wake](https://en.wikipedia.org/w/index.php?oldid=1391046207) | 1391046207 | 2026-12-12 |
| F | [Exploding whale](https://en.wikipedia.org/w/index.php?oldid=1389662640) | 1389662640 | 2026-12-05 |

### l2: Small claims

| Card | Article | Revision | Revision date |
| --- | --- | --- | --- |
| A | [Republic of Molossia](https://en.wikipedia.org/w/index.php?oldid=1391887938) | 1391887938 | 2026-12-16 |
| B | [Paul the Octopus](https://en.wikipedia.org/w/index.php?oldid=1389716000) | 1389716000 | 2026-12-05 |
| C | [Birds Aren't Real](https://en.wikipedia.org/w/index.php?oldid=1391677534) | 1391677534 | 2026-12-15 |
| D | [Punxsutawney Phil](https://en.wikipedia.org/w/index.php?oldid=1390796177) | 1390796177 | 2026-12-11 |
| E | [Principality of Sealand](https://en.wikipedia.org/w/index.php?oldid=1389679871) | 1389679871 | 2026-12-05 |
| F | [Bielefeld conspiracy](https://en.wikipedia.org/w/index.php?oldid=1390304354) | 1390304354 | 2026-12-08 |

### l3: Space pets and ship's cats

| Card | Article | Revision | Revision date |
| --- | --- | --- | --- |
| A | [Unsinkable Sam](https://en.wikipedia.org/w/index.php?oldid=1381939005) | 1381939005 | 2026-10-25 |
| B | [Laika](https://en.wikipedia.org/w/index.php?oldid=1384602357) | 1384602357 | 2026-11-09 |
| C | [Simon (cat)](https://en.wikipedia.org/w/index.php?oldid=1378222143) | 1378222143 | 2026-10-03 |
| D | [Félicette](https://en.wikipedia.org/w/index.php?oldid=1387840509) | 1387840509 | 2026-11-25 |
| E | [Lonesome George](https://en.wikipedia.org/w/index.php?oldid=1387517376) | 1387517376 | 2026-11-24 |
| F | [Ham (chimpanzee)](https://en.wikipedia.org/w/index.php?oldid=1390448674) | 1390448674 | 2026-12-09 |

## Rebuilding

Each level is written by the fetch script, pinned to its revisions (it
replaces the level with the same id):

```sh
cd games/tabby-of-contents
pnpm fetch-contents -- --level l1 --name "Floods and feuds" \
  "Toilet paper orientation@1389766004" "Great Molasses Flood@1390523877" "Hawaiian pizza@1391961614" "London Beer Flood@1384634169" "Cooper's Hill Cheese-Rolling and Wake@1391046207" "Exploding whale@1389662640"
pnpm fetch-contents -- --level l2 --name "Small claims" \
  "Republic of Molossia@1391887938" "Paul the Octopus@1389716000" "Birds Aren't Real@1391677534" "Punxsutawney Phil@1390796177" "Principality of Sealand@1389679871" "Bielefeld conspiracy@1390304354"
pnpm fetch-contents -- --level l3 --name "Space pets and ship's cats" \
  "Unsinkable Sam@1381939005" "Laika@1384602357" "Simon (cat)@1378222143" "Félicette@1387840509" "Lonesome George@1387517376" "Ham (chimpanzee)@1390448674"
```
