# Creating a game

> Designing or generating a new game? Start with the workflow in
> `.claude/skills/purrhaps-game-generation/SKILL.md`: it adds the gates this
> contract can't encode (originality, depth, interaction, difficulty
> simulation) and the testing recipe.

A game is a folder under `games/` that builds to **one self-contained
`index.html`**. It runs inside a sandboxed iframe with an opaque origin, so:

- it has **no** access to `localStorage`, cookies, or the host page. Persist
  state with `client.saveState()` instead;
- fetching other files needs CORS. Inline everything (see `vite-plugin-singlefile`
  in `games/odd-one-out/vite.config.ts`);
- it must not load third-party scripts, trackers, or remote assets.

**Never stack modals.** Show only one dialog at a time, with one close button
and one backdrop. Use an inline disclosure or replace the content with a step
and a Back control. Preserve any unfinished edits when the player goes back.
In the host, use `Dialog` (`DialogWithAccount` for account steps); keep results
and feedback controls in the page or current dialog. In a game, dismiss
or replace an intro or zoom before showing another overlay.

## Check the game ledger first

Before you pitch or build anything, read [`game-ledger.md`](game-ledger.md).
Don't remake a game that was cut or an idea that was rejected, even under a
new name or theme, and apply every standing rule and lesson listed there. Add
your game to [`game-ledger.json`](game-ledger.json) when you start (status
`building`) and run `pnpm ledger`; `pnpm check` fails for a game without an
entry.

## Contract

```ts
import { connectToHost } from "@purrhaps/sdk/game";

const { init, client } = await connectToHost<MyPuzzle, MyState>();
// init.puzzle       – the manifest's `puzzle` payload (validate it!)
// init.maxTries     – tries allowed
// init.savedState   – what you last passed to saveState(), or null
// init.puzzleNumber
// init.units        – the player's units of measure (see "Units of measure")

client.saveState(state);           // after every change worth keeping
client.reportGuess(triesUsed);     // after each guess (or pass { livesLeft: null } / { livesLeft })
client.complete({                  // once, when the game ends
  outcome: "won" | "lost",
  tries,                           // 1..maxTries
  shareBody,                       // cat-themed, spoiler-free, ≤ 600 chars
  scoreLabel,                      // one-number result line from @purrhaps/play/labels (e.g. "Solved in 3/6")
  score,                           // normalized integer 0..100 for cross-game Score tiers
  perfect,                         // true when the player achieved the game's top result
});
client.reportError("message");     // fatal problems
```

The SDK also reports the game's content height to the host by itself (a
`ResizeObserver` in `connectToHost`), and the host makes the frame that tall
(at least a screen): **the host page scrolls, never the frame.** For code that
scrolls or measures the screen, use these from `@purrhaps/sdk/game` instead of
`window.scrollBy`, `scrollIntoView`, `innerHeight` or `scrollY`:

```ts
import { onPageChange, pageView, revealInPage, scrollPage } from "@purrhaps/sdk/game";

pageView();                  // { hosted, top, height, screen, shift }: the part of the game on screen
scrollPage(16);              // scroll the host page (drag edge-scrolling)
revealInPage(top, bottom);   // bring client y top..bottom on screen, e.g. a row the player just moved
onPageChange(() => { ... }); // the host scrolled or resized
```

`@purrhaps/game-kit`'s `placeable()` and `@purrhaps/play`'s `orderGame()`
already edge-scroll this way.

If the game is restored in a finished state, call `complete()` again. The host
keeps only the first result per puzzle, and this covers the player leaving
before it was recorded.

The host owns everything around the game: the header, rules dialog, the
results sheet (score, the day's Next or Share, stats and Score tiers), streaks,
the share text and the countdown. The game draws only its own screen and
must follow the **Purrhaps Game Standard** and **Purrhaps style** below.

## Purrhaps Game Standard

Every game in Purrhaps must meet these UX, interaction, scoring, and
accessibility rules.

### 1. Intro & results review

- **Animated how-to-play intro (required):** Every fresh puzzle (`savedState === null`)
  must open on a `showIntro()` screen from `@purrhaps/game-kit` with a live demo
  and Mewtex's dare, and provide an `introButton()` (`How to play`, with inline
  SVG play icon) so players can reopen it anytime. Resuming or reopening skips
  the intro. Games using `@purrhaps/play` pass `intro: INTRO` to `start()`,
  `orderGame()`, or `course()`.
- **Results review (required where relevant):** After finishing a puzzle — and
  whenever the player reopens a finished puzzle — show the player's answers
  alongside the true answers/outcomes (e.g. player pick vs. true rank/value,
  item-by-item receipt, round-by-round breakdown, or final board state).
  `orderGame()` renders the true order with each item's value and player pick
  automatically, or replaces it with a game-supplied `review(container, summary, result)`
  hook when provided; `course()` accepts an optional `review(container, state, used, result)` hook.
  The host never covers the review with a modal: on phones its results sheet
  follows the game in the page (its bar rides along at the bottom of the screen
  until the page reaches it), and on wide screens it sits beside the game. A
  long review just makes the game, and so the page, taller.
- **Don't repeat the results sheet.** It is always on screen next to the
  review and already shows the tier, the `scoreLabel`, Mewtex's reaction to
  the tier, the day's progress and the one next step. A finished game shows
  none of those: no end-of-game Mewtex line, no `scoreLabel` or tier as a
  headline, no "Next" or "Share" of its own. Its review is about the puzzle:
  the answers, the player's picks and what each one earned.

#### Showing right and wrong

Whenever a game tells the player an answer was right or wrong (a round's
reveal, a round tracker, a review row), it uses the same marks, so every game
reads the same way. `import "@purrhaps/game-kit/verdict.css"` and build with
the helpers from `@purrhaps/game-kit`:

| Verdict | Mark | Word |
| --- | --- | --- |
| `right` | purple paw (`--pp-right`, the brand purple) | Right |
| `wrong` | red X (`--pp-wrong`) | Wrong |
| `close` | amber ~ (`--pp-close`) | Close |
| `skipped` | dash | Skipped |

- **Marks, not boxes.** Wrong is always an obvious red X: never a dark,
  black or blacked-out square. Right is the purple paw the games already use.
  Never colour alone: the mark carries the meaning, plus the word wherever
  there is room.
