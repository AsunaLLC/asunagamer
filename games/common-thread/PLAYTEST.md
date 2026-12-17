# Common Thread playtest levels

Since 0.4.0 a puzzle is **three hidden words in a row** that share one set of
7 tries (speedrun feedback, 2026-12-17: "3 rounds instead of 1"). The three
levels are in
[`content/playtest/common-thread.json`](../../content/playtest/common-thread.json),
and the queued daily is in `content/daily/2026-12-16T00-04-00Z.json`. No word
or clue set repeats anywhere in the queue or the levels, so any level could be
promoted to a real day. `src/logic.test.ts` checks that every level passes
`parsePuzzle` and stays promotable.

Spoiler warning: the answers are below.

| Level | Difficulty | Word 1 | Word 2 | Word 3 |
| --- | --- | --- | --- | --- |
| Loose knot | Approachable | FISH: CAT, GOLD, SWORD, then JELLY | LIGHT: FLASH, SPOT, MOON, then HOUSE | PAPER: SAND, WALL, WEIGHT, then NEWS |
| Double knot | Typical | TABLE: TIME, COFFEE, TURN, then TENNIS | SHIP: FRIEND, WAR, SPACE, then WRECK | STONE: MILE, CORNER, LIME, then KIDNEY |
| Tangled yarn | Hard | HORSE: DARK, POWER, SEA, then SHOE | WORM: BOOK, EAR, TAPE, then SILK | STRING: HEART, DRAW, BOW, then HAM |
| Queued daily | Easy, easy, hard | FIRE: CEASE, BRAND, FLY, then CAMP | COAT: RAIN, SUGAR, WAIST, then TRENCH | ROOM: LEG, BALL, BACK, then ELBOW |

STRING also accepts STRINGS (heartstrings).

## How the links were checked

- **One answer per word.** I searched every word paired with each clue in
  `/usr/share/dict/web2` (closed compounds) and `web2a` (two-word phrases), and
  added my own brainstorm. Each answer is the only real word that fits all
  four of its clues. Hits like "-less", "-er" and "-ing" are suffixes, not
  words.
- **Every link is a common closed compound or two-word phrase.** The
  dictionary is from 1934, so it misses legroom and back room; both are
  standard today.
- **Decoys that fit two of the first three clues,** which make the start
  ambiguous without making the answer unfair:
  - FISH: FIGHT (catfight, swordfight). LIGHT: FULL (full moon, full house).
    PAPER: STONE (sandstone, stonewall).
  - TABLE: OVER and OUT (overtime/turnover, timeout/turnout). SHIP: ZONE,
    TIME, CRAFT and HEAD (friend zone/war zone, wartime/spacetime,
    warcraft/spacecraft, warhead/headspace). STONE: POST (milepost) and LIGHT
    (limelight).
  - HORSE: SIDE, STAR and OVER (dark side/seaside, dark star/sea star,
    overpower/overseas). WORM: MARK (bookmark, earmark). STRING: BACK
    (drawback).
  - ROOM: UP (leg up, back up) and FIRE (fireball, backfire; FIRE is also
    word 1, so a player won't try it again). COAT: HIGH (sugar high,
    waist-high).
- **Rejected drafts:** FALL, DROP, STORM, BOW (RAIN) also fits OUT on all four.
  NIGHT (FORT, MARE, GOWN, MID) and LINE (DEAD, HEAD, SKY, LIFE) were too easy
  for their slots: the answer is the first compound for every clue.
- **Clue order:** each word's fourth clue is its strongest giveaway (SILK for
  WORM, ELBOW for ROOM, HAM for STRING), so the first hint really helps.

## Rules and scoring

- A correct guess ends the word. The solved board stays up with its links
  until you tap **Next word**.
- Each word has its own hint ladder: a wrong guess shows the fourth clue, then
  the word's length, then its first letter.
- All three words share 7 tries. Finding all three is a win, and running out
  is a loss (`Out of tries`, score 0).
- The result line is `Solved in N/7`. The score falls from 100 at 3 guesses
  (all three on the first guess, `perfect`) by 15 per extra guess: 100, 85,
  70, 55, 40.
- The share card has one row of squares per word reached, then the tries left
  as paws, or a sad cat on a loss. It never shows an answer or a guess.

**Why 7 tries.** The skill sets lives at the strong bot's median (3 guesses)
plus 2–4. A sweep from 6 to 10 tries gave the typical player these win rates
and mean scores:

| Level | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- |
| Loose knot | 100% / 99 | 100% / 99 | 100% / 99 | 100% / 99 | 100% / 99 |
| Double knot | 100% / 94 | 100% / 96 | 100% / 97 | 100% / 97 | 100% / 97 |
| Tangled yarn | 91% / 55 | 97% / 66 | 99% / 74 | 100% / 79 | 100% / 82 |
| Queued daily | 99% / 85 | 100% / 88 | 100% / 91 | 100% / 92 | 100% / 93 |

