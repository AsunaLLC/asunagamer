# Manga QA checklist (the gate before anything reaches the user)

The user's words after continuity mistakes reached them: "do not make these stupid mistakes a
human artist would not make, have to think logically about the frame" and "we need these
little inconsistencies to not appear in final versions". Every rendered page passes this list,
first through the automated check, then through an **independent critic** that sees only the
rendered images and this file. Fix everything and repeat until a pass is clean, then ship the
critic's clean report with the handoff.

Report every issue as: `image/page N, panel <id or position>, (x, y) or region — problem — fix`.

## 1. Orientation: who is looking at or using what
- [ ] Anything a character reads, writes or draws on faces **them** (upright from their side).
      Failure: Mewtex "drawing" on a notepad that faced the viewer, away from him.
- [ ] Eyes, heads and hands point at what the beat says they're looking at or holding.
- [ ] Screens face the person using them; we may see them at an angle, never from the back
      while the user stares at them.
- [ ] Off-panel speakers: the listener looks toward the side the tail exits.

## 2. Spatial logic: architecture, furniture, surfaces
- [ ] Furniture follows the room's grid: desks and cubicles in their rows, aligned with their
      neighbours, never in the aisle. Failure: Mewtex's cubicle sat in the middle of the walkway.
- [ ] Perspective is consistent within a panel (one horizon, vanishing lines agree).
- [ ] Objects rest on surfaces (no floating or intersecting props); scale is plausible.
- [ ] Nothing is pinned, taped or placed across a border or frame edge (corkboard frame,
      window frame, desk edge). Failure: a paper pinned over the corkboard's right frame.

## 3. Prop continuity across every panel and page
- [ ] A recurring prop has **one** design everywhere: shape, paper type, edges, holes, binding,
      damage, drawing on it. Failure: the puzzle sheet had notebook holes in one frame and
      not the next, and was crumpled in one and flat in another.
- [ ] Damage only accumulates in story order (it can't be crumpled, then pristine).
- [ ] Costume continuity (scarf on or off, glasses, lanyard) matches the script per page.
- [ ] Keep a reference image for every recurring prop and pass it to every generation.

## 4. Balloons and tails
- [ ] Every tail starts near its speaker's mouth (the tip ends just outside the face on the
      mouth side) and never crosses any face or body. Failure: three tails crossing the
      manager's face; balloons on image 4 that didn't come from Mewtex.
- [ ] No balloon or caption covers a face, eyes, hands doing the action, or the key prop.
      Failure: a balloon covering Mewtex's face in a small inset.
- [ ] Off-panel voices: the tail exits the panel edge on the speaker's side, crossing nothing.
- [ ] Reading order of balloons is unambiguous (top to bottom; consistent side order).
- [ ] Balloons don't overlap each other or run off the page.

## 5. In-world text
- [ ] Baked into the art, scaled to its surface, in its perspective, inside its margins,
      behind occluders (fingers, tape). Failure: greeked lines not aligned with the paper.
- [ ] Readable where the story needs it; unreadable "greeked" lines where it must not be read.
- [ ] Orientation is right (not upside down or mirrored); if a surface is too small to read,
      leave it blank rather than show mush.

## 6. Dialogue and speaker clarity
- [ ] Every line sounds like something a real person says in that situation. Failure:
      "Per my last email." / "Monday. Thanks!" (now "Need a new dashboard by Monday. Thanks!").
- [ ] It is always clear who says each line (tail, position, font: Mewtex = Patrick Hand SC).
- [ ] Voice rules from `manga-script` (no catchphrases; game facts accurate; names the user
      removed stay removed).

## 7. Format
- [ ] Lettering readable at the target display size (manga page at 50%; X feed at 360 px wide).
- [ ] Social sets: every grid tile (centre band) reads on its own; no balloon cut in half.

## Automated part (run first)

Declare keep-out zones in each page spec and name speakers; `render.mjs` then reports
balloon and tail collisions, tails far from the speaker's mouth, overlaps and off-page balloons:

```js
overlay: P => ({
  avoid: [{ name: 'manager', in: 'b', box: [...P('b', 0.34, 0.02), ...P('b', 0.6, 0.2)], mouth: P('b', 0.47, 0.155) }],
  balloons: [{ by: 'manager', text: '...', x, y, tail: P('b', 0.62, 0.15) }],
})
```
```sh
QA_GEOM=1 QA_STRICT=1 node manga/tools/render.mjs manga/<chapter>   # exits 1 on any QA issue
python3 manga/tools/qa_overlay.py manga/<chapter> /tmp/qa.png        # draw boxes/mouths/tails to verify the zones themselves
```
The automated check is only as good as the boxes: verify them on the overlay. It doesn't
replace the critic: orientation, spatial logic, continuity and dialogue need eyes.

## Independent critic pass (required)

Run a separate reviewer (a subagent with no access to the specs or your reasoning) with: the
rendered images only, this checklist, and the one-paragraph story summary. Instruct it to be
adversarial and list every issue with coordinates, or reply exactly `CLEAN` with one line per
section confirming what it checked. Fix, re-render, and re-run the critic on **all** pages
(fixes can break other pages) until it returns CLEAN. Paste the final CLEAN report into the
handoff.