- **Keep the game's own look.** The marks sit on the game's existing cards,
  tiles, rows and pills; adopting them doesn't mean repainting those.
- **Close** is for partial credit: an answer that earns some points but not
  all, e.g. one spot off in an ordering game, a near guess on a number, or a
  timing that's good but not perfect. If a game only scores right or wrong,
  it has no close. Close is amber and darker than the tangerine of the Good
  tier, so it never reads as a score tier.
- **Ordering games** mark each place with `placeVerdict(off)` /
  `PLACE_VERDICT` from `@purrhaps/play/order`: the right spot is a paw, one
  spot off is a ~, further off is an X (orderGame's default review does this).
- **Round tracker:** `verdictTracker(results, total)` draws one mark per round,
  paws and Xs (and ~s) for played rounds and a faint ring for rounds to come,
  and reads itself aloud as "3 right, 2 close, 1 wrong, 1 to go".
  `verdictOf(boolean)` converts a boolean result.
- **Inline marks:** `verdictMark(verdict)` for the bare mark (e.g. on a wrong
  pick, a review chip or a heading), `verdictTag(verdict)` for mark + word.
  On a purple or other dark fill, call `onDarkFill(node)` on the filled
  element and every mark inside draws in paper, so it stays visible.
- **Review rows:** `verdictList()` + `verdictRow({ verdict, title, pick, answer, note })`
  give one row per round or item: the mark, the title and the word, then
  **"Your pick: X · Answer: Y"** (or "No pick · Answer: Y" when skipped) and an
  optional explanation. Use them for new reviews; existing reviews keep their
  layout and swap in the marks.
- `markAnswer(node, verdict)` paints a tile in the verdict colour with its
  mark; use it only where the game has no revealed-answer look of its own.
- Odd One Out is the reference: its paw/X round tracker, a red X on the wrong
  pick and in its review. Share text keeps its emoji squares; this standard is
  for the game's UI.

### 2. No emoji outside share text (strict rule)

- **Emoji are banned everywhere except the copied/shared result text** (`shareBody`
  and the share text the host builds).
- **Never use emoji** in host pages (landing, play, `/games/` browser, results
  sheet chrome, stats/tiers), **`scoreLabel`** (validated and rejected by the
  SDK!), rules, taglines, intros, demos, results reviews, buttons, tabs, status
  messages, CSS, HTML, or `content/daily/*.json`.
- **Use inline SVG or CSS** for all on-screen icons and marks — e.g. `PAW_SVG`
  and `mascotSvg()` from `@purrhaps/theme`, or CSS shapes styled with `--pp-hit`,
  `--pp-near`, `--pp-miss`.
- `pnpm check` runs `pnpm lint:emoji` (`scripts/check-no-emoji.ts`) and fails
  automatically on any emoji or `PAW`/`SHARE_EMOJI` reference outside share-text
  builders.

### 3. Plain gameplay language (clarity over puns)

- **Plain words for gameplay:** Buttons, rules, instructions, status messages,
  and counters must use clear, literal words that say what they do (`Submit`,
  `Check`, `Guess`, `Lock in`, `Next`, `Undo`, `Weigh`; `"3 tries left"` or
  `"3 lives left"`).
- **No cat jargon that obscures the mechanic:** Never label an action button
  `"Pounce"`, and never use `"paws"` as the only word for tries/lives in rules,
  status lines, or counters (paw icons like `PAW_SVG` are great visually).
- **Keep cat flavour in the frame:** Put the cat personality in game titles,
  Mewtex's speech lines (`pickLine()`), intro character lines, results flavour
  text (e.g. *Purrfect*, *Knocked off the table*), and `shareBody`.

### 4. Standard interactions per mechanic

- **Ordering / ranking:** **Drag to reorder with live reflow** is the primary
  input — never tap-to-swap. Sibling rows reflow live under the dragged card.
  Always pair dragging with an accessible non-drag fallback: 44×44px move up/down
  buttons and keyboard `ArrowUp`/`ArrowDown` (plus `Home`/`End`) reordering.
  (`orderGame()` in `@purrhaps/play` implements this standard out of the box;
  games with their own rules, such as several submissions with marks, use its
  `sortableList()` from `@purrhaps/play/order` so the rows look and behave the same.)
- **Aim / physics:** Drag (or tap) on the playfield to aim directly, paired with
  fine-tune controls (step buttons + keyboard arrows) and a power control.
- **Picks / choices:** Single tap selects an option with an unambiguous selected
  state (border/fill/aria-pressed), not hover-only affordances.
- **Submission:** One-tap lock-in/submit; add a confirmation step only where an
  action is irreversible and easy to trigger accidentally.

### 5. Layout, touch targets & motion

- **Touch targets:** At least **44×44px** on every interactive control.
- **Spacing:** Take vertical spaces from the `--pp-space-*` tokens, picked by
  relationship (inline, related, group, section, page), and stack with `gap`
  rather than margins. See `docs/spacing.md`.
- **Viewport:** Zero horizontal overflow down to **320×560** (mobile portrait)
  and up to desktop.
- **One scrolling page (strict rule):** The host makes the frame as tall as the
  game and the page scrolls, so nothing in a game scrolls on its own and the
  document must be free to grow:
  - No `overflow: auto` or `overflow: scroll` containers, and no `max-height`
    that clips content into one. Let lists, reviews and panels grow.
  - No fixed-height bodies: never `height: 100%` / `100vh` / `100dvh` on `html`,
    `body` or the game's root. The frame is as tall as the game, so these
    measure the game itself and pin it at its tallest. To fill or fit one
    screen use `min-height: var(--pp-viewport-height)` (the screen height the
    host gives the game, under its bars) and `var(--pp-vh)` (1% of it) in place
    of `vh`/`dvh` units. Raw `vh` changes every time the frame grows, so the
    game reflows in a loop (layout shift). Height media queries have the same
    problem (`@media (max-height: …)` sees the frame, not the screen): to
    tighten a game on short phones, use `whenShortScreen(className, maxHeight)`
    from `@purrhaps/play/screen` and style under that class. `pnpm lint:units`
    (part of `pnpm check`) rejects `vh`/`dvh`/`svh`/`lvh` in game code except as
    the fallback in `var(--pp-vh, 1vh)` or `var(--pp-viewport-height, 100dvh)`,
    and height, aspect-ratio and orientation media queries.
  - No `position: fixed` or `sticky` bars: the frame doesn't scroll, so they
    pin to the frame, not the screen. Overlays (like the how-to-play intro) go
    in the page, over the game, as tall as their content.
  - Scroll with `scrollPage` / `revealInPage` (above), never `window.scrollBy`,
    `scrollTo` or `scrollIntoView`. Scroll only in answer to the player (a
    tap, a drag near the edge, the intro closing), never on a timer or a
    viewport change: the host drops a scroll request that arrives while the
    player is scrolling the page.
  - **Typing on a phone: a keyboard-open layout.** A phone keyboard covers
    about a third of the screen (300px of a 390×844 iPhone). Every game with
    a text field must fit, in what is left above it, the field, its Submit or
    Guess button, and the context the player answers from: the clue or
    question, the letters to use, the last guess or feedback.
    - The SDK tells the host where the focused field is, and the host scrolls
      it above the keyboard with its button and context. The button is the one
      after the field in a small box around it (its row or entry box), so keep
      them together, or mark the box `data-keyboard-group`. Mark the context
      with `data-keyboard-context` (any elements, above or below the field).
      Don't scroll for the keyboard yourself.
    - While the player types, the page is marked `<html data-pp-keyboard="open">`,
      with `--pp-keyboard-height` and `--pp-visible-height` (the screen above
      the keyboard). Style the compact layout under
      `:root[data-pp-keyboard]`: tighter gaps, and chrome or anything not needed
      to answer steps aside (game-kit already hides the How to play chip, and
      the `@purrhaps/play` page stops centring). Keep the game's look; only the
      layout adapts. Size with `--pp-visible-height`, never `vh`.
    - The attribute switches with the player's own taps (on to the tap that
      focuses a field, off a moment after it loses focus), never when the
      keyboard animates, so the layout never moves under a finger on its own.
      A field the game focuses by itself doesn't compact the page until the
      player taps it.
    - Check it with a simulated keyboard (`e2e/keyboard.ts`; add the game to
      `KEYBOARD_GAMES` in `e2e/keyboard.spec.ts`).
    `games/shedding-season` is the reference: with the keyboard up it shows
    the fur ball, the rung being typed with the rungs either side, the box and
    Submit, and the rest of the ladder steps aside.
