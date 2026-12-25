# Mobile: built for a phone first

Most players open Purrhaps on a phone, inside a sandboxed frame inside a page
that scrolls, with an address bar that comes and goes and a keyboard that
covers a third of the screen. Every rule below comes from a bug a real game
shipped. The contract and the full keyboard standard live in
`docs/creating-a-game.md` ("Layout, touch targets & motion" and "Typing on a
phone"); this file is the checklist that makes them stick, plus the
reasons behind them.

## Keyboard (games with a text field)

Read "Typing on a phone" in `docs/creating-a-game.md` first; don't build your
own mechanism. In short:

- **Design the keyboard-open layout up front.** With a 300px keyboard on a
  390×844 phone, the field, its Submit or Guess button, and the thing the
  player answers from (the clue, the question, the letters, the last
  feedback) all fit above the keyboard. Everything else steps aside.
- **Use the shared signal, never your own.** The host scrolls the focused
  field above the keyboard. Keep the button in the field's small box (or mark
  the box `data-keyboard-group`), and mark the clue with
  `data-keyboard-context`. While the player types, the SDK sets
  `<html data-pp-keyboard="open">` with `--pp-keyboard-height` and
  `--pp-visible-height`. Put the compact layout under
  `:root[data-pp-keyboard]` and size it with `--pp-visible-height`, never `vh`.
  game-kit already hides the How to play chip and `@purrhaps/play` stops
  centring. Don't scroll for the keyboard yourself, and don't listen to
  `visualViewport` in the game.
- **Never change the layout on `pointerdown`.** It moves the field out from
  under the finger and blurs it, so the keyboard opens and closes again.
  Switch on the tap's own `focus` or `click` (the SDK's mark already works
  this way).
- **Set the field's attributes** so the right keyboard appears and nothing
  rewrites the answer:
  - Numbers: `inputmode="decimal"` (or `"numeric"` for whole numbers).
    Keep `type="text"`, which accepts shorthand like `2.5k`.
  - Words: `autocapitalize="off"`, `autocorrect="off"`, `spellcheck="false"`
    and `autocomplete="off"`.
  - `enterkeyhint` names the action: `"go"`, `"send"` or `"done"` to match
    the button.
  - Enter submits through a `keydown` handler. A `<form>` submit is blocked
    by the sandbox.
  - Fields are 16px or larger, or iOS zooms the page in.
- **The field keeps focus between guesses** when the player is mid-typing
  (re-render around it, not over it), so the keyboard doesn't drop and rise
  after every Submit.
- Register game key handlers after `showIntro` resolves. Only take the keys
  the game uses, and never while focus is on a field, button or slider.

## Dragging

- **Ordering is drag to reorder with live reflow, never tap-to-swap.** Use
  `orderGame()` or `sortableList()` from `@purrhaps/play/order`. They bring the
  44px move buttons, the arrow keys, Home/End, the tap slop and the edge
  scroll.
- **Putting things in places** uses `placeable()` from `@purrhaps/game-kit`,
  with `data-place-item` and `data-place-target` attributes and
  `@purrhaps/game-kit/place.css` imported. It brings tap-to-pick then
  tap-to-place, edge scrolling and drop-zone states.
- **Aiming** uses `@purrhaps/play/aim`.
- **Drag and scroll must not fight.** Something you drag gets
  `touch-action: none`. Buttons get `touch-action: manipulation`. A row that
  can be dragged inside a long scrolling list uses `touch-action: pan-y`
  plus a short press (the shared `HOLD_MS`) or a grip handle, so a quick
  swipe still scrolls the page. Movement under about 6px is a tap, not a
  drag (`TAP_SLOP`, `DRAG_THRESHOLD`).
- **Edge scrolling goes through the host.** The host page scrolls, not the
  frame. Use `scrollPage` and `pageView()` from `@purrhaps/sdk/game`, never
  `window.scrollBy`, `scrollIntoView` or `innerHeight`. The shared helpers
  already do this; if you write a new drag, copy their `edgeScroll`.
- **Use Pointer Events with `setPointerCapture`.** Don't use the HTML5
  drag-and-drop API (no touch support), and handle `pointercancel`.
- **Targets are at least 44×44px**, including drop zones, steppers, letter
  tiles and the move buttons. Shedding Season's 36px letter tiles failed this.
  So did the avatar chip at 40px.

## Scroll and layout

- **One scrolling page.** The frame grows to the game's height and only the
  host page scrolls. That means:
  - No `overflow: auto` or `overflow: scroll` boxes.
  - No `max-height` that clips content into an inner scroller.
  - No `position: fixed` or `sticky` bars.
  - No `height: 100%` or `100vh` on `html`, `body` or the root.
- **Never size from the frame's height.** Raw `vh` and `@media (max-height)`
  see the frame, which grows to fit the game. A phone's address bar showing
  or hiding resizes it again, so the game refits in a loop, which is how Rule
  Breaker jumped. Use `var(--pp-viewport-height)` or `var(--pp-vh)` instead,
  and `whenShortScreen()` from `@purrhaps/play/screen` for short phones.
  `pnpm lint:units` enforces this.
- **Don't scroll against the player.** Scroll only in direct answer to their
  action: a tap that reveals feedback, a drag near the edge, the intro
  closing, moving to the next round. Never scroll on a timer, an animation
  end, a resize or a `visualViewport` change. The host drops a scroll request
  that arrives while the player is scrolling. Use `revealInPage(top, bottom)`
  to bring something into view, so the scroll is as small as possible.
