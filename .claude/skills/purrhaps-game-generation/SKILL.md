---
name: purrhaps-game-generation
description: Use when designing, generating, building or reviewing a new Purrhaps daily game (anything under games/ plus its content/daily puzzle), or when judging whether a proposed game idea is original, deep enough and fun enough to ship. Covers the originality/legal gate, the depth and difficulty bar with bot simulations, intuitive direct-manipulation interactions, theme and Mewtex integration, the how-to-play intro, scoring, content validation, testing and scheduling.
---

# Purrhaps game generation

Purrhaps ships **three puzzles a day**, written by Mewtex from a pool of
games. Each game is a sandboxed single-file bundle; each day hands it a new
puzzle payload with a new answer (the `mewtex-daily` skill writes the days). This skill is
the end-to-end recipe for producing one that is **original, deep, intuitive and
verified**. It was written from what went wrong and right in the first fourteen
games; the case studies in the references are real.

The contract (SDK, scoring fields, Game Standard, QA checklist) lives in
`docs/creating-a-game.md`. Read it first; this skill does not repeat it. It adds
the judgement calls that doc can't encode, and the gates that stop weak games
before anyone builds them.

## The five non-negotiables

1. **Original, and safe to publish.** Not recognizably someone else's game,
   and nothing that could get us sued. Pounce was Wordle in different paint,
   and the 2026-12-16 review found five more clones (Fat Cat was Costcodle's
   exact rules) plus three risky titles, all findable with one web search.
   Every concept gets a **prior-art search** and **title clearance** before
   anything is built. → `references/originality-and-legal.md`
2. **Deep.** A daily puzzle is a few minutes of real thinking with a skill
   ceiling, not a two-second toy. One random Ricochet shot wins 30% of the
   time; a "point roughly at the cup" bot clears One Under 65% of the time.
   Both fail this bar. → `references/depth-and-difficulty.md`
3. **Intuitive.** The input matches the mental model: things that move are
   dragged to where they go. Tip the Scale's "tap a shape to cycle off → left →
   right" should have been drag-onto-the-pan. → `references/interaction.md`
4. **Simple rules, hard thinking.** A new player understands the whole game
   from two or three plain sentences, with no new system to learn; the
   challenge is working out the answer, not learning the rules. On 2026-12-19
   the user cut all eight games of a batch (a made-up grammar, juggling
   siteswaps, pads on beat cycles, a secret alphabet, sightline geometry)
   with "ALL of these new games suck. The rules are way too complex." Every
   one of them had passed the bot depth gates: **depth numbers do not prove a
   game is understandable.** Classic puzzle shapes are the model: pour to an
   exact amount, flip a stack into order, balance a seesaw.
   → `references/depth-and-difficulty.md` ("Simple rules, hard thinking")
5. **Verified.** Rules, content, difficulty and the real UI are all tested, and
   the numbers are reported. → `references/testing.md`

Theme and Mewtex rules: `references/theme-and-mewtex.md`.
Phones (keyboard, dragging, scrolling, fit) and the pre-ship mobile checklist:
`references/mobile.md`.
Accessibility (WCAG 2.2 AA: names, announcements, keyboard, screen readers,
contrast, reduced motion) and its pre-ship checklist: `references/accessibility.md`.
Build recipe and sandbox traps: `references/build.md`.

## Workflow

Work through the phases in order. **Each gate is a hard stop**: if a gate fails,
go back and change the design; don't paper over it in the UI.

### Phase 0: Set up and survey

- **Use your own git worktree** (`git worktree add ../<repo>-<game> -b feature/<game> origin/main`).
  Several agents and people work in this repo at once; the shared checkout can
  switch branches under you mid-task.
- Read `docs/creating-a-game.md`, `AGENTS.md` and `docs/content.md`.
- Read `docs/game-ledger.md` first: never re-pitch a `cut` or `rejected` game
  (even renamed or re-themed) and apply its standing rules and lessons. Add a
  `building` entry to `docs/game-ledger.json` when you start, and a `rejected`
  entry with the user's words for any brief they pass on (`pnpm ledger`).
- Survey what exists so you don't duplicate it:
  ```sh
  for p in games/*/package.json; do node -e 'const p=require("./'$p'");console.log(p.purrhaps.id.padEnd(16),p.version.padEnd(7),p.purrhaps.title.padEnd(16),p.purrhaps.tagline)'; done
  grep -H '"queued"' content/daily/*.json | sort -t'"' -k4 | tail -5   # last games in the queue
  ```
  Note the mechanic family of each recent game (ordering, estimation, deduction,
  word, spatial, physics…). Avoid repeating a family within ~5 days of itself
  (Purrecedence and Time Warp are both "put things in order").

### Phase 1: Concept brief and gates

Write a brief with `templates/design-brief.md` for **two or three** candidate
concepts, then score each against the gates:

