# Common Thread playtest levels

Three unseen levels for the local speedrun, in
[`content/playtest/common-thread.json`](../../content/playtest/common-thread.json).
None reuses an answer or clue set from `content/daily/`, so any of them could
later be promoted to a real day. `src/logic.test.ts` checks that every level
passes `parsePuzzle` and stays promotable.

Spoiler warning: the answers are below.

| Level | Difficulty | Clues (first three shown at start) | Answer | Links |
| --- | --- | --- | --- | --- |
| Loose knot | Approachable | SAND, WALL, WEIGHT, then NEWS | PAPER | sandpaper, wallpaper, paperweight, newspaper |
| Double knot | Typical | TIME, COFFEE, TURN, then TENNIS | TABLE | timetable, coffee table, turntable, table tennis |
| Tangled yarn | Hard | DARK, POWER, SEA, then SHOE | HORSE | dark horse, horsepower, seahorse, horseshoe |

## How the links were checked

- **One answer only.** I searched every word paired with each clue in
  `/usr/share/dict/web2` (closed compounds) and `web2a` (two-word phrases), and
  added my own brainstorm. The answer is the only real word that fits all four
  clues in every level.
- **Every link is a common, closed or two-word phrase,** with no plurals or
  near-spellings, so the answer is spelled exactly as typed.
- **Decoys that fit two of the first three clues** (they make the start
  ambiguous without making the answer unfair):
  - PAPER: STONE (sandstone, stonewall).
  - TABLE: OVER (overtime, turnover) and OUT (timeout, turnout). COFFEE sits
    in the first three because it blocks particle answers like UP and OUT that
    would otherwise fit TIME and TURN, plus a third verb clue.
  - HORSE: SIDE (dark side, seaside), STAR (dark star, sea star) and OVER
    (overpower, overseas).
- **Rejected draft:** FALL, DROP, STORM, BOW (RAIN) was dropped because OUT
  also fits all four (fallout, dropout, storm out, bow out).

## Bot simulations

`src/difficulty.test.ts` (committed, part of `pnpm check`) plays the real rules
from `logic.ts`. Common Thread's difficulty lives in the content, so each level
carries a hand-ranked association lexicon: the partners of each clue, most
familiar first, including the decoys above. The answer's rank in each clue's
list sets how hard the link is to think of:

| Level | Rank of the answer among each starting clue's partners |
| --- | --- |
| PAPER | SAND 3rd, WALL 1st, WEIGHT 7th |
| TABLE | TIME 4th, COFFEE 3rd, TURN 3rd |
| HORSE | DARK 8th, POWER 9th, SEA 6th |

Simulated players recall a partner with chance 0.95 × 0.88^rank, recognise
a fit once a word is in mind with chance 0.85, see the order a little shuffled,
and weigh only 3 ideas per clue for their first guess, 2 more after each miss.

| Bot | Plays like |
| --- | --- |
| random | Any word from the game's 122-word association vocabulary (a generous upper bound; a real vocabulary is far larger) |
| naive | The first word one clue brings to mind, one clue at a time; never checks the other clues or reads the hints |
| skipper | Looks for a common thread but ignores the hints: never uses the fourth clue, the length or the first letter |
| typical | Common thread across the shown clues plus every hint |
| strong | Knows every association in the lexicon and uses every hint (a solver) |

400 players per bot and level (2,000 for random, 1 for the deterministic
strong bot). Score tiers: Purrfect 100, Great 85, Good 70, Cleared 55/40,
Knocked off when the thread gets away.

### Loose knot (PAPER), approachable

| Bot | Win rate | Median tries (wins) | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 4.3% | 3 | 3 | 23 | 12 | 17 | 34 | 1914 |
| naive | 92% | 2 | 73 | 32 | 253 | 0 | 83 | 32 |
| skipper | 99.8% | 1 | 100 | 394 | 4 | 1 | 0 | 1 |
| typical | 100% | 1 | 100 | 388 | 12 | 0 | 0 | 0 |
| strong | 100% | 1 | 100 | 1 | 0 | 0 | 0 | 0 |

### Double knot (TABLE), typical

| Bot | Win rate | Median tries (wins) | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 4.3% | 3 | 3 | 21 | 9 | 20 | 36 | 1914 |
| naive | 29% | 3 | 18 | 3 | 29 | 28 | 57 | 283 |
| skipper | 96% | 1 | 93 | 323 | 55 | 5 | 1 | 16 |
| typical | 100% | 1 | 97 | 330 | 69 | 0 | 1 | 0 |
| strong | 100% | 1 | 100 | 1 | 0 | 0 | 0 | 0 |

### Tangled yarn (HORSE), hard

| Bot | Win rate | Median tries (wins) | Mean score | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 4.8% | 3 | 3 | 16 | 25 | 22 | 33 | 1904 |
| naive | 9% | 4 | 5 | 0 | 1 | 1 | 34 | 364 |
| skipper | 77% | 2 | 63 | 24 | 192 | 88 | 5 | 91 |
| typical | 100% | 2 | 83 | 34 | 318 | 27 | 21 | 0 |
| strong | 100% | 1 | 100 | 1 | 0 | 0 | 0 | 0 |

### Against the gates

- **Random rarely wins:** 4.3–4.8% from a deliberately tiny vocabulary
  (≤ 5% target).
- **Strong wins with lives to spare:** first guess on every level.
- **Fair:** a typical player wins 100% on every level; the hint ladder carries
  them on HORSE.
- **Naive often fails:** 29% on TABLE and 9% on HORSE (≤ 40% target). PAPER
  is approachable by design: WALL's first association is the answer, so
  one-clue guessing wins 92%, mostly on guess 2.
- **The hints matter:** ignoring them costs 23 points of win rate on HORSE
  (77% vs 100%) and 4 on TABLE.
- **Rankable and graded:** the typical player's first-guess solve rate falls
  97% → 83% → 9% across the three levels (mean score 100 → 97 → 83), and
  their results cover all four winning tiers.

### Caveats

- The lexicon rankings are my judgement, not survey data, so treat the numbers
  as a model of the content rather than a measurement of players. The
  speedrun feedback is the real test.
- The model is generous to typical players (high recognition), so real
  players will likely spread more on TABLE than the 83% Purrfect shown.