At 7 the hard level is fair (97%) and still spreads scores. At 8 or more,
hard results bunch toward the top.

## Bot simulations

`src/difficulty.test.ts` (committed, part of `pnpm check`) plays the real rules
from `logic.ts`. It reads `maxTries` from `package.json` and runs every level
plus the queued daily. Difficulty lives in the content, so each word carries a
hand-ranked association lexicon: the partners of each clue, most familiar
first, including the decoys above.

Simulated players recall a partner with chance 0.95 × 0.88^rank and recognise
a fit, once a word is in mind, with chance 0.85. They see the order a little
shuffled, and weigh only 3 ideas per clue for their first guess on a word, with
2 more after each miss.

| Bot | Plays like |
| --- | --- |
| random | Any word from the game's 324-word association vocabulary, which is generous; a real vocabulary is far larger |
| naive | The first word one clue brings to mind, one clue at a time; never looks for a common thread or reads the hints |
| skipper | Looks for a common thread but ignores the hints: never uses the fourth clue, the length or the first letter |
| typical | Common thread across the shown clues plus every hint |
| strong | Knows every association in the lexicon and uses every hint (a solver) |

400 players per bot and level (2,000 for random, 1 for the deterministic
strong bot), all at 7 tries.

| Level | Bot | Win rate | Median tries (wins) | Mean score | Words found | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Loose knot | random | 0% | - | 0 | 0.03 | 0 | 0 | 0 | 0 | 2000 |
| | naive | 63% | 5 | 38 | 2.54 | 1 | 12 | 128 | 112 | 147 |
| | skipper | 99% | 3 | 98 | 2.99 | 374 | 20 | 3 | 0 | 3 |
| | typical | 100% | 3 | 99 | 3 | 372 | 28 | 0 | 0 | 0 |
| | strong | 100% | 3 | 100 | 3 | 1 | 0 | 0 | 0 | 0 |
| Double knot | random | 0% | - | 0 | 0.02 | 0 | 0 | 0 | 0 | 2000 |
| | naive | 9% | 7 | 4 | 0.86 | 0 | 0 | 2 | 33 | 365 |
| | skipper | 95% | 3 | 91 | 2.86 | 300 | 63 | 13 | 4 | 20 |
| | typical | 100% | 3 | 96 | 3 | 300 | 87 | 11 | 2 | 0 |
| | strong | 100% | 3 | 100 | 3 | 1 | 0 | 0 | 0 | 0 |
| Tangled yarn | random | 0% | - | 0 | 0.02 | 0 | 0 | 0 | 0 | 2000 |
| | naive | 0% | - | 0 | 0.09 | 0 | 0 | 0 | 0 | 400 |
| | skipper | 62% | 5 | 41 | 2.07 | 7 | 46 | 107 | 88 | 152 |
| | typical | 97% | 5 | 66 | 2.97 | 4 | 83 | 194 | 105 | 14 |
| | strong | 100% | 3 | 100 | 3 | 1 | 0 | 0 | 0 | 0 |
| Queued daily | random | 0% | - | 0 | 0.02 | 0 | 0 | 0 | 0 | 2000 |
| | naive | 22% | 6 | 11 | 2.08 | 1 | 0 | 1 | 85 | 313 |
| | skipper | 75% | 4 | 64 | 2.73 | 108 | 120 | 50 | 20 | 102 |
| | typical | 100% | 4 | 88 | 3 | 118 | 268 | 6 | 8 | 0 |
| | strong | 100% | 3 | 100 | 3 | 1 | 0 | 0 | 0 | 0 |

### Against the gates

- **Random rarely wins:** 0% everywhere, since it needs three words in seven
  tries.
- **Strong wins with tries to spare:** all three words in 3 guesses, with 4
  tries left.
- **Fair:** the typical player wins 97–100% on every level and the daily.
- **The common thread is necessary:** guessing one clue at a time, without
  looking for a link, wins 37–100 points less than the strong bot.
- **Naive often fails:** 9% on Double knot, 0% on Tangled yarn and 22% on the
  daily (40% target). Loose knot is approachable by design: GOLD, FLASH, SPOT,
  MOON and WALL each lead straight to their answer, so one-clue guessing wins
  63%, mostly late.
- **The hints matter:** ignoring them costs 35 points of win rate on Tangled
  yarn and 25 on the daily, and never helps on any level.
- **Rankable and graded:** the typical player's mean score falls 99 → 96 → 66
  across the levels, and their results cover all five tiers.

### Caveats

- The lexicon ranks are my judgement, not survey data, so treat these numbers
  as a model of the content, not a measurement of players. The speedrun is the
  real test.
- The model is generous to typical players (high recognition), so real
  players will likely spread more on Double knot than the 75% Purrfect shown.