| Gate | Pass condition | Reference |
| --- | --- | --- |
| **Originality and legal** | Passes the 8-question clearance test, including a prior-art web search (no existing game shares the core loop; three closest games linked in the brief) and title clearance (web + trademark classes 9, 28, 41). Own name, numbers and look. | originality-and-legal |
| **Simple rules** | The full rules, as the player reads them, fit in **three short sentences (about 40 words)** with no exceptions, modes, timing cycles, invented vocabulary or hidden mechanics to learn. A stranger told only those sentences could make a legal first move. Write the three sentences at the top of the brief; if you can't, drop the concept. Judged **before** depth: deep but complex is a fail. | depth-and-difficulty |
| **Depth** | Core loop involves inference or planning; ≥ 4 meaningful decisions; target 2–6 minutes; core mechanic is *necessary* (a bot that ignores it must do much worse). | depth-and-difficulty |
| **Interaction** | Every action is one gesture that matches the mental model (drag things to places, tap to pick, type only for words/numbers). No mode cycling. | interaction |
| **Phone fit** | The board, the control and its feedback fit a 320×560 screen together; a typed answer fits above a 300px keyboard with its clue; drags don't fight page scrolling. Sketch the 320px screen and the keyboard-open screen in the brief. | mobile |
| **Daily fit** | Puzzle content lives in the payload and can be validated; one day = one complete puzzle; spoiler-free share card possible. | build |
| **Scoring** | Maps cleanly onto one of the three scoring models and the score ladder: Knocked off only at or below the chance line (what random play gets), partial success above it Cleared. | `docs/creating-a-game.md` ("The score ladder") |

Present the briefs to the user and get a pick (or approval) before building,
unless they've told you to proceed. Say which gates are borderline and why.

### Phase 2: Rules first, then prove the difficulty

Before any UI:

1. Write the DOM-free rules in `games/<id>/src/logic.ts`: puzzle type +
   validator, state type + `restoreState`, move application, status, scoring
   (`scoreLabel`/`score`/`perfect`/`shareBody`). The result spreads
   `grade({ score, perfect })` from `@purrhaps/play/grade`: never set
   `outcome` yourself, and every loss scores 0.
2. Write a **solver** (or optimal/greedy strategy) and **bots**:
   random, naive, "ignores the core mechanic", and strong.
   Use `templates/difficulty.sim.test.ts`.
3. **Gate on the numbers** (targets in depth-and-difficulty): random bot is
   Knocked off at least 90% of the time (measure what it scores: that is the
   chance line, and the clear line goes just above it), naive bot rarely
   reaches Good, mechanic-ignoring bot is clearly worse than the
   strong bot, strong bot wins with lives to spare (fair), and there's a wide
   spread of outcomes between them (rankable).
4. If a target fails, change the rules (feedback richness, lives, puzzle
   generator), not the UI. Tip the Scale's per-shape answer feedback let a bot
   win in ~3 guesses without ever weighing: the fix is less informative answer
   feedback, not a nicer scale.

### Phase 3: Content

- Put everything that defines a puzzle in the payload, not hard-coded in the
  bundle: the game will be handed a new payload every time it plays. Define it
  in `src/content.ts` (`parsePuzzle`, `contentKeys`, optional
  `qualityProblems`; see "Content" in `docs/creating-a-game.md`), and keep
  the tagline, rules and intro generic.
- Make sure Mewtex can write **many** good puzzles for it, not just one: if
  you can't sketch three more payloads with different answers, the game won't
  last.
- **Ship three levels by default.** Write `content/levels/<id>.json` with at
  least three fresh levels (`l1`, `l2`, `l3`: approachable, typical, hard)
  for the home page's random spin. They pass `parsePuzzle`, the quality gate
  and your difficulty sims, and share no answer or content with any daily
  puzzle or each other (see "Levels" in `docs/content.md`; levels live in the private
  content repo, so commit them inside `content/`, push, then `pnpm content:bump`).
- Facts must be **verifiable and stable**: cite a source in the payload where
  players will see it (Fat Cat shows NASA). Prefer quantities that don't
  change (opening years, distances) over ones that do (prices, populations).
- Word/association content needs a uniqueness check: try to break your own
  puzzle by finding a second valid answer. Common Thread's validator also
  checks every link actually contains its clue and the answer.
- Generated content must be validated by the game's own validator, and a test
  must load the scheduled file (see testing).

### Phase 4: Build the game

Follow `references/build.md`:
- Prefer `@purrhaps/play` (`orderGame`, `course`, `start`) when the mechanic
  fits; otherwise a custom `main.ts` with `@purrhaps/game-kit`.
- Interactions per `references/interaction.md`; phones per `references/mobile.md`
  (build at 320px first, not desktop).
