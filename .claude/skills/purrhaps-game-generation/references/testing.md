# Testing and validation

A game isn't done until each layer below has passed **and you've looked at the
evidence**. Every bug in this list shipped or nearly shipped in a real
Purrhaps game, and each was caught by exactly one of these layers.

| Layer | Catches | Where |
| --- | --- | --- |
| 1. Rules unit tests | Wrong marks, scoring off-by-one, bad restore | `games/<id>/src/logic.test.ts` |
| 2. Content validation | Invalid or unfair puzzle files | same file, "scheduled content" block |
| 3. Difficulty simulation | Too easy, shallow, leaky feedback, unfair | `games/<id>/src/difficulty.test.ts` |
| 4. e2e (Playwright) | Wiring, intro, sandbox, scoring payload, resume | `apps/web/e2e/` |
| 4b. Mobile e2e | Overflow, small targets, keyboard covering the field, drags fighting scroll, layout shift | `mobile.spec.ts`, `keyboard.spec.ts`, your game's spec (`references/mobile.md`) |
| 5. Visual playthrough | Layout, overflow, small targets, ugly states, console errors | `scripts/playthrough.mjs` + your eyes |
| 6. Project checks | Types, all tests, full build | `pnpm check`, `pnpm e2e` |

## 1. Rules unit tests

Test the DOM-free `logic.ts` directly:

- **Puzzle validation:** accepts today's payload; rejects each malformed field
  and each inconsistency (`it.each` over bad payloads).
- **Moves and marks:** one test per feedback state, including edges (repeated
  letters, ties, exact band boundaries like 5.0% and 25.0%).
- **Status:** win on the winning move, loss exactly at `maxTries`, still
  playing before.
- **Scoring:** `resultOf` for best possible, typical win, worst win, and loss.
  Assert `score` tier boundaries (100 / 80 / 60), `perfect`, single-line
  `scoreLabel` ≤ 80 chars, and that `shareBody` ≤ 600 chars contains no answer
  text.
- **Restore:** junk, partial, wrong-typed, over-long saved state all sanitize
  without throwing.
- **Immutability:** helpers like `swap` don't mutate inputs.

## 2. Content validation

Every game's test file includes a block that loads its scheduled puzzle files
and runs the game's own validator, so a bad `content/daily/*.json` fails CI:

```ts
describe("scheduled content", () => {
  // Each day file holds three puzzles; keep the ones for this game.
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "<id>").map((p) => [file, p] as const),
  );
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => expect(isValidPuzzle(day.puzzle)).toBe(true));
});
```

Run the same checks, and the difficulty simulations, over the game's three
levels in `content/levels/<id>.json` (import the file directly), and expect
them to get harder in order.

Beyond the validator, check the content by hand and write down what you did:

- **Facts:** each value traced to a cited, authoritative source; the source
  string is in the payload.
- **Uniqueness:** for word/association puzzles, actively try to find a second
  answer; for deduction puzzles the solver confirms exactly one solution.
- **Fairness:** solvable from the information the player can obtain; the
  Strong bot wins today's payload with lives to spare.
- **Spoilers:** nothing in the tagline, rules or demo hints at today's answer.

## 3. Difficulty simulation

Copy `templates/difficulty.sim.test.ts`, write the four bots for your rules,
and run it on today's payload plus 50+ generated puzzles. The targets are in
`references/depth-and-difficulty.md`. Include the printed table in your
report. If a target fails, change the rules and rerun; don't loosen the target
without the user's agreement.

## 4. End-to-end tests

Add a test per new game in `apps/web/e2e/` (see `games.spec.ts` for the
`openDay` / `reloadAfterSave` / `verifyResult` helpers; `/play/?n=<day>` opens
any published day). The clock is pinned with
`page.clock.setFixedTime(...)`; keep it pinned.

Cover:

- **Intro:** a fresh puzzle shows `dialog` "How to play <Title>" with the
  `figure` "Demo" and Mewtex's dare; `Start` dismisses it.
- **Win path:** find the game's day with `entryFor(request, "<id>")` from
  `apps/web/e2e/queue.ts`, read the answer from its manifest
  (`/cdn/daily/<n>/manifest.json`) and play to a win using the **primary
  gesture** (drag where the mechanic is drag). Assert the results sheet
  (`results(page)` from `apps/web/e2e/results.ts`) shows the expected
  `scoreLabel` and the share text. Call `collapseResults(page)` before tapping
  the game's review on a phone: the expanded sheet rises over the game.