- **Readable on phones:** text fields at **16px** or more (iOS zooms into
  smaller ones), other text at **12px** or more, and no pinned bar covering a
  control even at the end of the page.
- **Phones first:** the game-generation skill's
  [`references/mobile.md`](../.claude/skills/purrhaps-game-generation/references/mobile.md)
  collects the phone rules (keyboard, dragging, scrolling, keeping the clue
  and feedback on screen, fit, layout shift) and a pre-ship mobile checklist.
- **Mobile audit:** `apps/web/e2e/mobile.spec.ts` checks every scheduled
  game's intro, first screen and finished review at 320×560 and 390×844
  (overflow, 44px targets, 16px fields, 12px text, covered controls). Known
  problems sit in its `KNOWN` list as `test.fixme`; remove your game's entry
  when you fix it.
- **Reduced motion:** Respect `@media (prefers-reduced-motion: reduce)` and
  `matchMedia("(prefers-reduced-motion: reduce)")` — disable non-essential
  animations and FLIP/shake transitions.
- **Sound:** games name a cue and the host plays it; see [Sound](#sound).

### 6. Scoring & Result Standard

Because Purrhaps ships a brand-new mechanic every day, a fixed `tries/maxTries`
fraction or guess-count bar chart does not fit every game. Each game owns its
own result headline (`scoreLabel`) and sends a cat-themed card (`shareBody`),
while also reporting a normalized `score` (`0..100`) and `perfect` boolean so
the host can roll every game into cross-game **Score tiers**:

| Tier | Host label | Rule | Token (`@purrhaps/theme`) |
| --- | --- | --- | --- |
| `purrfect` | **Purrfect** | `outcome === "won"` and (`perfect === true` or `score === 100`) | `--pp-tier-purrfect` (`#6544f0`, white text) |
| `great` | **Great** | `outcome === "won"` and `score` is `80–99` | `--pp-tier-great` (`#5ac9a6`, ink text) |
| `good` | **Good** | `outcome === "won"` and `score` is `60–79` | `--pp-tier-good` (`#ffb347`, ink text) |
| `cleared` | **Cleared** | `outcome === "won"` and `score` is `< 60` | `--pp-tier-cleared` (`#edd29a`, ink text) |
| `missed` | **Knocked off** | `outcome === "lost"` | `--pp-tier-missed` (`#cfc3dd`, `--pp-lilac-ink` text) |

Every surface that displays a score tier (host or in-game review) must use the
`--pp-tier-*` / `--pp-tier-*-text` tokens (or `tierColor(tier)` from
`@purrhaps/theme` for canvas/SVG/TS callers) so every tier looks identical
everywhere and meets WCAG AA contrast.

#### The score ladder

The tiers only mean something if every game climbs them the same way.
**Knocked off is a complete failure: no better than guessing. Barely making it
is Cleared.** Three rules, for every game:

1. **The score decides the outcome.** `score` 0 is a loss; any score of 1 or
   more is a win. Never set `outcome` yourself: spread
   `grade({ score, perfect })` from `@purrhaps/play/grade` into the result.
   `pnpm lint:scoring` fails on a game that writes `outcome`, never imports
   `@purrhaps/play/grade`, or has no `src/ladder.test.ts`; the host
   (`attachGame`) rejects a loss that scores above 0 or a win that scores 0.
2. **Every loss scores 0.** No partial credit on a loss. If a run earned
   credit worth keeping, it isn't a loss: it is Cleared.
3. **The chance line.** Measure what a player who knows nothing scores (a
   random bot: random picks, random orders, typing blind). At least 90% of
   those runs must be Knocked off, and anything better is a win (open-ended
   puzzles have their own check, below: every solve is a win there). Set the
   clear line just above it and state it in the rules ("Hit 4 of the 12
   prints to clear it (random shots rarely do)").

   **Documented exceptions.** Only the owner can approve a game going under
   90%. The game's ladder test then passes `chanceException: { missedShare,
   why }` and the game's notes record the measurement. Current exceptions:
   Time Warp (85%): still wrong after both submissions but 6 of 8 in the right
   spot scores 30, and an arrow reader who knows no dates is Knocked off 86.9%
   of the time (`games/time-warp/LEVELS.md`).

Helpers in `@purrhaps/play/grade`:

| Helper | Use |
| --- | --- |
| `grade({ score, perfect })` | The outcome, clamped score and `perfect` for the result. |
| `aboveChance(raw, chance, max)` | Rescale a raw measure: 0 at or below chance, 100 at max, at least 1 above chance. |
| `bandScore(raw, chance, good, max?)` | Like `aboveChance`, bent so `good` lands on 60: for accuracy measures where a straight line leaves solid play Cleared (Price Check, Shelf Esteem). |
| `averageParts(parts)` | Average per-question scores; at least 1 when any part scored. |
| `solveScore(solved, used, best, worst)` | One-answer games with limited tries: 100 at `best`, down to 40 (`SLOWEST_SOLVE`) at `worst`, 0 unsolved. |
| `openSolveScore(solved, used, lengths, spread?)` | Open-ended puzzles: 100 on the best route, easing towards 50 (`OPEN_SOLVE_FLOOR`) however many moves it takes. |

Partial success is the usual source of a wrong Knocked off. When a game has
parts (machines, rungs, picks, catches), ask what a player who got some of
them right has earned. If random play can't do it, it is a Cleared: more than
two catches of three (Fat Cat), any rung solved (Shedding Season), the
right culprit with one cat misjudged (Purrjury), a last order nearly sorted
(Ranked).

**The ladder test.** Every game has a `src/ladder.test.ts` built on
`describeLadder` from `@purrhaps/play/testing`. It plays scripted runs through
the real rules and checks:

| Run | Must be |
| --- | --- |
| `blank`: nothing right | Knocked off |
| `chance`: 100+ random-bot runs (`botRuns`) | Knocked off at least 90% of the time (open-ended puzzles: below Good at least 90% of the time) |
| `scrape`: just over the clear line | Cleared |
| `solid`: a good but imperfect run | Good or better |
| `perfect`: the best play | Purrfect |
| `steps`: runs from worst to best | Scores never go down |

and that every result obeys the ladder (a loss is 0 and not perfect; a win
scores 1 to 100). Difficulty sims keep their own targets, stated in ladder
terms: the casual bot is Knocked off at most 10% of the time, and the strong
bot is Purrfect under 40% of the time where the game allows it.

#### The 3 scoring models

Pick the model that naturally matches your game's rules:

1. **Attempts** (deduction guessers, physics/course clears, shortest-path games):
   the player aims to finish in as few tries/shots/links as possible within `maxTries`.
   - `score`: `100` (`perfect: true`) for the optimal or par-beating finish, stepped down cleanly to `40` for the slowest clear (`solveScore`), `0` when missed. If a miss can still have earned something (parts solved), that is a Cleared below 40, not a loss.
   - `scoreLabel`: `triesLabel` (`"Solved in 2/6"`) or, when the game has a fewest-moves target (par, in code), `parLabel` (`"4 links (Purrfect in 3)"`).
   - Games where the player works toward a solution by making moves have no `maxTries` limit: see "Open-ended puzzles" below.
2. **Points** (multi-round quizzes, target-hit challenges):
   the player collects discrete points out of a fixed maximum.
   - `score`: `aboveChance(earned, chancePoints, maxPoints)`: points at the chance line or below score 0, and the rest rescale onto 1..100.
   - `perfect`: `earned === maxPoints`.
   - `scoreLabel`: `countLabel`, e.g. `"5/6 misfits"`, `"9/12 paw prints"` (only use cat nouns like `"paw prints"` when they name a real on-screen object).
   - Clear line: one point above the chance line, stated in the rules (e.g. 4/6 rounds, 4/12 targets); never demand every point just to clear.
3. **Accuracy / Partial-credit ordering** (price/number estimation, timeline/ranking games):
   the player submits a continuous estimate or full ranking scored for closeness.
   - `score`: rounded integer `0..100`. Estimates rescale mean accuracy above the chance line (`bandScore`); orderings use `outOfPlaceScore` on the number of items out of place (`outOfPlace`, from `@purrhaps/play/pairs`): 0 → 100, 1 → 80, 2 → 40 (the clear line, `OUT_OF_PLACE_PASS`), then 0. A random order of eight is within 2 of sorted 2% of the time.
   - `perfect`: `score === 100` (or every item in place).
   - `scoreLabel`: `percentLabel` (`"91.4% accuracy"`) or, for ordering/ranking games, `scoreOnlyLabel` (`"Score 80"`, `"Score 100"`). Never pair counts: "24/28 pairs" means nothing to a player who sorted 8 cards.
   - **The chance line, not a pass mark (required):** never use exact-penny or all-or-nothing win traps on partial-credit games, and never a pass mark above what guessing gets: anything better than chance is a win, so good runs earn `Cleared`/`Good`/`Great`. Reserve `perfect: true` / `Purrfect` for true mastery.

#### Open-ended puzzles

**Move-based puzzles have unlimited moves, and every solve earns points** (user,
2026-12-25: "infinite tries so users can get to the solution themselves even if
they don't get full points"). The test: would a player spend a long time making
moves to figure it out, with everything they need on screen? Then it is
open-ended. Today: Purrflip, Purrhop, Milk Measure, Slippurry, Purrcel and
Catwalk. If each try reveals something the player couldn't have worked out
(guessing, trivia, memory) or tests aim or timing, keep the tries limited:
unlimited ones would give the answer away.

- **No limit.** No cap on moves, runs or submissions, and no "N left". An
  unsolved board is unfinished, not lost: leaving and coming back keeps the
  board and the count. Fold very long logs into a start position and a count,
  so saved state stays small and play never stops.
- **Score with `openSolveScore(solved, used, lengths)`** and nothing of your
  own. `lengths` are the lengths real routes have, from `routeLengths`
  (`@purrhaps/play/routes`: no position twice, so no undo padding), because
  many boards have no route one move longer than the shortest. For a best route
  of 8 moves:

  | Moves | 8 | 9 | 10 | 11 | 12 | 16 (double) | 24 | 40 (five times) |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Score | 100 | 95 | 85 | 78 | 73 | 64 | 58 | 54 |

  The best route is Purrfect, the next two real lengths are Great, twice the
  moves is still Good, and no solve ever scores under 50. A count between two
  real lengths lands on the longer one's rung: with routes of 7, 10 and 11
  moves, 8 and 9 score 95. When the fewest is 1 (Catwalk counts submissions),
  pass a `spread`.
- **What counts.** Undo and restart stay available. If a move is what the
  player is scored on, it counts even when undone; say so in the rules.
- **A way out: `giveUpControl` from `@purrhaps/game-kit`** (with
  `import "@purrhaps/game-kit/giveup.css"`). The day's puzzles
  open in order, so a stuck player must be able to move on. "Show answer" is a
  quiet link under the board, becomes a full button once the player is
  `struggling` (twice the fewest moves), and confirms in place, never in a
  dialog. Giving up is the only loss: save it in the state, score 0, label
  `GAVE_UP`, and show the answer in the review.
- **Large counts.** `maxTries` is 100 with `"lives": false`; send
  `tries: openTries(used)` and `reportGuess(openGuess(used), { livesLeft: null })`.
  The result line carries the real count ("142 flips (Purrfect in 8)"), and
  `shareMarks` keeps the share card within its length. All in
  `@purrhaps/play/open`.
- **Checks.** In the ladder test set `openEnded: true`. A random bot does solve
  these in the end, so instead of being Knocked off 90% of the time, at least
  90% of its runs must stay below Good.
- **Old bundles** (before 2026-12-25) stopped scoring after a set number of
  moves and sent the loss with `continues: true`. The host still understands it;
  don't use it in new games. Those saved losses stand.

#### Multi-question games

The user's standard for games made of several questions or rounds (user,
2026-12-18: "guesses should be per question, they shouldn't be unable to get
to the last question due to using all guesses on previous questions. score
should just be based on how well they do on each individual question"):

- **Tries are per question.** Each question has its own tries. Running out
  ends that question (show its answer) and moves on, so the player always
  reaches every question. Never share one pool of tries that can lock a player
  out of later questions.
- **The score averages the questions.** Score each question `0..100` on how
  well it went (for example tightness and tries used), and make the game's
  `score` their average. A Purrfect needs every question done well.
- **Cleared or Knocked off follows the chance line:** state the clear line in
  the rules in the player's terms (Fat Cat: catch at least 2 of the 3
  answers), not "ran out of tries". `averageParts` keeps any scored question
  at least Cleared; use a stricter line when random play would clear it.

#### Result lines

Keep the success measurement as simple as possible. **A result line is one
number, in one of five formats, and the score comes only from that number.**
Build it with the helpers in `@purrhaps/play/labels`; `pnpm lint:labels` (part
of `pnpm check`) fails on a `scoreLabel` that writes its own wording.

| Format | Helper | Example | Score from |
| --- | --- | --- | --- |
| Tries | `triesLabel(used, max)` | `Solved in 3/6` | tries used |
| Par | `parLabel(used, [one, many], par)` | `5 scans (Purrfect in 4)` | moves over the fewest |
| Count | `countLabel(got, total, unit)` | `9/12 paw prints` | the count |
| Percent | `percentLabel(pct, unit, decimals?)` | `87.3% accuracy` | the percent |
| Score | `scoreOnlyLabel(score)` | `Score 80`, `Score 100` | the 0–100 score (ordering/ranking games) |

- No suffixes: no `· Purrfect!`, `first try!`, `· 2 detours`. The host's tier pill shows the grade.
- Players never read "par": the fewest moves is "Purrfect in N" in counters, prompts and results, and the review shows "Purrfect" or "2 over Purrfect" and "Fewest: N moves". (Code can keep calling it `par`.)
- A loss in a tries or par game is `OUT_OF_TRIES` ("Out of tries"; `OUT_OF_PAWS` is a compatibility alias). Giving up on an open-ended puzzle is `GAVE_UP` ("Gave up"). Count and percent games show the same number as a win.
- Use plain unit nouns in `parLabel`/`countLabel`/`percentLabel` (e.g. `"scans"`, `"moves"`, `"accuracy"`); only use a cat noun like `"paw prints"` when it names a real on-screen object.
- Anything else a player might want to know (which clue cracked it, how many peeks) belongs in the review or the share card, not the result line.

#### Result field rules

All new and updated games must send all four result metadata fields (legacy v1
bundles that omit the optional fields continue to work via host fallbacks):

- **`scoreLabel`** (one of the result-line formats above; single line, non-empty, ≤ 80 chars, no `\r`/`\n`, **no emoji**): shown in the results sheet (its bar, and `#N · <scoreLabel>`), the shared day (`🟩 Title · <scoreLabel>`, see "Sharing"), the landing page, and the `/games/` browser pill. Keep it concise and do **not** repeat the site name, puzzle number, or game title.
- **`shareBody`** (nonblank, ≤ 600 UTF-16 code units): the game's cat-themed card. The protocol requires it and the host keeps it with the result (and syncs it), but it is **not shared**: the host builds the share text from each puzzle's tier and `scoreLabel` (see "Sharing"). Keep it spoiler-free anyway: plain text, a grid using `SHARE_EMOJI` (`🟪` hit, `🟧` close, `⬛` miss), or a mix, with no links, answers, guesses or private data.
- **`score`** (integer `0..100`): normalized performance score, and the only thing that decides the outcome (see "The score ladder"): 0 on every loss, 1 or more on every win.
- **`perfect`** (boolean): `true` only when `outcome === "won"` and the player achieved the top mastery bar.

#### Sharing

Once all three puzzles are done, **Share day** sends one short post, built by
the host from the stored results (`buildDayShareText` in
`packages/core/src/share.ts`). It fits one X post (280 of X's weighted
characters: emoji 2, a link 23) for every possible result, and is plain text
that reads the same in iMessage, WhatsApp and Discord:

```
Purrhaps #5 · 188/300
🟧🟧🟧🟧🟧⬜🐱⬜⬜⬜

🟩 Purrlap · 21/24 placements
🟪 Shedding Season · Solved in 1/4
❌ Purrjury · Out of tries

12 short of Mewtex
https://purrhaps.io/
```

- **The total and the meter:** the day's points out of 300, and nine squares
  (a third of a puzzle each) in the day's tier colour with Mewtex (`🐱`) at 200.
  Short of 200 never reaches him; 200 or more fills up to him and past him.
- **A line per puzzle:** a square in its tier colour (`🟪` Purrfect, `🟩` Great,
  `🟧` Good, `🟨` Cleared, `❌` Knocked off), the title and the result line.
- **The verdict:** "N short of Mewtex", "Beat Mewtex by N" ("right on 200" at
  exactly 200), or "Purrfect day! Beat Mewtex by 100". Then a plain link to the
  home page, with no profile or result data in it.

Real result lines all fit whole (the longest day is about 235 of 280). If a day
would go over, the host shortens it in this order, one line at a time, longest
first: each result line drops its note and unit (`9 jumps (Purrfect in 7)` to
`9 jumps`, `21/24 placements` to `21/24`), then lines drop their result, then
titles are cut short. The total, meter, verdict and link always stay. A random
game shares the same way: `Purrhaps random game`, its line, and the link.

Titles and result lines are shared as single lines; one carrying a link is
replaced by its score. Write result lines that read well next to a title, keep
them short, and never put answers in them. In a mobile Playwright test,
`sharedText(page)` from `apps/web/e2e/share.ts` returns what Share sends, and
`sharedBody(page)` the `shareBody` the game saved with its result.

Games built on `@purrhaps/play` can supply `intro`, `result`, and `review` directly:
- `start(maxTries, parsePuzzle, (puzzle, saved, client, { introButton, seed }) => { ... }, { intro })`
  (`seed` is a hash of the payload, for deterministic shuffles and `pickLine`)
- `orderGame((raw) => toOrderPuzzle(parsePuzzle(raw)), { intro, result, review })`
- `course(limit, parsePuzzle, (puzzle) => ({ ...course }), { intro })`

## Purrhaps style

Every game is cat-themed. Depend on `@purrhaps/theme` and:

- **Look.** `import "@purrhaps/theme/tokens.css"` (Vite inlines it into your
  bundle) and build from its variables: `--pp-cream` background, `--pp-ink`
  black text and outlines, `--pp-outline` / `--pp-shadow` for the sticker look,
  `--pp-font`. Don't introduce other palettes or fonts.
- **Font.** Don't bundle it. The host sends the brand font in `init` and
  `connectToHost()` installs it before it resolves, so draw after connecting
  (text drawn earlier, including canvas text, uses the fallback font). This
  keeps bundles around 10–20 kB gzipped instead of ~50 kB, so games open fast.
- **Marks.** Clue marks on a guess (right spot / wrong spot / not there,
  hotter / colder) use `--pp-hit` (purple), `--pp-near` (tangerine) and
  `--pp-miss` (lilac), and the share grid uses `SHARE_EMOJI` (🟪 🟧 ⬛) when
  that fits the game. Whether an answer was right or wrong uses the verdict
  marks instead: purple paw, red X, amber ~ (see "Showing right and wrong").
- **Lives.** Show tries visually as paw icons (`PAW_SVG`), spent ones faded,
  paired with plain text labels (`"3 lives left"` / `"3 tries left"`).
- **Voice.** Mewtex (the mascot, a calico in round glasses) wrote the game and is
  talking to the player: smug while they struggle, a sore loser when they win.
  Keep **gameplay copy plain** — buttons, rules, status lines and counters use
  clear words that say what they do (`Submit`, `Check`, `Guess`, `Lock in`,
  `Next`, `Undo`; `"3 tries left"` / `"3 lives left"`), never cat jargon like
  `"Pounce"` on a submit button or `"paws"` as the only word for lives in text.
  Keep cat flavour in titles, Mewtex's lines, intro character lines, results
  flavour text and `shareBody`. Mewtex's end-of-game reaction belongs to the
  host's results sheet (`resultReaction(tier, seed)`, one mood and line per
  score tier), so a game doesn't print one. Other line kinds (`dare`, `watch`,
  `lowLives`, `lastLife`, …) are in `packages/theme/src/voice.ts`; always pick
  with `pickLine(kind, seed)`, never at random.