- Theme, Mewtex, intro demo and results review per `references/theme-and-mewtex.md`.
- Accessibility per `references/accessibility.md`: named controls, one polite
  status region for each commit's outcome, a keyboard path for every drag,
  meaning never by colour alone.
- Sound per "Sound" in `docs/creating-a-game.md`: `playSound("correct" | "close" | "wrong")`
  where the game judges a move; the game-kit helpers cover taps, drags and lives.
  Never open an `AudioContext`.
- Typed answers: a keyboard-open layout per "Typing on a phone" in
  `docs/creating-a-game.md` (mark the clue `data-keyboard-context`, compact
  under `:root[data-pp-keyboard]`, add the game to `KEYBOARD_GAMES` in
  `apps/web/e2e/keyboard.spec.ts`), and never change the layout on
  `pointerdown` (see `references/mobile.md`).

### Phase 5: Test and validate

Run everything in `references/testing.md` and keep the evidence:
- unit tests for rules and scoring boundaries; content-file test
- `src/ladder.test.ts` with `describeLadder` from `@purrhaps/play/testing`
  (blank, chance, scrape, solid, perfect, steps); `pnpm lint:scoring` passes
- difficulty simulation test (committed, so a rules change can't silently
  break the difficulty)
- e2e in `apps/web/e2e/`: intro → win, intro → loss, mid-game reload resumes
  (no intro), finished reload shows the review and re-reports
- the pre-ship mobile checklist in `references/mobile.md`, with a
  `FINISHED_BOARDS` recipe so `mobile.spec.ts` audits the review
- the pre-ship accessibility checklist in `references/accessibility.md`:
  `a11y-games.spec.ts` (axe on intro, play and review) passes, plus one
  keyboard-only round in the game's spec
- scripted visual playthrough with screenshots at 320×560, 360×740 and 390×780 using
  `scripts/playthrough.mjs`, and **look at every screenshot** (not the
  Playwright MCP browser: it renders game frames about 640px wide)
- `pnpm check` and `pnpm e2e` both green

### Phase 6: Register, schedule, hand off

- `package.json` `purrhaps` block (`id`, `title`, `tagline` ≤ 140, `rules`, `maxTries`).
- Ledger entry `testing` puts it in Mewtex's pool (`pnpm mewtex status`)
  and the random spin; `pnpm mewtex check` fails unless its three levels are
  in `content/levels/<id>.json`.
  Don't write a queue file by hand: to schedule its first puzzle, write a day
  with the `mewtex-daily` skill (three games from different families).
- e2e specs find games through the catalog (`findGame()` / `serveAsToday()`
  in `apps/web/e2e/queue.ts`); never hard-code a day, slot or count.
- Editing a live game: bump its version.
- Report to the user: the brief, gate results, **simulation numbers**,
  screenshots reviewed, test results, and anything borderline. Never claim it
  works without the evidence.

## Red flags: stop and redesign

| You notice… | It means |
| --- | --- |
| "It's like X but with cats" | Originality gate failed. Theme is paint; change the mechanic or its signature. |
| You judged originality from memory | Not done. Run the prior-art searches and record the links. |
| A search finds a game with the same input, feedback and win condition | Clone, even on a different subject or after a restyle (Scratch Off, Fat Cat). Rework the loop or drop it. |
| Your tries, thresholds or grid match another game's | Copied rules. Pick numbers from your own difficulty simulation. |
| The title is a common phrase, a famous name or contains a company's mark | Title risk (Six Degrees, Curiosity, CoStar). Pick a coined title and clear it. |
| The bundle carries its own puzzle (a bank, a seed, a fixed board) | Not a daily puzzle. Put the content in the payload. |
| A single action decides the outcome | Too shallow (Ricochet). |
| Random or "roughly right" play wins often | Too easy (One Under). |
| A bot that skips the core mechanic does as well | Feedback leaks; the mechanic is decoration (Tip the Scale answers). |
| Players tap the same thing repeatedly to set a value | Wrong interaction; use drag, a slider or a direct pick. |
| The rules need a fourth sentence, a "but", or a worked example to make sense | Too complex. Cut rules until three sentences cover everything, or drop the concept. |
| The game has its own vocabulary, timing cycle or invented system to learn | Too complex, however good the bot numbers are (the 2026-12-19 cuts). |
| You need a paragraph to explain one control | Interaction isn't intuitive; redesign it. |
| The answer box, its button and the clue can't share the screen above a keyboard | The typed layout won't work on a phone; plan the keyboard-open layout or change the input. |
| You reached for `vh`, `overflow: auto`, `position: sticky` or `scrollIntoView` | Phone bug in waiting; see `references/mobile.md`. |
| A control works only by dragging, or its meaning is only a colour | Accessibility gap; add the keyboard and tap path and a shape or word (`references/accessibility.md`). |
| Share text reveals the answer | Spoiler; fix `shareBody`. |
| A fact has no source or changes yearly | Content risk; pick another fact. |
