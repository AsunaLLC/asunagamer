# Theme and Mewtex

Every game looks like Purrhaps and is "written by" Mewtex. Puzzles don't have
to be about cats; the **look** and the **voice** do. The rules are in the
"Purrhaps style" section of `docs/creating-a-game.md`; this file covers the
judgement calls.

## Theme first, cats second

- **Mechanic before theme.** Design a game that's good with plain boxes and
  numbers, then dress it. A cat pun never rescues a weak mechanic, and a cat
  coat of paint never makes a copied game original (Pounce).
- **Puzzle subjects are free.** Landmarks, the Moon, words, shapes: whatever
  makes the best puzzle. Don't force cat trivia.
- **Plain words for gameplay; cat flavour in the frame.** Buttons, rules,
  status lines and counters use plain words that say what they do (`Submit`,
  `Check`, `Guess`, `Lock in`, `Next`, `Undo`; `"3 tries left"` / `"lives
  left"`). Don't hide the mechanic behind cat jargon — no `"Pounce"` on a
  submit button, and no `"paws"` as the only word for tries/lives in text (paw
  icons are fine visually). Cat flavour belongs in titles, Mewtex's lines,
  intro character lines, results flavour text (e.g. *Purrfect*, *Knocked off
  the table*) and share text.
- **Never** use existing cat characters from other brands, or real brands'
  mascots.

## Look

- Import `@purrhaps/theme/tokens.css`, then `@purrhaps/game-kit/kit.css`, then
  the game's `style.css`. Build only from the `--pp-*` variables; no new
  colours or fonts. The font itself comes from the host (`connectToHost()`
  installs it), so never inline a font file; render after connecting.
- **Sticker look:** thick ink outlines (`--pp-outline`), hard offset shadows
  (`--pp-shadow`, `--pp-shadow-sm`), rounded corners (`--pp-radius`).
  Draggable things wear the shadow; pressed/placed things lose it.
- **Marks:** clue marks on a guess (right spot / wrong spot / not there) =
  `--pp-hit` (purple) / `--pp-near` (tangerine) / `--pp-miss` (lilac). Don't
  reuse purple or tangerine for unrelated meaning next to marks (Rule
  Breaker's tangerine "selected" state hid tangerine shapes; use a purple ring
  instead).
- **Right and wrong:** whether an answer was right uses the verdict marks
  (`@purrhaps/game-kit/verdict.css`, `verdictMark`, `verdictTracker`,
  `verdictRow`): purple paw for right, red X for wrong, amber ~ for close, plus
  the word where there is room. Never colour alone, never a dark box for wrong.
  See "Showing right and wrong" in `docs/creating-a-game.md`.
- **Score tiers:** any review or UI showing a score tier uses the unified
  WCAG-AA `--pp-tier-*` / `--pp-tier-*-text` tokens (or `tierColor(tier)` from
  `@purrhaps/theme` for canvas/SVG), so Purrfect → Knocked off looks identical
  everywhere.
- **Colour is never the only signal.** Pair marks with an icon, text or
  position (✓/✗, "Within 25%", arrows) for colour-blind players.
- **Paw icons for lives** (`createLives` from game-kit, `lives()` from play),
  with plain text labels (`"3 lives left"` / `"3 tries left"`).
- **No emoji in the game UI.** Emoji render differently on every platform and
  break the sticker look; draw marks, arrows and paws as SVG. (Emoji are fine
  in `shareBody`, which is plain text.)
- **Game art is SVG built from `PALETTE` constants** (scale, tiles, shapes) so
  it stays on-brand and inlines into the single file.
- **Motion:** short, springy, purposeful (tilt, pop, reflow). Everything
  non-essential turns off under `prefers-reduced-motion`.

## Mewtex: who it is

Mewtex is a calico in round glasses with a purple scarf. It **wrote today's game** and
dares the player to beat it: smug while they struggle, a sore loser when they
win. Its moods are `smug`, `won` (grumpy), `lost`
(gloating), `napping` (compiling), `error`.

### Where Mewtex already appears (don't duplicate it)