- **Mascot.** `mascotSvg(mood)` draws ink Mewtex with closed crescent eyes
  (`smug`, `won` = chin on paws, `lost` = waving, `napping` = curled up,
  `error` = surprised) if the game wants it on
  screen. For a single pose use `smugSvg()` or `sulkSvg()` directly so the
  other traces stay out of the game bundle. The host already shows Mewtex on the landing page, perched on a
  56px strip above the game (it reacts to `reportGuess`, so call it after
  every guess or round; it also naps when the player goes quiet and saves
  nothing, so keep calling `saveState` as the board changes), and in the
  results sheet. The strip is taken out of the screen height the game gets
  (`--pp-viewport-height`), so a game that promises "fits one screen" must
  fit under it. By default the watcher infers
  lives left as `maxTries - tries` and switches to lives-remaining lines at 2
  and 1 left. **Lives lines must only appear when they are true:**
  - **Games without lives** (e.g. fixed-round games like Odd One Out or Price
    Check where every round is played): set `"lives": false` in the `purrhaps`
    block of `package.json` and/or call `client.reportGuess(round, { livesLeft: null })`.
    The host then uses only neutral watch lines and never mentions lives.
  - **Games whose remaining lives differ from `maxTries - tries`** (e.g.
    variable life costs or separate move/miss counters): pass the exact count
    with `client.reportGuess(tries, { livesLeft })`.