- **Measured drags:** the host page scrolls back to the game and refits its
  frame just after the intro closes. Before reading boxes for `page.mouse` or a
  touch drag, call `settled(page)` from `apps/web/e2e/layout.ts`.
- **Loss path:** spend every life; assert "Knocked off" and the review shows
  the truth.
- **Resume:** make one move, reload: no intro, the move is still there, lives
  are right.
- **Finished reload:** reload after finishing: review is shown and the result
  isn't recorded twice.
- **Fallback input:** the tap-to-place or keyboard path works.
- **Guard rails:** invalid moves don't cost a life (refusals, disabled buttons).
- **Mobile:** follow "Verify on real phone widths" in `references/mobile.md`:
  a `FINISHED_BOARDS` recipe in `e2e/mobile-finish.ts` (so `mobile.spec.ts`
  audits the review at 320×560 and 390×844), a `KEYBOARD_GAMES` entry for a
  typed answer, a touch drag with no inner scrollers, a scroll-holds check
  (a move that shouldn't scroll leaves `window.scrollY` alone) and the
  `layout-shift.spec.ts` budget (0.01, measured on the host page).
- **Weight:** `pnpm perf` (Lighthouse, CI-asserted) loads the heaviest game
  bundles through `/spin/` (`ROUTES` in `apps/web/perf/lighthouse.ts`). If
  your bundle becomes one of the two heaviest in `apps/web/out/cdn/games/`,
  point a route at it and keep its budget in `perf/lighthouse-budgets.json`.
- **No hard-coded days:** the queue renumbers days when games are added or
  removed, so locate games by title or id (`entryFor()` / `openGame()`), and
  derive totals from the catalog.

Locator tips: tabs are `role="tab"`; use `exact: true` for short button names
("Weigh" also matches "circle weighs 4"); toggles that clear when re-tapped
need an `aria-pressed` check before clicking.

## 5. Visual playthrough

```sh
pnpm build:games && pnpm assemble --through <n> && pnpm --filter @purrhaps/web build
node scripts/serve-static.mjs apps/web/out --port 3200 &
node .claude/skills/purrhaps-game-generation/scripts/playthrough.mjs --games <id> --out <scratch dir>   # or --days <n>
```

`<n>` is the day `pnpm assemble` printed for your game.

It screenshots the intro (early and mid-demo) and the game at **320×560**,
**360×740** and **390×780**, and flags console errors, horizontal overflow, missing intro or
replay button, and controls under 44px. Then **open every screenshot** and
also capture, with a quick Playwright script of your own, the states it can't
reach: mid-drag, each feedback state, a win, a loss and the review.

Look for:

- anything overlapping, clipped or off-screen at 320px
- hidden panels that still show (`[hidden]` overridden by `display`)
- colour-only meaning, low contrast (tangerine on tangerine)
- the board showing the wrong thing after a move (stale pans, reset selection)
- a "fits one screen" layout that no longer fits under Mewtex's 56px perch
- the demo's feedback matching what the rules would produce

Judge phone layouts only from these screenshots or e2e at real widths: the
Playwright MCP browser renders game frames about 640px wide and hides phone
bugs.

Screenshots taken right after a click can catch transitions mid-way (faded
paws, pale tiles); wait ~1s before judging colours.

## 6. Project checks

**Run e2e with `CI=true pnpm e2e`.** Without it, Playwright reuses any server
already listening on port 3100, which may be another session's build of a
different branch: tests then fail (or pass) against code that isn't yours.

```sh
pnpm check     # typecheck + unit tests (incl. content + difficulty) + full build
pnpm e2e       # needs a build; CI runs it with CI=true
```

Both must pass. Report the actual output (test counts, failures), never
"should pass".

## Report template

When handing a game to the user, include:

- the concept, the scoring model and the originality-gate answers
- the difficulty table (random / naive / skipper / strong) and any target you
  had to argue for
- content sources and how uniqueness/fairness was checked
- test results (`pnpm check`, `pnpm e2e`, counts) and the screenshots you
  reviewed, with anything that looked off
- open risks and anything borderline
