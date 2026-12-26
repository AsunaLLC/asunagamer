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
   `pnpm check` fails when a `games/*` folder or a game scheduled in a
   `content/daily/` day file has no entry, when a cut or rejected game comes back by id or by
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
answer), `rhythm` (tap in time to a beat), `memory` (study something once,
then recall it) and `puzzle` (a fully visible board: plan or search your way
to the goal). Check the "By mechanic" table before adding another game to a crowded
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
| Cut | `status: "cut"`, `verdictDate`, the user's reason verbatim in `feedback` and generalized `lessons`. In the same change, delete `games/<id>/` and take it out of every unpublished day in `content/daily/` (Mewtex writes a replacement puzzle). The entry stays forever. |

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
5. Before building, every game must clear a legal-risk check: a web search for existing daily games with the same core loop (if one matches, rework or drop the idea), and a trademark and game-title search on its name. Never match a specific existing game's rules, name or look. User, 2026-12-16: "We cannot generate games that will get us sued. Word Hunt should have been blocked since NYT would have sued us ... I am mostly worried about being sued."
6. The score ladder: Knocked off means no better than random guessing, and barely making it is Cleared. The score decides the outcome through grade() (0 is a loss, 1 or more a win), every loss scores 0, the clear line sits just above what a random bot gets, and every game has a ladder test. User, 2026-12-18: "Knocked Off should be a complete failure, if user barely makes it its "Cleared", etc..."
7. Simple rules, hard thinking: a new player must understand a game's rules from one short read (two or three plain sentences, no new system to learn), and the challenge comes from working out the answer. Reject pitches whose rules need a paragraph, however deep their bot numbers look. User, 2026-12-19: "Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing"
8. Move-based puzzles have unlimited moves and every solve earns points. If a player works the answer out by making moves with everything on screen, never cap the moves, runs or tries: any solve scores at least 50, fewer moves score more, and only the best route is Purrfect. A stuck player can ask for the answer, which is the only way to lose. Guessing, trivia, memory, aim and timing games keep their limits. User, 2026-12-25: "should have infinite tries so users can get to the solution themselves even if they don't get full points, also on those we should be more generous with points"

### Cut (never remake)

#### Cat Scan (`cat-scan`)

- **Also called:** Split
- **Concept:** Corner one hidden film out of sixteen with yes-or-no scans; each kind of fact (year, runtime, Oscars, look, language, director) can be scanned once, scored against a minimax par.
- **Mechanic:** deduction
- **Verdict:** cut on 2026-12-16
- **Feedback:** Speedrun verdict: "Not fun". "i feel like i just always pick the scan that divides things in half, feels like there is no strategy or think"
- **Lessons:**
  - Halving what's left is everyone's first instinct. If the move that feels best is usually the most even split, a deduction game has no strategy for the player, whatever the solver finds underneath.
  - Bot sims can hide this: blind bisection only won 25% (the one-scan-per-category lock caught it late), yet playing still felt like picking the half-and-half split each time. Depth that only shows up as an end-game trap the player never sees coming doesn't feel like strategy.
  - A preview that prints the exact yes/no split hands the player the bisection heuristic. Make the good move visibly different from the even split, or don't show the split.
- **Notes:** Closest existing game: Guess Who? / Twenty Questions (yes/no elimination is the genre). Ours: 16 real films with Wikidata facts (CC0), fixed factual scans with a live split preview, one scan per kind of fact so planning matters, par from a minimax solver. Exact bot sims on the first board (6 scans): random wins 4.4%, blind bisection 25%, tapping down/up the list 0%, careful-but-unplanned 21% Purrfect / 52% Great / 28% Cleared, solver 100% at par 4.

#### Contempurraries (`contempurraries`)

- **Concept:** A web of seven unlabelled dots shows whose lifetimes overlapped. Drag seven famous names onto the dots so every line joins two people alive at the same time and every gap two who never were; a check says only how many of the 21 pairs are right.
- **Mechanic:** connections
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Built 2026-12-18 (v0.1.0): attempts model, 4 checks, feedback is only 'N of 21 pairs right'; any placement that draws the same web wins. Score ladder: solveScore 100/80/60/40 for a win on check 1/2/3/4, every loss 0; chance line: a random bot is Knocked off in 298 of 300 runs on the levels, so solving the web at all is the clear line. Sim (100 generated webs of 7 near-contemporaries; win rate, tiers): random 0%; naive era-sorter 16% (12 Purrfect); skipper (knows dates as well as strong, ignores the count) 65%; casual 46%; typical 68% (13 Purrfect, 13 Great, 18 Good, 24 Cleared); strong 97% (57 Purrfect). Levels typical win: l1 67%, l2 56%, l3 49%. Prior art (none shares the loop): JetPunk 'Could they have met?' https://www.jetpunk.com/user-quizzes/82248/could-they-have-met ; Sporcle 'Slinky Chain: Historical Lifespans' https://www.sporcle.com/games/eon/venn-chain-lifespans ; Big Map of Who Lived When https://bigthink.com/strange-maps/the-big-map-of-who-lived-when/ ; GamePix 'Who Was Alive?' (year guessing, no graph). Title clearance 2026-12-18: web searches for "Contempurraries" and "Contempurraries" game/app/trademark found nothing; no Justia hit for CONTEMPORARIES in classes 9/28/41 via search; Justia and USPTO tmsearch could not be queried directly (403 / API refused), so a direct USPTO class 9/28/41 check is still owed. Coined pun on 'contemporaries'. Dates from Wikidata P569/P570 (CC0), QIDs in the payload. Don't schedule within a week of Time Warp.

#### Deep Scratch (`deep-scratch`)

- **Also called:** Deep Cut
- **Concept:** Name five answers to a category; the less-read their Wikipedia articles, the more each scores.
- **Mechanic:** trivia
- **Verdict:** cut on 2026-12-19
- **Feedback:** Legal-risk review of clones: the user chose "Rework it" because "I am mostly worried about being sued". It has Krillion's core loop (name valid answers; rarer answers score more). Krillion is new, has a paid tier and is the most likely source of a complaint. Feedback round 2026-12-19: "Clone of Krillion, redesign it so its focused less on "giving least popular answer"". Offered three redesigns (hit popularity bands, climb a popularity ladder, find a hidden top-10 list), the user chose: "lets just delete this game for now".
- **Lessons:**
  - Matching a specific existing game's exact rules (Krillion and BBC Pointless) is a clone even when the subject differs. Rework the core loop, not the numbers.
  - If every rework of a cloned loop still revolves around the same scoring idea (how popular an answer is), drop the game rather than reskin the scoring.
- **Notes:** Rework in design: keep the id, change the core loop, bump the version. 0.3.1: the PTS label is at least 12px (mobile audit).

#### Furlcrum (`seesaw`)

- **Also called:** Seesaw
- **Concept:** Five or six cats with their weights printed on them; drag every cat onto a seesaw seat (1 to 3 from the middle on each side, one cat per seat) so both sides push the same. Each of 4 checks shows which way it tips and by how much; the seesaw never tilts before a check.
- **Mechanic:** puzzle
- **Verdict:** cut on 2026-12-19
- **Feedback:** remove purrquet, fulcrum, and purrcel
- **Lessons:**
  - A row of 44px targets is capped by the 320px screen: about six fit. Count them before pitching a board (this one was pitched with four seats a side and shipped with three).
  - Cut after the user played it on 2026-12-19, with no reason given; of the six simple-rules builds, Milk Measure, Purrflip, Purrhop and Purrcel were kept.
