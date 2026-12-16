# Build recipe

The contract (SDK messages, result fields, Game Standard) is in
`docs/creating-a-game.md`. This is the practical recipe and the traps we hit.

## Pick a base

| The mechanic is… | Use |
| --- | --- |
| Order / rank items with partial credit | `orderGame()` from `@purrhaps/play` (drag-to-reorder, review, scoring hooks) |
| Shots on a course (aim + power physics) | `course()` + `aim()` from `@purrhaps/play`, but read the depth case studies first |
| Anything else | Custom `main.ts` with `@purrhaps/sdk/game` + `@purrhaps/game-kit` (see Tip the Scale, Rule Breaker, Common Thread) |

`@purrhaps/play`'s `start()` expects `puzzle.seed === puzzleNumber`. Seed-based
games generate their puzzle in the bundle; custom games take their puzzle from
the payload. Prefer the payload for anything authored or fact-based, so content
can be validated and reviewed without reading game code.

## Files

```
games/<id>/
  package.json        name @purrhaps/game-<id>, version, purrhaps block, build/typecheck/test scripts
  index.html          <main id="app"><p class="loading">Loading…</p></main> + module script
  vite.config.ts      copy from an existing game (vite-plugin-singlefile)
  tsconfig.json       extends ../../tsconfig.base.json, types: ["vite/client"]
  src/logic.ts        DOM-free rules: Puzzle, validator, State, restoreState, moves, status, resultOf, shareBody
  src/logic.test.ts   rules, scoring boundaries, restore, scheduled-content check
  src/difficulty.test.ts  bot simulations (templates/difficulty.sim.test.ts)
  src/view.ts         render functions shared by the game and the demo
  src/demo.ts         INTRO: title, tagline, rules, demo steps
  src/main.ts         wiring: connectToHost, intro, input handling, render, complete
  src/style.css       game styles from --pp-* tokens
content/daily/<id>.json  { "game": "<id>", "queued": "<UTC now>", "puzzle": { … } }
```

Copy the scaffolding files from the most similar existing game, then run
`pnpm install` so the workspace links the new package.

`package.json` `purrhaps` block: `id` (lowercase slug, matches the folder),
`title`, `tagline` (≤ 140 chars, one line, the landing-page pitch), `rules`
(plain text for the host help dialog, consistent with the intro), `maxTries`
(1–100, set from the Strong bot's median plus margin).

## logic.ts rules of thumb

- **Validate the puzzle completely** (`isValidPuzzle` / `puzzleProblem`
  returning a reason). Check internal consistency, not just types: examples
  agree with the rule, values are distinct where order matters, links contain
  their clue and answer. Reject anything that would make the puzzle unfair.
- **State is plain JSON**: arrays of moves, not derived data. Derive everything
  (marks, bounds, status) from `puzzle + state`.
- **`restoreState(saved)`** sanitizes every field and caps at `maxTries`; never
  trust saved state (it round-trips through the host's storage).
- **`resultOf(state)`** returns the full `CompleteResult` (`outcome`, `tries`,
  `scoreLabel`, `score`, `perfect`, `shareBody`) or null while playing. Test
  the tier boundaries.
- Don't import DOM, CSS or `?raw` assets that tests can't load into
  `logic.ts`; keep those in `view.ts`/`main.ts`.

## main.ts skeleton

```ts
connectToHost<unknown, State>()
  .then(async ({ init, client }) => {
    if (!isValidPuzzle(init.puzzle)) return client.reportError("<Title> received an invalid puzzle.");
    const state = restoreState(init.savedState, init.maxTries);
    if (state.moves.length === 0) await showIntro({ ...INTRO, puzzleNumber: init.puzzleNumber });
    start(init.puzzle, init.puzzleNumber, init.maxTries, state, client);
  })
  .catch((err: Error) => app.replaceChildren(el("p", "kit-message", err.message)));

function commit(move: Move) {
  state.moves.push(structuredClone(move));  // never push live UI arrays
  client.saveState(state);
  client.reportGuess(state.moves.length);   // Mewtex reacts to this
  render();
  const result = resultOf(state, puzzle, maxTries);
  if (result) setTimeout(() => client.complete(result), 900); // let the reveal finish
}
// After the first render: if restored state is already finished, call client.complete(result) again.
```

Put the `introButton()` ("▶ How to play") in the game's top area.

## Sandbox traps (all hit in real games)

The iframe is `sandbox="allow-scripts"` only, with an opaque origin.

| Trap | Symptom | Fix |
| --- | --- | --- |
| `<form>` submission | Enter / submit does nothing (Fat Cat, Common Thread) | No `<form>`: a button + `keydown` Enter handler |
| `alert` / `confirm` / `prompt` | Silently blocked | In-game UI only |
| `localStorage`, cookies | Throws / unavailable | `client.saveState()` |
| Remote assets, fonts, `fetch` | Blocked / CORS | Inline everything (Vite single-file); no CDNs. The brand font comes from the host in `init` |
| Saving live arrays | Later UI edits rewrite earlier moves; a game ended itself (Rule Breaker) | `structuredClone` / spread on commit |
| `[hidden]` vs `display: flex` | Hidden panels still show (Tip the Scale, Rule Breaker) | Import `kit.css` (it forces `[hidden]{display:none!important}`) |
| Default UI state is invalid | Test button disabled on load because the default tile was an example (Rule Breaker) | Derive defaults from the puzzle (first valid option) |
| UI state not cleared after a move | Scale snapped back to level and hid the result (Tip the Scale) | Decide explicitly what the board shows after each commit |
| Keyboard handlers during the intro | Typing reaches the game under the intro | `showIntro` stops key events; register game listeners after it resolves |
| `Math.random()` in content or copy | Different text on reload | Seeded choice from `puzzleNumber` |

## Registering and scheduling

1. `pnpm install`, then `pnpm --filter @purrhaps/game-<id> build` and check the
   bundle size (aim < 60 kB, about 20 kB gzipped; the font is not in it, the
   host sends it). A big bundle slows every player's first tap.
2. Add `content/daily/<id>.json` with `"queued"` set to the current UTC time
   (`date -u +%Y-%m-%dT%H:%M:%SZ`). The day is assigned automatically: the
   queue is numbered from #1 in `queued` order, so the game lands after every
   game already queued (`pnpm assemble` prints where). Never hand-number a
   day, change `queued`, or reuse an id. Every queued day is published on deploy
   right now.
3. In e2e, look the game up by title or id through the catalog (`entryFor()`
   / `openGame()` in `apps/web/e2e/queue.ts`); never hard-code its day or a
   game count.
4. Changing a game that's already live: bump `version` (published bundles are
   immutable and old manifests point at old versions).
