---
name: manga-page-layout
description: Use when laying out, lettering, rendering or exporting manga pages for a Mewtex chapter - writing manga/<chapter>/pages/N.js specs (panel shapes, gutters, bleeds, insets, frame breaks, speech balloons, thought text, captions, SFX), rendering with manga/tools/render.mjs and building the chapter PDF with manga/tools/export.py - or when fixing balloon placement, fonts or reading order. Stage 4 of 4 (after manga-in-world-text).
---

# Manga page layout and lettering

Pages are built in code: `manga/tools/engine.js` turns a page spec into a 1600x2400 SVG
(panels clipped from the generated art, borders, balloons, SFX), and `render.mjs` screenshots it
in headless Chromium. All lettering is vector text in OFL fonts. **Nothing is drawn by the
image model.**

## Inputs and outputs

- **In:** `script.md` (layout and exact text), `art/pN-M.png` and `art/baked/pN-M.png`
  (stage 2 and 3), fonts in `manga/tools/fonts/`.
- **Out:** `manga/<chapter>/pages/<N>.js`, `export/page-<N>.png` (1600x2400),
  `export/<chapter>.pdf` (reading order) and `export/spread-<R>-<L>.png` previews.

**Images are local only.** `art/`, `refs/` and `export/` (and every image or PDF under
`manga/`) are kept outside the repo and gitignored. Before working on a chapter, copy its
panel art into `manga/<chapter>/art/` and model sheets into `manga/<chapter>/refs/`; never
commit images. See `manga/README.md`.

## Commands

```sh
pnpm install                                      # playwright-core for manga/tools
python3 manga/tools/bake.py manga/<chapter>       # baked art must exist first (manga-in-world-text)
node manga/tools/render.mjs manga/<chapter> 5     # one page while iterating
node manga/tools/render.mjs manga/<chapter>       # every pages/*.js
python3 manga/tools/export.py manga/<chapter>     # PDF + right-to-left spread previews
python3 manga/tools/grid.py /tmp/g.png manga/<chapter>/art/p5-2.png:0,0,1536,1024:100   # read art coords
QA_GEOM=1 QA_STRICT=1 node manga/tools/render.mjs manga/<chapter>   # lettering QA gate (exit 1 on any issue)
python3 manga/tools/qa_overlay.py manga/<chapter> /tmp/qa.png        # draw keep-out zones, mouths, tails
```

`render.mjs` exits non-zero and prints `ERROR` if a spec throws; console and page errors
are echoed. Browser lookup: `$CHROME_PATH`, then Playwright's installed Chromium
(`pnpm --dir manga/tools exec playwright-core install chromium-headless-shell`), then
system Chrome.

## Writing a page spec

Full option reference: `references/page-spec.md`. Copy the closest Rinse Cycle page
(`manga/rinse-cycle/pages/`): 1 is the opener with a bleed, oval flashback and overlapping
insets; 3 has a diagonal gutter, frame-break pops and a floating borderless inset; 5 has
the slash panel, pacing through gutters and the split eye strip; 6 is the splash with a speed
burst and a paw breaking the frame; 7 has the porthole and a panorama; 8 has the vignette
and the bottom bleed with an inset.

- Page box is 1600x2400; the live margin is about 80 px. Bleeds run to -10 or 1610 and
  use `edges` to draw only the inner borders.
- **Right to left.** Panel 1 is top right. In two-shots the first speaker is on the right
  and their balloon is higher or further right. In a right-to-left book odd pages are
  left-hand pages (folio bottom left, `[70, 2372]`) and even pages are right-hand pages (folio
  bottom right, `[1530, 2372]`). Spreads are 2|3, 4|5, 6|7, with the even page on the right.
- Gutters: default ~16 px, action ~14 px, silent beats 60-130 px of white.
- `P(id, fx, fy)` maps a point in an image (fractions of width/height) to page coordinates,
  so balloon tails can point at a mouth in the art: `tail: P('p3', 0.4, 0.35)`.

## Lettering rules

- **Fonts (all OFL):** Mewtex speaks in **Patrick Hand SC** (`who: 'm'`, mixed-case
  source that renders as small caps, auto-scaled ×1.12). Everyone else uses **Comic Neue Bold**
  (uppercased automatically; `*word*` gives bold-italic emphasis). SFX use **Bangers** (impact)
  and **Knewave** (`font: 'brush'`, soft or ambient). The user disliked the first Mewtex font;
  don't swap fonts without asking. Licence texts are in `manga/tools/fonts/`.
