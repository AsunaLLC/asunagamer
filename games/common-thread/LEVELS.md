# Common Thread levels

Since 0.5.0 a puzzle is **three hidden words in a row, each with its own 4
tries**. Running out on a word shows it and moves on, so every player reaches
all three. Each word scores on its own and the puzzle scores their average
(user, 2026-12-18: "guesses should be per question, they shouldn't be unable to
get to the last question due to using all guesses on previous questions. score
should just be based on how well they do on each individual question").

The level library is
[`content/levels/common-thread.json`](../../content/levels/common-thread.json):
three levels, `l1` to `l3`, easiest first, played by the random spin on the
home page (`/spin/?game=common-thread&level=l2`). The queued daily is in
`content/daily/2026-12-16T00-04-00Z.json`. No word or clue set repeats across
the levels and the queue. `src/logic.test.ts` checks the ids and that every
level passes `parsePuzzle`, and `pnpm assemble` / `pnpm mewtex check` check
the content keys.

Spoiler warning: the answers are below.

| Level | Difficulty | Word 1 | Word 2 | Word 3 |
| --- | --- | --- | --- | --- |
| `l1` Loose knot | Approachable | BALL: FOOT, BASKET, SNOW, then EYE | BOOK: NOTE, COOK, TEXT, then SCRAP | WATER: FALL, MELON, PROOF, then SALT |
| `l2` Double knot | Typical | BOX: SHOE, MAIL, TOOL, then JUKE | MARK: LAND, BENCH, BIRTH, then QUESTION | SPOT: HOT, SUN, SOFT, then BLIND |
| `l3` Tangled yarn | Hard | CAP: NIGHT, ICE, SWIM, then KNEE | PIPE: BAG, DREAM, TAIL, then DRAIN | PRINT: BLUE, FINE, SCREEN, then FINGER |
| Queued daily | Easy, easy, hard | FIRE: CEASE, BRAND, FLY, then CAMP | COAT: RAIN, SUGAR, WAIST, then TRENCH | ROOM: LEG, BALL, BACK, then ELBOW |

## How the links were checked

- **One answer per word.** I searched every word paired with each clue in
  `/usr/share/dict/web2` (closed compounds) and `web2a` (two-word phrases), and
  added my own brainstorm. Each answer is the only real word that fits all
  four of its clues. Hits like "-less", "-er" and "-ing" are suffixes, not
  words, and "bright" or "eyed" (sun-bright, hot-eyed) are 1934 hyphenations.
  The dictionary is from 1934, so it misses modern links (shoebox, mailbox,
  hot spot, soft spot, swim cap, fine print, screen print, legroom), which are
  all standard today.
- **Decoys that fit two or three of the first clues,** which make the start
  ambiguous without making the answer unfair:
  - WATER: RAIN (rainfall, rainproof). BOX: BAG (shoe bag, mailbag, tool bag).
    SPOT: LIGHT (sunlight, soft light), DOG (hot dog, sun dog) and SHOT
    (hotshot).
  - CAP: CREAM (night cream, ice cream) and WEAR (nightwear, swimwear). PRINT:
    TOOTH (bluetooth, fine-tooth). PIPE: none strong; it is hard because no
    starting clue's first idea is PIPE.
  - ROOM: UP (leg up, back up). COAT: HIGH (sugar high, waist-high).
- **Clue order:** on the hard level each word's fourth clue is its giveaway
  (KNEE for CAP, DRAIN for PIPE, FINGER for PRINT), so the first hint really
  helps.
- **Rejected drafts:** SHELL (EGG, BOMB, NUT) was too easy for the hard level,
  because every clue's top three ideas include SHELL. BAND (RUBBER, HEAD,
  WRIST) left `l2` playing like `l1` (typical mean 99), so SPOT replaced it:
  its answer is only about fifth for HOT and SOFT and ninth for SUN.

## Rules and scoring

- Each word gets 4 tries: a miss shows the fourth clue, then the length, then
  the first letter, and the fourth try is a last guess with every hint.
- A correct guess, or the fourth miss, ends the word. Its board stays up with
  the answer and its links until you tap **Next word**.
- Each word scores 100, 80, 60 or 40 for finding it on try 1, 2, 3 or 4, and 0
  if it got away. The result line adds them up (`260/300 points`, built with
  `countLabel`, like Fat Cat) and the score is their average. It is `perfect`
  when all three are found on the first try.
- **Pass mark: an average of 40,** for example all three words on their last
  try, or two found by try 3 and one missed. Under 40 is a loss (Knocked off),
  and the result still reports the earned score.
- `maxTries` is 12 (3 words × 4). The review shows each word's guesses and
  points.
- The share card has one row of squares per word, with a sad cat on any word
  that got away. It never shows an answer or a guess.

**Why 4 tries per word.** The hint ladder needs three misses, so 4 tries is
the fewest that lets every hint be used before the last guess. Sweeping 3 to 5
tries per word gave the typical player these results (win rate / mean score /
words found):

