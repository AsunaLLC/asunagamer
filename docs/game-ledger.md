# Game ledger

Every Purrhaps game and every pitched idea, with the user's verdict and the
lessons it taught. It exists so we never remake a game that was cut or
rejected, and so a lesson learned on one game applies to the next. Over time
it becomes the rubric for an agent reviewer that can judge whether a game is
fun.

The data lives in [`game-ledger.json`](game-ledger.json). The
[ledger section](#ledger) below is generated from it.

## Before you pitch or build a game

1. Read the standing rules and the cut and rejected entries below.
2. Don't remake a cut or rejected game, even under a new name, theme or id.
   If your idea shares a cut game's core loop, it is a remake.
3. Apply every standing rule and lesson. In a pitch, name the closest existing
   entries and say how yours differs.
4. Add an entry when you start building (status `building`), and add a
   `rejected` entry when the user passes on a pitch, with their words verbatim
   (even if no reason was given).
5. After editing the JSON, run `pnpm ledger` to regenerate this page.
   `pnpm check` fails when a `games/*` folder or a `content/daily/<game-id>.json`
   queue file has no entry, when a cut or rejected game comes back by id or by
   title, or when this page is stale.

## Fields

| Field | Meaning |
| --- | --- |
| `id` | The game's `purrhaps.id` (its `games/` folder id). For ideas that were never built, a kebab-case slug. |
| `name` | Player-facing title. `aka` lists working titles and other names. |
| `concept` | One line: what the player does. |
| `mechanic` | Mechanic family, see below. |
| `status` | See below. |
| `verdictDate` | `YYYY-MM-DD` of the latest human verdict, or `null`. |
| `feedback` | The human feedback behind the verdict: the user's words verbatim, then the synced `Playtest: ...` line of negative feedback, if any (see "Feedback loop"). |
| `lessons` | What to do or avoid next time, written so they apply beyond this one game. |
| `notes` | Optional working notes (an id that isn't final, a rework in progress). |

Statuses:

- `building`: in development, not yet on `main`.
- `testing`: playable, no explicit verdict. **Counts as Keep unless it has
  negative feedback** (see "Feedback loop").
- `live`: the user explicitly confirmed keeping it.
- `fix`: kept, but something specific must change first.
- `cut`: removed. Never remake it.
- `rejected`: pitched and passed on, never built. Never pitch it again as is.

Mechanic families: `ordering` (sort or rank), `estimation` (guess a number or a
place), `physics` (aim and shoot), `deduction` (logic from feedback), `word`
(letters and words), `trivia` (knowledge recall), `connections` (find the hidden
link), `matching` (pair items up), `reveal` (uncover clues, then name the
answer), `rhythm` (tap in time to a beat) and `memory` (study something once,
then recall it). Check the "By mechanic" table before adding another game to a crowded
family.

## Feedback loop

**Default is Keep.** User, 2026-12-16: "ok for feedback, let's assume keep and
only provide feedback if it is at all negative". A `testing` game with no
negative feedback counts as Keep and needs no ledger change. Only negative
feedback gets recorded and reviewed.

Playtest ratings from the in-site feedback panel arrive as GitHub issues, and
`pnpm feedback` summarizes them per game: see
[playtest-feedback.md](playtest-feedback.md). To copy the negative feedback into
the ledger, run:

```sh
pnpm ledger --sync-feedback                   # reads `pnpm feedback --ledger` (needs gh)
pnpm ledger --feedback-file feedback.json     # or saved `pnpm feedback --ledger` output
```

`pnpm feedback --ledger` lists only games with negative feedback. The sync
mirrors that list: each listed game gets one `Playtest: ...` line in its
`feedback`, replacing the previous one, and a game that is no longer listed
loses its old `Playtest:` line. Human words before the line are always kept.
It never changes a `status`, `verdictDate` or `lessons`, and it skips games with
no ledger entry. Commit the result like any other ledger edit.

When a game has negative feedback, the user decides its verdict: keep, fix or
cut. Tester verdicts in the summary are input, not the decision. Agents may
draft the ledger change from the summary, but only the user's verdict changes a
status to `live`, `fix` or `cut`, and the reason must be theirs, never invented.

| Verdict | Ledger change |
| --- | --- |
| Keep | Nothing by default: the game stays `testing`, which already counts as Keep. Use `status: "live"` only when the user explicitly confirms it, with `verdictDate`, their words in `feedback` and `lessons` = what made it fun. |
| Fix | `status: "fix"`, `verdictDate`, `feedback` and `lessons` saying what must change. Once the fix ships (with a version bump) set it back to `testing` and keep the feedback. |
| Cut | `status: "cut"`, `verdictDate`, the user's reason verbatim in `feedback` and generalized `lessons`. In the same change, delete `games/<id>/` and its `content/daily/<id>.json` queue file. The entry stays forever. |

Never delete an entry: update it in place and add to `feedback` and `lessons`
rather than overwriting them (the synced `Playtest:` line is the exception: it
mirrors the summary). When a lesson applies to every game, promote it to
a standing rule (`principles` in the JSON). Games kept by default are the
positive examples, and fixes and cuts with their lessons are the negative ones:
together they are what the future fun reviewer learns from.

## Ledger

<!-- ledger:start -->

_Generated from [`game-ledger.json`](game-ledger.json) by `pnpm ledger`. Edit the JSON, not this section._

### Standing rules

1. Ordering and ranking games use drag to reorder with live reflow, never tap-to-swap (keep an accessible move up/down or keyboard fallback). User, 2026-12-16: "for pecking order we need dragging not swapping (maybe we shouldhave some standardized rules for games)"
2. No emoji anywhere in a game's UI, rules, tagline, intro, review or scoreLabel. Emoji are allowed only in the copied share text (shareBody). Use SVG or CSS marks instead. User, 2026-12-16: "NO EMOJIS EMOJIS ARE BANNED EXCEPT FOR IN THE SHARING THING"
3. No direct clones of a well-known daily game's core mechanic, even renamed and re-themed. The core loop has to be our own. User, 2026-12-16: "pounce is just a wordle clone so can't do that."
4. Physics games need a high-quality simulation, an intuitive and well-balanced power curve, and the controls the real sport relies on (for example spin in pool). User, 2026-12-16: "the game physics were too low quality and power was not intuitively balanced and I wanted spin also on the ball to matter but that wasn't included."

### Cut (never remake)

#### Pounce (`word-hunt`)

- **Concept:** Guess a hidden five-letter word in six tries with per-letter right-spot / wrong-spot / absent colour feedback.
- **Mechanic:** word
- **Verdict:** cut on 2026-12-16
- **Feedback:** pounce is just a wordle clone so can't do that.
- **Lessons:**
  - No direct clones of well-known daily games' core mechanics. A new name, cat theme and colours do not make a cloned loop ours.
  - Before building, name the closest well-known game; if the core loop is the same, rework it or drop it.

#### Runout (`runout`)

- **Concept:** Pool puzzle: sink the 7, 8 and 9 in order on a fixed table layout in as few shots as possible.
- **Mechanic:** physics
- **Verdict:** cut on 2026-12-16
- **Feedback:** the game physics were too low quality and power was not intuitively balanced and I wanted spin also on the ball to matter but that wasn't included.
- **Lessons:**
  - Physics games live or die on simulation quality: collisions, friction and rebounds must feel believable before anything else ships.
  - Power must be intuitive and balanced: the drag-to-power mapping should be predictable, with the useful range easy to hit.
  - Include the controls the real sport relies on. Pool needs spin (follow, draw, side); a cue-ball game without it is not pool.
  - Apply these checks to every physics game in testing (One Under, Ricochet), not just new ones.

### Rejected ideas (never built)

#### Cold Open (`cold-open`)

- **Concept:** Guess a movie from increasingly revealing clues: a prop, a location, a character, a frame, then the synopsis.
- **Mechanic:** reveal
- **Verdict:** rejected on 2026-12-16
- **Feedback:** Pitched, never built. The user passed on it: "don't really like cold open, pinpoint". No specific reason recorded.
- **Lessons:**
  - Reason not recorded. Ask the user why before pitching a close variant (a guess-the-movie game driven by escalating clues).

#### Pinpoint (`pinpoint`)

- **Concept:** Place a pin on a world map from visual and contextual clues, scored by distance from the true spot.
- **Mechanic:** estimation
- **Verdict:** rejected on 2026-12-16
- **Feedback:** Pitched, never built. The user passed on it: "don't really like cold open, pinpoint". No specific reason recorded.
- **Lessons:**
  - Reason not recorded. Ask the user why before pitching a close variant (a map-pin geography guess scored by distance).

### Fix

_None._

### Live (keep)

_None._

### Testing (Keep unless feedback is negative)

#### Purrtent Pending (`purrtent-pending`)

- **Also called:** Patent Sketch
- **Concept:** Examine five named patent drawings and their evidence; choose the supported operating-mechanism claim in each case within eight filings.
- **Mechanic:** deduction
- **Verdict:** testing on 2026-12-16
- **Feedback:** Not fun, Too easy. Fix. I don't really like the design of just relabelling all of them. also some of these are wayyy to easy like mousetrap/slinky/straw.
- **Lessons:**
  - Recognizable silhouettes plus labels make a naming task trivial; require reasoning about evidence rather than making names obscure.
  - Resolve cases individually instead of making players repeatedly relabel an entire batch.
- **Notes:** 0.2.0 replaces batch matching with evidence-based mechanism cases. Exhaustive guessing-budget simulation: blind/ignores evidence 1.79% wins, naive (eliminates two of five claims) 20.99%, informed 100% with three paws spare. These model the guess budget, not human comprehension; difficulty still needs playtesting.

| Game | Id | Mechanic | Concept | Notes |
| --- | --- | --- | --- | --- |
| Biscuit Beat | `biscuit-beat` | rhythm | Rhythm: a cat-tail hand sweeps a ring of paw prints once per bar; knead each print with the matching paw on the beat, and swap paws on laps marked FLIP. | User asked for a rhythm game. Call-and-response from memory was dropped at the originality gate (Simon, PaRappa): the pattern stays visible, and the skill is timing plus the FLIP swap. Bot simulation (80 days): random 0%, every-beat 0%, masher 0%, ignores FLIP 2.5% (median 34), strong 100% (median 100); timing ladder sigma 20/30/45/60/80 ms scores 97/90/77/66/50. |
| Cat Scan (Split) | `cat-scan` | deduction | Corner one hidden film out of sixteen with yes-or-no scans; each kind of fact (year, runtime, Oscars, look, language, director) can be scanned once, scored against a minimax par. | Closest existing game: Guess Who? / Twenty Questions (yes/no elimination is the genre). Ours: 16 real films with Wikidata facts (CC0), fixed factual scans with a live split preview, one scan per kind of fact so planning matters, par from a minimax solver. Exact bot sims on the first board (6 scans): random wins 4.4%, blind bisection 25%, tapping down/up the list 0%, careful-but-unplanned 21% Purrfect / 52% Great / 28% Cleared, solver 100% at par 4. |
| Common Thread | `common-thread` | word | Find the one hidden word that forms a compound word or phrase with every clue. |  |
| Curiosity (Infobox Peek) | `curiosity` | reveal | A famous person's Wikipedia-style fact file (Wikidata facts) with every fact hidden; peek at as few rows as possible, then name them. |  |
| Deep Scratch (Deep Cut) | `deep-scratch` | trivia | Name five answers to a category; the less-read their Wikipedia articles, the more each scores. |  |
| Fat Cat | `fat-cat` | estimation | One numeric question; guess with higher / lower and closeness feedback until within 5%. |  |
| Littermates (Closest Kin) | `littermates` | trivia | Six rounds of four species: pounce on the two closest living relatives. A miss says whether one of your two was right; 12 paws for all six rounds. | Trees verified against Open Tree of Life (games/littermates/SOURCES.md). Bot sims: random 2.5%, naive 0%, mechanic-skipper 15%, typical 66%, strong 100% Purrfect. |
| Odd One Out | `odd-one-out` | connections | Six rounds of four items: three share a hidden connection, pick the misfit. |  |
| One Under | `one-under` | physics | Tiny mini-golf hole with rails and yarn-ball bumpers; sink the putt in as few strokes as possible. | Agent review (purrhaps-game-generation skill): a "point roughly at the cup" bot clears it about 65% of the time, which fails the depth bar. Not a user verdict. |
| Pecking Order | `pecking-order` | ordering | Sort six items by a measure over several submissions, with right / one-off / far feedback per item. | Being reworked from tap-to-swap to drag to reorder (standing rule 1). |
| Price Check | `price-check` | estimation | Estimate the 2024 US average prices of five groceries; scored by percentage error. |  |
| Ranked | `ranked` | ordering | Rank eight items by a hidden measure (planets by diameter); one point per correctly ordered pair. |  |
| Ricochet | `ricochet` | physics | One launch: bank a ball off the walls through as many paw prints as possible. | Agent review (purrhaps-game-generation skill): one random shot wins about 30% of the time, which fails the depth bar. Not a user verdict. |
| Rule Breaker | `rule-breaker` | deduction | Discover a secret rule by testing tiles you build, then sort six mystery tiles by it. |  |
| Scratch Off (Blackout) | `scratch-off` | reveal | A real Wikipedia intro with its key words hidden under paw stickers; scratch off as few as you can (each costs a paw), then name the article. | Closest existing game: Redactle (whole article redacted, type words to reveal every occurrence, unlimited guesses). Ours: one short lead, tap a sticker and scratch it off for a paw (5 paws), title locked. Black bars read as Redactle, so on 2026-12-16 the user decided (relayed by the coordinator): restyle, then push. Hidden words are now tilted pink paw stickers that peel off, and the answer's stickers are purple with cat ears. The same decision required Naive at most 40% wins, so grammar-guessable stickers (the ▮ record) were added. Bot sim (600 runs, src/difficulty.test.ts): random 0%, naive 35% (median Knocked off), skipper 0%, strong 100% in 3/5 (Good), expert Purrfect. Text: Wikipedia 'Platypus' rev 1385840908, CC BY-SA 4.0. |
| Shelf Esteem | `shelf-esteem` | memory | One 15-second look at a shelf; the cat knocks it all off and drags in decoys. Drag the right things back into the right cubbies within four checks. | Built with the purrhaps-game-generation skill for the brief 'a game where the user has to do some memorization'. Closest existing games: Kim's Game (public-domain parlour game) and Lumosity's Memory Matrix (tiles flash on a grid); shares only 'a grid'. Marks: right cubby (locks), right shelf, or wrong (another shelf or never there, deliberately ambiguous); colour-twin decoys also differ in finish (spots, stripes). Bot simulation (60 shelves x 5 memories): random 0%, naive glance 21%, never looks but plays the marks perfectly 0.3%, typical 83%, strong memory 99.7% (median 2 of 4 checks, 27% Purrfect), perfect memory always Purrfect. A '6 of 8 back' pass bar let random play win 10% and the naive glance 80%, so the win is the whole shelf. |
| Six Degrees | `six-degrees` | connections | Link two movies through shared cast members in six links or fewer. |  |
| Tabby of Contents (Contents) | `tabby-of-contents` | matching | Drag six article titles onto six real Wikipedia tables of contents; each pounce only says how many cards are right. |  |
| Time Warp | `time-warp` | ordering | Put eight pop culture milestones in chronological order; one point per correctly ordered pair. |  |
| Tip the Scale | `tip-the-scale` | deduction | Deduce five shapes' secret weights with as few balance-scale weighings as possible. | Agent review (purrhaps-game-generation skill): tap-to-cycle shape placement should be drag onto the pan. Not a user verdict. |
| Wiki Pulse | `wiki-pulse` | matching | Match five mystery Wikipedia page-view graphs to six famous names (one a decoy) by reading their spikes and dates. | Built as Curiosity, renamed to free that id for Infobox Peek. Agent review (purrhaps-game-generation skill): five subjects with four paws let random play win about 16%, so the rules became six subjects (one decoy) and three paws; random now wins about 2%, a shape reader 87%. Not a user verdict. |

### In development

| Game | Id | Mechanic | Concept | Notes |
| --- | --- | --- | --- | --- |
| Catwalk | `catwalk` | deduction | Retrace the cat's hidden walk across a 6x6 garden: draw a walk of the stated length, see which tiles it really stepped on, and find it within five tries. | First game made end to end with the purrhaps-game-generation skill. Bot simulation (60 routes): random 0%, ignores dark tiles 25%, uses only the latest try 73%, uses every clue 100% (median 3 of 5 tries). Deduction is getting crowded (Tip the Scale, Rule Breaker, Cat Scan); Catwalk is the only spatial one. |

### By mechanic

| Mechanic | Games |
| --- | --- |
| ordering | Pecking Order (testing), Ranked (testing), Time Warp (testing) |
| estimation | Fat Cat (testing), Pinpoint (rejected), Price Check (testing) |
| physics | One Under (testing), Ricochet (testing), Runout (cut) |
| deduction | Cat Scan (testing), Catwalk (building), Purrtent Pending (testing), Rule Breaker (testing), Tip the Scale (testing) |
| word | Common Thread (testing), Pounce (cut) |
| trivia | Deep Scratch (testing), Littermates (testing) |
| connections | Odd One Out (testing), Six Degrees (testing) |
| matching | Tabby of Contents (testing), Wiki Pulse (testing) |
| reveal | Cold Open (rejected), Curiosity (testing), Scratch Off (testing) |
| rhythm | Biscuit Beat (testing) |
| memory | Shelf Esteem (testing) |

<!-- ledger:end -->
