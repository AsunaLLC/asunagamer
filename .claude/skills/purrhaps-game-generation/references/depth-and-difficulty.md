# Depth and difficulty

A Purrhaps game is **today's** puzzle that everyone plays once and compares. It
has to be worth a few minutes, be hard enough that results spread out, and be
won by *thinking*, not luck or reflexes. "Make it simple" is about the
controls, never the challenge.

## The bar

| Property | Target | Why |
| --- | --- | --- |
| Session length | 2–6 minutes for a typical player | Long enough to matter, short enough to be daily |
| Meaningful decisions | ≥ 4 per game, each changing what you know or where you stand | One decision is a coin flip, not a puzzle |
| Inference | The best next move depends on what earlier moves revealed | This is the skill players rank on |
| Core mechanic is necessary | A strategy that skips it is clearly worse | Otherwise the mechanic is decoration |
| Fair | A careful player can always reach a win; no hidden information that can't be inferred | Losing should feel like your fault |
| Rankable | Results spread across Score tiers, not all Purrfect or all Knocked off | Comparing is half the fun |
| Hard | A typical player wins 40–70% of days and rarely gets Purrfect | Good scores have to be earned (see "The difficulty gate") |
| Fresh | Today's payload defines today's puzzle; nothing carries over from a previous day | Every day is a new game |

## Simple rules, hard thinking

Depth must come from **thinking about a simple goal**, never from learning a
complicated system. Check this before running any bot.

- **The three-sentence test.** Write the rules exactly as the intro will say
  them. Three short sentences, about 40 words, plain words, no exceptions. A
  stranger who reads only that should be able to make a legal first move and
  know what winning looks like.
- **No system to learn.** No invented language or alphabet, no timing or beat
  cycles, no notation (siteswaps), no hidden geometry, no rule that only makes
  sense after a worked example.
- **Everything the player needs is on screen.** Prefer puzzles where the
  whole state is visible and the difficulty is search or planning (pour to an
  exact amount, flip a stack into order, balance a seesaw, find the quietest
  route) over ones where you must decode a mechanic first.
- **Hard comes from the instance, not the rules.** Make a day harder with a
  tougher payload (more pieces, tighter par), never with an extra rule.
- **Gate the instance, not just the game.** A fully visible board is only as
  hard as its payload, so `qualityProblems` rejects the easy ones by
  measures you can compute exactly. Furlcrum (balance a seesaw of cats)
  rejects a payload when a random seating balances more than 2% of the time,
  when there are more than 8 balanced seesaws, or when the obvious first try
  (heaviest cat first, keep it level) or one swap from it already balances.

### Case study: the 2026-12-19 cuts (complex rules)

Purrabola, Mewlingual, Ripplehop, Tailtuck, Mewphabet, Tallywhisker,
Contempurraries and Nap Spotter all passed the difficulty gate: random bots
lost, strong bots won, the spread was wide. The user cut all eight in one
review: "ALL of these new games suck. The rules are way too complex. We need
something that someone can understand the rules easily but has to think on
completing." Each needed a paragraph or a demo to explain: a made-up grammar
with suffixes and word order, juggling throw heights, lily pads on separate
beat cycles, a secret letter order, a lookout's sightlines. Bot simulations
measure depth, not understandability, so judge the rules by the
three-sentence test first.

## Measure it: bot simulations

You can't playtest with real people before shipping, so simulate players with
bots written against `logic.ts`. Keep the simulation as a committed test
(`templates/difficulty.sim.test.ts`) so a later rules change can't quietly break
the difficulty.

Write at least these bots:

| Bot | Plays like | Must… |
| --- | --- | --- |
| **Random** | Legal moves chosen uniformly | Knocked off ≥ 90% (this is the chance line: set the clear line just above what it scores) |
| **Naive** | The obvious heuristic with no inference (aim at the target, pick the most familiar answer, bisect blindly) | Good or better ≤ 40%; median score in `Cleared`/`Knocked off` |
| **Mechanic-skipper** | Plays well but never uses the core mechanic | Do clearly worse than Strong: ≥ 25 points lower win rate, or ≥ 2 more tries at the median |
| **Typical** | A decent person: uses the core mechanic, guesses sometimes, doesn't search exhaustively | Knocked off ≤ 10%; full solves (or Good or better) 40–70%; Purrfect under 40% (see "The difficulty gate") |
| **Strong** | A solver or near-optimal strategy | Win ≥ 95% of puzzles and reach `perfect` on most |

Then check the **spread**: across Naive → Strong, the scores should cover at
least three Score tiers. Strong bots are better than people: if even a perfect
reasoner barely wins, people won't. If a perfect reasoner wins without the core
mechanic, people will find that out within a week.

Run the bots on **today's payload and on 50+ generated puzzles** from the same
generator, so the result isn't luck of one puzzle.

### The difficulty gate

Add a **Typical** bot: it plays the way a decent, unhurried person does (uses
the core mechanic, some guessing, no exhaustive search). Gate on it in the
sim test:

- **Win 40–70%.** Above 70%, winning means little; below 40%, the game feels
  unfair.
- **Purrfect is rare**: well under half of its wins, and ideally under a
  quarter. Purrfect should need the strong player's precision, not just a
  clean run.
- **Strong still nearly always wins** (≥ 95%), so a loss is the player's fault.

