# Creating a game

A game is a folder under `games/` that builds to **one self-contained
`index.html`**. It runs inside a sandboxed iframe with an opaque origin, so:

- it has **no** access to `localStorage`, cookies, or the host page. Persist
  state with `client.saveState()` instead;
- fetching other files needs CORS. Inline everything (see `vite-plugin-singlefile`
  in `games/word-hunt/vite.config.ts`);
- it must not load third-party scripts, trackers, or remote assets.

## Contract

```ts
import { connectToHost } from "@dg/sdk/game";

const { init, client } = await connectToHost<MyPuzzle, MyState>();
// init.puzzle       – the manifest's `puzzle` payload (validate it!)
// init.maxTries     – tries allowed
// init.savedState   – what you last passed to saveState(), or null
// init.puzzleNumber

client.saveState(state);           // after every change worth keeping
client.reportGuess(triesUsed);     // after each guess
client.complete({                  // once, when the game ends
  outcome: "won" | "lost",
  tries,                           // 1..maxTries
  shareBody,                       // spoiler-free, ≤ 600 chars (e.g. emoji grid)
});
client.reportError("message");     // fatal problems
```

If the game is restored in a finished state, call `complete()` again. The host
keeps only the first result per puzzle, and this covers the player leaving
before it was recorded.

The host owns everything around the game: the header, rules dialog, stats,
streaks, share text and the countdown. The game draws only its own screen and
should fill the frame (`height: 100%`) at sizes from about 320×560 up, and
match the site's light paper theme (see the colour variables in
`games/word-hunt/src/style.css`).

## Registering it

1. `package.json` needs a `dailyGuesser` block (`id`, `title`, `tagline`,
   `rules`, `maxTries`) and a `build` script that writes `dist/index.html`.
   The `tagline` (one line, ≤ 140 chars) appears on the landing page; `rules`
   appear in the game page's help dialog.
2. The bundle is published at `games/{id}/{version}/`, where version comes from
   `package.json`. **Bump the version on every change once it is live.** Old
   manifests point at old versions.
3. Schedule it on **one** day: add `content/daily/<n>.json` with
   `{ "game": "<id>", "puzzle": { ... } }`. A game is played on exactly one
   day and never scheduled again (`pnpm assemble` rejects reuse). See
   `content/README.md`.

Keep game rules in a DOM-free module (like `games/word-hunt/src/logic.ts`) with
Vitest tests next to it.
