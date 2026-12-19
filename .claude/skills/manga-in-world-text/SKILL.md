---
name: manga-in-world-text
description: Use when a manga panel needs text that physically exists in the scene - signs, taped notices, labels, bottle or tape writing, neon, vending or LED displays, phone and computer screens, stamped plates - for a Mewtex chapter. Bakes the text into the panel art with perspective, curvature, occlusion, surface shading and wear via manga/tools/bake.py and manga/<chapter>/bake_jobs.py, so it looks written or printed there rather than overlaid. Stage 3 of 4.
---

# In-world text, baked into the art

The user's feedback on the first draft: **"the text on the posters and stuff is not really
placed correctly, looks like it was added on top, doesn't look like it was really written there,
not from correct perspective"**. Flat SVG labels over the art are not acceptable. In-world text
is rendered flat, warped onto the real surface, masked to it and blended into its shading,
then written into a baked copy of the panel that the page spec uses.

Dialogue, captions and SFX are not in-world text; they belong to `manga-page-layout`.

## Inputs and outputs

- **In:** `manga/<chapter>/art/<key>.png` generated with the surface **blank** (stage 2
  prompts ask for "BLANK ... (no writing)"), and the exact words from `script.md`.
- **Out:** `manga/<chapter>/bake_jobs.py` (a `JOBS` dict) and
  `manga/<chapter>/art/baked/<key>.png`; the page spec then points at `art/baked/<key>.png`.
  Baking is deterministic (seeded), so `art/baked/` is a build product.

**Images are local only.** `art/`, `refs/` and `export/` (and every image or PDF under
`manga/`) are kept outside the repo and gitignored. Before working on a chapter, copy its
panel art into `manga/<chapter>/art/` and model sheets into `manga/<chapter>/refs/`; never
commit images. See `manga/README.md`.

## Commands

```sh
pip3 install -r manga/tools/requirements.txt
python3 manga/tools/quads.py manga/<chapter>/art/p1-5.png 480,120,200 620,240,200   # seed point(s) -> corners
python3 manga/tools/grid.py /tmp/g.png manga/<chapter>/art/p2-1.png:400,170,760,420:20:2  # verify corners on a zoomed grid
python3 manga/tools/bake.py manga/<chapter> p1-5 p2-1    # bake some keys
python3 manga/tools/bake.py manga/<chapter>              # bake everything in JOBS
node manga/tools/render.mjs manga/<chapter> 1 2           # re-render the pages that use them
```

## Process

1. **List every surface** in the chapter that carries words (script plus a look at the art:
   generators add extra blank notices; Rinse Cycle had five more than the script).
   Words the reader can't see at print size don't need text, but a visible blank notice
   looks unfinished, so letter it.
2. **Find the quad**: corners in image pixels, ordered TL, TR, BR, BL **as the text should
   read**. Start with `quads.py` from a seed point inside the surface. It works for
   isolated paper and displays, but it leaks into adjoining white (walls, other paper, the
   whole counter). When the area is huge or the quad hugs the image edge, read the corners by
   hand from `grid.py` (labels are absolute pixels; don't add crop offsets yourself, which
   caused a misplaced phone-screen bake once). A surface cut off by the frame can have corners
   outside the image (the page 5 notice uses negative x).
3. **Write the job** (options in `references/bake-options.md`):
   - Paper notices: `font='marker'`, `mask=(lo, hi)` so ink only lands on the paper and
     goes behind tape and fingers, `wear=0.2-0.25`, `jitter=1.5-2`, `soft=0.7`.
   - Curved things (bottles, tape on a jug): `curve=0.3-0.45` compresses toward the edges.
   - Stamped or worn plates: `font='stencil'`, `wear` up to 0.85 for a rubbed-off label,
     low `opacity`.
   - Neon: a `mode='dead'` pass with all letters (unlit tube, `tube=135`), then a
     `mode='neon'` pass with the lit letters (the half-dead "LUCKY LIN_" sign).
   - Backlit displays: `mode='backlit'`, `font='lcd'`, `dots=5` for an LED matrix.
   - Screens: `font='ui'` with `weight`; keep ink dark and edges crisp (`soft=0.45`).
   - Handwriting by a character: `font='hand'` (Noa's "NOA'S. DO NOT STEAL." tape).
4. **Bake and inspect**: crop every baked region into one montage and check it.
5. **Point the page spec** at `art/baked/<key>.png`, re-render and check at page scale:
   is it legible at print size? If not, zoom the panel (the phone hint needed `zoom: 2.2`) or
   enlarge the surface with an image edit (the page 5 notice corner was edited bigger, still blank).

## Quality gate

- [ ] Text follows the surface's perspective and curvature, and its baseline matches the
      surface edges.
- [ ] Ink sits on the surface only: behind tape, thumbs and frame edges, never over them.
- [ ] Surface shading and texture show through the ink (multiply), with appropriate wear;
      emissive text glows (neon, backlit display) instead of being inked.
- [ ] Every sign the art shows has its text; the wording matches `script.md`; no brands.
- [ ] Legible at page scale where the story needs it (hints, the owner's notices).
- [ ] No flat `labels` overlays left in the page specs for in-world text.

## Lessons from Rinse Cycle

- Three passes were needed to get placement right: estimated coordinates are always wrong.
  Measure on zoomed grids.
- The generator reliably leaves surfaces blank when told to, and that's what makes baking
  possible. Never ask it for words.
- The dead neon letter only reads as "dead" with a visible unlit tube (grey, not dark).
