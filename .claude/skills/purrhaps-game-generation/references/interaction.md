# Interaction: simple controls for hard puzzles

The puzzle should be hard; the controls should be obvious. A player should be
able to *see* how to act without reading, and every action should be the
gesture they'd make with real objects.

## Principles

1. **Direct manipulation.** If something conceptually moves somewhere (a weight
   onto a pan, a card into a slot, a tile into a group), the player **drags it
   there**. Don't make them tap to cycle through states.
2. **One gesture per intent.** Count the inputs needed for one decision; it
   should be one (drag, tap, type) or two (pick, then place). If setting
   something takes repeated taps (Tip the Scale's off → left → right cycling),
   the interaction is wrong.
3. **Visible affordances.** Draggable things look grabbable (sticker shadow,
   lift on press); drop zones show themselves (dashed outline) while dragging
   and highlight when a drop would land. Selected states are unambiguous
   (fill + border + `aria-pressed`), never hover-only.
4. **Immediate, reversible feedback.** Show the consequence of a move before
   it's committed (the item sits on the pan; the order reflows) and let players
   undo freely until they submit. Only the submit costs a life.
5. **Explicit commit.** One clear, plain button spends the life ("Weigh",
   "Submit order", "Guess", "Check"). Confirm only when an action is
   irreversible and easy to trigger by accident.
6. **Every gesture has a fallback.** Drag must also work as **tap-to-pick, then
   tap-to-place** and by **keyboard**, with ≥ 44×44px targets. This isn't the
   primary path; it's for accessibility and precision.

## Choosing the input

| Mechanic | Primary input | Fallback | Avoid |
| --- | --- | --- | --- |
| Put things in order | Drag to reorder with live reflow (`orderGame` in `@purrhaps/play`) | 44px up/down buttons, ArrowUp/Down, Home/End | Tap-to-swap |
| Put things into places (pans, groups, slots, bins) | Drag item onto the place; drag back to the tray to remove | Tap item, then tap the place | Tap-to-cycle states, per-item dropdowns |
| Choose one of several | Single tap with a clear selected state | Arrow keys between options | Long-press, double-tap |
| Set a number in a small range | Tap the value directly (1–6 buttons) or a slider | Arrow keys / steppers | Repeated +/− taps for big jumps |
| Estimate a number | Typed number (`inputmode="decimal"`, shorthand like `2.5k`), optionally a log slider | — | `<form>` submit (blocked by the sandbox) |
| Guess a word | Text field + Enter + a visible button, with a keyboard-open layout (`references/mobile.md`) | — | Custom on-screen keyboards unless letters are constrained |
| Aim / shoot | Drag on the playfield to aim, power control, step buttons to fine-tune | Arrow keys | Timing- or reflex-based input |
| Draw a path / connect | Drag across cells; release to commit | Tap cells in sequence | Hold-and-wait gestures |

## Worked example: Tip the Scale, done right

What shipped: tap a shape to cycle it off → left pan → right pan → off. Setting
"circle and triangle vs square" took four taps, and the only feedback was a
small L/R badge.

What it should be:
- A tray of shapes under the scale. **Drag a shape onto a pan**; it lands and
  the pan dips slightly to show it's loaded (no result yet).
- **Drag it back to the tray** (or onto the other pan) to move it.
- Fallback: tap a shape (it lifts), then tap a pan or the tray.
- "Weigh" spends a life and animates the tilt; the pans keep their shapes so
  the result stays readable, and a "Clear pans" button empties them.
- Answer weights: tap the number for each shape directly (1–6 buttons). This is
  a direct pick, so it's fine.

## Implementing drag in the sandbox

- Use **Pointer Events**, not the HTML5 drag-and-drop API (it doesn't work with
  touch and is awkward in iframes): `pointerdown` → `setPointerCapture` →
  `pointermove` → `pointerup`/`pointercancel`.
- Set `touch-action: none` on draggable items so the page doesn't scroll
  mid-drag; keep `touch-action: manipulation` on buttons. A draggable row in
  a long list uses `pan-y` plus a short hold or a grip so swipes still scroll
  (see `references/mobile.md`, "Dragging").
- Move a floating copy (or the element itself, via `transform`) under the
  pointer; find the drop target from the pointer position with
  `document.elementFromPoint` or by testing target rects.
- Treat a tiny movement (< 6px) as a tap, so the tap-to-pick fallback and drag
  share one handler.
- On `pointercancel` or a drop outside any target, animate back to the origin.
- The host page scrolls, not the frame: edge-scroll a long drag with
  `scrollPage` and read the screen with `pageView()` from `@purrhaps/sdk/game`
  (a still pointer moves by the change in `pageView().shift`). Prefer
  `placeable()` or `orderGame()`, which already do this.
- Mirror state in `aria-*`: a live region announces "Circle placed on the left
  pan"; each place is a button for the tap fallback.
- Reduced motion: no fly-back or settle animations; just move it.
- Ordering already exists: use `orderGame` or `sortableList` from
  `@purrhaps/play/order`; places use `placeable()` from `@purrhaps/game-kit`. For
  place-onto-target drags, if `@purrhaps/play` or `@purrhaps/game-kit` doesn't
  have a helper yet, the first game that needs one should add it to the shared
  package (with an e2e test), not bury it in one game.

## Testing interactions

- In Playwright, test the primary gesture: `locator.dragTo(target)` or
  `page.mouse.down/move({ steps: 10 })/up` within the game frame; with
  `hasTouch`, use `tap()` for the fallback.
- Test the fallback separately (tap item → tap target), and keyboard if the
  mechanic supports it.
- Test that dragging alone never spends a life; only the commit does.
- Screenshot mid-drag once to check the drop-zone highlighting.
- At 320×560, every target must stay ≥ 44px and nothing may overflow
  horizontally. The full phone checklist (keyboard, scroll, fit, layout
  shift) is in `references/mobile.md`.

## Copy

- Controls name the action in plain words: "Weigh", "Test this tile",
  "Submit order", "Guess", "Check". Don't hide actions behind cat jargon
  (no "Pounce" buttons; use "tries" or "lives", not "paws", in text).
- Disabled buttons say why ("Already tested", "Put a shape on each pan").
- The empty-state hint says what to do first ("Drag a shape onto a pan").