- Balloon types: `speech` (smooth oval), `small`, `wobble` (thin wobbly, for mumbles),
  `shout` (spiky burst), `thought` (borderless haloed text), `caption`, `captionDark`.
  Off-panel speakers: point the tail out of the panel edge.
- **Never cover a face, eyes or a key prop.** Check every balloon at full resolution (crop
  with PIL), not just in the thumbnail.
- **Tails point at the speaker's mouth**, never at the listener. A wrong-speaker tail
  happened on page 5 panel 2.
- Minimum dialogue size about 22 px at 1600 wide; SFX can cross borders and gutters; ambient
  SFX are small and repeated.
- If the art came with blank bubbles that couldn't be edited out, put the real balloon
  exactly over them (`rx`/`ry` to match).
- **No in-world text here.** Signs, labels, displays and screens are baked into the art
  (`manga-in-world-text`). The spec's `labels` overlay exists but produced flat,
  "added on top" text the user rejected; don't use it for things printed in the world.
- No emoji.

## Frame breaks and insets

- `pops`: polygons in **image pixels** cut from the same art and drawn above the borders,
  with a white halo (a paw kicking through the bottom border, glasses flying out the top).
  Trace them on `grid.py` output; keep the polygon tight, or the halo shows as a white blob.
- `halo: 12` on an inset that overlaps other panels gives the white separation ring.
- `border: false` + `vignette: true` gives the soft, borderless warm panel.

## Quality gate (nothing reaches the user without it)

Run the full QA gate in `references/qa-checklist.md`:

1. Declare `avoid` keep-out zones (faces, bodies, key props, with `mouth` points) in every page
   spec and give every tailed balloon a speaker (`by:`). Render with
   `QA_GEOM=1 QA_STRICT=1 node manga/tools/render.mjs manga/<chapter>` until it exits clean, and
   check the zones themselves with `python3 manga/tools/qa_overlay.py manga/<chapter> /tmp/qa.png`.
2. Run an **independent critic**: a subagent that sees only the rendered images, the checklist and
   a story summary, and reports issues with coordinates. Fix and re-run on all pages until it
   replies CLEAN. Include that report in the handoff.

Also check:

- [ ] Renders without `ERROR`; `export.py` asserts every page is 1600x2400.
- [ ] Read each spread right to left in `export/spread-*.png`: panel order, balloon order
      and speaker order are unambiguous.
- [ ] No balloon covers a face; every tail starts near the speaker's mouth and crosses no face or body; no text under 22 px.
- [ ] Mewtex lines are in Patrick Hand SC and match `script.md` exactly.
- [ ] Odd pages end on the hook; the page after a turn opens on the payoff.
- [ ] Full-resolution crops checked for: SFX clipping at the trim, halos, pops, small text.
- [ ] Rebuild the PDF after any page change; the PDF page count equals the page specs.

## Lessons from the Mewtex origin post (X)

- The gate works only if it's run to the end: it took 17 independent-critic rounds before the
  set came back CLEAN. Most finds were art logic (a mirrored calico patch in a back view, the
  wrong drawing paw, a lit ceiling tube in a "dark" office, a sheet edited with notebook holes),
  which the automated check can't see. Never skip the critic because the automated pass is green.
- Image edits regress other things (a fix dropped the paw prints from the sketch, another
  re-added a removed mouse). Re-check the whole panel after every edit, not just the fixed spot.
- Pairs of lines from one speaker read best as linked balloons (`links: [[i, j]]` in the
  overlay) with a single short tail.

- Tails aimed "at the speaker" ended up crossing his face three times; tips belong just
  outside the face on the mouth side. The automated `avoid` check now catches this.
- Readable fake emails looked wrong; a printout nobody should read gets greeked lines
  (`greek=` in bake jobs) in the paper's perspective.
- Spec sizes: `size: [1536, 2048]` for 3:4 social images.

## Lessons from Rinse Cycle

- Iterate one page at a time and review downscaled 800x1200 copies plus full-res crops. Put
  two pages side by side in one image to save on image views.
- `fit: 'contain'` + `zoom` + `free: true` is the escape hatch when cover-cropping chops
  heads (p6-4, the splash, the phone screen at `zoom: 2.2` to make the hint legible).
- Rotating art to follow a slash panel (`rot: 24`) kept the action visible in the diagonal.
- Title lettering went over the sky, not the storefront: check what big SFX cover.
