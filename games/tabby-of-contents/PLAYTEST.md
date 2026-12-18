# Playtest levels

Three fresh puzzles for the level library (random spin), in
`content/levels/tabby-of-contents.json`. None of them is the queued daily,
and no article appears in the queue, the how-to-play demo or another level.
Each one passes `parsePuzzle` and the queue's repeat check, so it could become
a real day later. `src/playtest.test.ts` enforces all of this and reruns the
simulations below.

| Level | Spread | Look-alike groups (judged from the headings alone) |
| --- | --- | --- |
| **Liquid lunch** | approachable | One pair: Great Molasses Flood / London Beer Flood. The other four contents point at one title each. |
| **Small claims** | typical | Three pairs: Republic of Molossia / Principality of Sealand (micronations), Paul the Octopus / Punxsutawney Phil (forecasting animals), Birds Aren't Real / Bielefeld conspiracy (satirical conspiracy theories). |
| **Animal crew** | hard | Two triples: Laika / Félicette / Ham (chimpanzee) (space animals), Unsinkable Sam / Mrs Chippy / Simon (cat) (ship's cats). |

## Simulation

The bots play the real rules with 4 tries (`src/sim.ts`), 240 runs per row.
They spot which look-alike group each card belongs to, and then:

- **skimmer**: guesses within each group and never reasons from the counts;
- **reasoner**: guesses within each group, but only checks arrangements that fit every earlier count;
- **careful**: leans the right way within each group from the headings (signal 1.5), and reasons;
- **strong**: reads the headings like the daily's strong bot (signal 3.5), and reasons.

| Level | Bot | Win | Median checks | Median score | Purrfect |
| --- | --- | --- | --- | --- | --- |
| Liquid lunch | skimmer | 100% | 1 | 100 | 51% |
| Liquid lunch | reasoner | 100% | 2 | 80 | 46% |
| Liquid lunch | careful | 100% | 1 | 100 | 91% |
| Liquid lunch | strong | 100% | 1 | 100 | 99% |
| Small claims | skimmer | 52% | 4 | 40 | 11% |
| Small claims | reasoner | 100% | 3 | 60 | 12% |
| Small claims | careful | 100% | 1 | 100 | 69% |
| Small claims | strong | 100% | 1 | 100 | 98% |
| Animal crew | skimmer | 15% | lost | 20 | 4% |
| Animal crew | reasoner | 82% | 4 | 40 | 2% |
| Animal crew | careful | 98% | 2 | 80 | 49% |
| Animal crew | strong | 100% | 1 | 100 | 97% |

A loss counts as 5 checks for the median. The rules-level bots in
`src/difficulty.test.ts` don't depend on the content and apply to every level:
random play wins 1%, a skimmer that never reasons from the counts 37%, a bot
that ignores the contents 15%, and a strong reader 100%.

What the numbers say:

- **Fair:** a strong reader clears every level, usually on the first check,
  and a careful one clears at least 98% of the time.
- **Harder level by level:** for a player who only spots the groups, Purrfects
  fall from 46% to 12% to 2%, and the median score from 80 to 60 to 40.
- **Reasoning matters most on the hard level:** using the counts lifts a
  group-spotter's win rate there from 15% to 82%.
- **Liquid lunch is easy on purpose.** Anyone who reads the cards clears it,
  but a player who ignores the contents still mostly loses (15%).

## Sources

The headings are Wikipedia text, licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) by the
contributors of each article. They were read on 2026-12-16 at the revisions
below, and the results review credits each card's article and revision.
Reference sections and subheadings below the second level are left out (see
`SOURCES.md`).

### Liquid lunch

| Card | Article | Revision | Revision date |
| --- | --- | --- | --- |
| A | [Great Molasses Flood](https://en.wikipedia.org/w/index.php?oldid=1390523877) | 1390523877 | 2026-12-09 |
| B | [Toilet paper orientation](https://en.wikipedia.org/w/index.php?oldid=1389766004) | 1389766004 | 2026-12-05 |
| C | [Exploding whale](https://en.wikipedia.org/w/index.php?oldid=1389662640) | 1389662640 | 2026-12-05 |
| D | [Roy Sullivan](https://en.wikipedia.org/w/index.php?oldid=1391779794) | 1391779794 | 2026-12-16 |
| E | [London Beer Flood](https://en.wikipedia.org/w/index.php?oldid=1384634169) | 1384634169 | 2026-11-09 |
| F | [Cooper's Hill Cheese-Rolling and Wake](https://en.wikipedia.org/w/index.php?oldid=1391046207) | 1391046207 | 2026-12-12 |

### Small claims

| Card | Article | Revision | Revision date |
| --- | --- | --- | --- |
| A | [Republic of Molossia](https://en.wikipedia.org/w/index.php?oldid=1391887938) | 1391887938 | 2026-12-16 |
| B | [Paul the Octopus](https://en.wikipedia.org/w/index.php?oldid=1389716000) | 1389716000 | 2026-12-05 |
| C | [Birds Aren't Real](https://en.wikipedia.org/w/index.php?oldid=1391677534) | 1391677534 | 2026-12-15 |
| D | [Punxsutawney Phil](https://en.wikipedia.org/w/index.php?oldid=1390796177) | 1390796177 | 2026-12-11 |
| E | [Principality of Sealand](https://en.wikipedia.org/w/index.php?oldid=1389679871) | 1389679871 | 2026-12-05 |
| F | [Bielefeld conspiracy](https://en.wikipedia.org/w/index.php?oldid=1390304354) | 1390304354 | 2026-12-08 |

### Animal crew

| Card | Article | Revision | Revision date |
| --- | --- | --- | --- |
| A | [Unsinkable Sam](https://en.wikipedia.org/w/index.php?oldid=1381939005) | 1381939005 | 2026-10-25 |
| B | [Laika](https://en.wikipedia.org/w/index.php?oldid=1384602357) | 1384602357 | 2026-11-09 |
| C | [Mrs Chippy](https://en.wikipedia.org/w/index.php?oldid=1389141714) | 1389141714 | 2026-12-02 |
| D | [Félicette](https://en.wikipedia.org/w/index.php?oldid=1387840509) | 1387840509 | 2026-11-25 |
| E | [Ham (chimpanzee)](https://en.wikipedia.org/w/index.php?oldid=1390448674) | 1390448674 | 2026-12-09 |
| F | [Simon (cat)](https://en.wikipedia.org/w/index.php?oldid=1378222143) | 1378222143 | 2026-10-03 |

## Rebuilding

Each level is written by the fetch script, pinned to its revisions (it
replaces the level of the same name):

```sh
cd games/tabby-of-contents
pnpm fetch-contents -- --playtest "Liquid lunch" \
  "Great Molasses Flood@1390523877" "Toilet paper orientation@1389766004" "Exploding whale@1389662640" \
  "Roy Sullivan@1391779794" "London Beer Flood@1384634169" "Cooper's Hill Cheese-Rolling and Wake@1391046207"
pnpm fetch-contents -- --playtest "Small claims" \
  "Republic of Molossia@1391887938" "Paul the Octopus@1389716000" "Birds Aren't Real@1391677534" \
  "Punxsutawney Phil@1390796177" "Principality of Sealand@1389679871" "Bielefeld conspiracy@1390304354"
pnpm fetch-contents -- --playtest "Animal crew" \
  "Unsinkable Sam@1381939005" "Laika@1384602357" "Mrs Chippy@1389141714" \
  "Félicette@1387840509" "Ham (chimpanzee)@1390448674" "Simon (cat)@1378222143"
```
