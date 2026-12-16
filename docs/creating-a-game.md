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
import { connectToHost } from "@purrhaps/sdk/game";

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
follow the Purrhaps style below.

## Purrhaps style

Every game is cat-themed. Depend on `@purrhaps/theme` and:

- **Look.** `import "@purrhaps/theme/tokens.css"` (Vite inlines it and the font
  into your bundle) and build from its variables: `--pp-cream` background,
  `--pp-ink` text and outlines, `--pp-outline` / `--pp-shadow` for the sticker
  look, `--pp-font`. Don't introduce other palettes or fonts.
- **Marks.** Right / close / wrong states use `--pp-hit` (purple),
  `--pp-near` (tangerine) and `--pp-miss` (lilac), and the share grid uses
  `SHARE_EMOJI` (🟪 🟧 ⬛) when that fits the game.
- **Lives.** Show tries as paw lives (`PAW_SVG`), spent ones faded.
- **Voice.** Mewtex (the mascot, a cat-shaped computer) wrote the game and is
  talking to the player: smug while they struggle, a sore loser when they win.
  Frame mechanics in cat terms (guesses are pounces, tries are lives). For the
  end-of-game message use `pickLine("won" | "lost", puzzleNumber)`, never a
  random pick. Other line kinds (`dare`, `watch`, `lowLives`, `lastLife`, …)
  are in `packages/theme/src/voice.ts`.
- **Mascot.** `mascotSvg(mood)` draws Mewtex (`smug`, `won` = grumpy,
  `lost` = gloating, `napping` = compiling, `error`) if the game wants it on
  screen. The host already shows Mewtex on the landing page, watching from the
  game page's top bar (it reacts to `reportGuess`, so call it after every
  guess), and in the results dialog.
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
a short video (play/pause, chapters, replay) and shows Mewtex's dare for the
day. Don't ship recorded video: it can't be fetched from the sandbox, bloats
the single-file bundle and drifts from the real UI. Keep demo puzzles
different from the real one.

Import `@purrhaps/game-kit/kit.css` after the theme tokens. It also makes the
`hidden` attribute win over your own `display` rules.

## Sandbox gotchas

- **No `<form>` submission.** The iframe has no `allow-forms`, so the browser
  blocks form submits before your handler runs. Use a button and an Enter-key
  listener instead.
- **Copy arrays before saving them into state.** If live UI state is pushed
  into `State`, later edits silently rewrite history.

`games/word-hunt` (Pounce) is the reference implementation for the contract;
`games/tip-the-scale` and `games/rule-breaker` show games with more than one
kind of move (each move costs a life).

## Registering it

1. `package.json` needs a `purrhaps` block (`id`, `title`, `tagline`,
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