- **Notes:** Built 2026-12-19 (v0.1.0) from the simple-rules brief. Rules (three sentences): Seat every cat on the seesaw so it balances. A cat twice as far from the middle pushes twice as hard. You get 4 checks, and each shows which way it tips. Attempts model: solveScore 100/80/60/40 for a balance on check 1/2/3/4, every loss 0. Payload {weights} (5-6 cats, 1-12); qualityProblems: random seating balances at most 2% per check, at most 8 balanced seesaws (mirrors count), and neither the obvious greedy first try nor one swap from it balances. Sim (120 generated puzzles; win rate): random 4.6% (ladder test: 500 runs on l2 Knocked off at least 90%), naive (fresh greedy each check) 9.2%, skipper (balances weight, ignores seat distance) 8.8%, typical (exact one-swap search, two-swap half the time) 93% with Good+ 87% and Purrfect 16%, strong 100% Purrfect. Typical Good+ is above the 40-70% band because the bot searches every swap exactly; documented in difficulty.test.ts. Levels (typical win / Good+): l1 100%/98%, l2 94%/86%, l3 85%/73%. Prior art: Lever Physics (Novel Games, https://www.novelgames.com/en/lever) has the same goal (place every object on a lever with marked distances until it balances) with live feedback and no limit; ours hides the tilt until a limited check and is scored by checks. Also PhET Balancing Act (educational sim) and Weighted Seesaw (physics stacking, https://gamepix.com/play/weighted-seesaw). Title: SEESAW is a live US mark of Seesaw Learning (class 9, reg. 4768224; https://trademark.justia.com/owners/seesaw-learning-inc-4179579), so the game is titled Furlcrum (coined: fur + fulcrum); a web search found no game or app named Furlcrum. USPTO not queried directly: get clearance before launch.

#### Mewlingual (`mewlingual`)

- **Also called:** Hissperanto
- **Concept:** Mewtex invents a tiny language each day: read six to eight translated lines, work out its words, endings and word order, then build four new English lines in it from word and ending tiles; each line is checked only right or wrong, three checks per line.
- **Mechanic:** word
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Built from the approved 'Hissperanto' brief (8-game parallel build, 2026-12-18) and renamed at title clearance: USPTO has INSPERANTO registered in classes 9 and 41 (Insperanto LTD), one sound off 'Hissperanto'. Mewlingual: USPTO trademark search API (tmsearch.uspto.gov) found no MEWLINGUAL/MEW*LINGUAL/MEOW*LINGUAL mark in any class (nearest: MEOWLING, class 31, pet food; CHEWLINGUAL, dead, class 5). Web searches for the new title could not run (the session's web-search budget was spent), so an app-store and web check is still open: do it before launch, with attorney clearance. Prior art (from the brief): linguistics-olympiad 'Rosetta' translation problems (https://www.scientificamerican.com/article/try-these-language-puzzles-north-americas-biggest-linguistics-competition/), a public competition format, not a game; Parley (https://www.producthunt.com/products/parley-the-daily-translation-puzzle/makers), a daily vocabulary game over real languages; Chants of Sennaar / Heaven's Vault (https://thinkygames.com/games/epigraph/), commercial adventure games. No daily game builds sentences in a made-up language from tiles. Payload is a grammar plus words and sentences as meanings; the cat line and the English are both generated, and a content gate proves each answer can be worked out (every answer tile in 2+ examples, no two tiles in exactly the same lines, a careful reader writes every answer, not SVO, English order with no endings is wrong). Bot sim (60 generated puzzles x 10 runs): random 0%, naive (English order, no endings) 0%, skipper (free glossary, guesses order with checks) 18%, typical (reads 3 examples, 2 more per check) 56% win / 0.7% Purrfect, typical with slips 56% / 4%, strong 100% Purrfect. Levels typical win: l1 76%, l2 54%, l3 41%; skipper 22% / 2% / 0%; strong 100% Purrfect on each. The strong bot uses the same reader as the content gate, so its 100% is by construction. Score ladder (2026-12-18): random tiles never get a line right (100% Knocked off, 300 ladder runs), so the clear line is any line right (1 point); score is bandScore(points, 0, 6, 12), so the old 6/12 pass mark is now Good (60) and 12 is Purrfect. Sim in ladder terms: random 100% Knocked off, naive 97% Knocked off, skipper 84% Cleared+ / 18% Good+, typical 0% Knocked off / 56% Good+ / 0.7% Purrfect, typical with slips 7% Knocked off / 56% Good+ / 4% Purrfect, strong 100% Purrfect. Levels typical Good+: l1 76%, l2 54%, l3 41% (0% Knocked off); skipper Good+ 22% / 2% / 0%.

#### Mewphabet (`mewphabet`)

- **Concept:** A page of real words sorted in Mewtex's secret alphabet; work out which letters come before which, then file five new words into their right places in the list with one graded submission.
- **Mechanic:** word
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Built 2026-12-18 from an approved brief (8-game parallel build). One graded submission. Score ladder (2026-12-18): a random filing gets at most one word right 93% of the time, so 0-1 right is Knocked off and the score rescales the rest (aboveChance): 2/5 clears it at 25, 3/5 is 50 (Cleared), 4/5 is 75 (Good), 5/5 Purrfect (the first build passed at 3/5 with 20 points a word). Prior art: the 'Alien Dictionary' coding-interview problem (https://interviewing.io/questions/alien-dictionary, Educative 'DIY: Alien Dictionary'), a one-off hand-puzzle write-up (https://chrisman.github.io/14), and daily before/after word games Alphabeticle (https://apps.apple.com/us/app/alphabeticle/id1631244938) and Alphaguess (https://alphaguess.com/faq), which compare guesses to a hidden word in the normal alphabet. No game found that hides a letter order and asks you to file words by it. Title clearance: web searches for "Mewphabet", "Mewphabet" game app and "Mewphabet" trademark found nothing (nearest: Metamorphabet, a 2015 Vectorpark alphabet toy, different word); App Store search API: no app by that name; USPTO trademark search API (tmsearch.uspto.gov, all classes incl. 9/28/41): 0 hits for MEWPHABET, MEOWPHABET, CATPHABET, PURRPHABET (WORDLE returns 19, so the query works). Justia blocked automated requests (403). Get attorney clearance before a real launch. Bot simulation (3 levels + 60 generated puzzles, 100 runs each), on the ladder: random 93% Knocked off, 7% Cleared; naive (reads neighbouring rows, never chains clues) 32% Knocked off, 59% Cleared, 8% Good, 1% Purrfect; A-to-Z skipper 100% Knocked off; typical (follows a two-step chain 70% of the time) 12% Knocked off, 49% Cleared, 23% Good, 15% Purrfect, mean 3.1/5; strong (full letter graph) 100% Purrfect. Ladder test: 562 of 600 random runs on the levels Knocked off (93.7%). Levels by typical mean words right: l1 3.13, l2 2.99, l3 2.79. The content bar is unchanged: a reader who never chains clues files three or more at most 40% of the time. Words from ENABLE (public domain) filtered by a frequency list; the generator is games/mewphabet/scripts/generate.ts.

#### Nap Spotter (`nap-spotter`)

- **Also called:** Purriscope
- **Concept:** Two cats nap on two of the cushions in a furnished 6x6 room. Put the lookout on a floor tile and look: it says how many cats it can see past the furniture (straight sightlines, corners block). Then put both cats on their cushions with one check.
- **Mechanic:** deduction
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Built from the 'Purriscope' brief (approved pick, 2026-12-18). Title: 'Purriscope' was dropped because PurrScope, a cat app on the App Store (https://apps.apple.com/cy/app/id6748849893), is a near-identical name in software; no USPTO mark for PURRISCOPE or PURRSCOPE. 'Nap Spotter': web searches (exact title; + game/app/trademark; + puzzle) found nothing, and the USPTO trademark search API found no NAP SPOTTER, NAPSPOTTER or NAP SPOT mark in any class (only a dead THE NAPSPOT, class 43). Not attorney-cleared. Prior art: Black Box (Eric Solomon; probe a hidden grid with rays from the edge, https://en.wikipedia.org/wiki/Black_Box_(game)), Mine of Sight (fixed sight hints in a Minesweeper variant, https://www.producthunt.com/products/mine-of-sight), No Blind Spots (place cameras to cover a floor plan); none puts a probe inside the room that returns only a count. Rules changed from the brief: one check instead of two (a wrong check ends it), cats only on 12-14 cushions, tries par + 1, and a quality gate that rejects rooms where unplanned looks make par more than 16 of 20 runs. Bot simulation (3 levels + 60 generated rooms, 4 runs each; re-run 2026-12-18): random 0.8%, never looks 3.6%, unplanned 40.5% (never Purrfect), naive (most-open tiles, no adapting) 31% (Purrfect 9.5%), shade-half 70.6% (Purrfect 31.7%), typical (remembers clearing looks and its last two one-cat looks) 48.4% (Purrfect 18.3%), careful (perfect memory, unplanned looks) 86.1% (Purrfect 46.4%), strong 100% (all Purrfect). Score ladder (2026-12-18): finding both within par is Purrfect (100), on the spare try Cleared (40, the slowest solve, was Good 75); a wrong check is Knocked off with no partial credit, since a random check has one cat right about 30% of the time. Ladder test: the random bot is Knocked off in 296 of 300 runs (98.7%). Deduction is crowded (Catwalk, Purrojection, Purrjury, Rule Breaker): schedule it at least five days from those.

#### One Under (`one-under`)

- **Concept:** Tiny mini-golf hole with rails and yarn-ball bumpers; sink the putt in as few strokes as possible.
- **Mechanic:** physics
- **Verdict:** cut on 2026-12-17
- **Feedback:** Speedrun playtest verdict Cut: "Not fun". Note: "some clipping on the yarn over the top of the flag also this one is kinda boring".
- **Lessons:**
  - Passing the bot depth gate doesn't make a game fun: the fresh playtest holes forced a planned bank shot (naive bot 5.6-27.5% wins) and still played as boring.
  - Once a hole is read, one planned bank shot settles it; a physics game needs more than a single decision per hole.
  - Draw order is part of the art: yarn bumpers painted over the flag looked like a clipping bug. Keep goals on top and clear of obstacles.
- **Notes:** Agent review (purrhaps-game-generation skill): a "point roughly at the cup" bot clears it about 65% of the time, which fails the depth bar. Not a user verdict. Before the cut, the payload carried the hole (0.3.0) and three fort holes for the speedrun passed the depth gate: random 1.0-4.9%, naive 5.6-27.5%, strong 99-100%. Its queued days #1, #6 and #9 now play Shelf Esteem, Odd One Out and Time Warp.

#### Pounce (`word-hunt`)

- **Concept:** Guess a hidden five-letter word in six tries with per-letter right-spot / wrong-spot / absent colour feedback.
- **Mechanic:** word
- **Verdict:** cut on 2026-12-16
- **Feedback:** pounce is just a wordle clone so can't do that.
- **Lessons:**
  - No direct clones of well-known daily games' core mechanics. A new name, cat theme and colours do not make a cloned loop ours.
  - Before building, name the closest well-known game; if the core loop is the same, rework it or drop it.

#### Purrabola (`purrabola`)

- **Concept:** A looping juggling pattern of 7 to 9 beats with gaps: deal throw-height cards from a hand (with decoys) into the gaps so every beat catches exactly one ball, then press Juggle to watch the loop and see any crashes. Two runs.
- **Mechanic:** deduction
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Built from an approved brief (one of eight built in parallel). Mechanic: a juggling siteswap puzzle; filed under deduction (no timing, so not rhythm). Prior art: Juggling Lab's siteswap generator (https://jugglinglab.org/html/ssgenerator.html, a tool, no puzzle), juggling arcade apps such as Easy Juggling (https://apps.apple.com/us/app/easy-juggling/id1315518305, real-time reflex), and university siteswap handouts (https://faculty.washington.edu/etou/documents/TouE-GeneralJugglingTalk.pdf, worksheets); no game found that deals throw heights into a looping pattern's gaps. Title clearance (2026-12-18): web searches for "Purrabola" game and app/trademark found nothing; the USPTO trademark search API returned 0 records for PURRABOLA (and PURABOLA, PURRABOLLA) in any class, so classes 9, 28 and 41 are clear; nearest marks are PARABOLA (live, class 9, See Water Inc.) and THE PURRGOLA (class 20, cat enclosure). The web-search budget ran out before more title searches; get attorney clearance before a real launch. Rule changes from the brief after the bot sims: two runs, not three (three let the typical counter win 77-85%); a run plays the whole loop and marks every crash and empty beat instead of stopping at the first crash (stopping left Purrfect at half the typical wins); score 100 / 70 instead of 100 / 75 / 50 (then 100 / 40 under the score ladder, 2026-12-18: a second-run solve is the slowest solve, so Cleared; every loss scores 0; the chance line is a solve in two runs, which random dealing manages 0.7% of puzzles, 1 in 300 ladder-test runs); daily puzzles need plodding left to right to work at most 5% and 120+ ways to deal the hand (unfiltered, that plodding won 54%). Bot simulation (300 puzzles, 2 runs): random 0.7%, plodding left to right (naive) 8.7%, crash-mark reader that never counts 0%, typical counter (slips 5% inside the loop, 20% when a count wraps) 60% (Purrfect 68 / Cleared 112 / missed 120: Purrfect 38% of wins), strong solver 100% Purrfect. Levels l1/l2/l3: typical 77% / 58% / 31%.

#### Purrecedence (`pecking-order`)

- **Also called:** Pecking Order
- **Concept:** Sort six items by a measure over several submissions, with right / one-off / far feedback per item.
- **Mechanic:** ordering
- **Verdict:** cut on 2026-12-19
- **Feedback:** Fix (speedrun 2026-12-17, v0.4.0, "Bugs or controls"): "why does this use different reordering UX than other games, standardize this". Fixed in 0.5.0: the rows are now the shared drag-to-reorder list from @purrhaps/play (sortableList, the same rows, arrows, keys and lift as Ranked and Time Warp), with the game's own submissions, colour marks and review, and plain-language copy. Feedback round 2026-12-19: "Same as Ranked? We should merge". The user chose "Ranked + retries": Ranked keeps its name, id and categories and gains up to three submissions with right-place marks; Purrecedence is cut into it.
- **Lessons:**
  - Every ordering game uses the shared sortable list from @purrhaps/play. A game-specific drag control, however good, reads as a different UX next to the others; if the shared list lacks something, extend it instead of forking it.
  - Two games in the same mechanic family with the same core move (sort by a hidden measure) read as one game twice. Merge them and keep the best twist of each, rather than scheduling both.
- **Notes:** Renamed from Pecking Order on 2026-12-16 to avoid a title trademark risk (legal review). Winning Moves holds a "Pecking Order" mark for board games. Closest existing games: RUNDLE, Rough Draft. Made harder (v0.6.0, 2026-12-17): three submissions, and marks say only right place or not (no orange one-off). Sim: knowledgeable and reads marks 96-99% (mostly Good, 5-16% Purrfect); ignores marks 8-25%; no knowledge 7-21%. Merged into Ranked (2026-12-19): its retry loop (three submissions, right-place marks) lives on in Ranked 0.8.0, and its landmark puzzle moved to Ranked.

#### Purrojection (`purrojection`)

- **Also called:** Box Fort
- **Concept:** A cat built a box fort on a 4x4 floor. You see only its shadows from the front and side plus the total; light a lamp to reveal a whole row or column, then rebuild the fort exactly.
- **Mechanic:** deduction
- **Verdict:** cut on 2026-12-19
- **Feedback:** Feedback round 2026-12-19: "Remove this game".
- **Lessons:**
  - Cut with no feedback on record. Passing the bot depth gate (random 3.8%, strong 98%) does not make a game a keeper.
- **Notes:** Built from a five-idea pitch. Prior art: Daily Build, 3D Grid Builder (itch), GeoGebra projection puzzles; none is a daily deduce-the-heightmap-from-projections game with paid peeks. Title: 'Box Fort' collides with Box Fort Blast and Purrspective exists on itch, so it is Purrojection (no hits). USPTO TESS was not queried directly (only trademark aggregators): get attorney clearance before a real launch. First version leaked: 'N stacks right' on a wrong build let guess-and-check win 98% and random 34% (the Tip the Scale lesson), so a wrong build now says only 'wrong'. Forts need 40-1500 fits and par 2-3 lamps. Bot simulation: random 3.3%, lamp-skipper 3.3%, typical 96.1% (Purrfect 64 / Great 29 / Good 3), strong 100%. Made harder (v0.2.0, 2026-12-17): you can spend only par (a right build is free), so lamps lit at random run out. Sim: random 3.8%, never peeks 3.8%, random lamps with perfect elimination 61% (every win Purrfect), strong 98%.

#### Purrquet (`quiet-paws`)

- **Also called:** Quiet Paws
- **Concept:** Every floorboard shows how loud it creaks; draw the cat a route to the fridge and find the quietest one within three tries. Scored by how close the best try comes to the quietest total.
- **Mechanic:** puzzle
- **Verdict:** cut on 2026-12-19
- **Feedback:** remove purrquet, fulcrum, and purrcel
- **Lessons:**
  - Cut after the user played it on 2026-12-19, with no reason given; of the six simple-rules builds, Milk Measure, Purrflip, Purrhop and Purrcel were kept.
- **Notes:** Built 2026-12-19 from the simple-rules brief (working title Quiet Paws; renamed because a small browser game already uses that name). Three-sentence rules, fully visible board, the depth is the search. Sim (36 generated floors x5): random 3% win, straight-only 42% win (mean score 13), typical sketcher 100% win / 46% Purrfect, strong 100% Purrfect.

#### Purrtent Pending (`purrtent-pending`)

- **Also called:** Patent Sketch
- **Concept:** Trace how old patent machines work: on each real patent drawing, lay out the parts the motion passes through from the handle to the job, past decoy parts that never move; a run turns every right part and jams at the first wrong one.
- **Mechanic:** deduction
- **Verdict:** cut on 2026-12-19
- **Feedback:** Fix (issue #13, v0.1.0, 4/5 filings): "Not fun, Too easy" and "I don't really like the design of just relabelling all of them. also some of these are wayyy to easy like mousetrap/slinky/straw." Fixed in 0.2.0: the five-name matching was replaced by tracing the motion through lesser-known machines (coffee mill, geared egg beater, rocking churn), and the famous inventions were dropped. Feedback round 2026-12-19: "Remove this game".
- **Lessons:**
  - A recognition quiz on famous things is solved at a glance: an expert knows them all, so there is nothing to think about. Make the player read and reason about the content, not just name it.
  - Matching N items to N labels feels like relabelling, even with decoys and lean feedback. Give each item its own puzzle (here, a chain of parts per machine).
  - Patent drawings are better at showing how something works than what it is: lettered parts and the patent text give a checkable answer to a how question.
  - Cut after its rework from name-matching to tracing motion. A rework that fixes the stated complaint still needs a fresh "is this fun" check before more polish.
- **Notes:** 0.2.0 carries its drawings in the payload (no built-in bank). Author machines in games/purrtent-pending/tools/machines.json. 0.4.0 plain-language pass after the speedrun note that the cat theme should not hide the gameplay: a Run button, a visible tries counter, and tries, not paws, in rules, intro and status; no inner scroll containers. 0.4.1 follows the one-scrolling-page rule: sized from the screen, not the frame, and the zoom sits in the page. 0.4.2 drops the last vh fallback. 0.4.3 passes the mobile audit: 44px tabs, 12px text, a 48px nearest-badge tap on the drawing (the part buttons stay the accessible controls) and an inert game behind the zoom. 0.4.4 drops its end-of-game Mewtex line: the results sheet has it. 0.4.9: levels l1-l3 verified for the random spin, qualityProblems runs the bot depth bar in pnpm mewtex check, and the tagline no longer promises three machines (l1 has two). 0.4.12 keeps its own purple look and adds the verdict marks only (the user: "just use the purple paw for correct and red x for wrong" and "leave the cards and stuff like that the same as before"): a red X on a part that jammed, a paw or X on run results, the solved tab and the review pill. 0.4.14 takes every vertical space from the spacing tokens (inline within an item, related within a control, group between screen blocks and review cards); the drawing gives back the added height so Run stays on the first screen.

#### Reel Prowl (`six-degrees`)

- **Also called:** Six Degrees
- **Concept:** Link two movies through shared cast members; after each pick you see how many links away the goal is, and you can undo wrong turns.
- **Mechanic:** connections
- **Verdict:** cut on 2026-12-19
- **Feedback:** Speedrun verdict Fix: "Not fun". "i think if you get off track it is unplayable". Feedback round 2026-12-19: "Get rid of this game".
- **Lessons:**
  - A wrong move should cost score, not end the game. Give a way back (undo at a cost) and feedback that shows whether a move helped.
  - Check what random play wins on the actual scheduled puzzle, not only on new ones: the live Toy Story to Barbie day let random picks win 56%.
  - Cut after its 0.6-0.7 fixes (undo, distance hints, a quality gate). Earlier feedback was "if you get off track it is unplayable": a game that needs that much rescue machinery is a weak base.
- **Notes:** Renamed from Six Degrees on 2026-12-16 to avoid a title trademark risk (legal review). "SIX DEGREES" is a registered US mark and "Six Degrees of Kevin Bacon" a published board game. The mechanic is also close to Typecasted's "Make the Cut" and Hollywoodle. Fixed in 0.6.0 (2026-12-17): undo (the pick still counts), the distance to the goal after every pick, seven picks, an always-four-link shortest trail and a qualityProblems gate on every day. Back to testing for a replay. Made harder (v0.7.0, 2026-12-17): five picks, one more than the shortest trail (was seven). Sim: film fan who reads the distance 51% win (25% Purrfect); skipper 15-25%; strong 100%. The quality gate now wants the fan between 30% and 85%.

#### Ripplehop (`ripplehop`)

- **Also called:** Pawddle
- **Concept:** Lily pads bob on their own beat cycles; hop the cat across the pond one move per beat (hop or wait), pick up every fish and reach the far bank in as few beats as possible. A run splashes when the cat is trapped or falls too far behind; three runs.
- **Mechanic:** rhythm
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Built from the approved 'Pawddle' brief (one of eight built in parallel). Renamed: USPTO shows a live PAWDLE mark (classes 24, 28) and a dead PAW-DLE BOARD (28), and 'Pawddle' reads as a '-dle' title. Title clearance for Ripplehop: USPTO trademark search API (tmsearch.uspto.gov), all classes, for RIPPLEHOP, RIPPLE HOP, RIPPLEHOP*, RIPPLE*HOP: no records. The general web search ('Ripplehop game / app / trademark') could not be run (session search budget used up): run it before launch. Prior art: Frog Adventure (store.steampowered.com/app/4879200), Swamp Frenzy (rawg.io/games/swamp-frenzy), Rhythm Stones (store.steampowered.com/app/2175450), and turn-based Frogger-style puzzles (Frogger: no frog, logs, cars or roads here). Rules changed from the brief: moves are played live (no drawn route, no Undo), the pond shows the next beat and refuses a hop onto a pad that will be under water, a run ends as soon as the far bank can't be reached within par + 3, the first run home scores (score ladder: par 100, then 80/60/40 over par, so the slowest finish at par + 3 is Cleared; a loss is 0). Mechanic family filed as rhythm (beat cycles); it is turn-based planning, not tapping in time, so it can share a day with anything but Biscuit Beat. Quality gate: the map's shortest route fails, a greedy player (always closer, else wait) and a player planning 3 beats ahead both finish no better than par + 2, par needs a wait. Chance line: random hops (any allowed move) on the levels finish 0 of 300 times (ladder test). Bot simulation (3 levels + 57 generated ponds, 3 runs): random 0%, naive map-follower 20% (Good 10, Cleared 2), skipper (2-beat safety, ignores cycles) 28%, typical (plans 3 beats, slips 1 in 10, looks further after a lost run) 65% win with Purrfect on 12 of 39 wins (Great 3, Good 11, Cleared 13), strong solver 100% Purrfect. Typical win rate by level: 86% / 72% / 28%.

#### Rule Breaker (`rule-breaker`)

- **Concept:** Discover a secret rule by testing tiles you build, then sort six mystery tiles by it.
- **Mechanic:** deduction
- **Verdict:** cut on 2026-12-19
- **Feedback:** Speedrun playtest, 2026-12-17: verdict Fix, "Not fun, Confusing rules, Too easy" (Purrfect on Warm-up after 2 tests). Fixed in 0.4.0 (back to testing): a sort says only right or wrong and a wrong one costs 3 tries, so testing tiles is the only way to find the rule; every puzzle must pass a quality gate so the examples alone never point at the answer; one page with numbered "Test a tile" and "Sort the mystery tiles" steps, drag tiles into Follows or Breaks, then Check sort. Plain-language pass in the same version, after "i'm fine with cat themed games but I don't want the cat theme to make the gameplay more difficult to understand you know like does the submit button really need to be called pounce.": rules, intro and status count tries, not paws, with a "5 tries left" counter beside the paw icons. Feedback round 2026-12-19: "Get rid of this game".
- **Lessons:**
  - If a final answer reports a partial score ("4 of 6 right"), players use it as a cheap test and skip the core mechanic. Answer feedback must be right or wrong, and a wrong answer must cost more than a test.
  - In rule-finding games the examples must not give the answer away: check that the obvious rule sorts the mystery tiles wrong, and gate it in content (qualityProblems), not by eye.
  - Two tabs hid half the game. Show the whole loop on one page as numbered steps, each saying what it does and what it costs.
  - Cut after the 0.4.0 fix pass for "Not fun, Confusing rules, Too easy". A game that needs a two-step page and anti-shortcut gates to be fair is a weak base; prefer one core move.
- **Notes:** Bot sims and level stats in games/rule-breaker/LEVELS.md. Par 3 (two tests and a right sort), 8 tries; strong bot wins every puzzle in 5-6 tries and never Purrfect.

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

#### Scratch Off (`scratch-off`)

- **Also called:** Blackout
- **Concept:** A real Wikipedia intro with its key words hidden under paw stickers; scratch off as few as you can (each costs a paw), then name the article.
- **Mechanic:** reveal
- **Verdict:** cut on 2026-12-16
- **Feedback:** Legal-risk review of clones: the user chose "Cut Scratch Off, rename Curiosity" because "I am mostly worried about being sued". Scratch Off has Redactle's core loop (a redacted Wikipedia article, reveal words, name the article); the restyle changed its look, not its loop.
- **Lessons:**
  - Restyling a cloned core loop does not make it ours: Scratch Off still played as Redactle after its black bars became paw stickers.
  - Search for existing daily games with the same loop before building, not after. Redactle was findable with one web search.
- **Notes:** Closest existing game: Redactle (whole article redacted, type words to reveal every occurrence, unlimited guesses). Ours: one short lead, tap a sticker and scratch it off for a paw (5 paws), title locked. Black bars read as Redactle, so on 2026-12-16 the user decided (relayed by the coordinator): restyle, then push. Hidden words are now tilted pink paw stickers that peel off, and the answer's stickers are purple with cat ears. The same decision required Naive at most 40% wins, so grammar-guessable stickers (the ▮ record) were added. Bot sim (600 runs, src/difficulty.test.ts): random 0%, naive 35% (median Knocked off), skipper 0%, strong 100% in 3/5 (Good), expert Purrfect. Text: Wikipedia 'Platypus' rev 1385840908, CC BY-SA 4.0.

#### Tailtuck (`tailtuck`)

- **Also called:** Purrloined
- **Concept:** Mewtex's short story hides six words of a secret theme, each spelled across a gap between words; drag across the letters to check a run, and work out the theme from your first finds.
- **Mechanic:** word
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Built from the approved 'Purrloined' brief with the purrhaps-game-generation skill. Renamed from Purrloined: no exact USPTO or web hit, but published games Purrloiner (itch.io), Purrloin (RAWG) and A Midnight Purrloining are near variants of the title. Tailtuck: no web hit for the exact title; USPTO search (tmsearch API, exact and fuzzy) had no TAILTUCK mark; nearest live marks are TAILTALK (classes 9/42/45, pending, a pet app) and TUCK & TAIL (class 18). Get attorney clearance before a real launch. Prior art: NYT Strands (find theme words by tracing in a letter grid; we share only that one signature item, with no grid, no spangram, no hint meter: prose, gaps and lives), NESTED (itch.io, words inside one daily word against a timer), Arkadium/Bored Panda daily word search (grid plus given word list); the cryptic-crossword 'hidden word' clue is the genre. Rules: six 4-8 letter words, each once in the story's letters and across at least one gap; 4 lives; runs that are too short, too long or inside one word are refused free; theme shows after 3 finds; score ladder (2026-12-18): any find clears it, since random runs find nothing in 98% of runs (294/300 Knocked off in ladder.test.ts, never more than 1 find); 1-3 finds are Cleared (17/33/50), 4 is Good (67, the old pass mark), 5 Great (83), 6 Purrfect; 0 finds is Knocked off, score 0. The validator rejects any other member of the day's categoryList anywhere in the letters (fair-miss rule). Stories hold other themes' words across gaps as decoys (a gate, go pale, so slowly), which is what makes inference matter. Bot sims (1000 runs per level, src/difficulty.test.ts), cleared / Good or better: random 0.8-1.6% / 0%; naive word-swiper 73.4-78.8% / 5.5-8.3%; theme-ignoring skipper 91.2-93.6% / 21.0-28.4%; typical 82.1-87.1% / 62.2-67.8%, 13.3-18.8% Purrfect; strong 100% all Purrfect. The typical bot is Knocked off 12.9-17.9%, above the 10% target: it spends lives on decoys before its first find; a fifth life only brought that to 8.4-11.3% and lifted Good past 70%, so the hunt keeps 4 lives. Hand-written stories, so there is no generator: the spread comes from seeded runs on each level. Bots see every theme word the moment they look for one, which overstates people.

#### Tallywhisker (`tallywhisker`)

- **Also called:** Purramid
- **Concept:** Eight real things with secret sizes; put some on a stack so the total matches Mewtex's target. Each Measure reveals only the stack's total, so you combine what you know with what the totals tell you.
- **Mechanic:** estimation
- **Verdict:** cut on 2026-12-19
- **Feedback:** Ok, ALL of these new agmes you added suck. The rules are way too complex. We need something that someone can understand the rules easily but has to think on completing
- **Lessons:**
  - Rules must be understood in one read: if the how-to-play needs more than two or three short sentences (a made-up grammar, siteswap timing, beat cycles, sightline geometry, letter-order graphs), the game is too complex, however well its bots score.
  - Depth has to come from thinking about a simple goal, not from learning a complicated system. Passing the bot depth gates does not make a game easy to understand: judge rule complexity before building.
- **Notes:** Building from the 'Purramid' brief (renamed: the judge flagged collisions with the Pyramid game show and solitaire). Score ladder: a hit within 2% in 5 tries clears it (par 2 Purrfect, then 80/60/40); every miss scores 0 (a near miss used to earn up to 20). Random stacks are Knocked off in 286 of 300 runs on the levels (95%); generated pool win rates: random 3%, naive 31%, skipper 61%, typical 70%, strong 99%.

#### Tip the Scale (`tip-the-scale`)

- **Concept:** Deduce five shapes' secret weights with as few balance-scale weighings as possible.
- **Mechanic:** deduction
- **Verdict:** cut on 2026-12-19
- **Feedback:** Speedrun playtest, verdict Fix: "why do we have 6 weights and only 5 shapes?" Feedback round 2026-12-19: "Get rid of this game".
- **Lessons:**
  - What the player sees must match the puzzle: as many weight values (and answer buttons) as shapes, with nothing left over to explain.
  - If answer feedback tells you more than the core move, players skip the core move. Per-shape answer marks let a bot win Purrfect without weighing; a plain right or wrong answer that costs 3 tries fixed it.
  - Cut after two rounds of fixes that closed shortcuts (hidden answer marks, costly answers). Closing leaks makes a game fair, not wanted: check the fixed version is fun before more patches.
- **Notes:** Fixed in 0.4.0: weights 1 to 5 for five shapes, answers say only right or wrong, a wrong answer costs 3 tries, par 6, plain-language copy. Bot sims in games/tip-the-scale/LEVELS.md. Still open from the agent review: tap-to-cycle placement could be drag onto the pan. Made harder (v0.5.0, 2026-12-17): seven tries instead of ten (par 6). Sim over all 120 puzzles: best weighings always win Purrfect; answering early (gambler) 78%; weighing one against one 7%.

### Rejected ideas (never built)

#### Cold Open (`cold-open`)

- **Concept:** Guess a movie from increasingly revealing clues: a prop, a location, a character, a frame, then the synopsis.
- **Mechanic:** reveal
- **Verdict:** rejected on 2026-12-16
- **Feedback:** Pitched, never built. The user passed on it: "don't really like cold open, pinpoint". No specific reason recorded.
- **Lessons:**
  - Reason not recorded. Ask the user why before pitching a close variant (a guess-the-movie game driven by escalating clues).

#### Last Fish (`last-fish`)

- **Concept:** Take fish from piles in turn against Mewtex; whoever takes the last fish wins.
- **Mechanic:** puzzle
- **Verdict:** rejected on 2026-12-19
- **Feedback:** Implement all except 1 and 3
- **Lessons:**
  - Passed over in the 2026-12-19 simple-rules pitch round without a stated reason; don't re-pitch without a new angle.

#### Pinpoint (`pinpoint`)

- **Concept:** Place a pin on a world map from visual and contextual clues, scored by distance from the true spot.
- **Mechanic:** estimation
- **Verdict:** rejected on 2026-12-16
- **Feedback:** Pitched, never built. The user passed on it: "don't really like cold open, pinpoint". No specific reason recorded.
- **Lessons:**
  - Reason not recorded. Ask the user why before pitching a close variant (a map-pin geography guess scored by distance).

#### Raft Ride (`raft-ride`)

- **Concept:** Get everyone across a river on a two-seat raft without leaving forbidden pairs alone together.
- **Mechanic:** puzzle
- **Verdict:** rejected on 2026-12-19
- **Feedback:** Implement all except 1 and 3
- **Lessons:**
  - Passed over in the 2026-12-19 simple-rules pitch round without a stated reason; don't re-pitch without a new angle.

### Fix

_None._

### Live (keep)

_None._

### Testing (Keep unless feedback is negative)

#### Biscuit Beat (`biscuit-beat`)

- **Concept:** Rhythm: a cat-tail hand sweeps a ring of paw prints once per bar; tap the pad of the same colour as each print on the beat, and the other pad on laps marked SWAP.
- **Mechanic:** rhythm
- **Verdict:** testing on 2026-12-17
- **Feedback:** Speedrun playtest, 2026-12-17: verdict Fix, "Confusing rules". Note: "idk what copy means". Fixed in 0.3.0 (back to testing). Feedback round 2026-12-19: "We can make the loop more intuitive. Its unclear when you need to hit beat or when its a pattern you should remember. Redesign accordingly". The user chose "Always tap".
- **Lessons:**
  - Name the action, not a metaphor for it. A lap card called COPY meant nothing to a first-time player; the normal case needs no named card at all, only the exception (SWAP: tap the other pad).
  - Don't label pieces with something the rules can contradict: L/R letters on prints read as 'tap Left' even on laps where the rule says tap the other pad. Colour-matching (pink print, pink pad) needs no letters.
  - Say the instruction where the eye already is (the middle of the ring), warn a lap ahead when the rule changes, and make the intro demo visibly press the right pad.
  - A rhythm game must never ask the player to tell watch bars from tap bars. Make every bar a tap bar and use a short, labelled count-in to change patterns.
- **Notes:** User asked for a rhythm game. Call-and-response from memory was dropped at the originality gate (Simon, PaRappa): the pattern stays visible, and the skill is timing plus the SWAP rule. Bot simulation (80 days): random 0%, every-beat 0%, masher 0%, ignores SWAP 2.5% (median 34), strong 100% (median 100); timing ladder sigma 20/30/45/60/80 ms scores 97/90/77/66/50. 0.3.0: plain-language pass and the speedrun fix: COPY/FLIP/READ cards became a plain hub instruction (TAP same colour / SWAP other pad / WATCH not scored), knead became tap, print letters removed, timing grades Perfect/Good/OK/Miss, tuning renamed calibration. 0.3.2: the review tally is at least 12px (mobile audit). 0.5.0 (2026-12-19): every bar is judged; each section has a one-bar count-in (READY, 3, 2, 1) and its laps run back to back, and ghost prints preview the next section's ring.

#### Catwalk (`catwalk`)

- **Concept:** Work out the cat's hidden walk across a 6x6 garden from the number of tiles it used in each row and column: draw it, submit it, and fix the numbers it breaks.
- **Mechanic:** deduction
- **Verdict:** testing on 2026-12-17
- **Feedback:** Fix (speedrun, v0.2.0): "Bugs or controls" and "after the user submits a path and sees the tiles that are in/out, then it should clear the previous path so the user knows it is time to draw a new path". Fixed in 0.3.0: each scored try clears the drawn walk while its lit and dark tiles stay, the cat flap pulses where the next walk starts, the status line says which try to draw next, and earlier walks stay in the try list. Plain words too: Submit walk, not Send the cat, and a "4 tries left" counter beside the paw icons. Feedback round 2026-12-19: "Takes no skill, is just guess and try again. Redesign". The user chose "Edge-count logic".
- **Lessons:**
  - After a try is scored, reset the input so the board clearly asks for a new attempt. Keep the old attempt in the try history, not on the board where it looks unfinished.
- **Notes:** First game made end to end with the purrhaps-game-generation skill. Bot simulation (60 routes): random 0%, ignores dark tiles 25%, uses only the latest try 73%, uses every clue 100% (median 3 of 5 tries). Deduction is getting crowded (Tip the Scale, Rule Breaker, Cat Scan); Catwalk is the only spatial one. Made harder (v0.4.0, 2026-12-17): four tries instead of five. Sim: only-uses-latest-try 40-75% win, strong 92-98%. 0.6.0 (2026-12-19): redesigned as a logic puzzle. Every row and column shows how many walk tiles it holds, the counts allow exactly one walk, a few puzzles show paw-print tiles, and a wrong walk stays on the board with the clues it broke in pink. Three tries scoring 100/70/40. Open-ended (2026-12-25): no limit on submitted walks (100, 77, 69, 65 and easing down), and the drawn walk is saved, every solve scores at least 50 on the shared curve (openSolveScore), and Show answer is the only loss. This replaces the scoring described above.

#### Common Thread (`common-thread`)

- **Concept:** Three hidden words in a row; each forms a compound word or phrase with all four of its clues. Each word has its own tries and scores on its own; the puzzle scores their average.
- **Mechanic:** word
- **Verdict:** testing on 2026-12-17
- **Feedback:** Speedrun playtest, 2026-12-17: verdict Fix. Note: "3 rounds instead of 1". Fixed in 0.4.0 (back to testing): a puzzle is three words in a row sharing 7 tries, scored together (Solved in N/7, 100 at three first-guess finds). Plain-language pass in the same version, after "i'm fine with cat themed games but I don't want the cat theme to make the gameplay more difficult to understand you know like does the submit button really need to be called pounce.": the button is Guess, a "5 tries left" counter sits beside the paw icons, and rules and intro count tries, not paws. User, 2026-12-18 (for games like Fat Cat): "guesses should be per question, they shouldn't be unable to get to the last question due to using all guesses on previous questions. score should just be based on how well they do on each individual question". Fixed in 0.5.0: each word gets its own 4 tries, running out shows the word and moves on, each word scores 100/80/60/40 by try (0 if missed) and the puzzle scores their average (a pass at 40). Feedback round 2026-12-19: "Too easy, we should also be able to have words based on association like NYT connections (just an example)".
- **Lessons:**
  - One association puzzle is over in a minute: a found word feels good, but a day needs a short run of them. Three words that share one budget of tries give pacing, a comeback after a slow word and a spread of scores.
  - When rounds share tries, give each round its own hint ladder and let the solved board sit until the player taps Next, so every find gets its moment.
  - Multi-question puzzles give each question its own tries and score: a slow first question must never lock the player out of the last one. Score the average of the per-question scores, and let the review show what each question earned.
- **Notes:** 0.5.0 payload: { rounds: [3 x { clues, answer, accept?, links }] }. contentKeys answer is the three words sorted; logic.test.ts also rejects any single word or clue set that comes back. maxTries 12 = 3 words x 4 tries (the hint ladder needs 3 misses, then a last guess). Result line countLabel (N/300 points), score = their average, pass at 40. Levels l1-l3 (Loose knot, Double knot, Tangled yarn) and sim numbers in games/common-thread/LEVELS.md. 0.7.0 (2026-12-19): links can be by meaning as well as compound or phrase (MOUSE: a mouse loves cheese); a word starts on two clues, and the hints are a third clue, a fourth, then the length (no first letter).

#### Fat Cat (`fat-cat`)

- **Concept:** Three numeric questions in a row, three tries each; type a range (From and To) to catch each answer, narrower ranges score more, a miss crosses that range out and costs 20 points; the score is the average of the three questions.
- **Mechanic:** estimation
- **Verdict:** testing on 2026-12-17
- **Feedback:** Legal-risk review of clones: the user chose "Rework it" because "I am mostly worried about being sued". It copies Costcodle's exact rules (six tries, higher or lower, "close" within 25%, win within 5%) on HowMany's trivia numbers, and halving the range always wins. Speedrun 2026-12-17, Fix, "Too easy": "i think we should have 3 rounds of this instead of just 1 round". Legal rework 2026-12-17: the user chose "Rework the feedback into something original (e.g. a number-line bracket or range guesses, no arrows or 5%/25% bands)". The prior-art search then found the bracket loop in RangeGuess, Range Squeeze, Best Guess, Interval, Gatherilla's The Range and Jane Street's Estimathon; shown that, the user chose "Ranges with our twists (accept prior-art risk)". Per-question rework 2026-12-18, user: "For games like fat cat, guesses should be per question, they shouldn't be unable to get to the last question due to using all guesses on previous questions. score should just be based on how well they do on each individual question". Feedback round 2026-12-19: "If you catch range with a broad range, you should have option to tighten the range. we shouldnt just immediately give answer away".
- **Lessons:**
  - Matching a specific existing game's exact rules (Costcodle and HowMany) is a clone even when the subject differs. Rework the core loop, not the numbers.
  - One estimate with generous lives is won by halving the range, whatever the question. Chain several questions on one shared pool of tries so every wasted guess costs you later, and size the pool from the strong bot.
  - Search before proposing a fix, not only before building: the first fix suggested for a clone (number-line brackets) was itself a published daily-game loop five times over.
  - Estimation games have few loops (directional feedback, one-shot closeness, ranges scored by tightness, closest without going over, betting). A new estimation game needs a twist on top of one of them, and the user decides whether the overlap is acceptable.
  - Feedback that only says 'not here' (no direction) makes knowledge matter, but demanding a precise answer from it turns into a lottery: let the player choose the precision (a range) instead of fixing it (a digit or band).
  - In a multi-question game, give each question its own tries and average the per-question scores: a shared pool of tries can lock players out of later questions, and a total that only counts catches makes misses free (bold play beat careful play in the 0.6 sims).
  - Catching all three answers still showed Knocked off: the win bar was an average score of 20 while one loose catch scored 10. Partial success must never read as a total failure; the ladder rebalance (0.8.0) clears it at two catches.
- **Notes:** 0.7.0: typed From/To ranges (no sliders), up to 10 times wide; a catch scores 100 x (1 - log10(To/From)) less 20 per earlier miss (min 10); 3 tries per question, out of tries scores 0 and moves on; result line is points out of 300 (the average of the three); an average under 20 is Knocked off. Accepted prior-art risk: RangeGuess, Range Squeeze, Best Guess, Interval, The Range, Estimathon. 0.9.0 (2026-12-19): a catch no longer reveals the answer. The player can lock in its points or tighten inside it with the tries left; a missed tighten keeps the catch less 20.

#### Price Check (`price-check`)

- **Concept:** Estimate the 2024 US average prices of five groceries; scored by percentage error.
- **Mechanic:** estimation
- **Verdict:** testing
- **Feedback:** Feedback round 2026-12-19: "Why do we have paws/lives if each item has only 1 attempt? I think this game is too hard due to the unforgiving scoring requiring you to get very close to actual answer on first attempt for each item."
- **Lessons:**
  - Don't show paws or lives when every round gets exactly one guess: the icons promise retries the game doesn't have.
- **Notes:** Made harder (v0.6.0, 2026-12-17): each item scores 100 minus twice the percentage error (10% off is 80); 65% average passes. Sim: typical shopper (prices known to ±15%) 48-88% win by market, expert (±6%) 78-100%; old markets stay hard because single items drift from inflation. 0.8.0 (2026-12-19): no paws (lives: false; one guess per item, so there are no lives to count), and each item scores 100% minus the percentage error (was twice it). Chance line 48% (random p90), Good at 80%.

#### Purrcession (`purrcession`)

- **Also called:** Crash Course
- **Concept:** One real monthly data chart (unemployment, inflation, oil, interest rates) with the dates scrubbed off: drag four events onto the line where they happened. One check marks each pin right, close or off, then a final check scores the months off.
- **Mechanic:** estimation
- **Verdict:** testing on 2026-12-19
- **Feedback:** Pitched as Crash Course from "ok what other wikipedia data could we use to create a game? maybe something involving stocks". The user approved building it and confirmed that scoring a pin by distance is fine here (Pinpoint, a map pin scored by distance, was rejected without a reason).
- **Lessons:**
  - Market data is rarely free to republish: S&P 500, Dow, NASDAQ, Shiller's S&P column, Coinbase bitcoin and EIA's WTI/Brent spot prices all forbid reproduction without permission, and FRED's own terms are personal and non-commercial. Take series from the US government publisher (BLS, Fed Board, EIA's own surveys) and cite it.
  - A title that is a common phrase is usually taken: "Crash Course" is a famous YouTube channel with live class 41 marks. Clear the title before the brief, not after.
- **Notes:** Built 2026-12-19 (v0.1.0). Accuracy model: each pin 100 within a month, minus 4 a month after; the board is the mean; bandScore with chance 34 and Good 75; Purrfect = every pin within a month. Two checks: the first marks right (6 months) / close (2 years) / off, the second is final. Sim (63 boards x 25): random 98% Knocked off, blind mark-reader 91%, era-only 1% Good+, skipper (ignores marks) 38% Good+, typical 65% Good+ (1% Purrfect), strong 100% wins, 7% Purrfect. Levels, typical Good+: l1 100%, l2 68%, l3 32%. Data: BLS (LNS14000000, CUUR0000SA0), EIA refiner acquisition cost, Fed H.15 effective funds rate; all US public domain. Stocks left out: the OECD share-price index licence for third-party index data could not be confirmed. Prior art (none shares the loop): Chart Duels, CurvGuessr, Extraplot, Chronophoto, WhenTaken, Wikitrivia, Guess the Chart, Stockdle. Title: 0 USPTO records for PURRCESSION in any class (tmsearch, 2026-12-19); no web hits. Don't schedule within a week of Time Warp or Wiki Pulse.

#### Purrlap (`purrlap`)

- **Also called:** Three Rings
- **Concept:** Three loops are three facts. Sort eight things into the Venn diagram; each pounce tells you only how many things sit on the wrong side of each loop.
- **Mechanic:** trivia
- **Verdict:** testing
- **Lessons:**
  - Buttons say what they do in plain gameplay words (Submit, Check), never cat jargon: the user's rule after "does the submit button really need to be called pounce". Keep cat flavour in titles, Mewtex lines and share text.
  - Never put a label that reads as a verdict ("all right") next to the player's own guess, and never dress the answer up as one: the finished screen showed the answer with "all right" beside every loop, and the user said "it says all right next to all 3 of the a/b/c at the end ... its confusing bc I thought it meant my last guess was correct but it wasn't". Counts say what they count ("0 on wrong side", with a tick or cross, not colour alone), the answer is titled "The answer" with no counts, and the review lists each thing as "Your pick: X · Answer: Y" marked Right or how many loops are wrong.
- **Notes:** Built from a five-idea pitch. Prior art: Venndetta (daily Venn where you guess the labels from the items: the inverse), GeoVenn, Mindset GO, Sporcle Venn sorting quizzes. The per-loop wrong-side count is the twist. Title: 'Three Rings' is a studio name, so it is Purrlap (no hits). USPTO TESS was not queried directly (only trademark aggregators): get attorney clearance before a real launch. Bot simulation (4 pounces): random 0%, counts-only reasoner 1.6%, knows 75% but ignores counts 17%, typical (75% + counts) 90% spread over Great 39 / Good 31 / Cleared 18, expert 100%. 0.1.1: the button is Check, not Pounce, in the game, intro and messages. Made harder (v0.2.0, 2026-12-17): one graded check (confirmed) over 24 placements; 24 is Purrfect, 21 passes, each slip costs 8.5. Sim: typical (75% per placement) 64% win, 2% Purrfect; expert (95%) 99%, 49% Purrfect. 0.2.1: clearer feedback: loop counts read "N on wrong side" with a tick or cross; the finished diagram is titled "The answer" without counts, and each thing shows the pick against the answer, marked Right or N loops wrong. 0.3.8: a right row's paw seal stays on a phone's screen (it hung past the edge and stamped in wider, so the review could slide sideways).

#### Ranked (`ranked`)

- **Concept:** Rank eight items by a measure (sizes, dates, heights, populations and more) in up to three submissions, with right-place marks after each.
- **Mechanic:** ordering
- **Verdict:** testing
- **Feedback:** Feedback round 2026-12-19: "Description scopes it to countries but its multiple categories, not just countries..." and, on Purrecedence, "Same as Ranked? We should merge".
- **Notes:** Made harder (v0.6.0, 2026-12-17): passes at 2 or fewer out of place (scores 100/85/65, then 30). Sim, typical (±35% value sense): 37-81% win per level (one easy level 99.8%), Purrfect 1-9%; strong (±10%) 84-100%. 0.8.0 (2026-12-19): merged with Purrecedence. Up to three submissions with right-place marks; solved on submission 1/2/3 scores 100/85/70, one row out at the end 40. The All games page now shows each game's own tagline, not the latest puzzle's (which said countries).

#### Ricochet (`ricochet`)

- **Concept:** Four shots: bank a ball off the walls to light twelve numbered paw prints in order; the ball stays where it stops.
- **Mechanic:** physics
- **Verdict:** testing on 2026-12-17
- **Feedback:** Speedrun verdict "Fix", reason "Too easy": "this one was way too easy" (Purrfect 12/12 on the Corner pocket playtest board).
- **Lessons:**
  - One shot is one decision: no board layout makes a single launch deep. Give the player several shots that depend on each other.
  - Gate Purrfect with a bot that plans like a player and aims with human error, not only random and naive bots: a full clear should need a route the player has to work out.
- **Notes:** Reworked in 0.7.0: twelve numbered prints light only in order, four shots, and the ball stays where it stops, so each shot sets up the next. Payloads carry Mewtex's full-clear route (the quality gate replays it). Sims in games/ricochet/LEVELS.md. Back in testing with 0.7.0; awaiting the user's replay. Made harder (v0.8.0, 2026-12-17): win at 7 of 12 prints (was 6). Sim: planner with aim error 35-72% by board; random 0%.

#### Shedding Season (`shedding-season`)

- **Concept:** A word ladder going down: from a 6-7 letter word to 3 letters, each rung is the one above with one letter shed and the rest rearranged. Each rung has a clue; slips cost paws.
- **Mechanic:** word
- **Verdict:** testing
- **Lessons:**
  - Buttons say what they do in plain gameplay words (Submit, Check), never cat jargon: the user's rule after "does the submit button really need to be called pounce". Keep cat flavour in titles, Mewtex lines and share text.
- **Notes:** Built from a five-idea pitch. Prior art: FunTrivia 'drop a letter' ladder quizzes (a user-made generic format: clue, drop a letter, anagram) are the closest, then Anagramish, Raddle, LinkedIn Crossclimb, Weaver. Judged a generic puzzle format, flagged as borderline in the hand-off. Title clear. Words that break the ladder (wrong length, letters not from the rung above or below) are refused for free; only clue misses cost a paw. Bot simulation: random 0%, clueless 0.9%, typical (60% clue understanding) 46.3%, strong 100% Purrfect. USPTO TESS was not queried directly (only trademark aggregators): get attorney clearance before a real launch. 0.1.1: the button is Submit, not Pounce, and letters to tap are 44px wide (the mobile audit).

#### Shelf Esteem (`shelf-esteem`)

- **Concept:** One 15-second look at a shelf; the cat knocks it all off and drags in decoys. Drag the right things back into the right cubbies within four checks.
- **Mechanic:** memory
- **Verdict:** testing on 2026-12-17
- **Feedback:** Fix (local speedrun playtest, v0.2.0): "make bettter icons and make them mildly cat themed". Fixed in 0.3.0: all 16 things redrawn as detailed icons, each with its own silhouette, and the theme moved into the objects (cat mug with ears, catnip pot, food bowl with kibble, alarm clock with cat ears, collar bell, grooming brush, feather wand, scratching post, milk carton, cardboard box with ears poking out). Gameplay copy also went plain (Check, spots, "3 checks left") after the user's "does the submit button really need to be called pounce".
- **Lessons:**
  - In a memory game the item art is the content: every thing needs its own silhouette that reads at 40 px, so the only things that look alike are the deliberate colour twins.
  - Put the cat theme in what the objects are (cat toys, a cat mug, a box with ears), not in extra decoration or in the words that explain the rules.
- **Notes:** Built with the purrhaps-game-generation skill for the brief 'a game where the user has to do some memorization'. Closest existing games: Kim's Game (public-domain parlour game) and Lumosity's Memory Matrix (tiles flash on a grid); shares only 'a grid'. Marks: right cubby (locks), right shelf, or wrong (another shelf or never there, deliberately ambiguous); colour-twin decoys also differ in finish (spots, stripes). Bot simulation (60 shelves x 5 memories): random 0%, naive glance 21%, never looks but plays the marks perfectly 0.3%, typical 83%, strong memory 99.7% (median 2 of 4 checks, 27% Purrfect), perfect memory always Purrfect. A '6 of 8 back' pass bar let random play win 10% and the naive glance 80%, so the win is the whole shelf. 0.3.2: review marks are at least 12px (mobile audit).

#### Tabby of Contents (`tabby-of-contents`)

- **Also called:** Contents
- **Concept:** Drag six article titles onto six real Wikipedia tables of contents; each check only says how many cards are right.
- **Mechanic:** matching
- **Verdict:** testing on 2026-12-17
- **Feedback:** Fix (speedrun, Bugs or controls): "UX needs improvement to be more user friendly especially on mobile. need to be able to see all options at once to reduce scrolling around a lot". Fixed in 0.3.0: while playing, the six contents cards sit in a compact two-column grid with every heading on one line (subheadings inline), and the titles wrap in a short sticky tray with Check, so a 390x844 phone shows all six cards, all titles and Check with no scrolling. Plain-language pass in the same version: the button is Check, tries are counted as tries. Follow-up: "also tabby of contents isn't great on mobile". Fixed in 0.5.3: the titles and Check sit above the cards, so a phone's first screen shows them with the cards they go on (at 320x560 too); a placed title leaves an empty spot so the cards never move; the dragged title keeps its compact look; Mewtex's note and the reveal no longer shift the page. 0.5.4: tapping an empty card down the page shows Mewtex's note and the titles.
- **Lessons:**
  - A matching game must show every option and every target at once on a phone. If players have to scroll between a card and the titles, they lose track of what they have ruled out.
  - Size long reading content for the smallest phone first: one line per heading, subheadings inline, and the full layout only in the review.
  - A horizontally scrolling tray hides options; wrap them in a grid instead.
  - Judge a phone layout at the height a phone really shows (about 390x660 in Safari, 320x560), not the full 844: put the pool of options above the targets, so the first screen shows both.
- **Notes:** Made harder (v0.4.0, 2026-12-17): one graded check (confirm with a second tap); 6/6 is Purrfect, 4/6 passes (Good), fewer is a loss. Sim: random 2%, naive 40%, pair-spotting 46% (Purrfect 11%), strong 97% (Purrfect 91%).

#### Time Warp (`time-warp`)

- **Concept:** Put eight well-known milestones in chronological order; a wrong first order shows which way each misplaced one belongs, and you get one more submission.
- **Mechanic:** ordering
- **Verdict:** testing
- **Feedback:** Feedback round 2026-12-19: "some of our levels are way too hard, they should be generic events people would know but cannot immediately pinpoint when and have to think. the 1st level is good in this sense". Feedback round 2026-12-24: "too hard, many events are not something average person would remotely know" and "should have multiple guesses based on feedback on failed attempt. Obviously more guesses means lower score. Purrfect should only be on first order first attempt". The user chose earlier/later arrows with 3 submissions, then 2 submissions once the sim showed arrows with 3 let a player who knows no dates sort it 58% of the time.
- **Lessons:**
  - Timeline entries should be events most players have heard of but can't date at once. Obscure firsts or events weeks apart (Gagarin and Shepard, Voyager 1 and 2) turn reasoning into a coin flip.
  - Directional feedback (earlier/later per row) carries almost as much information as the dates themselves: with 3 submissions a player who knows nothing sorts 8 items 58% of the time, with 2 about 4%. Simulate a no-knowledge bot that reads the feedback before adding retries to a knowledge game.
- **Notes:** Made harder (v0.6.0, 2026-12-17): passes at 2 or fewer out of place (scores 100/85/65, then 30). Sim, casual: 11-85% win by level; strong 88-100%. Content reworked 2026-12-19: levels l2 (Pop culture) and l3 (The '80s and '90s) and the queued space and travel days now use widely known events, a few years apart, instead of near-simultaneous firsts. Sim, casual: 92/87/43% by level. Reworked 2026-12-24 (v0.8.0): two submissions. After a wrong first one, each misplaced row shows an arrow in its grip's place, pointing the way it belongs, until it has moved past the slot it was submitted in (orderGame's new `directions` option; an earlier text chip made rows taller and failed the layout-shift budget). Right on the first: 100 (only Purrfect). Right on the second: 85/70/50 by how many rows the first order had out of place (1, 2, 3+). Still wrong: 0. No near-miss credit: one row out of place on the second would let the no-knowledge arrow reader clear 13% (ladder allows 10%). Sim (4,000 runs, win / Purrfect): arrow reader 4% / 0%; casual l1 91% / 14%, l2 87% / 10%, l3 52% / 1%; strong 100% everywhere. Content: the unpublished video game day (#6 after the launch reorder) rewritten with famous games spread over decades; l3 swaps Dolly the sheep for Google's founding.

#### Wiki Pulse (`wiki-pulse`)

- **Concept:** Match five mystery Wikipedia page-view graphs, one at a time, to six famous names (one a decoy) by reading their spikes and dates.
- **Mechanic:** matching
- **Verdict:** testing on 2026-12-17
- **Feedback:** Fix (speedrun playtest, v0.2.0): "Bugs or controls" and "after selecting one and getting correct we should have a button or obvious way to go to the next puzzle without having to click on it in the top, should be more like 5 questions than being able to go back and forth". Fixed in 0.3.0: the graph tabs are gone; the five graphs are questions answered in order with a 1 / 5 progress counter, a right answer shows its story until an obvious Next button, and the last one ends on See results. Plain-language pass: Submit (not Pounce), "2 tries left" next to the paw icons. Feedback round 2026-12-19: "I got everything right but the last one and got \"Knocked off\". We should give more attempts so that the grading scale is larger".
- **Lessons:**
  - A matching set reads as a list of questions: show one item at a time with a clear Next button and progress (2 / 5), not tabs the player has to navigate back and forth.
  - After a right answer, keep the reveal on screen and let the player move on with one obvious button; don't make them find the next item themselves.
  - In a game of several questions, give each question its own tries and score each one: a shared pool lets an early stumble lock the player out of the rest, and the result should say how they did on every question.
  - Check the ladder against what real players actually do: a near-perfect run must never land at Knocked off. With few graphs and a chance line near the top, one miss cost everything.
- **Notes:** Built as Curiosity, renamed to free that id for Infobox Peek. Agent review (purrhaps-game-generation skill): five subjects with four paws let random play win about 16%, so the rules became six subjects (one decoy) and three paws; random now wins about 2%, a shape reader 87%. Not a user verdict. Made harder (v0.4.0, 2026-12-17): two tries instead of three. Sim: typical player 100% / 74% / 33% win on Approachable / Typical / Hard (Purrfect 50 / 26 / 8%); shape-only reader 50%. Tries per graph (v0.5.0, 2026-12-18), per the user's rule for multi-question games: "For games like fat cat, guesses should be per question, they shouldn't be unable to get to the last question due to using all guesses on previous questions. score should just be based on how well they do on each individual question". Each graph has two tries and scores 2 / 1 / 0 points (shown answer); the score is the five graphs' average and 7 of 10 wins. Sim: random 8.3% (exact), typical player 100% / 100% / 75% win, Purrfect 50 / 26 / 9%. 0.7.0 (2026-12-19): three tries per graph scoring 3/2/1/0, out of 15. Chance line 11 (random reaches 12 4.9% of the time); four right first try and the last missed is 12, Cleared.

| Game | Id | Mechanic | Concept | Notes |
| --- | --- | --- | --- | --- |
| Littermates (Closest Kin) | `littermates` | trivia | Six rounds of four species: find the two closest living relatives. Each round has its own 3 tries and scores 3/2/1 points; a miss only rules out that pair. | Trees verified against Open Tree of Life (games/littermates/SOURCES.md). Per-round tries (0.4.0): every round is played, score = average of the rounds, win at 60 (11/18 points). Bot sims: random 5.9%, naive 0.3%, typical 63%, one-littermate hunches 50%, keen 100%, strong 100% Purrfect. |
| Milk Measure | `milk-measure` | puzzle | Three bowls of different sizes and a jug of milk: fill, empty or pour bowl to bowl until one bowl holds exactly the target amount, in as few moves as Mewtex's par. | Built 2026-12-19 from an approved simple-rules brief. Rules in three sentences: "Three bowls of different sizes, and a jug of milk. Fill a bowl, empty one, or pour one bowl into another until it's full or empty. Get exactly the target amount into one bowl." Drag the jug onto a bowl (fill), a bowl onto a bowl (pour) or a bowl onto the sink (empty); tap one, then the other, as the fallback. Prior art: the classic water-pouring puzzle (https://en.wikipedia.org/wiki/Water_pouring_puzzle), a public-domain genre with many non-daily apps and web toys (analyzemath water jug game, Water Pouring Puzzles on TapTap, Water Measure on SourceForge, Mini Measure on the App Store); no daily game with this loop found. Title: web searches for "Milk Measure" game / app / trademark found no game, app or mark by that name (nearest: a grade-3 lesson called Milk Jug Measure, and the Mini Measure app); USPTO not queried directly: get attorney clearance before a real launch. Payload: three bowl sizes 2-15 and a target; par from BFS, 6-14 moves. Quality gate (qualityProblems): random pouring wins at most 5% within the limit, no two-bowl textbook loop makes par, pouring toward the number makes par at most 10%. Scoring (2026-12-19, real routes: no levels state twice): every valid puzzle has routes at par, +1, +2, so 100/90/70, then Cleared 55 down to 40 at the limit of three times par; running out is Knocked off (0), and the bowls stay live to finish unscored (continues). Typical Good+ 64% -> 52%. A limit of twice par knocked off 25% of typical runs, so it was raised. Bot simulation (3 levels + 57 generated, 4 runs each): random 1.7% win (0 Good), never-pours skipper 0%, two-bowl loop 42% win / 14% Good+, pour-toward-the-number 47% / 13% Good+, typical (sees 5 moves ahead, else explores new levels) 91% win / 64% Good+ / 33% Purrfect, strong solver 100% Purrfect. Levels l1/l2/l3 (par 6/7/9): typical Good+ 100% / 58% / 21%. Open-ended (2026-12-25): no limit on moves, every solve scores at least 50 on the shared curve (openSolveScore), and Show answer is the only loss. This replaces the scoring described above. |
| Odd One Out | `odd-one-out` | connections | Six rounds of four items: three share a hidden connection, pick the misfit. | Harder content (2026-12-17): the mewtex-daily skill asks for more red herrings and rounds a typical player gets right about 70% of the time; the rules are unchanged. |
| Purrcel (Snug Fit) | `snug-fit` | puzzle | Fit every piece (3 to 5 squares) into an irregular cat bed with no gaps. Drag a piece to place it, tap it in the tray to turn it (no flipping). Each put-down costs a move; par is one move per piece. | Built 2026-12-19 from an approved simple-rules brief (working title Snug Fit). Rules in three sentences: "Fit every piece into the cat bed with no gaps. Drag a piece to place it, tap it to turn it. Each time you put a piece down it costs a move." Moves allowed: pieces + 2; par (one move per piece) is Purrfect, par+1 Good (70), par+2 Cleared (40), out of moves Knocked off. Every bed fills exactly one way (solver) and greedy left-to-right filling fails (qualityProblems). Prior art: Puzzaily (daily fill-the-board app, https://apps.apple.com/uy/app/puzzaily/id1615045504), A-Puzzle-A-Day (DragonFjord calendar polyomino puzzle), Polyomino Puzzle (Microsoft Store), Piece Division (iPad), Snug (itch.io packing puzzle, https://chiikawapuzzle.github.io/snug); pentomino tiling is public domain. Ours: irregular cat-bed shapes, no flipping, the move-cost par and our own look; no Tetris or Katamino names or look. Title: 'Snug Fit' is a common phrase and sits next to Snug (itch.io packing puzzle) and the 'Snug Game' iPad fit-the-box app, so the game is titled Purrcel (coined; web searches found no game by that name; nearest is Purrramid, a Knizia board game). USPTO not queried directly: get attorney clearance before a real launch. Bot simulation (3 levels + 40 generated beds, src/difficulty.test.ts): random 0% win; greedy left-to-right 0%; never-turns skipper 0%; typical (tightest spot first, avoids small holes, sees a dead end 55% of the time) 69% win, 36% Purrfect; strong (solver) 100% Purrfect. Levels by typical win: l1 66%, l2 55%, l3 33%. Ladder test: 150/150 random runs Knocked off. 0.2.0 (2026-12-19, user: "keep purcel actually, just need to remove maximum number of moves before giving up. just use move count as measure of success"): no move limit; the bed always gets filled and the move count is the score: par 100, falling evenly to 40 at twice par, then to 1 just under 4x par, 0 (Knocked off) from 4x par (random play fills a bed within 4x par about 2% of the time; within 400 moves only 14%). Rules: "... Each piece you put down is a move. Use as few as you can." Typical bot now fills 99%: 1% Knocked off, 20% Cleared, 20% Good, 27% Great, 32% Purrfect; levels by typical mean score l1 78, l2 74, l3 60. Open-ended (2026-12-25): a full bed never scores 0 however many moves it took, every solve scores at least 50 on the shared curve (openSolveScore), and Show answer is the only loss. This replaces the scoring described above. |
| Purrflip (Flip Stack) | `flip-stack` | puzzle | A stack of cat boxes of different widths. Tap a box and it flips over with everything stacked on top of it; sort the stack biggest at the bottom in as few flips as you can. | Pancake sorting with cat boxes, from the 2026-12-19 simple-rules round. Prior art: novelgames Pancake Sorting, itch.io Pancake Sorting and Pancake Problem, Transum Pancake Day (classroom), cut-the-knot Flipping pancakes; none is a daily with a par from an optimal solver, and ours has no pancakes. Title: 'Flip Stack' is taken by a PlayMotive iOS stacking game, so it ships as the coined 'Purrflip' (no game, app or trademark found in a web search; USPTO not queried directly). Payload is the starting stack (6-9 boxes); par from an IDA* solver; flip cap 2n; score by real routes (2026-12-19: no stack twice): the levels have routes at par, +1, +2, so 100/90/70, then Cleared 55 down to 40 at 2n; out of scored flips is Knocked off, and the stack stays live to sort unscored (continues). Quality gate: par 5+, biggest-down at least 3 over par, one-flip-ahead tidying reaches par at most 50% of the time. Bot simulation (44 stacks of 6-9 boxes): random tapping Knocked off 99.7%; biggest-down 100% Cleared (avg 49); one-flip-ahead tidying avg 74 (Purrfect 32%, Cleared 33%); two-flips-ahead avg 89 (Purrfect 48%); solver 100% Purrfect. Open-ended (2026-12-25): no limit on flips, every solve scores at least 50 on the shared curve (openSolveScore), and Show answer is the only loss. This replaces the scoring described above. |
| Purrhop (Leap Tiles) | `leap-tiles` | puzzle | A fully visible 5x5 to 7x7 floor of numbered tiles: the number under the cat says exactly how many squares it jumps next (up, down, left or right). Tap a ringed landing tile to hop the cat to the fish in as few jumps as you can; Undo steps back but the jump still counts. | Built 2026-12-19 from the approved simple-rules pitch (working title Leap Tiles; id kept as leap-tiles). Rules, three sentences: "The number on the cat's tile says exactly how many squares it jumps next: up, down, left or right. Reach the fish. Use as few jumps as you can; every jump counts, even one you undo." The last clause was added to the pitched rules: with a free Undo, trial and error costs nothing and there is no way to lose. Par model: par = BFS shortest route, the player has par + 5 jumps; Real-route tiers (2026-12-19): routeScore puts the three shortest real route lengths (no tile twice) on Purrfect/Great/Good (100/90/70), longer ones Cleared 55 down to 40 on the last scored jump; the levels have routes at par, +1 and +2, but 26 of 63 sample boards skip a length (e.g. 7, 10, 11). Running out of scored jumps is Knocked off, and the floor stays live to finish unscored (continues). Typical bot Good+ 68% -> 61%. Payload = grid numbers, start, fish (0 only on the fish); boards from games/leap-tiles/scripts/generate.ts (random fill, hill-climb). Quality gate (qualityProblems): random jumping wins at most 8%, always-hop-toward-the-fish makes par at most 15%, at most 4 shortest routes, at most 2 tiles jump onto the fish, and a careful planner (3 jumps ahead, 2 back from the fish) reaches the fish at least 60% but makes par at most 60%. Sim (3 levels + 60 generated boards x 8 runs): random 0.2% win (Knocked off 503/504), naive hop-toward-fish 1% win, hasty (2 ahead, 1 back, 10% slips) 31% win / 2% par, forward-only skipper (3 ahead, never works back) 34% win / 2% par, typical (3 ahead, 2 back, 7% slips undone when lost) 91% win / 68% Good or better / 7% par, strong 100% par. Ladder test: random bot Knocked off 298 of 300 runs on the levels. Levels (par 7 6x6, par 8 6x6, par 10 7x7): typical 86%/80%/85% win, 28%/0%/3% par; hasty mean score 56/24/22. Prior art: jump-by-number mazes are a public puzzle genre (Jumping Julia, https://tempstemed.unm.edu/stemrc22/sites/default/files/webform/activity/Jumping%20Julia%20English.pdf ; clickmazes jump maze, https://clickmazes.com/jsmaze/new-jsmaze.htm ; Robert Abbott's number mazes, none copied: every board is generated); Pit Jump Maze (https://www.moddb.com/games/pit-jump-maze) jumps pits 1-3; Number Hopper (https://garajeimagina.itch.io/number-hopper) is points-based hopping. Ours: exact-distance orthogonal jumps to one goal, fewest jumps against par, every jump (even undone) counts. Title: 'Leap Tiles' was dropped because LEAP is a live USPTO mark (reg. 4308610) for parlor and puzzle games; 'Leapurr' still leads with LEAP. 'Purrkour' is an existing cat platformer and 'Hopscratch' is one sound off a pending HOPSCOTCH class 41 application. 'Purrhop': web searches found no game or app by that name; no USPTO search run, so attorney clearance is still owed before launch. Open-ended (2026-12-25): no limit on jumps, every solve scores at least 50 on the shared curve (openSolveScore), and Show answer is the only loss. This replaces the scoring described above. |
| Purrjury (Alibi) | `purrjury` | deduction | One cat knocked something off the counter. Five cats each make two statements; truthful cats say only true things, liars only false ones. Sniff scene clues for paws, then accuse once: the culprit and every liar. | Built from a five-idea pitch. Prior art: Whodunnit Daily (the culprit lies), Clues by Sam, LogicPuzzleDaily, Murdle, a Devpost 'Alibi' daily; knights-and-knaves logic is public domain (Smullyan). Borderline on the genre: flagged in the hand-off. Title: 'Alibi' is taken, Purrjury has no hits. USPTO TESS was not queried directly (only trademark aggregators): get attorney clearance before a real launch. Every case: the statements alone leave at least 4 answers, all clues sniffed leave one, and par leaves at least two clues unsniffed. Bot simulation: random 0.6%, never sniffs 28%, sniffs everything 100% but 0% Purrfect, sniffs at random until sure 100% (Purrfect 36 / Great 38 / Good 27), strong 100% Purrfect. Made harder (v0.2.0, 2026-12-17): paws are par + 2, so sniffs stop at par + 1; the spare sniff scores 65 (Good). Verdict lands cat by cat. Sim: random 1.6%, never sniffs 27%, sniffs everything 88% (all Good), sniffs at random until sure 83% (Purrfect 38%), strong 100% Purrfect. 0.3.7: a right call's paw seal stays on a phone's screen (it hung past the edge and stamped in wider, so the cards could slide sideways). |
| Purrsona (Curiosity, Infobox Peek) | `curiosity` | reveal | A famous person's Wikipedia-style fact file (Wikidata facts) with every fact hidden; peek at as few rows as possible, then name them. | Renamed from Curiosity on 2026-12-16 to avoid a title trademark risk (legal review). "Curiosity" also collides with NASA's rover (22cans had to rename a game for that). The mechanic is close to Whokipedia; the user kept it. |
| Sell the Mews (Bear Trap) | `sell-the-mews` | estimation | A real stock story in three chapters: before each, read its dated headlines and pick up to three sell or buy-back moves in all, then see what the price really did; scored on the share of the best possible run you end with. | Pitched as Bear Trap from the Wikipedia-data ideas; the title is a GMT Games board game, and its pitched loop (react to headlines while history plays) was The Panic Tape, so moves are planned per chapter before prices show. Prices: Quandl WIKI Prices (public domain, ends March 2018); later stories need a paid licence. The chance line is computed exactly per story, and qualityProblems rejects stories where random moves get over 50% of the best run. |
| Slippurry (Zoomies) | `slippurry` | physics | A cat with the zoomies slides on a slippery floor until it hits something. Place a few cushions as stoppers first, then steer it through every food bowl in as few dashes as you can. | Built from a five-idea pitch with the purrhaps-game-generation skill. Prior art: Sliiide, Flurdle, Puzzle Retreat, Slip 'n Slime and the classic ice-sliding puzzle (genre); none has the place-stoppers-then-slide-to-collect daily loop. Title: 'Zoomies' collided with several cat games and apps, so it was renamed; no game named Slippurry found; only dead SLIPPURRS/SLIPURRS clothing marks (class 25). USPTO TESS was not queried directly (only trademark aggregators): get attorney clearance before a real launch. Every room must be impossible without cushions; par 5-12 dashes, budget par+3, 3 runs; every dash in every run counts toward the par result line. Bot simulation (51 rooms): random 0%, naive 0%, cushion-skipper 7.8%, hunch 23.5%, careful 52.9% (Purrfect 11 / Great 5 / Cleared 11 of 51), strong 100% all Purrfect. Real-route tiers (2026-12-19): every level and the daily have single-run routes (no stop twice) at par, +1, +2, so 100/90/70 then Cleared 55 down to 40 at three runs' dashes; after three scored runs the room stays live, unscored, until a run eats every bowl (continues). Open-ended (2026-12-25): no limit on runs or dashes, and every dash counts, every solve scores at least 50 on the shared curve (openSolveScore), and Show answer is the only loss. This replaces the scoring described above. |

### In development

_None._

### By mechanic

| Mechanic | Games |
| --- | --- |
| ordering | Purrecedence (cut), Ranked (testing), Time Warp (testing) |
| estimation | Fat Cat (testing), Pinpoint (rejected), Price Check (testing), Purrcession (testing), Sell the Mews (testing), Tallywhisker (cut) |
| physics | One Under (cut), Ricochet (testing), Runout (cut), Slippurry (testing) |
| deduction | Cat Scan (cut), Catwalk (testing), Nap Spotter (cut), Purrabola (cut), Purrjury (testing), Purrojection (cut), Purrtent Pending (cut), Rule Breaker (cut), Tip the Scale (cut) |
| word | Common Thread (testing), Mewlingual (cut), Mewphabet (cut), Pounce (cut), Shedding Season (testing), Tailtuck (cut) |
| trivia | Deep Scratch (cut), Littermates (testing), Purrlap (testing) |
| connections | Contempurraries (cut), Odd One Out (testing), Reel Prowl (cut) |
| matching | Tabby of Contents (testing), Wiki Pulse (testing) |
| reveal | Cold Open (rejected), Purrsona (testing), Scratch Off (cut) |
| rhythm | Biscuit Beat (testing), Ripplehop (cut) |
| memory | Shelf Esteem (testing) |
| puzzle | Furlcrum (cut), Last Fish (rejected), Milk Measure (testing), Purrcel (testing), Purrflip (testing), Purrhop (testing), Purrquet (cut), Raft Ride (rejected) |

<!-- ledger:end -->
