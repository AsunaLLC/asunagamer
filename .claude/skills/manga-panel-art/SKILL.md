---
name: manga-panel-art
description: Use when generating or regenerating black-and-white manga art for a Mewtex chapter - character model sheets (Mewtex, Noa or a new character) and one image per panel under manga/<chapter>/art/ - or when fixing a generated panel (stray bubbles, wrong side, wrong proportions, unreadable crop). Covers the intense-shading manga look, reference-locked character consistency, panel aspect ratios, leaving room for lettering, blank surfaces for in-world text, and the content rules. Stage 2 of 4.
---

# Manga model sheets and panel art

Every panel is **one image-generation call**, referenced to locked B&W model sheets, with
**no text and no balloons in the art**. Code does all lettering later. The user's brief:
"real black and white manga ... manga/anime artwork ... intense shading, be dramatic like a
real manga". The Rinse Cycle style (pages 5-6 pilot) was approved; match it.

## Inputs and outputs

- **In:** `manga/<chapter>/script.md` (stage 1), the image-generation tool (it must accept
  reference images, and edits), existing refs in `manga/rinse-cycle/refs/`.
- **Out:** `manga/<chapter>/refs/<name>-bw-sheet.png` (one per character) and
  `manga/<chapter>/art/p<page>-<panel>.png` (insets get a suffix: `p8-6i.png`; split panels
  `p5-7a.png`/`p5-7b.png`). These are source files: never letter on them, never overwrite a
  panel you have baked text into (baked copies live in `art/baked/`).

**Images are local only.** `art/`, `refs/` and `export/` (and every image or PDF under
`manga/`) are kept outside the repo and gitignored. Before working on a chapter, copy its
panel art into `manga/<chapter>/art/` and model sheets into `manga/<chapter>/refs/`; never
commit images. See `manga/README.md`.

## 1. Model sheets first (lock the look)

Generate one B&W sheet per character before any panel, at 1536x1024: a top row with a
front, three-quarter, side and back turnaround, then six expression busts (deadpan,
horrified with gloom lines, extreme close-up of the eyes, laughing with tears, warm smile or
sparkle, plus one story-specific one). No labels. Prompts that worked are in `references/prompts.md`.

- **Mewtex** (Moonshift design): reference the colour sheets
  `refs/mewtex-actions.png` + `refs/mewtex-moods.png` and translate colour to tone: black
  calico patches = solid black with rim highlights; orange patches = ~40% dots; white fur =
  paper; teal eyes = light gradient tone with big catchlights; purple scarf = ~60% fine dots
  with a highlight streak; pink = 10% dots and blush hatching. Reuse
  `manga/rinse-cycle/refs/mewtex-bw-sheet.png` for new chapters unless the design changes.
- **Noa**: reuse `manga/rinse-cycle/refs/noa-bw-sheet.png`. Her first sheet read too young;
  the fix was an explicit redraw: "adult proportions about 6.5 heads tall, slightly longer legs
  and neck, more mature soft face". Always state adult proportions for adult characters.
- New characters: reference an existing sheet so the ink style matches, then describe them.
- Review the sheet before going on. If it's off-model, redraw it now rather than fixing panels later.

## 2. One generation per panel

Use `templates/panel-prompt.md`. Every prompt has:

1. **Reference images:** the relevant model sheet(s), plus one already-approved panel
   from the same location for setting and ink continuity (e.g. `p5-1.png` for the laundromat).
2. **Style line:** "Single black-and-white Japanese manga panel (no border, art fills the
   image). Bold G-pen linework, heavy solid blacks, screentone dot gradients, cross-hatching,
   dramatic lighting."
3. **Camera and composition** from the script; **who is on which side** (first speaker on
   the right in two-shots, because the page reads right to left).
4. **Continuity:** "BARE-NECKED, NO scarf" on the pages where the scarf is in the wash
   (Rinse Cycle pages 2-7), "WEARING its scarf again" after.
5. **Emotive effects** named explicitly: speed lines, impact bursts, sweat drops, gloom
   lines, sparkles, tremble marks, flower and sparkle tone for delight.
