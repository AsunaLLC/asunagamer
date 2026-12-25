# Accessibility: every player can play

Every game meets **WCAG 2.2 AA** on the web and on phones, with VoiceOver
(iOS) and TalkBack (Android) as well as a keyboard. That's the same bar as
the host pages. Most of it comes free from the shared helpers, so the job is
to wire them correctly and not break what they give you. Accessibility must
never cost the mobile contract in `references/mobile.md`: no reflow, no
layout change on `pointerdown`, no unexpected scrolling.

## What the shared helpers already do (don't duplicate it)

- **`showIntro`** (game-kit) is a labelled `dialog`. It focuses Start, makes
  the game behind it inert and treats Escape as Start or Back. Its demo
  stage is hidden from screen readers, and a polite caption reads out each
  step. Don't add intro focus, inert or Escape handling in the game.
- **`orderGame` / `sortableList`** (play): each card is a focusable group
  that moves with the arrow keys, Home and End, and it announces "position N
  of M". The review badges have spoken names.
- **`placeable()`** (game-kit): tap-to-pick then tap-to-place, with keyboard
  support and announcements of each pick and placement.
- **`lives`** (game-kit) is `role="img"`, labelled "N lives left".
- **`verdictMark` / `verdictTracker` / `verdictTag`** give right, close and
  wrong a shape (paw, ~, X) and a spoken word, so meaning never rests on
  colour.
- **`.kit-sr`** (in `@purrhaps/game-kit/place.css`) hides text visually but
  keeps it for screen readers. If you don't import `place.css`, copy those
  rules into your `style.css` under your own class.

## Your game's checklist

1. **Names and roles.**
   - Every control is a real `<button>`, `<input>` or `<a>` with an
     accessible name. Don't use a `div` with a click handler.
   - Selected states use `aria-pressed` (toggles) or `aria-checked` (radios).
   - `aria-label` only goes on an element with a role that allows a name.
     On a plain `div` or `span` it's prohibited (axe `aria-prohibited-attr`):
     give a picture `role="img"`, or a board cell `role="gridcell"` inside
     `role="grid"` rows.
   - Decorative SVG is `aria-hidden="true" focusable="false"`.
2. **The label contains the visible text** (WCAG 2.5.3, axe
   `label-content-name-mismatch`). A button showing "7" whose label is
   "Bowl B" fails; "7, bowl B" passes. Voice Control users say what they see.
3. **Announce game state politely, never early.**
   - Create one `role="status"` (polite) region at startup and change only
     its `textContent`. A region added at the moment of the message is often
     not read.
   - Announce what a Submit, Check or Guess produced: the feedback, then the
     tries or lives left. Also announce solved, out of tries and the end
     state.
   - Don't repeat what the shared helpers already say about each move.
   - Never put the answer in the region before the game is over.
   - Prefer the visible status line when there is one; otherwise use a
     `.kit-sr` region. A hidden region must not add height or cause reflow.
4. **Playable end to end by keyboard.**
   - Tab reaches every action in reading order.
   - Enter or Space activates; arrow keys move within a grid or a group.
   - Nothing traps focus.
   - Focus is visible, matching the house style:
     `:focus-visible { outline: 3px solid var(--pp-tangerine); outline-offset: 2px; }`.
     An outline never changes layout; a border would.
   - After a re-render, put focus back on the control the player was using
     with `focus({ preventScroll: true })`, never a bare `focus()`. Never
     call `scrollIntoView`.
   - Game-wide key handlers ignore keys while focus is on a field, button or
     slider, and are registered after `showIntro` resolves.
5. **Drag always has a keyboard and tap path.** Use the shared helpers.
   - A custom drag, draw or aim needs Enter, Space or arrow-key equivalents.
     Catwalk's walk, for example, can be drawn cell by cell.
   - Keyboard handlers sit beside the pointer handlers. They never change
     `touch-action`, pointer capture or the hold behaviour.
6. **Screen readers on touch.** VoiceOver and TalkBack double-tap sends a
   plain click at the centre of the element, so every action must work from
   `click` alone, not only from a pointer drag. A drag-only target needs a
   tap path.
7. **Targets** are at least 44×44px (`references/mobile.md`).
8. **Contrast.**
   - Text needs 4.5:1. Large text needs 3:1 (24px, or 18.66px bold).
   - Borders that identify a control, and meaningful graphics, need 3:1.
   - Use the theme tokens: `--pp-purple` and the `--pp-tier-*` palette are
     tuned for white text.
   - Never use pale text on a coloured fill (lilac on purple, grey on lilac).
9. **Not by colour alone.** Right, close and wrong show a shape and a word,
   from the verdict kit. Pink edge numbers, highlighted cells and selected
   cards also need a pattern, an icon, a border change or text.
10. **Reduced motion.** Under `@media (prefers-reduced-motion: reduce)`,
    remove movement: fly-ins, shakes, bounces, tilts, confetti. The game
    still works and the meaning still shows.
11. **Zoom and text size.** At 320px with 200% text, nothing clips. Don't
    set fixed heights on text boxes; let them grow.
12. **Review and intro read well in order.**
    - The finished review has a heading and a list or table in the order
      shown.
    - Each row says what it is ("Guess 2: 40%, too low").
    - It reveals the answer only after the game ends.
13. **Canvas, physics and timing games.** Give the best feasible
    alternative:
    - a keyboard path (arrow keys aim, Enter fires, steps fine-tune);
    - a text description of the board and of each outcome in the status
      region;
    - no time limit on decisions where the design allows it.
    Where full parity isn't feasible (reacting to a beat, for example), say
    so in the ledger entry and in your report.

## Testing

- **`apps/web/e2e/a11y-games.spec.ts`** runs axe-core (WCAG 2.2 A and AA,
  through `axeViolations` in `e2e/axe.ts`) on every game's intro, first
  screen and finished review, on a 390px phone, inside the game frame.
  - Scheduled games open as today's puzzle; the rest open as spin level `l1`.
  - The review needs a `FINISHED_BOARDS` recipe in `e2e/mobile-finish.ts`
    when a blind player can't end the game. Open-ended puzzles finish solved.
  - A new game must pass with no entries in `KNOWN` or `PENDING`.
- **Keyboard e2e:** in your game's spec, play one full round with
  `page.keyboard` only (Tab, Enter, arrows), and assert the status region
  reads the outcome.
- **By hand, once per game:**
  - VoiceOver on an iPhone, or Safari's VoiceOver on a Mac with the
    simulator, swiping through the intro, one move and the review;
  - TalkBack on Android Chrome if you can;
  - reduced motion turned on;
  - browser zoom at 200% at 320px.

## Pre-ship accessibility checklist

- [ ] `a11y-games.spec.ts` passes for intro, play and review, with no
      `KNOWN` or `PENDING` entries for the game.
- [ ] Every control has a name containing its visible text; no
      `aria-label` on a role-less element.
- [ ] One polite status region announces each commit's feedback, the
      tries left and the end, without spoiling the answer.
- [ ] Fully playable by keyboard with a visible focus outline; every drag
      has a keyboard and a tap path; focus never scrolls the page.
- [ ] Meaning never depends on colour alone; text passes 4.5:1.
- [ ] Reduced motion removes movement; 200% text at 320px doesn't clip.
- [ ] The review reads sensibly in order on VoiceOver.
- [ ] Any parity gap (timing, physics) is written in the ledger entry.