- Puzzles don't have to be about cats. Never use existing cat characters from
  other brands.

## How-to-play intro

A fresh puzzle (no saved state) must open on a how-to-play screen. Use
`showIntro()` from `@purrhaps/game-kit` before drawing the game, and put an
`introButton()` in the game so players can watch it again:

```ts
if (noProgressYet) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
```

`INTRO` (by convention in `src/demo.ts`) holds the title, tagline, a few short
rules and a **demo**: a list of steps, each a caption plus a `render(stage)`
that draws one moment with the game's own pieces. The kit plays the steps like
a short video (play/pause, previous and next step buttons, a step slider,
replay) and shows Mewtex's dare for the
day. Don't ship recorded video: it can't be fetched from the sandbox, bloats
the single-file bundle and drifts from the real UI. Keep demo puzzles
different from the real one.

Import `@purrhaps/game-kit/kit.css` after the theme tokens. It also makes the
`hidden` attribute win over your own `display` rules.

## Sound

The host plays every sound: the theme song, the result stingers, Mewtex's
chirps and the game cues. Games ship no audio and never open an
`AudioContext` (`pnpm lint:audio`); they call `playSound(cue)` from
`@purrhaps/sdk/game` with one of `SOUND_CUES`:

| Cue | When |
| --- | --- |
| `select` / `deselect` | A pick is made or undone |
| `grab` / `drop` | A drag starts, or the item settles into place |
| `nudge` | A fine-tune step (arrow key, slider notch) |
| `submit` | Check, Guess, Submit or Lock in |
| `correct` / `close` / `wrong` | The verdict on a move: right, partly right or near, wrong |
| `life-lost` | A try or life is spent |
| `reveal` | Something hidden is shown (a clue, a tile, a weighing) |
| `bounce` | Something hits a wall or another object |