6. **Space:** "Keep the top-left area fairly simple for a speech balloon."
7. **Text ban:** "No text, letters, numbers, logos or speech bubbles anywhere." For any
   sign, label or screen: "draw it as a BLANK white paper rectangle with tape (no writing)".

### Aspect ratio

The tool gives 1536x1024, 1024x1536 or 1024x1024. Pick the closest one, then let the layout
crop it with `focus`/`zoom`. For ultra-wide strips (eye close-ups, thin strips) say "keep
all important content inside the central horizontal band (middle 35-45% of image height)";
without that, heads get cropped. Tall panels use 1024x1536. Square insets use 1024x1024.

### Tricky poses

For complex anatomy (a cat clinging spread-eagled, mid-air poses), first make a quick 3D or
2.5D pose guide (a simple rig render) and pass it as a reference. That's the approach that
produced the approved Mewtex action poses. Single-panel gags generally work without one.

## 3. Review every panel (quality gate)

Before a panel is used, check it against sections 1-3 of
`../manga-page-layout/references/qa-checklist.md` (orientation, spatial logic, prop continuity).
Then the finished pages go through the full gate, including the independent critic.

- **Recurring props:** make one reference image of the prop first (e.g. the origin post's
  `refs/ricochet-sketch.png`, a clean lined sheet with no holes or creases) and pass it to every
  generation and edit that shows it. Describe its edges, binding and damage explicitly every
  time ("NO holes, NO torn edge, NO creases"), because generators improvise.
- **Orientation:** state who faces what: "the sheet lies squarely facing him, upright from his
  point of view"; an over-the-shoulder camera makes it unambiguous.
- **Layout logic:** state the room's grid: "cubicles in straight rows on both sides of an
  empty aisle; his cubicle is one of the right-hand row, in line with its neighbours".
- **Boards and walls:** "every pinned paper sits fully inside the cork, none touching the frame".

Look at each result (budget image views: build contact sheets of 8-12 thumbnails with PIL
instead of opening files one by one). Reject or fix when:

- **Pre-drawn speech bubbles** or text appear (happened on p6-2 and p7-4). Fix with an
  image *edit*: "remove the empty speech-bubble outlines ... fill with the surrounding
  screentone ... keep everything else unchanged". Keep the original as `*-orig.png` until
  approved. If an edit is impossible, place the real balloons over the bubbles exactly.
- Characters are on the wrong side for reading order. Regenerate with the sides swapped
  rather than mirroring (mirroring flips the scarf, patches and asymmetric details).
- Off-model: wrong patches, missing glasses, scarf on bare-necked pages, Noa looking young.
- Important content sits where the panel shape will crop it (diagonals, ovals, strips).
- A "frame-break" element (glasses, a paw) needs to be clear of other detail so the layout
  can cut it out. Watch for doubles: p3-3 drew Mewtex still wearing its glasses while another
  pair flew off.
- Content rules: original design, no brands or logos, adults look adult, nothing
  sexualised, any innuendo prop small and simple (the page 5 spill: "a simple streak of spilled
  pale liquid soap ... small in the frame"). If the tool refuses, abstract further; never
  work around a refusal.

Send the user a pilot (model sheets plus the key spread, laid out and lettered with
`manga-page-layout`) for style approval **before** generating the rest of the chapter.

## Lessons from Rinse Cycle

- Referencing the model sheet plus a location panel in every call kept 45 panels on-model
  with no LoRA or seed tricks.
- Asking for "BLANK" signs and screens, then baking text in code, beats any generated text.
  The user rejected flat overlays ("looks like it was added on top"). See `manga-in-world-text`.
- Generators love to add balloons when the prompt mentions dialogue: describe the acting,
  never the words.
- Some requests fail outright (the swap regen of p6-4). Don't retry in a loop; note the
  nit and move on, or reword once.
- A slash/diagonal action panel reads best when the art is generated with the motion along
  that diagonal ("all action inside a diagonal band from upper right to lower left").
