# Games accessibility audit (WCAG 2.2 AA)

December 2026. Every game under `games/` was audited by hand against WCAG 2.2 AA on the web
and on phones (VoiceOver and TalkBack touch use, keyboard, contrast, reduced motion and zoom at
320px). Each game was also run through axe-core on its intro, first screen and finished review
(`apps/web/e2e/a11y-games.spec.ts`). The bar for new games is in
`.claude/skills/purrhaps-game-generation/references/accessibility.md`.

## Summary

- **Fixed without a visible change (round 1):** names and roles, label-in-name, one polite status
  region per game for each commit's outcome, keyboard paths for every drag (Catwalk's walk,
  Slippurry's cushions, Purrcel's pieces, Purrcession's pins), focus kept on re-render with
  `preventScroll`, review headings and focus rings.
- **Fixed with the user's approval (round 2):**
  - Purrcel's tap-to-place alternative (drag unchanged) and Purrcession's button placement.
  - Contrast: dimmed text at full opacity, muted text in lilac ink.
  - Shape cues beside colour: Odd One Out's selection, Purrcel's preview, Ricochet's prints,
    Purrhop's ring, Purrlap's loops and Littermates' marks.
  - Catwalk's 44px tiles, Fat Cat's growing field, 12px Sell the Mews chart marks, "Drag or tap"
    copy, and `revealInPage` instead of `scrollIntoView`.
- **Shared, fixed in the shared packages by the site and shared session:**
  - the brand purple token (`#7454f7`) and the ink focus ring;
  - `orderGame`'s end-state announcement and focus;
  - the aim controls;
  - `placeable` focus;
  - `createLives`.
- **Accepted as is:**
  - Slippurry's 41px floor tiles (the collaborator's design).
  - Tabby's put-back by keyboard (swapping still completes the game).
  - Purrcession's tangerine close-pin line (the cards carry the mark).
  - Price Check's "$" field name.
- **Not feasible:**
  - Biscuit Beat (the rhythm pattern is visual) and Ricochet (spatial canvas physics) can't be
    played blind. Keyboard and switch players have full parity.
  - Shelf Esteem's timed look is the mechanic (2.2.1 essential exception).

Severity: critical blocks play, serious fails an AA criterion for many players, moderate fails it
in some states, minor is best practice. Status values are fixed, needs approval (then approved and
fixed in round 2 unless noted), shared and not feasible.

## Grid and path games: Catwalk, Slippurry, Purrhop, Purrflip

All fixes are non-visual only: ARIA, live regions, focus handling and keyboard. Layout, touch and pointer handlers, `touch-action` and spacing are unchanged. Visually hidden regions use the `.kit-sr` recipe (`.cw-sr`, `.lt-sr`, `.fs-sr`, or `.kit-sr` in slippurry, which imports place.css) and are appended to `body`.
Checks run: typecheck and unit tests for all 4 games (catwalk 74, slippurry 53, leap-tiles 33, flip-stack 33, all pass), plus `lint:units`, `lint:spacing` and `lint:emoji` (all pass). Brand purple: none of these games hard-codes `#7b5cff`. They use `var(--pp-purple)` / `--pp-hit`, so the token change covers white-on-purple (`.tile.cat` in leap-tiles, `.run.won` in slippurry, `.tile.lit` in catwalk: 4.82:1).

### catwalk 0.6.1 -> 0.6.2

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | axe `aria-prohibited-attr`: board cells (`div[data-cell]`, `.flap`, `.bowl`, `.lit`) and the garden had `aria-label` with no role (4.1.2) | fixed | The garden is now `role="grid"` with `role="row"` wrappers (`.garden-row { display: contents }`, so layout is unchanged) and `role="gridcell"` tiles. Each tile's label gives its row, column and contents (cat flap, bowl, paw print or grass) and its step in your walk. |
| serious | Keyboard drawing: arrow keys worked, but screen readers weren't told how, and arrows didn't reach the page in browse mode (2.1.1, 4.1.2) | fixed | Grid role (screen readers switch to focus mode). `aria-activedescendant` follows the end of the walk, so each arrow step reads the new tile. A hidden `aria-describedby` hint says: arrows step, Backspace undoes, Enter submits. |
| serious | Screen-reader touch: tiles worked only through pointerdown/move. A click alone (TalkBack double-tap, NVDA browse-mode Enter) did nothing (2.1.1, 2.5.1) | fixed | Added a `click` handler that picks a tile: step onto it or back up to it. A click that follows a pointer press is skipped (timestamp guard), so mouse and touch taps don't act twice and drag is unchanged. |
| moderate | Status: the visible message and the tile meter were both `aria-live` (double announcements). Win and loss were never announced (the message is hidden when done). Clue breaks were colour and box only (4.1.3, 1.4.1) | fixed | One hidden `role="status"` region: steps (from pointer or screen reader), refusals, "Try N broke 2 clues: row 3, column 4. 2 tries left.", "That's the cat's walk! Solved on try N." and "Out of tries...". Broken clue labels add "broken by your last walk". Clue lists are named "Tiles in each column" / "Tiles in each row". |
| moderate | Review: the real walk was shown only by a tangerine ring and line. Tile labels didn't mention it (1.1.1, 1.3.1) | fixed | Finished tiles read "step k of the cat's walk". The garden is named "The garden, showing the cat's real walk", set `aria-readonly`, and leaves the tab order. |
| minor | Try thumbnails in the log are `aria-hidden`. Only "Try N / Broke K clues" is read (1.1.1) | needs approval (optional) | (1) Leave it (the text summary is enough). (2) Add a hidden list of the try's tiles. Recommend 1. |
| moderate | Tiles are about 42x42 at 320 px wide (garden 268 px minus outline and inset, divided by 6) (2.5.8 passes at 24 px. Our 44 px house bar is missed) | needs approval | (1) Lower `.garden` `min(...)` side gutter from `100vw - 52px` to `100vw - 40px` (tiles about 44 px at 320). (2) Drop the tile inset (`.tile` padding) on narrow screens. Recommend 1. Note: the tiles aren't counted as controls by `mobile.ts`; they are gridcells, not buttons. |
| minor | Visible copy says "Drag back to undo" / "Tap Submit walk". Keyboard equivalents are only in the hidden hint (3.3.2) | needs approval (optional) | (1) Keep it. (2) Use "Undo or drag back". Recommend 1. |
| minor | Focus ring on `.garden` is purple, not the house tangerine. It passes contrast (purple 4.64:1 on paper) | not changed | Fine as is. |

### slippurry 0.2.6 -> 0.2.7 (collaborator-owned: non-visual only)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | axe `aria-prohibited-attr`: every `div[data-cell]` had `aria-label` with no role. The basket did too (4.1.2) | fixed | The room floor is `role="grid"` ("Floor") with `display: contents` `role="row"` wrappers and `role="gridcell"` tiles. The basket is `role="group"`. The room stays `role="group"` "The room..." (e2e relies on it). |
| critical | Placing cushions by keyboard was impossible: floor tiles (the `placeable` targets) weren't focusable, so a picked-up cushion could only be put down (2.1.1) | fixed | Free tiles are `tabindex="-1"` targets. Picking a cushion up by keyboard moves focus to the first free tile. Arrow keys move between free tiles, Enter/Space places (through `placeable`'s click path), Escape cancels (shared). Focus then lands on the placed cushion. Pointer and touch taps never move focus. |
| serious | No keyboard way to put a placed cushion back in the basket (2.1.1) | fixed | Delete or Backspace on a floor cushion returns it to the basket, says so, and keeps focus on it. Described in the room's hidden `aria-describedby` hint. |
| serious | Arrow keys dashed even when focus was on a cushion button. Key handlers must not fire on buttons (2.1.1) | fixed | Dashing by arrow key now needs focus on the room itself (e2e `room.press` still works). The Dash buttons are unchanged. |
| moderate | After a dash, screen readers heard the meter and the message twice, and never where the cat stopped. The finish was silent (the message is hidden when done) (4.1.3) | fixed | Removed `aria-live` from the meter (the message has the same information). A hidden polite region says "Dashed left. The cat stopped at row 3, column 5." A `role="status"` region announces "Every bowl eaten! Showing Mewtex's route, Purrfect in N dashes." |
| minor | Re-renders replaced cushion buttons, losing keyboard focus | fixed | Focus goes back to the same cushion after a render. |
| minor | No visible focus style on cushions or floor tiles | fixed | Outline only: `3px solid var(--pp-tangerine)`, offset 2px. |
| moderate | Floor tiles at 320 px are about 41 px (room 300 px over 7 columns) (house 44 px rule) | needs approval (collaborator) | (1) Accept it: 7 columns can't reach 44 px on a 300 px-wide content area without a wider room. (2) Shrink `#app` side padding so the room is 316 px (about 44 px tiles). Recommend 1 (the design is owned by the collaborator). The tiles are gridcells with `tabindex="-1"`, so `mobile.ts` doesn't count them. |
| minor | Shared: `.kit-btn` and other buttons rely on the browser's default focus ring (2.4.7 passes) | shared | Add a `.kit-btn:focus-visible` tangerine outline in game-kit. |

### leap-tiles (Purrhop) 0.1.3 -> 0.1.4

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | After a keyboard jump, the tile used becomes `disabled`, so focus fell to `body` and the player had to Tab from the top again (2.4.3, 2.1.1) | fixed | After a jump, focus moves to the first jumpable tile (or Undo). When the cat reaches the fish, it moves to the review (`tabindex="-1"`, `preventScroll`). |
| moderate | Meter and message were both `aria-live`, so each jump was read twice. Reaching the fish was silent (the message is hidden when done) (4.1.3) | fixed | The meter is no longer live (the message already says "N jumps left"). A hidden `role="status"` says "The cat reached the fish in N jumps." |
| moderate | Tile labels didn't say which tiles were visited, and the review's shortest route was purple only (1.4.1, 1.3.1) | fixed | Labels add ", visited" and ", jump k of the shortest route". |
| moderate | "Show a shortest route" hides itself, so focus was lost (2.4.3) | fixed | Focus moves to the review section (`preventScroll`). |
| moderate | Jumpable tiles are marked by a tangerine ring: 1.71:1 against the paper face (1.4.11). Tiles are also enabled (others disabled) and labelled "Jump here", so screen and keyboard users are fine | needs approval | (1) Add an ink edge inside the ring: `box-shadow: inset 0 0 0 4px var(--pp-tangerine), inset 0 0 0 6px var(--pp-ink)` (ink vs tangerine 8.91:1). (2) Darker ring `#a65800` (5.02:1 on paper). Recommend 1, which keeps the brand tangerine. |
| minor | Pre-existing `review.scrollIntoView` on "Show a shortest route" (the mobile contract bans it) | needs approval | Replace it with `revealInPage(top, bottom)` from `@purrhaps/sdk/game`. Left as is because it changes scrolling. |
| minor | The review floor is made of disabled buttons ("dimmed") (4.1.2) | not changed | Acceptable. The labels carry the route. |
| ok | Keyboard (Tab through enabled tiles), names, reduced motion (target pulse and landing removed), 44 px tiles (7x7 at 320) | n/a | Nothing to fix. |