Most of this comes for free. `onTap` buttons play `select`; `createLives`
plays `life-lost` when a paw is spent; `land` and `landInTurn` play the
verdict of each landing; `placeable`, `sortableList`, `orderGame` and
`course`/`aim` play their drags, drops, nudges and shots. The demo in the
how-to-play intro is always silent. A game adds a verdict where it judges a
move: `playSound(hit ? "correct" : "wrong")`. Cues sent in the same moment are
batched, and a verdict stands in for the tap and spent try that came with it,
so a right answer never sounds like a lost life.

Rules: sound only repeats what the screen already shows (many players are
muted or hard of hearing), the host's results sheet plays the win and loss
stingers (games never do), and the host caps a game at 10 cues a second.
Biscuit Beat is the one game with its own audio: it follows the player's
switch with `soundEffectsOn` / `onSoundChange` and pauses the theme with
`setHostMusic("off")` while its beat plays.

## Sandbox gotchas

- **No `<form>` submission.** The iframe has no `allow-forms`, so the browser
  blocks form submits before your handler runs. Use a button and an Enter-key
  listener instead.
- **Copy arrays before saving them into state.** If live UI state is pushed
  into `State`, later edits silently rewrite history.

`games/odd-one-out` (Odd One Out) is the reference implementation for the
contract and the game-kit how-to-play intro; `games/shelf-esteem` shows a game
with more than one kind of move.
`games/common-thread` is the simplest typed-guess game.