- **Keep the relevant thing on screen.**
  - Feedback for a move appears next to the control that made it (the mark on
    the row, the result under Weigh), not in a banner off screen.
  - While the player interacts, the question, clue or target they are working
    from stays visible.
  - If a move pushes the result below the fold, `revealInPage` it from that
    same tap.
  - Check this with a finger's-eye view at 320×560: after every action, can
    you see what you did and what happened?

## Fit and visuals

- **Width.** Works at 320, 360 and 390 px wide (and up to desktop) with no
  sideways scrolling, nothing clipped and no text cut off.
  - Long words wrap (`overflow-wrap: anywhere` on user-facing strings).
  - Mascot bubbles wrap and stay inside the screen.
  - Grids shrink their columns instead of overflowing.
  - Count a row of 44px targets before you design the board: a 320px phone
    leaves about 300px, so six targets in a row is the limit (Furlcrum's
    seesaw was pitched with four seats a side and shipped with three). Leave
    slack for anything that rotates or tilts: its corners swing outward.
  - Things that hang off an edge count too. `landInTurn`'s paw seal sits
    12px off a right answer's top-right corner; on answers that fill a phone,
    pull it in (`.your-row .kit-seal { right: -6px }`, inside the page's 8px
    edge). Add the game to `e2e/seals.spec.ts`, which plays the landing live:
    restored boards never replay it.
- **Text.** Text is 12px or larger. Fields are 16px or larger.
- **Safe areas.** The host page handles the notch and home bar
  (`viewport-fit=cover`, `env(safe-area-inset-*)`). Overlays that a game puts
  in the page must not sit under them.
- **Hover.** No affordance exists only on hover. Selected states show by
  fill, border and `aria-pressed`.
- **Layout shift.** The budget is 0.01 or below, measured on the host page.
  - Chrome doesn't count shifts inside the frame as caused by input, so a
    game that resizes after a tap shows up there.
  - Reserve space for anything that loads or appears: stable heights for the
    feedback line, the review and the lives row.
  - Don't swap layouts after first paint.
- **Spacing.** Every vertical space comes from the `--pp-space-*` tokens,
  chosen by relationship, and containers use `gap` (`docs/spacing.md`,
  `pnpm lint:spacing`).
- **Reduced motion.** Respect `prefers-reduced-motion`: drags and reflows
  still work without the animation.

## Verify on real phone widths

- **The Playwright MCP browser renders game iframes at about 640px wide**, so
  a manual check there hides phone bugs. Judge mobile only from e2e runs or
  `scripts/playthrough.mjs` at the real widths: 320×560, 360×740 and 390×844.
- **What to add:**
  - **`apps/web/e2e/mobile.spec.ts`.** Every scheduled game is checked
    automatically at 320×560 and 390×844: intro, first screen and finished
    review. The checks cover overflow, 44px targets, 16px fields, 12px text,
    covered controls and nested scrollers. Add a finished-board recipe to
    `FINISHED_BOARDS` in `e2e/mobile-finish.ts` so your review is audited.
    Never add your game to `KNOWN`; fix it instead.
  - **Keyboard.** Add the game to `KEYBOARD_GAMES` in `e2e/keyboard.spec.ts`,
    which simulates a 300px keyboard (`e2e/keyboard.ts`: `openKeyboardOver`,
    `aboveKeyboard`). Assert that the field, the button and the
    `data-keyboard-context` clue are above it, and that typing causes no
    layout shift.
  - **Drag on touch.** With `hasTouch` and `isMobile`, call `settled(page)`
    (`e2e/layout.ts`) before reading boxes. Drag with `page.mouse` in steps,
    and assert no inner scrollers mid-drag. `e2e/rule-breaker.spec.ts`
    shows the pattern. Test the tap fallback with `tap()`.
  - **Scroll holds.** Scroll the page partway, make a move that shouldn't
    scroll (a pick, an undo), and assert `window.scrollY` is unchanged. For a
    move that should reveal something, assert it is now in the viewport.
  - **Layout shift.** The game's flows stay under the
    `e2e/layout-shift.spec.ts` budget.

## Pre-ship mobile checklist

Every box is checked at 320×560 and 390×844, and the width ones at 360 as
well, before the game is scheduled:

- [ ] No sideways scroll, clipping or cut-off text at 320, 360 and 390 px;
      Mewtex's bubbles wrap inside the screen.
- [ ] Every control is 44×44px or larger; text is 12px or larger; fields are
      16px or larger.
- [ ] One scrolling page: no inner scrollers, fixed or sticky bars, raw `vh`
      or height media queries (`pnpm lint:units` passes).
- [ ] A drag never scrolls the page and a scroll never starts a drag; long
      drags edge-scroll; the tap fallback and keyboard path work; ordering
      uses `sortableList` or `orderGame` (never tap-to-swap).
- [ ] With a 300px keyboard, the field, its button and the
      `data-keyboard-context` clue fit above it; the compact layout is under
      `:root[data-pp-keyboard]`; nothing changes on `pointerdown`; `inputmode`,
      `enterkeyhint` and autocorrect are set.
- [ ] After every action, its feedback is next to the control and the current
      clue or target is visible; the game never scrolls on its own or against
      the player.
- [ ] Host-page layout shift is 0.01 or below through intro, play, finish and
      reopen.
- [ ] Vertical spacing comes only from the `--pp-space-*` tokens
      (`pnpm lint:spacing`).
- [ ] Nothing depends on hover; reduced motion works.
- [ ] `mobile.spec.ts` (with a `FINISHED_BOARDS` recipe), `keyboard.spec.ts`
      (if typed) and the game's own drag and scroll tests pass, and you looked
      at the 320px screenshots.