| Place | Owner | What it does |
| --- | --- | --- |
| Landing page | host | Dare / resume / reaction bubble |
| Perch above the game | host (`Perch`, `useWatch`, `createWatch()`) | A 56px strip between the top bar and the game, counted out of the game's screen height. Every `client.reportGuess()` changes its face; lines come on the first move, at `lowLives` → `lastLife` (only when the game actually has lives), on plain guesses after a 6s cooldown, when the player naps (45s without a save or guess), wakes, or comes back to the tab, and when daily puzzles 2 and 3 open |
| Results sheet | host | `resultReaction` sulks on every win (including Cleared) and stays smug on a loss |
| How-to-play intro | game-kit (`showIntro`) | Mewtex idles beside the day's `dare` line (pass `puzzleNumber`) |

So inside the game:
- **Call `client.reportGuess(triesUsed)` after every move or round.**
  That's what makes Mewtex react; skipping it makes the watcher go quiet.
  For games without lives (every round is played), set `"lives": false` in
  `package.json` and/or pass `{ livesLeft: null }` (`client.reportGuess(round, { livesLeft: null })`)
  so Mewtex only uses neutral watch lines; for variable life costs, pass
  `{ livesLeft }`.
- Don't draw another Mewtex reacting to moves in the game; one Mewtex on
  screen is enough. `mascotSvg()` is fine for a deliberate moment (e.g. a demo
  step, or an empty state), not as a second watcher.
- No end-of-game Mewtex line, and no `scoreLabel` or tier headline: the
  results sheet beside the review already shows them. The finished screen is
  the review of the puzzle itself.

### Writing in Mewtex's voice

The game's own copy (hints, refusals, status lines) is Mewtex talking.

- **Smug programmer-cat:** confident, a little petty, computer jokes
  ("Can't parse that.", "Compiling your excuse…"), cat jokes where natural.
- **Teases the puzzle situation, never the person.** "Bold move." is fine;
  anything insulting the player isn't.
- **Never leaks the answer**, even as a joke ("Ha, it's not CHEESE").
- **Deterministic.** If you add variety, pick with a seed (`puzzleNumber +
  triesUsed`), never `Math.random()`: the same moment reads the same on every
  reload.
- **Useful first, funny second.** A refusal must still say what to do:
  "Nice try. That's a mystery tile: you have to sort it yourself."
- Line kinds that exist in `packages/theme/src/voice.ts`: `dare`, `resume`,
  `won`, `lost`, `purrfect`, `great`, `good`, `scraped`, `napping`, `error`,
  `watch`, `lowLives`, `lastLife`, `signIn`, `signedIn`. Add new shared kinds
  there rather than scattering lines across games: every line is at most 45
  characters (the 320px bubble), emoji-free and unique, and `theme.test.ts`
  enforces a minimum per kind.

## The how-to-play intro

Required for every fresh puzzle (see the Game Standard). Quality bar:

- **5–7 steps, 3–4 seconds each**, each step one idea, captioned in one
  sentence, drawn with the **game's own render functions** (shared `view.ts`)
  so the demo can't drift from the real UI.
- Show the **primary gesture** being performed (`kit-tap` ring, an item mid-drag),
  then its result.
- Show **each feedback state** once (hit / near / miss, higher / lower), with a
  caption explaining it.
- End on **how you win and how you're ranked** (lives/tries left, score).
- Use a **demo puzzle that isn't today's** and is consistent (the shown
  feedback must be what the rules would produce; compute it with `logic.ts`).
- **Rules list:** 3–4 short bullets matching the demo. The package.json
  `rules` text (host help dialog) must say the same thing.
- Test it: the intro opens on a fresh puzzle, plays, can be paused and
  replayed, and is skipped on resume.

## Results review

After the game ends (and on reopening a finished game) show what happened
against the truth: the true order with values, the secret weights next to the
last answer, every clue's link, the source of a fact. This is where a player
learns, so it's worth as much care as the play screen.

## Share card

`shareBody` is the player's bragging rights: recognisable at a glance,
spoiler-free, ≤ 600 chars, cat-flavoured (`🐾`, `SHARE_EMOJI`). It shows the
*shape* of the solve (how many tries, which marks) but never answers, item
names or values. Read it standalone: would it spoil the puzzle for a friend
who hasn't played?