| Level | 3 per word | 4 per word | 5 per word |
| --- | --- | --- | --- |
| Loose knot | 100% / 100 / 3 | 100% / 100 / 3 | 100% / 100 / 3 |
| Double knot | 100% / 91 / 2.99 | 100% / 94 / 3 | 100% / 95 / 3 |
| Tangled yarn | 100% / 73 / 2.95 | 100% / 82 / 2.99 | 100% / 87 / 3 |
| Queued daily | 100% / 92 / 2.98 | 100% / 95 / 3 | 100% / 96 / 3 |

At 4, a found word also scores exactly on a tier line (100 Purrfect, 80 Great,
60 Good, 40 Cleared).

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
| random | Any word from the game's 319-word association vocabulary, which is generous; a real vocabulary is far larger |
| naive | The first word one clue brings to mind, one clue at a time; never looks for a common thread or reads the hints |
| skipper | Looks for a common thread but ignores the hints: never uses the fourth clue, the length or the first letter |
| typical | Common thread across the shown clues plus every hint |
| strong | Knows every association in the lexicon and uses every hint (a solver) |

400 players per bot and level (2,000 for random, 1 for the deterministic
strong bot), at 4 tries per word.

| Level | Bot | Win rate | Mean score | Words found | Purrfect | Great | Good | Cleared | Knocked off |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Loose knot | random | 0.05% | 1 | 0.04 | 0 | 0 | 0 | 1 | 1999 |
| | naive | 99% | 83 | 2.85 | 5 | 305 | 70 | 17 | 3 |
| | skipper | 100% | 100 | 3 | 394 | 6 | 0 | 0 | 0 |
| | typical | 100% | 100 | 3 | 395 | 5 | 0 | 0 | 0 |
| | strong | 100% | 100 | 3 | 1 | 0 | 0 | 0 | 0 |
| Double knot | random | 0.05% | 1 | 0.04 | 0 | 0 | 1 | 0 | 1999 |
| | naive | 72% | 44 | 2.42 | 0 | 1 | 67 | 221 | 111 |
| | skipper | 100% | 89 | 2.85 | 79 | 261 | 58 | 1 | 1 |
| | typical | 100% | 94 | 3 | 83 | 316 | 0 | 1 | 0 |
| | strong | 100% | 100 | 3 | 1 | 0 | 0 | 0 | 0 |
| Tangled yarn | random | 0% | 1 | 0.05 | 0 | 0 | 0 | 0 | 2000 |
| | naive | 13% | 21 | 1.6 | 0 | 0 | 0 | 52 | 348 |
| | skipper | 91% | 64 | 2.45 | 3 | 127 | 126 | 108 | 36 |
| | typical | 100% | 82 | 2.99 | 2 | 364 | 31 | 3 | 0 |
| | strong | 100% | 100 | 3 | 1 | 0 | 0 | 0 | 0 |
| Queued daily | random | 0% | 1 | 0.05 | 0 | 0 | 0 | 0 | 2000 |
| | naive | 84% | 57 | 2.47 | 1 | 51 | 161 | 124 | 63 |
| | skipper | 100% | 87 | 2.74 | 109 | 186 | 103 | 1 | 1 |
| | typical | 100% | 95 | 3 | 118 | 279 | 3 | 0 | 0 |
| | strong | 100% | 100 | 3 | 1 | 0 | 0 | 0 | 0 |

### Against the gates

Every player now reaches all three words, so most bots "win". The gates are
measured on the averaged score, which is what tells players apart.

- **Random rarely wins or scores:** at most 0.05% wins and a mean score of 1.
- **Strong:** every word on the first try (100), with 3 tries to spare on each.
- **Fair:** the typical player wins 100% on every level and the daily.
- **The common thread is necessary:** guessing one clue at a time averages
  44 on Double knot, 21 on Tangled yarn and 57 on the daily. That is Cleared
  at best, and 43 to 79 points under the solver. Loose knot is approachable by
  design (FOOT, BASKET, NOTE, COOK, MELON and PROOF each lead straight to
  their answer), so one-clue guessing scores 83 there.
- **The hints save words:** ignoring them finds 0.54 fewer words on Tangled
  yarn (2.45 vs 2.99, 64 vs 82 points) and 0.26 fewer on the daily (87 vs 95),
  and never helps.
- **Easiest first, and graded:** the typical player's mean score falls 100 →
  94 → 82 across `l1` to `l3`, and their first-try Purrfects 99% → 21% → under
  1%. One-clue guessing falls 83 → 44 → 21. Typical results cover four tiers.

### Caveats

- The lexicon ranks are my judgement, not survey data, so treat these numbers
  as a model of the content, not a measurement of players. Real plays of the
  spin are the real test.
- The model is generous to typical players (high recognition), so real
  players will spread more than shown, mostly on `l2` and `l3`.