### flip-stack (Purrflip) 0.1.3 -> 0.1.4

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | After a flip, screen readers heard nothing about the new order (the message often didn't change). The meter and message were both live, and sorting was silent (4.1.3) | fixed | One hidden `role="status"` region: "Flip 3. Top to bottom: smallest, size 3 of 6, ... biggest. 4 flips left." or "Sorted in 5 flips! ..." It also says out of scored flips and the top-box hint. The meter and message are no longer `aria-live`. |
| serious | Review strips: each mini stack was unlabelled colour bars, so it read only "Start, 1, 2, ..." (1.1.1) | fixed | `.mini` is `role="img"` named "Top to bottom: ... Flipped at the size 3 box". |
| moderate | Sorting disables the rows, so focus was lost. "Show the fewest flips" hides itself (2.4.3) | fixed | Focus moves to the review section (`tabindex="-1"`, `preventScroll`). |
| minor | Pre-existing `reviewSlot.scrollIntoView` on "Show the fewest flips" (the mobile contract bans it) | needs approval | Replace it with `revealInPage`. |
| ok | Rows are 44 px buttons with "Flip the X box and the N boxes on it" names. Focus ring present. Reduced motion skips the flip animation and transitions. Box size shows by width as well as colour | n/a | Nothing to fix. |

### Not feasible / parity notes

- **Catwalk** (draw by drag): full parity. Arrow keys draw from the end of the walk, Backspace undoes, Enter submits. A screen reader can pick tiles one by one with a double-tap or click. Picking a tile on the walk backs up to it. One tap can't skip tiles the way a fast drag fills them in; each tile has to be next to the end of the walk. That's the same rule a drag follows.
- **Slippurry** (swipe to dash, drag to place): full parity through the Dash buttons, room arrow keys, `placeable` tap/keyboard picking, and the new tile focus and Delete-to-basket. The cat's slide is announced by where it stops, not by animation.
- **Purrhop / Purrflip**: turn-based taps. No timing, so full parity.

### Round 2 (approved changes)

| Game | Item | Status | Change |
| --- | --- | --- | --- |
| catwalk 0.6.3 | Tiles at least 44 px at 320 wide | fixed | `.garden` gutter goes from `100vw - 52px` to `100vw - 42px`, and `#app` side padding from 10 px to 8 px. 8 + 22 px row clues + 4 px gap + 278 px garden + 8 = 320, so nothing overflows. Tiles are (278 - 6 outline - 8 inset) / 6 = 44 px; 360 and 390 also fit exactly, and widths over 414 are capped at 372 px. Not checked in a browser. |
| leap-tiles 0.1.5 | Jumpable ring contrast (1.4.11) | fixed | `inset 0 0 0 4px var(--pp-tangerine), inset 0 0 0 6px var(--pp-ink)`. The pulse frame is 6 px plus 8 px; the demo is 3 px plus 4.5 px. Ink vs tangerine is 8.91:1. |
| leap-tiles 0.1.5 | `scrollIntoView` on "Show a shortest route" | fixed | `revealInPage(box.top, box.bottom)` of the review, after focusing it with `preventScroll`. |
| flip-stack 0.1.5 | `scrollIntoView` on "Show the fewest flips" | fixed | `revealInPage(box.top, box.bottom)` of the review slot, after focusing the review. |
| slippurry | 41 px tiles | left (user decision) | None. |
| catwalk | Copy tweaks, try thumbnails | left (user decision) | None. |

Checks: typecheck and tests pass for catwalk (74), leap-tiles (33) and flip-stack (33), plus `lint:units`, `lint:spacing` and `lint:emoji`.

## Move-budget, rhythm and aim games: Milk Measure, Purrcel, Biscuit Beat, Ricochet

Standard: WCAG 2.2 AA, web + VoiceOver/TalkBack. Contrast computed with WCAG relative luminance; purple figures use the new token `--pp-purple: #7454f7`.
Versions: biscuit-beat 0.5.1 -> 0.5.2, ricochet 0.9.4 -> 0.9.5, milk-measure 0.1.3 -> 0.1.4, snug-fit (Purrcel) 0.2.0 -> 0.2.1.
Checks: typecheck + unit tests pass for all four; `pnpm lint:units`, `lint:spacing`, `lint:emoji` pass. No layout, pointer or touch-action changes. All visually hidden text uses the clip pattern (`kit-sr` or a copy under a game-specific class). Live regions sit on `body` or are out-of-flow children of a flex box.

### milk-measure (0.1.4)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Axe `label-content-name-mismatch` on the bowls (`b0`, `b2`, `.hit`): the visible text ran together as "A3 of 5", so the name "Bowl A: 3 of 5" didn't contain it (2.5.3) | fixed | Added a whitespace text node between the letter and the amount. Flex ignores it, so nothing moves on screen, and the visible text is now "A 3 of 5", which is inside the name. Kept the aria-label pattern (`: N of M`) that e2e relies on. |
| serious | `aria-label` on the `<p class="meter">` (paragraph role can't be named), so the move count wasn't reliably read (4.1.2) | fixed | Hid the visible spans with `aria-hidden` and added one `kit-sr` sentence ("2 moves made, Purrfect in 4, 3 left"). It is absolutely positioned, so it doesn't add to the flex gap. |
| serious | What a move did wasn't announced. The only live region was the hint line, which is hidden on finish, so a solve or running out of scored moves was never spoken (4.1.3) | fixed | Added a single `role="status"` region on `body`. After every move it says something like "Pour B into C. Bowls: A 0 of 3, B 1 of 7, C 6 of 10. 3 moves, 4 left.", then "Out of scored moves. Keep going to measure it." or "Measured 4 in bowl B in 5 moves. Purrfect in 4." Took `aria-live` off the hint line, because placeable already speaks pick-up and both regions would talk over each other. |
| moderate | Focus was lost to `body` when the bowls disable on the solve, and when "Show the fewest moves" hides itself (2.4.3) | fixed | Focus moves to the first review heading (`tabindex=-1`, `focus({ preventScroll: true })`). |
| minor | Move-list rows named bowls by size ("Fill the 7 bowl") while the controls use letters (3.2.4, 1.3.1) | fixed | Rows now read "1. Fill B (fill the 7 bowl). Bowls: A 0, B 7, C 0". |
| minor | The review heading's verdict mark was silent on a win (1.1.1) | fixed | `verdictMark("right", "Measured.")` |
| serious | `.chip-hit` (14px bold, `#fffaf0` on purple) was 4.19:1 (1.4.3) | fixed (token) | Uses `var(--pp-purple)`, so the new token gives 4.64:1. `.target-value` is large text and now 4.64:1. |
| serious | `.kit-btn` white on purple ("Show the fewest moves") | shared | Fixed by the token change. |
| minor | Visible focus on the jug, sink and bowls is the browser default ring. A house-style `:focus-visible` outline would override placeable's purple `.kit-place-held` ring on the focused, held item, so I didn't add one (2.4.7) | shared | placeable/place.css could add a focus style that combines with the held state (for example a held ring plus a tangerine offset outline). |
| minor | The hint line and intro only say "Drag ...", but tap and keyboard work through placeable (3.3.2) | needs approval | (1) Recommended: "Drag or tap the jug, then a bowl, to fill it." (2) Leave the text and rely on placeable's spoken "picked up, choose where it goes". |
| minor | "Show the fewest moves" calls `review.scrollIntoView` (mobile contract: no `scrollIntoView`) | needs approval | (1) Recommended: replace it with `revealInPage(top, bottom)` of the review. (2) Keep it, since it's a direct answer to the tap. This changes scroll behaviour, so I left it alone. |

Keyboard: fully playable through placeable. Tab to the jug or a bowl, press Enter to pick it up, Tab to a target, press Enter to pour, and Escape cancels. VoiceOver/TalkBack double-tap (a click) works on the same path. Reduced motion is respected (`.milk` transition off).

### snug-fit / Purrcel (0.2.1)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| critical | Placing a piece was drag-only with no keyboard path, so the game couldn't be finished without a pointer (2.1.1) | fixed | Added a keyboard path on the tray piece buttons. Arrow keys slide the piece over the bed using the existing drop preview (`.sq.ok` / `.sq.bad`) and announce "Row 2, column 3: fits". Enter or Space puts it down (one move, same rules as a drop). Escape cancels. Enter on a piece that isn't being moved still turns it, as before. Focus then moves to the next piece still in the tray. A pointerdown cancels a keyboard move. Pointer handlers and touch-action are unchanged. |
| serious | Pieces already on the bed were unreachable by keyboard: their tray slot was `disabled` and the bed is an image (2.1.1) | fixed | The empty slot stays focusable (no `disabled`; it looks and taps exactly the same). Arrow keys move the piece (a move, like dragging it on the bed) and Delete or Backspace takes it off for free. |
| serious | `.tray` had `aria-label` on a div with no role (4.1.2) | fixed | `role="group"`, named "Pieces". |
| serious | Piece and bed shapes had no text alternative ("Piece 1, 4 squares"), so screen-reader users couldn't know what fits where (1.1.1, 1.3.1) | fixed (partial parity) | Each tray piece's name describes its current turn ("3 wide, 2 tall. Row 1: columns 1 to 3. Row 2: column 2."). The bed's image name lists its rows and the empty squares, and updates every render. |
| moderate | The meter and the hint line were both `aria-live` and redrawn on every render, so every turn re-announced unchanged text. Placements, lifts, misfits and the solve had no outcome message (4.1.3) | fixed | Removed both live attributes and added one `role="status"` (`.purrcel-sr`) region. It says "Piece 3 placed. 4 moves, 2 pieces to go.", "Piece 2 turned. <shape>", "back in the tray", "Bed cleared...", the doesn't-fit warning, and "Bed filled in 6 moves. Purrfect in 5." |
| moderate | Focus was lost when the tray hides on a solve, and the turn-refocus scrolled (2.4.3) | fixed | Focus moves to the meter (`tabindex=-1`), and every focus call uses `{ preventScroll: true }`. |
| serious | Pointer users can place pieces only by dragging, with no single-pointer alternative (2.5.7 Dragging Movements, AA). On VoiceOver/TalkBack a double-tap is a click, which only turns the piece, so screen-reader touch users can't place at all (2.1.1 / 4.1.2 in practice) | needs approval | (1) Recommended: use the tap-to-pick, tap-to-place model for placing (tap a piece to lift it, tap a bed square to put its top-left there) and move turning to a small visible "Turn" button on the lifted piece. That changes the interaction model, so it needs a design decision. (2) Keep tap-to-turn and add a visible "Place" button that starts the arrow-key mode, with on-screen arrows. (3) Make bed squares buttons for a tap target after a long-press. Not great, because squares go down to 22px. |
| serious | The drop preview's fits / doesn't-fit is colour only: green `--pp-tier-great` vs pink, 1.06:1 against each other, so they look the same to many colour-blind players (1.4.1) | needs approval | (1) Recommended: add a diagonal ink hatch to `.sq.bad` (`repeating-linear-gradient(45deg, transparent 0 5px, rgb(42 27 61 / .35) 5px 7px)`). (2) Draw a small X in bad squares. The keyboard path already speaks fits / doesn't fit. |
| minor | The intro rule and hint mention only drag and tap, not the keys (3.3.2) | needs approval | Add "or use the arrow keys" to the rule "Drag a piece to place it, tap it to turn it." |
| serious | `.kit-btn` white on purple ("Clear bed") | shared | Fixed by the token change. |

Reduced motion: `.piece.landed` and the tray transition are off under reduce. Text: none in the board, and the meter wraps.

### biscuit-beat (0.5.2)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Axe `aria-prohibited-attr`: `aria-label` on the review's `.sec-row .strip` spans (4.1.2) | fixed | `role="img"`, named "Pattern pink, rest, dark, ...". |
| moderate | `aria-label` on the review's `.lap` chip spans (prohibited on a generic span; axe reports it as needs-review because they have text) (4.1.2) | fixed | Removed. The visible text ("Swap 80%") is the name, and the list order gives the lap. |
| serious | Sound chip: its name "Sound" didn't contain the visible "Sound on" / "Sound off" (2.5.3), and the label changed while `aria-pressed` flipped, which reads as contradictory ("Sound off, not pressed") | fixed | The name is now the visible words. The label repeats them because the words hide below 380px, so the chip keeps a name there. Dropped `aria-pressed` and moved its off style to a `.off` class (same look). |
| serious | Pads: the names "Pink pad, left (F key)" didn't contain the visible "Left F", whose text ran together as "LeftF" (2.5.3) | fixed | Names are now "Left, F key, pink pad" / "Right, J key, dark pad", with a whitespace node before the `<kbd>` (the flex gap draws the space, so nothing moves). Touch layouts, where `kbd` is hidden, also match. |
| moderate | Game keys (F, J, arrows) also fired while the reopened how-to-play dialog had focus (2.1.1 / no unexpected actions) | fixed | The keydown handler ignores events from inside `[role=dialog]` and from form fields. |
| moderate | The ring's image name was a fixed "Pattern ring" and never said the pattern (1.1.1) | fixed | `setRing` updates it to "Pattern ring: pink, rest, dark, ...". It isn't live, so it's read on demand. |
| moderate | Focus was lost when the pads and panel hide at the end (2.4.3) | fixed | Focus moves to the review title (`tabindex=-1`, `preventScroll`). |
| serious | Axe `color-contrast`: `.t-purrfect > span` white on #7b5cff, 4.35:1. `.lap.hit` is the same (1.4.3) | fixed (token) | Both use `--pp-hit`, which is `var(--pp-purple)`, so the new token gives 4.82:1. Nothing is hard-coded. (`--pp-purple-dark`, 5.77:1, was the fallback option if the token hadn't changed.) |
| moderate | `.beat-num` (`--pp-muted`, about 15px bold) on the swap-lap cushion `--pp-faint` is 4.42:1 (1.4.3) | needs approval | (1) Recommended: `fill: var(--pp-lilac-ink)` under `.ring.card-F .beat-num`, 6.87:1. (2) `var(--pp-ink)`, 12.03:1. |
| minor | Rest-slot dots `--pp-lilac` on paper, 1.61:1 (1.4.11) | needs approval | (1) Recommended: `--pp-lilac-ink` at reduced radius (8.72:1). (2) Leave them as decorative, since a rest also shows as "no print". |
| serious | `.kit-btn` white on purple (Calibrate, Start, ...) | shared | Fixed by the token change. |

Reduced motion: thump, squish, pop and the pad press transforms are off under reduce. The tail rotation is the timing information itself, so it stays (essential).

### ricochet (0.9.5)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Nothing was announced after a shot: the canvas is silent and the shared hint is static during play (4.1.3) | fixed | Added a `role="status"` region (`.ricochet-sr`), driven from `title()` when the shot count changes: "Shot 2: 3 prints lit, 5 of 9 so far. 1 shot left." The final score is still spoken by the shared hint. |
| serious | The aim direction exists only on the canvas, and the rotate buttons and arrow keys give no text feedback on the angle (1.1.1, 4.1.2) | shared | `@purrhaps/play/aim`: expose the angle (for example `aria-valuetext`/announce "Aim 35 degrees right of up") and announce changes politely. |
| moderate | `aim.ts` registers a document-wide ArrowLeft/Right handler that fires while focus is on Launch, How to play or the route toggle (2.1.1 rule: never while focus is on a button) | shared | Ignore events whose target is a button or slider other than the rotate buttons, or move the arrows onto a focusable aim control. |
| minor | Rotate buttons turn 0.25° per press (Shift + arrow gives 5°), so large turns take hundreds of presses for switch and screen-reader users (2.1.1 operability) | shared | Larger steps on the buttons, or a coarse/fine pair. |
| minor | The ball replay animates even under reduced motion (2.3.3 / mobile contract "reduced motion respected") | shared | Under reduce, `aim.ts` could jump to the final frame. |
| minor | The power slider's value is read as "50" without "%" | shared | `aria-valuetext="50%"` in aim.ts. |
| moderate | On the canvas, lit and unlit prints differ only by fill (purple vs tangerine, 2.71:1), and missed prints only by lilac (1.4.1) | needs approval | (1) Recommended: draw an ink ring or check mark on lit prints. (2) Fill lit prints with ink and paper numbers. The review legend and per-shot counts already give the totals as text. |
| moderate | The "next print" cue is a pink ring, 2.08:1 on paper (1.4.11) | needs approval | (1) Recommended: `colors.purpleDark` ring (5.55:1). (2) An ink ring (dashed) to keep it distinct from the purple hit fill. |
| minor | The route toggle uses `aria-pressed` and also swaps its label ("Show Mewtex's route" / "Show my shots"), so a pressed state plus a changed name is ambiguous (4.1.2) | needs approval | Not changed because `apps/web/e2e/games.spec.ts` asserts `aria-pressed="true"`. (1) Recommended: drop `aria-pressed` and update that e2e. (2) Keep a fixed label "Show Mewtex's route" with `aria-pressed`. |
| minor | Canvas colours come from the JS `PALETTE` (`packages/theme/src/palette.ts`, `purple: "#7b5cff"`), not the CSS token | shared | Make sure palette.ts moves to #7454f7 with the token, so lit-print numbers (large text, already 4.19:1 at least 3:1) follow. |
| serious | `.kit-btn` white on purple | shared | Fixed by the token change. |

### Not feasible / parity notes

- **Biscuit Beat (rhythm).**
  - **Sighted keyboard players:** full parity. F/J or the Left/Right arrows play the pads, Enter/Space on a focused pad works, and Tab reaches every panel button. Calibration covers device and assistive-tech latency.
  - **Blind players:** not feasible. The pattern (which pad on which beat) and the swap-lap state are shown visually only. The audio is a backing groove plus kneading sounds, with no call lap that plays the pattern by ear. Speaking the pattern or per-tap grades in time with the beat isn't workable, since speech lags and collides with the music. That's why per-tap judgements stay `aria-hidden`. The ring and the review now carry the pattern in text for reading before or after.
  - **Option for later (new mechanic, needs a design decision):** an audio "call" bar before each pattern with distinct pitch or stereo pan per paw.
  - **Timing (2.2.1):** the timing is essential to the game (it falls under the "essential" exception).
  - **Deaf players:** fully supported, since every beat is shown and the game is playable muted.
- **Ricochet (aim/physics).**
  - **Keyboard and switch players:** playable through the shared aim controls (rotate buttons, arrow keys with Shift for 5°, the Power slider and Launch). Each shot's outcome is now announced.
  - **Blind players:** not feasible. Print positions, cushions and the ball path are spatial and continuous on a canvas. A text description of coordinates plus an angle readout (shared fix above) would make blind play possible in principle but not practical. Real parity would need a different mechanic (for example, choosing from discrete pre-computed routes), which changes the game.
- **Purrcel (snug-fit).**
  - **Keyboard players:** now full parity.
  - **Screen-reader players:** partial. Shape descriptions and announcements are now spoken, but packing polyominoes by ear is very demanding.
  - **Screen-reader touch players:** still can't place pieces, because a double-tap is a click and that turns the piece. This needs the approval item above (it is also the 2.5.7 single-pointer gap).
- **Milk Measure.** Full parity for keyboard, screen reader and touch screen reader through placeable's tap and keyboard path.

### Round 2 (approved visible changes)

| Game | Change | Status |
| --- | --- | --- |
| snug-fit 0.2.2 | Tap a piece to pick it up, tap a bed square to put its top-left square there; tap the tray to take a bed piece off. Drag is unchanged (a drag drops any tap selection). A "Turn" button (space reserved, hidden until a tray piece is picked up) and the R key turn it. Hatched ink pattern on doesn't-fit preview squares. Intro and hint mention tap and arrow keys. e2e tap path added in `snug-fit.spec.ts`. | fixed |
| milk-measure 0.1.5 | Hint and intro: "Drag or tap the jug, then a bowl." Review revealed with `revealInPage`, not `scrollIntoView`. | fixed |
| ricochet 0.9.6 | Ink ring on lit prints; dark-purple "next print" ring. | fixed |
| biscuit-beat 0.5.3 | Swap-lap beat numbers in `--pp-lilac-ink` (6.87:1). | fixed |

## Typed-answer games: Shedding Season, Common Thread, Wiki Pulse, Purrsona

Games: shedding-season (collaborator-owned, non-visual only), common-thread, wiki-pulse, curiosity (Purrsona).
Verified: `typecheck` + `test` for all four (46 / 54 / 86 / 59 tests pass), `pnpm lint:units`, `lint:spacing`, `lint:emoji` pass.
The only e2e file edited is `apps/web/e2e/wiki-pulse.spec.ts` (approved: answer-button selectors). Every other accessible name or text that `apps/web/e2e` selects on was kept.
Shared: `.kit-btn.primary` white on purple (all four intros) is resolved by the shared `--pp-purple` → `#7454f7` token change (4.82:1). None of these games hard-codes `#7b5cff`; every purple fill uses `var(--pp-purple)` / `var(--pp-hit)`, so all white-on-purple pairs below are fixed by the token.
Reduced motion: every game imports `@purrhaps/game-kit/kit.css`, whose `prefers-reduced-motion: reduce` rule removes all CSS animations and transitions (clue-in, shake, flip, pop), and wiki-pulse also skips its JS flash classes.

### shedding-season (0.2.4 → 0.2.5)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Rung buttons `button[data-rung]`: aria-label didn't contain the visible text (letters, clue, slips) (2.5.3 Label in Name; axe `label-content-name-mismatch`) | fixed | aria-label is now `Rung N, L letters: <shown letters> <clue>. Not X, Y. <Right / Missed / Not solved yet>.`, so the visible words appear in order. Added unrendered whitespace text nodes between the slots, clue and slips (the rung is a grid, so they don't render) so axe's joined visible text tokenises into words. Kept the `Rung N,` prefix that the e2e specs select on. |
| serious | Review `.slips` text #6d5f80 on #cfc3dd (missed rung) is 3.47:1, 12px bold (1.4.3) | needs approval | (1) **Recommended:** `.rung.missed .slips { color: inherit; }` → --pp-lilac-ink #4f4363 on #cfc3dd = 5.40:1 (same pattern as `.rung.solved .slips`). (2) `color: var(--pp-ink)` → 9.45:1. On solved rungs the slips inherit white on --pp-hit: 4.82:1 with the new token (fixed by token). |
| serious | White clue / slips text on solved rungs (white on purple, 14px/12px bold) was 4.36:1 (1.4.3) | fixed (shared token) | Uses `var(--pp-hit)`; #7454f7 gives 4.82:1. |
| moderate | Fur ball `div` carried aria-label with no role (4.1.2; aria-prohibited-attr) | fixed | `role="group"` on `.furball`. |
| moderate | Game end not announced: the live message hides when the game ends, so the last Submit was silent (4.1.3 Status Messages) | fixed | Visually hidden `role="status"` (`.ss-sr`, appended to body, created at startup) says "WORD! Every rung solved." or "Not WORD. Out of lives. The ladder now shows every word." |
| moderate | A slip said "That costs a paw" but not how many lives are left (paws are a non-live image) (4.1.3) | fixed | Visually hidden " N lives left." appended inside the existing polite `.kit-message` (now `position: relative`, which changes nothing visually). |
| moderate | Submit/Delete disable themselves after use, dropping keyboard focus to the page (2.4.3 Focus Order) | fixed | If the button was keyboard-focused (`:focus-visible`), focus returns to the word box with `preventScroll`. Touch behaviour unchanged (taps don't match `:focus-visible`); Enter in the box already keeps focus between guesses. |
| moderate | The selected rung's purple outline hid the browser focus ring (2.4.7 Focus Visible) | fixed | `:focus-visible` outline 3px tangerine, offset 2px, on letters, rungs, box and entry buttons (outline only). |
| minor | "sheds X" tags between solved rungs were `aria-hidden`, so the review's shed letters were invisible to screen readers (1.3.1) | fixed | Removed `aria-hidden`; each step reads "sheds T" after its rung. |
| minor | Letter tiles at ≤360px: `.letter { width: 34px }` | ok | `button.letter` (44px) outranks it; only the demo's spans shrink. |
| minor | Typing via fur-ball letter buttons gives no spoken echo of the draft | not changed | The draft appears in the selected rung's name; typing in the field is the primary path and speaks natively. |

### common-thread (0.7.1 → 0.7.2)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | After a wrong Guess, only "Nope. Here's a hint." was announced; the new hint and tries left were visual only, and repeated misses re-announced identical text (4.1.3, 1.3.1) | fixed | A visually hidden span in the polite message adds "New clue: CAKE." or "The word has 6 letters." plus "N tries left for this word." |
| moderate | Game end not announced (message is cleared and hidden when over) (4.1.3) | fixed | Hidden `role="status"` (`.ct-sr`, in body, created at startup): "Got it: WORD. / Out of tries for this word. It was WORD. That was the last word: N of 3 found." |
| moderate | `.blanks` span with aria-label and no role (4.1.2; aria-prohibited-attr) | fixed | `role="img"` (its label: "6 letters"). |
| moderate | `.progress` div with aria-label and no role (4.1.2) | fixed | Removed the label; the visible "Word N of 3" text already says it. |
| minor | Unknown-word knot "?" read as "question mark" | fixed | `role="img"`, `aria-label="The hidden word"`. |
| minor | Review guess chips used aria-label on `li` (often ignored by VoiceOver / TalkBack) | fixed | Visually hidden ", correct" / ", wrong" text inside the chip (`.hit` / `.miss` now `position: relative`; no visual change). |
| minor | Guess / Next word buttons: no house focus style | fixed | `:focus-visible` tangerine outline. The field already has one. |
| ok | Field label ("Your guess"), Enter keeps focus between guesses, Next word moves focus to the box, keyboard-open layout untouched | ok | — |
| minor | Focus on the hidden field is lost at game end | not changed | The host results sheet takes over; the ending is announced. |

### wiki-pulse (0.7.1 → 0.7.2)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Subject buttons were named only by `aria-label=name`, so the visible kind ("Singer") was never spoken, and axe's label-in-name check failed: name "Taylor Swift" vs visible "Taylor Swift Singer" (+ tag letter "B") (2.5.3, 1.3.1) | fixed | Option 1 applied (approved): labels are `Name, kind` / `Name, kind: not graph A` / `Name, kind, B: already matched to graph B`, with the visible words in order. Unrendered whitespace text nodes between the name, kind and tag spans (the button is a flex column) let axe's joined visible text tokenise into words. `apps/web/e2e/wiki-pulse.spec.ts` now selects by regex (`nameButton`, `ruledOut`); web `tsc` (incl. e2e) is clean. |
| moderate | Progress counter `p` with aria-label (paragraph can't be named; aria-prohibited-attr) (4.1.2) | fixed | `role="img"` keeps "Graph N of 5" (e2e `getByLabel` still works). |
| moderate | Wrong Submit disables Submit; keyboard focus fell to the page (2.4.3) | fixed | When keyboard-focused, focus moves to the first enabled name. |
| moderate | Next graph / See results hide themselves after use; keyboard focus lost (2.4.3) | fixed | Keyboard path: Next graph focuses the new graph's slider; See results focuses the review heading "Answers and stories" (`tabindex=-1`, `preventScroll`). |
| minor | Review cards (`article`) had no name; screen-reader article navigation showed "article" ×6 (1.3.1) | fixed | `aria-label` "Graph A: Name" / "Decoy: Name". |
| minor | Zoom toggle changes both its label and `aria-pressed` (a toggle should keep one label) (4.1.2 best practice) | not changed | `.zoom[aria-pressed="true"]` drives its look, and the visible text must stay in the name. Option: keep the label "Zoom in" with `aria-pressed` and visible text "Zoom in" in both states (visible text change: needs approval). Low impact. |
| ok | Feedback after Submit (right, wrong, tries left, answer shown) goes through the polite `.kit-message` | ok | — |
| ok | Chart is a focusable `role="slider"` with arrows, Page, Home/End, `aria-valuetext` per week and a text summary (`aria-describedby`); the SVG is `aria-hidden`; markers are mirrored by the notes list | ok | See parity notes. |
| ok | Contrast: white on purple (subject selected, done steps, hit pills) | fixed (shared token) | 4.82:1 with #7454f7. Muted text on paper is 5.61:1, kind on miss is 5.40:1. |

### curiosity / Purrsona (0.5.4 → 0.5.5)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| moderate | `.redacted` "Classified" span with aria-label and no role (4.1.2) | fixed | `role="img"`, label "Name redacted". |
| moderate | Reveal-order badge `.order` span with aria-label and no role (4.1.2) | fixed | `role="img"` ("revealed 2nd"). |
| moderate | Lives left after a Reveal or a wrong Guess was not announced (`.lives-count` is `aria-hidden`; the paws are a non-live image) (4.1.3) | fixed | Hidden `role="status"` (`.cu-sr`, in body, created at startup): "N lives left." |
| moderate | Win/loss not announced (message hides at the end; only the review lines were live) (4.1.3) | fixed | Same region: "Got it: NAME!" / "Not X. Out of lives. It was NAME." |
| ok | Field: `role="combobox"`, label "Who is in the file?", listbox with `aria-activedescendant` and arrow, Enter and Escape keys; Enter keeps focus between guesses; suggestion taps keep focus (`pointerdown` preventDefault, untouched); keyboard-open layout untouched | ok | — |
| ok | Reveal buttons: "Reveal Occupation. Costs a life." contains the visible "Reveal"; locked rows contain "locked"; Reveal moves focus to the revealed value | ok | — |
| minor | Suggestion count isn't announced when the list opens | not changed | Option: a hidden polite "5 names" line (deferred: chatty while typing). |
| ok | Contrast: lilac on the redacted bar 10.9:1, muted on #f1eaff 4.99:1, white on purple (option, order badge) | fixed (shared token) | 4.82:1. |

### Not feasible / parity notes

- **wiki-pulse chart:** the line graph can't be made fully equivalent in speech. The slider gives week-by-week values (arrows, Page ±13 weeks, Home/End) and a summary (busiest day and the biggest weeks by month), which is enough to match graphs to names by hearing them. Spotting a spike's shape at a glance stays a sighted advantage, but the summary's "biggest weeks" carries the same signal. No new mechanic needed.
- **No timing or physics** in this batch. The only timers are a 900ms delay before `complete` and a 2.2s refusal flash in shedding-season, which isn't the only place the message is said (it's in the live region).
- **Shared (not changed):** `.kit-btn` purple contrast (token fix landing). `createLives` exposes lives as `role="img"` with a changing label, which is not a live region, so every game has to announce lives itself (a shared polite option on `createLives` would remove this per-game work).

### Round 2

| Game | Item | Status | Change |
| --- | --- | --- | --- |
| shedding-season (0.2.5 → 0.2.6) | Review `.slips` on missed rungs, #6d5f80 on #cfc3dd 3.47:1 (1.4.3) | fixed | Option 1: `.rung.missed .slips { color: inherit; }` (grouped with `.rung.solved .slips`), so the text takes --pp-miss-text #4f4363 on #cfc3dd = 5.40:1. Colour only: no layout or size change. Typecheck, 46 tests and lint:units/spacing/emoji pass. |

## Ordering games: Ranked, Purrcession, Tabby of Contents, Time Warp

Games: ranked, purrcession, tabby-of-contents, time-warp.
Contrast ratios are WCAG relative luminance, computed against the new brand purple `--pp-purple` #7454f7 (white on it is 4.82:1). Alpha colours are flattened over their background before the ratio is computed.
Verified: typecheck and unit tests pass for all four games (ranked 43, purrcession 46, tabby-of-contents 51, time-warp 40). `lint:units`, `lint:spacing` and `lint:emoji` pass.

### ranked (unchanged, stays at 0.8.1)

Uses `orderGame` with 3 tries. The list, its keyboard reorder and the "N of 8 in the right place. N tries left." status line all come from the shared `orderGame` and work as expected.

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Review `.hit.review-pick .review-name`: white on #7b5cff was 4.35:1 (1.4.3) | fixed (by the shared token) | The game uses `var(--pp-hit)`, which is `var(--pp-purple)`, so the token change to #7454f7 makes this 4.82:1. The game has no hard-coded purple. |
| serious | Review `.hit .review-value`: white at `opacity: .85` on purple. It was #ebe7ff on #7b5cff (3.61:1). With the new token it is #eae5fe on #7454f7 (3.94:1), still below 4.5:1 at 12px (1.4.3) | needs approval | 1. **Recommended:** remove `opacity: .85` from `.review-value`. White on #7454f7 is 4.82:1, ink on tangerine 8.91:1, lilac-ink on lilac 5.40:1, ink on paper about 15:1. Size and weight (12px/700) still set it apart from the name. 2. Keep the fade only off purple and lilac: add `.review-pick:is(.hit,.miss) .review-value { opacity: 1 }`. 3. `opacity: .95` gives 4.51:1 on hit, which is too close to the line. |
| serious | Review `.miss .review-value`: #625675 (lilac-ink at .85) on #cfc3dd is 4.02:1 (1.4.3) | needs approval | Fixed by option 1 above (lilac-ink #4f4363 at full opacity gives 5.40:1). Another option is `color: var(--pp-ink)` at .85 on miss cells (#433455, 6.72:1). |
| moderate | After the final Submit, `orderGame` hides its `role=status` hint in the same render that changes it, so the game itself never announces the final outcome. The Submit button is also hidden while it has focus, so keyboard focus falls to `<body>` (4.1.3, 2.4.3) | shared | `packages/play/src/order.ts` `renderLocked`: announce the final line before hiding the hint (or in a hidden live region), and move focus to the review section (`tabindex=-1`, `focus({ preventScroll: true })`). The host results sheet probably covers the outcome, but this needs to be confirmed on a device. |
| minor | Review table: the `#` column header has `aria-label="Rank"`. Each pick cell has hidden text ("right spot" / "one spot off, move it to N"), the badges are `aria-hidden`, and the key is `aria-hidden` because each cell already has hidden text | ok | No change. |

### purrcession 0.1.1 -> 0.1.2

Players pin 4 event cards onto a line chart whose dates are hidden, fine-tune each pin, and get 2 checks.

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| critical | There was no keyboard way to put an unplaced event on the chart. Arrow keys only moved pins that were already placed, and placing a pin needed a pointer press on the chart (2.1.1) | fixed | With an event card picked (it is a toggle button with `aria-pressed`), Left or Right arrow now places its pin in the middle of the chart. Home and End place it at, or jump it to, either end. After that, arrows move it a month and Shift+arrow moves it a year. Same handler, same focus rules (only fires on a card or `<body>`, registered after the intro). |
| serious | Pin moves gave no screen-reader feedback, and the chart (an aria-hidden SVG) is the whole game (1.1.1, 4.1.3) | fixed | A hidden `role=status` announcer reads each keyboard move as "B at month 143 of 360, 1234 Index points", which is the pin's place along the chart and the line's value there. It never reads a date, because dates are hidden from every player until the end. Cards get `aria-describedby` pointing at hidden key help. |
| serious | Check results were not announced. The visible status only says how many checks are left, and the per-card marks only appear in each card's label (4.1.3) | fixed | The announcer reads "Checked: 2 right, 1 close, 1 off. 1 check left." On the last check it reads "Final check: ... The real dates are shown below." These are counts only, never which card or which date, until the end. |
| moderate | After the final check, the play area (with the focused Check button) is hidden, so focus dropped to `<body>` (2.4.3) | fixed | The review heading gets `tabindex=-1` and is focused with `preventScroll: true`. |
| serious | `.zoom-plot` div had `aria-label` with no role (4.1.2, aria-prohibited-attr) | fixed | Added `role="img"`. Its label says to drag there or use the month buttons. |
| minor | Two `focus()` calls had no `preventScroll` | fixed | Both now use `{ preventScroll: true }`. |
| serious | Screen-reader touch use (VoiceOver/TalkBack): placing a pin needs a press at a spot on the chart. The chart is a `<figure>`, not a control, and the swipe gestures don't send arrow keys, so placing is only possible if double-tap's centre press happens to land the pin mid-chart. After that, the month buttons work, but only one month at a time (2.1.1, 2.5.1) | needs approval | 1. **Recommended:** when the picked card is still unplaced, make the existing ‹ › buttons place it mid-chart. Today they are disabled until the card is placed, so this is a visible state change. Also add a "Shift a year" long-press, or a second pair of year buttons. 2. Turn the zoom strip into an ARIA `role="slider"` for the picked pin (`aria-valuetext` from the same "month N of M, value" text) so swipe up/down adjusts it. This adds a focusable control with a visible focus ring and needs testing on iOS and Android. 3. Leave as is and document it as partial parity (see notes). |
| minor | Non-text contrast: the "close" pin line and badge are tangerine #ffb347 on paper #fffaf0, 1.71:1, below 3:1 (1.4.11). Colour isn't the only signal, because each card carries a paw / ~ / X mark | needs approval | 1. Darken the close pin line to #a86400 (4.50:1 on paper) and leave the badge as it is. 2. Give the close pin line an ink dashed style instead of a colour change. 3. Leave it, because the card marks already carry the meaning (**recommended**: minor, and it keeps the shared tangerine "close" colour). |
| minor | Badge letters and zoom pin tags: white on `--pp-purple` / `--pp-hit` was 4.35:1 | fixed (by the shared token) | Uses `var(--pp-purple)` / `var(--pp-hit)`, so it becomes 4.82:1. |

### tabby-of-contents 0.5.5 -> 0.5.6

Players match 6 Wikipedia contents lists to their titles using `placeable()` tap-to-place, with checks limited by tries.

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | `.rack` div had `aria-label` with no role (4.1.2) | fixed | Added `role="group"`. |
| serious | Label in name: when armed, the Check button shows "Lock in" but its `aria-label` started "Check how many cards are right..." (2.5.3) | fixed | When armed, the label is now "Lock in your last check (N tries left)". Otherwise it stays as it was. |
| moderate | Tries left after a check was never announced; the live note only says "N of 6 right" (4.1.3) | fixed | A hidden `kit-sr` `role=status` in `<body>` reads "N tries left." after each check. |
| serious | The final check result was never announced, because the note is emptied and hidden in the same render (4.1.3) | fixed | The same announcer reads "Last check: N of 6 right. The answers are shown on the cards." |
| moderate | After the final check, the dock (with the focused Check button) is hidden, so focus dropped to `<body>` (2.4.3) | fixed | The review card list gets `tabindex=-1` and is focused with `preventScroll: true`. `.cards[tabindex="-1"]:focus { outline: none }` hides the ring on that container. |
| minor | The Check button and the intro chip had no game focus style, only the browser default (2.4.7) | fixed | Added them to the game's existing `.tag/.slot :focus-visible` outline (3px purple, offset 2px; outline only, no layout change). |
| serious | Contrast: the "Drop a title here" slot text is muted #6d5f80 on faint #eadfcb, 4.42:1 at 13px (1.4.3) | needs approval | 1. **Recommended:** `.slot { color: var(--pp-lilac-ink) }`, #4f4363 on #eadfcb, 6.87:1. The dashed border can stay muted (4.42:1 is above 3:1). 2. `color: var(--pp-ink)`, 12.03:1, but this makes an empty slot look like a filled one. |
| serious | Contrast: the "Checked" history pills (`.tried li`) are muted #6d5f80 on faint #eadfcb, 4.42:1 at 12px (1.4.3) | needs approval | 1. **Recommended:** `.tried li { color: var(--pp-lilac-ink) }`, 6.87:1. 2. `var(--pp-ink)`, 12.03:1. |
| minor | There is no keyboard or screen-reader target for putting a title back in the tray: the dock is a drop zone but not a control. Swapping titles between cards still works, so the game is completable (2.1.1) | needs approval | 1. Add a visible "Put back" button while a title on a card is held. 2. Make the rack a focusable `role="button"` drop target named "Put back with the titles" (adds a tab stop and a focus ring). 3. Leave it (**recommended**: every card has to hold a title before a check anyway). |
| minor | Picking up a title is announced twice: once by the shared `placeable` ("X picked up...") and once by the game's live note ("Now tap the card it belongs to.") | ok | The two messages say different things and are short, so no change. |
| minor | Check button: white on purple (`.kit-btn`) | shared | The token change resolves it. |

### time-warp 0.7.4 -> 0.7.5

Uses `orderGame` with 1 try (Lock in order), plus its own review with two views.

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| moderate | The review's "Real timeline / Your order" tabs had `role=tab` but no `tabpanel`, no `aria-controls`, both tabs in the Tab order, and no arrow keys (4.1.2, 2.1.1) | fixed | Added a `role=tabpanel` with `aria-labelledby` set to the selected tab, `aria-controls` on each tab, a single tab stop (the selected tab is `tabindex=0`, the other `-1`), and Left/Right/Home/End to switch tabs (focus with `preventScroll`). Visuals are unchanged. |
| moderate | After Lock in, `orderGame` hides its status hint and the focused button, so the result isn't announced and focus is lost (4.1.3, 2.4.3) | shared | Same as ranked: `packages/play/src/order.ts` `renderLocked`. |
| minor | Review rows: `li` elements with full spoken labels ("3. Label, date. One spot off. You put it at 4."). Marks are paw / ~ / X shapes plus words in the legend | ok | No change. |
| minor | `.hit > .tw-slot` white on `--pp-hit` was 4.35:1 | fixed (by the shared token) | Uses the token, so it becomes 4.82:1. Lilac and tangerine slots pass (5.40:1 and 8.91:1). |

### Not feasible / parity notes

- **purrcession**: the puzzle is reading the shape of a line chart (dips and peaks) and matching it to events. A screen-reader player can now place and move every pin with the keyboard, hear where each pin is along the chart and the line's value there, and hear the result of each check, so the game can be completed. It is slower than looking at the chart, and full parity (taking in the whole shape at a glance) isn't feasible without a sonified or tabular data view. That would be a new mechanic, so I didn't add one. Touch screen-reader users are also limited until the ‹ › change above is approved.
- **ranked, time-warp**: these are ordering games and fully keyboard and screen-reader playable through the shared `sortableList`, which handles row focus, Up/Down keys, arrow buttons and "position N of M" announcements.
- **tabby-of-contents**: fully playable by keyboard and screen reader through the shared `placeable()` buttons. Holding a title and then pressing a filled card's title button swaps the two titles.

### Round 2 (approved visible changes)

| Game | Item | Status | Change |
| --- | --- | --- | --- |
| purrcession 0.1.2 -> 0.1.3 | Screen-reader touch placement (2.1.1, 2.5.1) | fixed | While the picked card is still in the tray, the existing ‹ › month buttons are enabled, and either one puts the pin mid-chart. After that they nudge the pin a month, as before. Each button move is announced through the existing status announcer ("B at month N of M, value unit"). Left and Right arrow keys share the same `placeAt` / `nudge` path, and the hidden key help now mentions the buttons. Dragging and pressing on the chart are unchanged. No layout change: only the buttons' disabled state differs. New e2e test in `apps/web/e2e/purrcession.spec.ts` ("a picked card is placed mid-chart by the month buttons, then nudged by them"). It covers buttons disabled with nothing picked, enabled for an unplaced pick, placement at mid-chart, nudging, and Check enabling once all four are placed. Not run yet: playwright runs are left to you. |
| ranked 0.8.1 -> 0.8.2 | Review value contrast (1.4.3) | fixed | Removed `opacity: .85` from `.review-value`. It now reads white on #7454f7 4.82:1, lilac-ink on lilac 5.40:1, ink on tangerine 8.91:1. The demo's review uses the same rule. |
| tabby-of-contents 0.5.6 -> 0.5.7 | Slot and "Checked" pill contrast (1.4.3) | fixed | `.slot` and `.tried li` text now use `var(--pp-lilac-ink)`, 6.87:1 on #eadfcb. The slot's dashed border stays muted. Hit and miss pills keep their own colours. |
| purrcession | Close pin line contrast | left as is (approved) | The card marks carry the meaning. |
| tabby-of-contents | Put a title back in the tray by keyboard | left as is (approved) | Swapping titles still makes the game completable. |

Checks: typecheck and unit tests pass for purrcession (46), ranked (43) and tabby-of-contents (51). The `apps/web` tsc (which includes `e2e/`) is clean. `lint:units`, `lint:spacing` and `lint:emoji` pass.

## Placement games: Shelf Esteem, Purrjury, Purrlap, Littermates

Games: shelf-esteem (0.4.4 -> 0.4.5), purrjury (0.3.5 -> 0.3.6, collaborator-owned: non-visual only), purrlap (0.3.4 -> 0.3.5, collaborator-owned: non-visual only), littermates (0.5.4 -> 0.5.5).

Contrast ratios use WCAG relative luminance. They are computed against the new brand purple `--pp-purple` / `--pp-hit` = #7454f7 (white 4.82:1, ink #2a1b3d 3.29:1, paper #fffaf0 4.64:1). None of these four games hard-codes #7b5cff; they all use `var(--pp-purple)` / `var(--pp-hit)` / `PALETTE.purple`, so every white-on-purple failure is resolved by the token change.

Verified: typecheck and unit tests pass for all four; `pnpm lint:units`, `lint:spacing` and `lint:emoji` pass. No layout, pointer or `touch-action` changes. Visually hidden text uses a `.kit-sr` copy. Focus calls use `{ preventScroll: true }`.

### Shelf Esteem

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Focus is lost after **Look at the shelf**, **Done looking** and **Check**: each pressed button is hidden or disabled, so keyboard and screen reader focus falls to `body` (2.4.3, 2.1.1) | fixed | Look moves focus to **Done looking**. When arranging starts again after the look or a check, focus moves to the first floor thing, but only if focus was lost. Done with `preventScroll`, only after a player action, never on load. |
| moderate | Checks left was not announced after a Check. `.kit-lives` is a `role=img` and `.lives-text` was not live (4.1.3) | fixed | `.lives-text` ("2 checks left") is now `aria-live="polite"`. The Check feedback line ("3 right, 2 right shelf but wrong spot, 1 wrong.") was already in the live `kit-message`. |
| moderate | The live message and lives text were set to the same text on every render, so some screen readers (VoiceOver) re-read the instruction after every placement (4.1.3) | fixed | `setText()` writes only when the text changes. |
| minor | Covered cubbies before the look were read as "Top shelf, spot 1, empty" (1.3.1) | fixed | Now read as "..., covered". |
| minor | Focus ring on `.kit-btn` / `.kit-chip` (Look, Done looking, Clear, Check, How to play) was the browser default (2.4.7) | fixed | `:focus-visible` outline only (same as the game's `.thing`/`.slot` ring). |
| ok | `placeable()` wiring | — | Things are `<button data-place-item>`. Empty cubbies are `<button class=slot>` inside `data-place-target`. Filled cubbies take a held item when their thing is tapped. The floor is a `data-place-pool` target with a **Put it on the floor** button shown while a shelved thing is held. Escape puts down. Focus follows the placed thing (`focusAfter`). Click alone does every action, so VoiceOver/TalkBack double-tap works. Labels carry the clues ("Pink mug: not the top shelf"). |
| minor | The game's `onHold` writes the thing's clues into the live message while `placeable()` also says "... picked up". That is two polite announcements per pick-up (useful, since the clues are extra information) | shared | No change. If `placeable()` gains an `announce` hook, let the game append its clue text to the shared line instead. |
| minor | The instruction "Drag things onto the shelf. Drop on a full spot to swap." names only drag; keyboard and tap players pick then place (3.3.2) | needs approval | Visible copy change: "Drag or tap things onto the shelf. A full spot swaps." (recommended), or leave as is since the intro covers tap. |
| minor | Check button: visible "Check 3/6", accessible name "Check (3 of 6 on the shelf)". The name starts with the visible word, which satisfies 2.5.3 for speech input; axe may flag "3/6" vs "3 of 6" | needs approval | Keep (e2e `/^Check \(/` depends on it), or move the count into a `.kit-sr` span and drop `aria-label` (also requires an e2e change). |
| moderate | The 15-second look is a time limit (2.2.1). Screen reader users must traverse 12 cubbies in that time | not feasible | Timing is essential to the memory mechanic (2.2.1 essential exception). **Done looking** ends it early, and the timer is `role=timer` (not live). See parity notes. |
| ok | Reduced motion | — | Knock/landing animations are removed and the timer bar steps. The kit's global rule also applies. |
| ok | Contrast | — | Text is ink or muted (5.3:1+). The right/shelf/wrong cubby rings are backed by verdict marks (paw, ~, X) and words in labels and the check log. |

### Purrjury (collaborator-owned: non-visual fixes only)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | After **Sniff**, the button is hidden and replaced by "There!"/"Not there", so focus is lost (2.4.3) | fixed | The finding (`.found`, `tabindex=-1`) is now updated in place instead of being recreated each render. Focus moves to it after a sniff if focus was on the button or lost. It has a `:focus-visible` outline. |
| moderate | Lives left after a sniff were not announced (4.1.3) | fixed | The sniff result in the live `kit-message` now ends with visually hidden " 4 lives left." (`.purrjury-sr`, a `.kit-sr` copy). |
| moderate | Every Truthful/Lying/Did it tap re-set the same rules sentence in the live region, so it was re-read (4.1.3) | fixed | `say()` writes only when the text changes. |
| minor | Focus ring on the mark buttons, `.kit-btn` and `.kit-chip` was the browser default (2.4.7) | fixed | House-style `:focus-visible` outline only. |
| serious | White on purple: `.clue.there .clue-text`, `.verdict.ok`, `.mark.truthful[aria-pressed=true]` (and axe's `:root`-level text in the review). 4.35:1 with #7b5cff (1.4.3) | fixed (token) | All use `var(--pp-hit)` / `var(--pp-purple)`; resolved by `--pp-purple` -> #7454f7 (4.82:1). No hard-coded purple in the game. |
| minor | The Sniff name "Sniff for soil on the sofa (1 paw)" used "paw" where the lives row says "lives". "(1 paw)" was only in the accessible name; the visible text is "Sniff" | fixed | Name is now "Sniff for soil on the sofa, costs 1 life" (still starts with the visible "Sniff"). `apps/web/e2e/purrjury.spec.ts` selector updated. |
| ok | Names, roles and review | — | Mark buttons are `<button aria-pressed>` named "Tofu is lying" (contains "Lying", passes 2.5.3). Suspects and clues are labelled `<ol>`s. The decorative faces are `aria-hidden`. The review verdict per cat is text plus a shape mark ("Did it. Was lying. You had it wrong."). The answer is shown only after Accuse. The two-step Accuse is announced through the live message. |

### Purrlap (collaborator-owned: non-visual fixes only)

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Label-in-name: the loop toggles show "A"/"B"/"C" but were named "Penguin: is black and white", so the visible letter was not in the name (2.5.3) | fixed | Name is now `${label}: ${LOOP_NAMES[r]}, ${ring}` ("Penguin: A, is black and white"). "None" was already in its name. `apps/web/e2e/purrlap.spec.ts` exact-name selector updated (imports `LOOP_LETTERS` from logic). |
| moderate | Every toggle re-set the live message even when unchanged (4.1.3) | fixed | `say()` writes only on change. "Sort all eight: N to go", the armed warning and the check feedback are still announced. |
| minor | The review title was a plain `<p>`, so there was no heading to jump to in the review (1.3.1, 2.4.6) | fixed | `role="heading" aria-level="2"` (no visual change). |
| minor | Focus ring on the toggles, `.kit-btn` and `.kit-chip` was the browser default (2.4.7) | fixed | House-style `:focus-visible` outline only. |
| serious | Loop A pressed toggle and legend chip: ink on purple, 3.29:1 against #7454f7 (3.64:1 against #7b5cff). The 16px/900 text is not large (1.4.3) | needs approval | (1) Recommended: `.toggle[aria-pressed=true]` and `.chip` for loop A use `color: #fff` (4.82:1). (2) Use `--pp-purple-dark` for loop A with white text (5.77:1). (3) Use a lighter loop-A tint #a48fff with ink text (6.01:1), which changes the loop colour. |
| moderate | Loop outlines in the diagram (meaningful graphics): tangerine 1.71:1 and pink 2.08:1 on paper, below 3:1. Purple is 4.64:1 (1.4.11) | needs approval | (1) Recommended: draw a 1.5px ink outline under each coloured stroke (ink on paper 15.3:1), keeping the colours. (2) Darken the strokes only: tangerine #c47200 (3.51:1), pink #d0405e (4.41:1). |
| minor | The pressed vs unpressed state of the B and C toggles is mostly colour: cream to tangerine is 1.62:1, plus a thin inset paper ring (1.4.11, 1.4.1) | needs approval | Add a thicker ink inset ring or a small check mark on pressed toggles. `aria-pressed` already covers screen readers. |
| serious | White on purple: `.off.zero` and `.log .pounce.right` (1.4.3) | fixed (token) | Both use `var(--pp-hit)`; resolved by #7454f7 (4.82:1). |
| ok | Screen reader model | — | The SVG diagram is `aria-hidden`. Placement is carried by `aria-pressed` on each row's toggles, "Outside all three: ..." and the legend's wrong-side counts (text plus a shape mark). The review gives "Your pick: ... · Answer: ..." per thing, only after the check. |

### Littermates

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| moderate | When a round ends, focus jumps to **Next round** but the outcome ("Correct on try 2: 2 points." / "Out of tries. The pair was ...") sits in the non-live `h2` prompt, so the live message carried only Mewtex's quip (4.1.3) | fixed | `aria-describedby` on **Next round** points at the prompt, so the outcome is read with the focused button. The name is unchanged for e2e. |
| moderate | Tries left were not announced after a guess (the paw row is `aria-hidden`) (4.1.3) | fixed | `.tries-left` ("2 tries left this round · 0 points") is now `aria-live="polite"`. |
| moderate | Live message and tries text were re-set to the same text on every card tap (4.1.3) | fixed | `setText()` writes only on change. |
| minor | The family-tree figure is `role=img`, so its caption (the clade, e.g. "Delphinidae · who split off first") was hidden from screen readers (1.1.1) | fixed | The `aria-label` now includes the clade: "Family tree, Delphinidae: ...". |
| serious | Review `.review-earned > .chip` and `.card.kin`: white on purple, 4.35:1 with #7b5cff (1.4.3) | fixed (token) | Both use `var(--pp-hit)`; resolved by #7454f7 (4.82:1). |
| minor | `.card.dim .card-latin`: muted on faint, 4.42:1. The cards are disabled during the reveal, so this is technically exempt as inactive UI, but the names are content (1.4.3) | needs approval | `.card.dim .card-latin { color: var(--pp-lilac-ink) }` (6.87:1). |
| minor | Hit/miss squares on the cards are purple vs lilac squares only (2.87:1 between them) (1.4.1) | needs approval | Use game-kit `verdictMark` shapes (paw / X) in `.card-marks`. The same information is already in text in the guess log and the card `aria-label`, so this is minor. |
| ok | Cards, focus and review | — | Cards are `<button aria-pressed>` whose name starts with the visible name and Latin name. Card and button `:focus-visible` rings already exist. Focus moves to Next round, then to the first card. The review is an `h2` plus a labelled `ol`, with mark rows as named `role=img`. The answer is revealed only at the end of each round. |

### Not feasible / parity notes

- **Shelf Esteem's timed look** (`board.seconds`, about 15 s) is the memory mechanic, so it falls under the 2.2.1 essential exception. During the look, every thing is a named `role=img` ("Pink mug, Top shelf, spot 1"), and **Done looking** ends it early. Screen reader users must swipe through 12 cubbies in the time, which is a real disadvantage. Full parity would need a design decision, such as an opt-in longer look or "read the shelf aloud once" assist (a visible setting, so it needs approval). Everything after the look (place, swap, Check, review) has full keyboard and screen reader parity through `placeable()`.
- None of the other three games use canvas, physics or timing. They are fully operable by keyboard and screen reader through buttons.

### Round 2 (approved visible changes)

| Game (new version) | Item | Status | Change |
| --- | --- | --- | --- |
| purrlap 0.3.6 | Loop A pressed toggle and legend chip: ink on purple (1.4.3) | fixed | CSS only: `.row .toggle:first-of-type[aria-pressed=true]` and `.loop:first-child .chip` take `color: #fff`. This is 4.82:1 once the brand purple is #7454f7. `PALETTE.purple`, which sets `--loop`, is still #7b5cff in `packages/theme/src/palette.ts`, so it is 4.36:1 until the shared token change lands there too. |
| purrlap 0.3.6 | Loop outlines below 3:1 (1.4.11) | fixed | The diagram first draws an 8px ink ring under each loop's 5px coloured stroke: 1.5px ink on each side, ink on paper 15.3:1. Fills, radii and the viewBox are unchanged; the outermost edge stays inside the viewBox. |
| purrlap 0.3.6 | Pressed B/C toggles shown mostly by colour (1.4.11, 1.4.1) | fixed | Pressed B and C get `inset 0 0 0 2px ink, inset 0 0 0 4px paper`: a thicker ink ring inside the border with the paper ring kept. Size is unchanged (44px). The demo's 24px toggles use a 1px/2px version. |
| littermates 0.5.6 | `.card.dim .card-latin` 4.42:1 (1.4.3) | fixed | `color: var(--pp-lilac-ink)` (6.87:1 on faint). |
| littermates 0.5.6 | Card hit/miss squares were colour only (1.4.1) | fixed | `.card-marks` now use game-kit `verdictMark` (paw for "correct", X for "not the pair"), with `verdict.css` imported. They are 12px, the same box as the squares, so card size and layout don't change. Selected (ink) and kin cards are marked `onDarkFill`, so marks draw in paper there. The share-grid squares in the guess log and review are unchanged. |
| shelf-esteem 0.4.6 | Instruction named only drag (3.3.2) | fixed | Copy is now "Drag or tap things onto the shelf. A full spot swaps." |

Left as is, as instructed: the Shelf Esteem Check label and the timed look.

Verified: typecheck and unit tests pass (shelf-esteem 70, purrlap 40, littermates 70). `pnpm lint:units`, `lint:spacing` and `lint:emoji` pass. No e2e selectors depended on the changed copy or classes. Focus rings were not touched.

## Pick and estimate games: Odd One Out, Fat Cat, Price Check, Sell the Mews

Games: odd-one-out (0.7.4 -> 0.7.5), fat-cat (0.9.1 -> 0.9.2), price-check (0.8.1 -> 0.8.2), sell-the-mews (0.1.1 -> 0.1.2).

Contrast ratios computed with WCAG relative luminance against the new brand purple `#7454f7` (white on it 4.82:1). Reference values: muted `#6d5f80` on cream 5.31:1, on paper 5.61:1; lilac-ink on lilac 5.40:1; ink on tangerine 8.91:1; tangerine on cream 1.62:1.

Verified: typecheck and unit tests pass for all four games (odd-one-out 46, fat-cat 109, price-check 132 + 5 skipped, sell-the-mews 57). `pnpm lint:units`, `lint:spacing` and `lint:emoji` pass.

### odd-one-out

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | The round feedback `<p role="status">` was recreated on every render. A live region inserted with its text already set is often not read, so Lock in results went unannounced (4.1.3) | fixed | Removed the role from the redrawn line. Added one visually hidden `role="status"` region (`.ooo-sr`, a copy of `.kit-sr`) at startup. After Lock in it says "Correct!/Wrong: the odd one out was X. <why>. N of M right so far." (answer shown only after the pick, as on screen). "All rounds played." on the last round, and "Round N of 6." on Next round |
| serious | Focus was lost to `<body>` on every re-render: Lock in, Next round and Review all rounds each replace the board (2.4.3) | fixed | When focus was on the board, it moves with `preventScroll` to Next round after a reveal, to the first choice on a new round, and to the review list (`tabindex=-1`) when you open the review. Pointer taps show no ring (focus-visible heuristics) |
| moderate | After the reveal, the disabled choice buttons didn't say which item was the odd one out or which was your pick. Only the fill (and an X on a wrong pick) showed it (1.3.1, 1.4.1) | fixed | `aria-label` on revealed buttons: "Bark, odd one out[, your pick]" or "Doze, your pick, wrong". Each label starts with the visible text (2.5.3) |
| moderate | The selected (not yet locked) choice shows only by a tangerine fill (1.7:1 against paper), a dropped shadow and a 2px shift. The border is unchanged (1.4.11 state indicator). `aria-pressed` is correct | needs approval | (a) Recommended: put a paw mark (`verdictMark("right")`-sized icon) before the selected item's text. (b) Thicken the selected border to 5px ink using `outline` (no layout change). (c) Fill the selected item with `--pp-purple-dark` and white text (5.77:1 fill vs paper) |
| minor | The revealed odd one out is marked only by its purple fill. The title text says which it is, so 1.4.1 passes, but there's no shape | needs approval | Add the paw mark to the correct button, as the review chips do with `chip-paw` |
| minor | Arrow keys don't move between the four choices (interaction.md fallback). Tab and Enter work, so WCAG passes | needs approval | Optional roving tabindex with arrow keys in `choiceGrid` |
| minor | Purple contrast on correct chips/buttons (`--pp-purple-dark`, 5.77:1) | ok | No change needed |

### fat-cat

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | Tries left changed after each check but were never announced. The visible count wasn't live and the paws are `aria-hidden` (4.1.3) | fixed | `.tries-left` is now `aria-live="polite"` and is written only when its text changes (so a units switch stays quiet). It reads after the live feedback message |
| moderate | Next question took focus but the answer card above it wasn't read out (1.3.1) | fixed | `aria-describedby` from Next to the card's head (label, answer, verdict). This runs between questions only, after the answer is shown |
| moderate | Focus was lost to `<body>` when the game ended: the boxes and buttons are hidden (2.4.3) | fixed | The review (`tabindex=-1`, no ring) takes focus with `preventScroll`, only if focus was in the game |
| moderate | No game-level `:focus-visible` style on buttons. Only the browser default and the inputs' own outline (2.4.7) | fixed | `button:focus-visible { outline: 3px solid var(--pp-tangerine); outline-offset: 2px }`. Outline only |
| moderate | The question steps list didn't say which step is current: only a shadow and colour showed it (1.3.1) | fixed | `aria-current="step"` on the current dot |
| minor | The worth line wasn't tied to the fields. A refused Check (wrong order, too wide) only shakes, so a screen reader hears nothing new (3.3.1) | fixed | `aria-describedby` on both fields points at the worth line, so the reason is read when either field takes focus. The line stays polite-live as before. It still speaks on every keystroke; that's existing behaviour, kept |
| minor | Field attributes: missing `enterkeyhint` (mobile contract) | fixed | From `enterkeyhint="next"` (Enter moves to To), To `enterkeyhint="go"`. `inputmode="decimal"`, `type=text`, 20px font and the wrapping `<label>` were already right. Keyboard-open CSS and `data-keyboard-context` untouched |
| minor | The finished review had no headings to move between (1.3.1, 2.4.6) | fixed | Each question's label ("Question 1 of 3") is `role="heading" aria-level="2"` in the full review |
| moderate | `.range-try` number at `opacity: .75`: 3.42:1 white on `#7454f7` (caught rows), 3.31:1 lilac-ink on lilac (crossed rows), 13px (1.4.3) | needs approval | (a) Recommended: `opacity: 1` (4.82:1 and 5.40:1). (b) Keep the dimming, set the colour explicitly and make it 15px bold: still fails, so not advised |
| minor | White on purple on `.step.done` and `.range-row.caught` (was 4.35:1) | fixed (token) | Uses `var(--pp-hit)`/`--pp-purple`, so the shared token change (4.82:1) resolves it |
| minor | `.number-input` has a fixed `height: 48px` and `.field-name` is `nowrap` with an ellipsis. At 200% text the value and the "From (kg)" label clip (1.4.4) | needs approval | (a) Recommended: `min-height: 48px` instead of `height`; same at default size. (b) Let `.field-name` wrap |
| minor | The inputs' focus outline is tangerine (1.62:1 against cream) | shared | House style. Ink (`--pp-ink`, 14.45:1) would meet 1.4.11. Decide once for every game |
| minor | The number line is decorative (`aria-hidden`); every range and the answer are also given in text | ok | No change |

### price-check

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | The whole receipt was `aria-live` and redrawn on each check, so the full table (headers and every row) was read again every time (4.1.3, noisy) | fixed | Removed `aria-live` from the receipt. Added one hidden `role="status"` region (`.pc-sr`). It says "Catnip treats: you guessed $2.97, the price was $3.00. 99.0%, right. Item 3 of 5." and "All items checked." at the end. The price is already shown after the guess, so it spoils nothing |
| serious | After Check price, `input.blur()` dropped focus to `<body>`, losing keyboard and screen reader users (2.4.3) | fixed | When focus was in the game, the next item's `<h2>` (or the review heading) takes focus (`tabindex=-1`, `preventScroll`, no ring). The input still blurs, so the phone keyboard still closes as before |
| moderate | The invalid amount error wasn't tied to the field. A bare `input.focus()` call, without `preventScroll` (3.3.1) | fixed | `aria-invalid="true"` and `aria-describedby` point to the `role="alert"` error. Focus uses `{ preventScroll: true }`. The invalid flag clears on the next item |
| minor | Missing `enterkeyhint` | fixed | `enterkeyhint="go"`. `inputmode="decimal"`, the label and keyboard-open CSS are unchanged |
| minor | White on `--pp-hit` in the `.acc.spot` pill (was 4.35:1) | fixed (token) | Resolved by the token (4.82:1) |
| minor | The field's accessible name "Your estimate in US dollars" doesn't start with the visible "$" (2.5.3). The visible label is a symbol, so this is low risk | needs approval | (a) Recommended: leave it. (b) Rename it "$, your estimate in US dollars" |
| minor | The `.price:focus-within` outline is tangerine (1.62:1 against cream) | shared | Same house-style question as fat-cat |
| minor | The receipt uses `role=table/row/columnheader/cell` and accuracy marks with spoken names ("Right/Close/Wrong") | ok | No change |

### sell-the-mews

| Severity | Issue (WCAG SC) | Status | Fix or options |
| --- | --- | --- | --- |
| serious | The status line (`aria-live`) was recreated on every render, and the chapter recap (money before and after) wasn't live at all. Picks and Play chapter outcomes went unannounced (4.1.3) | fixed | Removed `aria-live` from the redrawn line. Added one hidden `role="status"` region (`.stm-sr`). A pick or unpick says the plan and moves left. Play chapter says the recap, "Chapter N of 3." and moves left. The last chapter adds "The story is over." Nothing about future prices is said |
| serious | Play chapter redraws the board, so focus was lost to `<body>` (2.4.3) | fixed | When focus was on the board, the new chapter's `<h2>` (or "How the story went" at the end) takes focus (`tabindex=-1`, `preventScroll`, no ring). Headline toggles already refocused their card |
| moderate | Headline buttons' `aria-label` left out the visible pin number (2.5.3) | fixed | The label now starts with it: "2. Mar 2001: …. Sell here." `aria-pressed` was already right |
| moderate | The chart (`role="img"`) only gave a title. The price path drawn so far had no text form (1.1.1) | fixed | The label adds the start, latest, high and low prices for the months revealed so far. The review chart covers the whole story. Moves are listed in the story-so-far list and the review |
| moderate | No game-level `:focus-visible` style on buttons (2.4.7) | fixed | `button:focus-visible { outline: 3px solid var(--pp-tangerine); outline-offset: 2px }` |
| minor | The legend's held swatch hard-coded the brand purple `rgb(123 92 255 / .25)` | fixed | Now `color-mix(in srgb, var(--pp-purple) 25%, transparent)` |
| moderate | `.headline-month` at `opacity: .8` on a picked buy card: white at 80% on `#7454f7` = 3.68:1, 12px (1.4.3). On the tangerine sell card it's 5.77:1 and on paper 8.12:1, both fine | needs approval | (a) Recommended: `.headline.picked.buy .headline-month { opacity: 1 }` (4.82:1). (b) Drop the month's dimming everywhere |
| minor | White on purple on the picked buy card and on the chart's "B" move marks | fixed (token) | Uses `var(--pp-purple)`, so the token resolves it (4.82:1) |
| minor | The chart's SVG text is small: move letters 10px and pin numbers 11px in a 320-unit viewBox (about 11 to 12px on a 390px phone). That's below the 12px mobile rule; WCAG doesn't set a minimum | needs approval | (a) Recommended: move letters and pin numbers at 12px, with circle radius 9 and 10. (b) Leave them: the same facts are given in text |
| minor | The "held" shading is purple at 16% (about 1.3:1 against paper) | ok | Decorative; held stretches are also given in text (Sold at / Bought at rows, the legend) |
| minor | The draw animation stops under reduced motion (game CSS, the shared kit rule and `reducedMotion()`) | ok | No change |
| minor | No slider. Moves are single-tap toggle buttons with `aria-pressed`; disabled cards (no moves left) are explained by the status line | ok | No change |

### Shared

- `.kit-btn` primary purple contrast is resolved by the token change (not ours).
- The house focus ring colour, tangerine, is 1.62:1 against cream. Ink would pass 1.4.11. It affects fat-cat's inputs and buttons, price-check's field, sell-the-mews' buttons and the kit player.

### Not feasible / parity notes

None of these four games are canvas, physics or timing games. Every action is a real `<button>` or `<input>` that works from `click` alone, so VoiceOver and TalkBack double-tap and full keyboard play have full parity. Sell the Mews' chart is display only: decisions are made on the headline buttons, and the chart's spoken label plus the played list give the price history in text.

### Round 2 (approved visible changes)

| Game | Item | Status | Change |
| --- | --- | --- | --- |
| odd-one-out 0.7.6 | Selected choice indicator (1.4.11) | fixed | `.choices button.selected:not(:focus-visible) { outline: 5px solid var(--pp-ink) }`. It's an outline, so there's no layout change, and the tangerine fill stays. While the selected item has keyboard focus, the shared focus ring shows instead, so focus stays distinct. The demo stage's 12px padding leaves room for the outline |
| fat-cat 0.9.3 | `.range-try` contrast (1.4.3) | fixed | Removed `opacity: .75`: now 4.82:1 white on purple, 5.40:1 lilac-ink on lilac |
| fat-cat 0.9.3 | `.number-input` clipping at 200% text (1.4.4) | fixed | `min-height: 48px` instead of `height: 48px`. It looks the same at default size (20px text needs less than 48px). The demo's `.fake-input` keeps its fixed height. No keyboard-open rule targets the input |
| sell-the-mews 0.1.3 | Picked buy card month contrast (1.4.3) | fixed | `.headline.picked.buy .headline-month { opacity: 1 }` (4.82:1) |
| sell-the-mews 0.1.3 | Chart move letters and pin numbers too small | fixed | Move circles go from r 7 to 9 and pins from r 8 to 10. Text is 13.5 chart units: the chart is about 286px wide at a 320px phone, so that draws at 12px there, larger above. Stepped pins use a 22-unit step and threshold so the bigger pins don't overlap. The best-run ghost ring goes from r 9 to 12 so it still shows around a move. Everything stays inside the SVG viewBox, so nothing overflows at 320px |
| price-check | "$" field name; odd-one-out arrow keys | left as is | Per decision |

Verified: typecheck and unit tests pass (odd-one-out 46, fat-cat 109, sell-the-mews 57). `pnpm lint:units`, `lint:spacing` and `lint:emoji` pass.