## Content: `src/content.ts`

Mewtex writes a new payload for every day a game plays, and a game may come
back on many days. So every game exports, from a DOM-free `src/content.ts`:

```ts
export interface Puzzle { /* the payload */ }
// Throws on anything malformed; the game, assemble and mewtex check all use it.
export function parsePuzzle(raw: unknown): Puzzle;
// What makes two puzzles of this game "the same". assemble rejects a payload
// whose answer, or whose options, repeat an earlier day of this game.
export function contentKeys(p: Puzzle): { answer: string; options: string };
// Optional, for games whose fairness needs simulation (physics layouts):
// returns problems; empty means the puzzle is good enough to ship.
export function qualityProblems(p: Puzzle): string[];
```

Rules:

- **All content lives in the payload.** No built-in puzzle banks, eras or
  seeds; nothing about the day's content is hard-coded in the bundle. The demo
  in `src/demo.ts` uses its own made-up content.
- **Generic copy.** The game's `tagline`, `rules` and intro describe the
  mechanic, not one day's subject ("milestones", not "pop culture"). A day can
  give a puzzle its own `tagline` in its day file.
- `answer` is what the player has to find (the hidden word, the order, the
  number). `options` is the content they see (the clues, the items, the board).
  Normalize nothing yourself: core lowercases and trims the keys.
- Put the limits (counts, ranges, minimum spacing, answer reachable) in
  `parsePuzzle`, with tests, so a bad payload fails at `pnpm assemble`, long
  before a player opens it.

## Units of measure

Players see measurements in their own units: the host picks metric or
imperial from their region (the US, Liberia and Myanmar get imperial; the UK
gets miles and mph, metric otherwise) and they can switch in their profile.
The choice reaches games as `init.units`; `onUnitsChange` hears a change.

- **Content stores canonical metric numbers with a unit code**, never a
  formatted string: `{ "value": 8849, "unit": "m" }`, not `"8,849 m"`. The
  codes are `METRIC_UNIT_CODES` in `@purrhaps/sdk/units` (`mm`, `cm`, `m`,
  `km`, `g`, `kg`, `t`, `°C`, `mL`, `L`, `m/s`, `km/h`, `km/s`, `m²`, `km²`,
  `ha`). Other units (`"bones"`, `"days"`) are counts and show as written.
- **Show quantities with `formatQuantity(value, unit, units)`.** It converts
  and rounds sensibly (1,000 km is `621 mi`) and leaves metric values as
  written. Text that names the unit uses `{unit}` (`"How tall is it, in
  {unit}?"`), filled in by `nameUnitIn`.
- **Score in canonical units.** A number the player types goes back through
  `toCanonical` before it is checked or saved, so results compare worldwide
  and a saved board survives a change of units. Orderings never change, only
  what is shown. Keep share text free of units.

```ts
import { currentUnits, onUnitsChange } from "@purrhaps/sdk/game";
import { formatQuantity } from "@purrhaps/sdk/units";

label.textContent = formatQuantity(puzzle.height, "m", currentUnits()); // "29,030 ft" in the US
onUnitsChange((units) => redraw(units));
```

## Registering it

1. `package.json` needs a `purrhaps` block (`id`, `title`, `tagline`,
   `rules`, `maxTries`, and optional `"lives": false` when every round is
   played with no lives pool) and a `build` script that writes `dist/index.html`.
   The `tagline` (one line, ≤ 140 chars) appears on the landing page; `rules`
   appear in the game page's help dialog.
2. The bundle is published at `games/{id}/{version}/`, where version comes from
   `package.json`. **Bump the version on every change once it is live.** Old
   manifests point at old versions.
3. Add it to the ledger as `testing` (see `docs/game-ledger.md`). That puts
   it in Mewtex's pool: `pnpm mewtex status` lists it as eligible, and the
   `mewtex-daily` skill writes its puzzles into upcoming days (three games a
   day, from three different mechanic families). To try it in a specific
   day, write the day with that skill; don't add a game-specific queue file.
   See `docs/content.md`.