Bots that track every possibility perfectly overstate people. If a Typical
bot that remembers everything still wins over 70%, say so in the sim's comment
and in the hand-off, and make sure the tiers are earned instead: Purrfect
needs a near-perfect answer, and a careful but imperfect one lands in Good.

Levers that worked when every game was made harder (December 2026):

- **One graded submission** instead of trying until right (Tabby of Contents,
  Purrlap, Rule Breaker's sort): edits are free, the answer is graded once,
  and the chance line (3 of 6, 16 of 24) decides the win. Confirm the final
  submission with a second tap.
- **Tight budgets from par** (deduction games, never open-ended puzzles).
  Give par plus at most one spare (Purrjury,
  Purrojection), and score the spare as Good or Cleared, not Great.
- **Tiers from real routes.** In a puzzle solved by making moves, check which
  lengths real routes have (`routeLengths`) before promising "one over par is
  Great": many boards have no route one move longer than the shortest. These
  are open-ended: no limit on moves, every solve scores (`openSolveScore`), and
  the depth shows in how hard Purrfect is, not in running out ("Open-ended
  puzzles" in `docs/creating-a-game.md`). A random bot must stay below Good.
- **Fewer free hints.** Start with less shown and make more cost a try
  (Common Thread starts with two clues; a skip reveals the next).


## Case studies (measured, not guessed)

### Ricochet: one action decides everything (too shallow)

One shot through a fixed field of twelve paw prints; hit five to win.
`maxTries: 1`. A uniformly **random shot wins 30.2%** of the time (4,000
trials). There is no second decision, no information to use, and the layout is
hard-coded, so the seed in the payload doesn't change the puzzle. Fails:
decisions, inference, rankable, fresh.

### One Under: physics without reasoning (too easy)

Cut on 2026-12-17 after the speedrun playtest ("Not fun", "kinda boring"),
even on fresh holes that passed every bot gate below. Gates are necessary,
not sufficient.

Putting course with six strokes and par 3. A bot that **aims roughly at the
cup with random power wins 65.5%** and makes par or better 25.5% of the time.
The course is hard-coded too. Fails: naive-bot target, inference, fresh. A
physics game can pass the bar only if shots must be *planned* (bank angles you
have to work out, limited information about the surface, multi-step routes) and
the layout comes from the payload.

### Tip the Scale: the feedback leaks (the core mechanic is optional)

Five shapes with weights from 1–6; weigh with a balance, then submit all five
weights; answers are marked per shape: exact / off by one / further. A bot that
**never weighs**, and just submits any assignment consistent with previous
answer marks, **wins 100% in 2–4 answers (median 3), every one Purrfect**. A
bot that weighs greedily (best split of the remaining possibilities) before
answering needs a **median of 8**, and even the naive "weigh four pairs, then
guess" bot wins 100%. (Numbers from `templates/difficulty.sim.test.ts`, 120
puzzles.) Using the core mechanic is *punished*. The answer feedback (five independent
three-way marks) carries more information than a weighing (one three-way
result), so guessing dominates. Fixes, in order of preference: answer feedback
is just "N of 5 right" or right/wrong; or answers cost more than weighings; or
answers are only allowed once. Verify the fix with the mechanic-skipper bot.

### Fat Cat: a pure strategy beats knowledge (score spread too narrow)

Estimate a number within 5%, six guesses, higher/lower hints. A bisection bot
that only knows the **order of magnitude** (±1.5 powers of ten) **wins 100%**,
using about 5 guesses; with no idea at all (1 thousand to 1 billion) it still
wins 46.5%. So winning measures knowing to bisect, not knowing the answer, and
everyone who bisects lands on the same score. Fixes: fewer lives (4), a
tighter win band, or scoring on accuracy of the *first* guess with later
guesses as refinement. Check the spread after the fix.

### Common Thread: deep, but content-bound

Finding one word that links four clues is pure inference and hard to brute
force (the answer space is the whole vocabulary). Difficulty comes from the
content, so validate it by trying to find alternative answers and by ordering
the clues so the first three are genuinely ambiguous.

## Design levers

When a bot target fails, pull these levers in the rules, not the UI:

- **Feedback richness.** Less information per move → more moves and more
  inference. Positional per-item marks are very rich; counts ("3 of 6 right")
  are lean; yes/no is leanest.
- **Lives.** Set `maxTries` from the Strong bot: its median plus a margin of 1–2. More spare lives than that let the Typical bot win too often.
- **Move costs.** Different moves can cost differently (a test costs 1, a final
  answer costs 2) to stop answer-spamming.
- **Search space.** Make brute force infeasible in the lives available (Tip the
  Scale's 720 assignments vs. 10 lives is fine *only* if feedback is lean).
- **Forbidden shortcuts.** Rule Breaker refuses to test a mystery tile directly;
  otherwise six tests solve it.
- **Generator constraints.** For generated puzzles, reject ones that a Naive bot
  solves or a Strong bot can't.

## Anti-patterns

- One-shot games and "tap the right one" without inference.
- Pure dexterity or timing (reflex, pixel-precise aiming, speed runs).
- Luck: random outcomes after the player decides.
- Hidden information that can't be deduced (guessing a number with no hints).
- Fixed layouts that ignore the payload.
- Win conditions so loose that the result tells you nothing (everyone wins).
- Difficulty from obscure trivia alone; knowledge should help, reasoning should decide.
