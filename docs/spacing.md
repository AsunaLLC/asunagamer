# Spacing

Every vertical space in Purrhaps is chosen for a reason: how closely the two
things it separates belong together. The closer they belong, the smaller the
space, so the eye groups the page the way it is meant to be read.

The tokens live in `packages/theme/src/tokens.css`. Host pages and the shared
game packages use nothing else; `pnpm lint:spacing` (part of `pnpm check`)
fails on a raw length.

## The scale

One line of body text is 24px (16px at a 1.5 line height). Every space is a
fraction or multiple of that line, on a 4px grid:

| Token | px | Of a line |
| --- | --- | --- |
| `--pp-space-1` | 4 | 1/6 |
| `--pp-space-2` | 8 | 1/3 |
| `--pp-space-3` | 12 | 1/2 |
| `--pp-space-4` | 16 | 2/3 |
| `--pp-space-6` | 24 | 1 |
| `--pp-space-8` | 32 | 4/3 |
| `--pp-space-12` | 48 | 2 |

## Pick by relationship

Layout uses the five named spaces. Ask what the two things are to each other:

| Relationship | Token | px | Examples |
| --- | --- | --- | --- |
| **Inline**: a label and its value, an icon and its text | `--pp-space-inline` | 4 | a history entry and its date line, a tier pill and its count |
| **Related**: one idea in two parts | `--pp-space-related` | 8 | eyebrow, title and status line of today's card; a button and its helper text; a form label and its field; a heading and the list it labels |
| **Group**: siblings of the same kind | `--pp-space-group` | 12 | the day's three puzzle cards; the fields of a form; the parts of a game's how-to-play intro |
| **Section**: distinct blocks | `--pp-space-section` | 24 | Mewtex, the day's heading, the list, the meter and sharing in today's card; the blocks of the results sheet and dialogs; the landing page's cards; one blank line between paragraphs |
| **Page**: the page's bottom edge and the footer | `--pp-space-page` | 32 | the end of the landing, all days, legal pages and the footer |

Two rules follow from these:

- **A box's inset is at least the largest gap inside it.** Today's card
  separates its blocks by a section, so its padding is a section too: nothing
  sits closer to the border than to its neighbour.
- **A heading sits closer to what it labels than to what came before.**
  `.stats h3` is a section below the previous block and related above its
  numbers.

Bars are not content. The site header and the game page's top bar centre
their 44px controls with a group of inset; the first block of the page brings
its own section below them. A rule (the border on Stats & history, the dashed
line above the testing aid) marks where a block starts; it adds no space of
its own beyond the block's inset.

The other scale steps (`--pp-space-4`, `--pp-space-12`) are for the inside of
components, such as a control's padding, where the relationship is a box edge
and its content rather than two blocks.

## Gap, not margins

- **The container owns the space between its children.** Stack blocks with
  flex or grid `gap`, and give the children no outer vertical margin. Gaps
  add up the same everywhere; margins collapse in block flow but not in flex
  or grid, so the same margins give different spaces in different places.
- Containers that stack blocks reset their children:
  `.results-body > *`, `.dialog-body > *` and `.dialog-content > *` get
  `margin-block: 0`, so a `<p>`'s default margins never add to the gap.
- When two neighbours need a different relationship from the rest of a
  stack, **wrap them**: `.today-head` (eyebrow, title, status) and
  `.today-share` (Share and its note) are related groups inside a card whose
  blocks are a section apart. Never use a negative margin to pull one pair
  closer.
- The first child of a block starts at the block's top
  (`.stats > :first-child { margin-top: 0 }`): the space above a block
  belongs to its container.

## Exceptions

The lint accepts `0`, `auto`, `var(--pp-space-*)`, `env(safe-area-inset-*)`
and `calc()` / `min()` / `max()` / `clamp()` built from those. Negative
offsets (an overlap, not a space) and 1-2px hairline nudges pass too.
Anything else must say why on the same line:

```css
margin: 0.18em auto; /* spacing: the half-leading of the title it stands in for */
```

## Games

Games get the tokens with `@purrhaps/theme/tokens.css`, and the shared game
chrome (`@purrhaps/game-kit`, `@purrhaps/play`) uses them. Game CSS follows
the same rules, and `pnpm lint:spacing` enforces them in every game.

If a large change ever needs time to convert, an optional
`scripts/spacing-baseline.json` (`{ "game-id": count }`) lets a game keep up
to that many raw spaces while it is fixed; lower the number as you go and
delete the file at 0.