4. **Ship three levels.** Add `content/levels/<id>.json` with at least three
   levels (ids `l1`, `l2`, `l3`, easiest first; see `docs/content.md`),
   each a fresh payload that shares no answer or content with any daily
   puzzle. The random spin on the home page plays them, and
   `pnpm mewtex check` fails for a testing, live or fix game without them.
   Then run `pnpm free-games`: new levels join the days' free random games.
5. Test `parsePuzzle`, `contentKeys` and any `qualityProblems` in
   your tests (`src/*.test.ts`), and test your rules against every scheduled payload
   by globbing `content/daily/*.json` and picking the puzzles with your `game`
   id, plus your `content/levels/<id>.json`, as existing games do. In e2e specs, find a game through the published
   catalog (`findGame` / `serveAsToday` in `apps/web/e2e/queue.ts`), never by
   a hard-coded day or slot.

Keep game rules in a DOM-free module (like `games/odd-one-out/src/logic.ts`) with
Vitest tests next to it.

## Game QA checklist

Verify every item before publishing a new game or bumping an existing game's version:

- [ ] **Animated intro & reopen:** fresh puzzle opens on `showIntro()` demo; resuming/reopening skips it; `How to play` button (≥ 44×44px, SVG play icon) reopens it anytime.
- [ ] **No emoji outside share text:** zero emoji (and no `PAW`/`SHARE_EMOJI` imports) in UI buttons, tabs, headings, `scoreLabel`, rules, taglines, intros, demos, reviews, CSS, HTML, or `content/daily/*.json` — SVG/CSS only (`pnpm lint:emoji` passes).
- [ ] **Plain gameplay language:** buttons, rules, status lines, and counters use plain action words (`Submit`, `Check`, `Guess`, `Lock in`, `Next`, `Undo`; `"3 tries left"` / `"lives left"`) with no cat jargon hiding the mechanic (no `"Pounce"` action buttons, no `"paws"` alone for lives in text). Cat flavour lives in titles, Mewtex lines, intro character lines, results flavour text, and `shareBody`.
- [ ] **Consistent tier colours:** any score tier shown in UI/reviews uses `--pp-tier-*` / `--pp-tier-*-text` or `tierColor(tier)` from `@purrhaps/theme`.
- [ ] **Standard interactions:** ordering/ranking uses drag-to-reorder with live reflow (no tap-to-swap) plus 44px up/down or keyboard fallback; aim/physics uses drag-to-aim + fine-tune controls; picks use single tap with clear selected state; one-tap submit (confirm only if irreversible).
- [ ] **Right and wrong:** every right/wrong in the UI (trackers, reveals, review rows) uses the verdict marks from `@purrhaps/game-kit`: purple paw, red X, amber ~ for close, plus the word where there is room. Never colour alone, never a dark or blacked-out box for wrong.
- [ ] **Results review:** after finishing and when reopening a finished puzzle, the game displays the player's answers vs. the correct answers/outcomes (where relevant).
- [ ] **Complete scoring payload:** `client.complete()` sends `outcome`, `tries` (`1..maxTries`), a one-number `scoreLabel` from `@purrhaps/play/labels` (≤ 80 chars, no puzzle number or title), integer `score` (`0..100`), `perfect` boolean, and a cat-themed, spoiler-free `shareBody` (≤ 600 chars).
- [ ] **Open-ended puzzles:** no limit on moves, every solve scores through `openSolveScore`, "Show answer" is there and confirms in place, a very long solve still sends a valid result and share card, and the board survives a reload.
- [ ] **Score ladder:** the result comes from `grade()`; every loss scores 0; the clear line sits just above the chance line and the rules state it; `src/ladder.test.ts` passes (`describeLadder`); `pnpm lint:scoring` passes. Partial success that random play can't reach is Cleared, never Knocked off.
- [ ] **Share line:** `<tier square> <Title> · <scoreLabel>` reads cleanly in the shared day, reveals no answers, and has no awkward `X/1`; `shareBody` is spoiler-free too.
- [ ] **Reload & state safety:** `saveState()` runs after every meaningful move with cloned arrays; mid-game reload resumes cleanly; post-completion reload restores the review view and calls `complete()` again.
- [ ] **Sandbox, theme & 320×560 fit:** validates `init.puzzle` and `savedState`; no `<form>` submit or remote assets; `@purrhaps/theme` tokens + deterministic `pickLine()`; ≥ 44×44px touch targets; zero horizontal overflow at 320×560; respects `prefers-reduced-motion`.
- [ ] **Keyboard-open layout** (games with a text field): at 390×844 with a 300px keyboard (`KEYBOARD_GAMES` in `e2e/keyboard.spec.ts`), the field, its button and the `data-keyboard-context` clue all fit above it; the compact layout lives under `:root[data-pp-keyboard]`.
- [ ] **Pre-ship mobile checklist:** every box in the skill's `references/mobile.md` passes at 320×560 and 390×844 (and 360 wide).
- [ ] **One scrolling page:** no `overflow: auto/scroll` containers, no fixed-height `html`/`body`/root (`100%`/`vh`/`dvh`; use `--pp-viewport-height`/`--pp-vh`), no fixed or sticky bars, scrolling only through `scrollPage`/`revealInPage`; at 320×560 the frame never scrolls inside (`e2e/page-scroll.spec.ts` shows how to check).
- [ ] **Content contract:** `src/content.ts` exports `parsePuzzle` and `contentKeys` (plus `qualityProblems` if fairness needs simulation); copy is generic; `pnpm mewtex check` passes.
- [ ] **Three levels:** `content/levels/<id>.json` has at least three fresh levels (stable ids `l1`–`l3`, easiest first) that pass `parsePuzzle`, the quality gate and the difficulty sims; the game plays from `/spin/?game=<id>&level=l1`.
- [ ] **Sound:** verdicts play `correct` / `close` / `wrong` where the game judges a move; drags, picks and lives use the game-kit helpers (or call `playSound` the same way); no audio of its own (`pnpm lint:audio` passes); everything a sound says is also on screen.
- [ ] **Tests & version bump:** DOM-free rules & scoring edge cases (threshold boundary, `perfect`, loss) tested in `src/logic.test.ts`; live game edits bump `package.json` `version`; `pnpm check` and `pnpm e2e` pass.
- [ ] **Game ledger:** not a remake of a cut or rejected game in `docs/game-ledger.md`; its standing rules and lessons are applied; its `docs/game-ledger.json` entry is current (`pnpm ledger`).
