# Page spec reference (`manga/<chapter>/pages/<N>.js`)

```js
window.PAGE = {
  number: 5, folio: [70, 2372],
  panels: [ /* drawn in order; later panels sit on top */ ],
  overlay: P => ({ balloons: [], sfx: [], draw: [] }),   // P(id, fx, fy) -> [x, y] page px
};
```

Image paths are relative to the chapter dir: `img: 'art/p5-1.png'` or `'art/baked/p5-1.png'`.
All art is forced to greyscale by the engine.

## Panel

| Key | Meaning |
|---|---|
| `id` | Name for `P()` and for `clip` in `draw` callbacks (`REG[id].clip`). |
| `rect: [x, y, w, h]` or `poly: [[x,y], ...]` | Panel shape (polys for diagonals and slashes). |
| `shape: 'ellipse' \| 'round'`, `radius` | Oval or porthole panel, or a rounded inset. |
| `img` | Panel art. |
| `fit: 'cover' \| 'contain'`, `zoom`, `focus: [fx, fy]`, `free`, `offset: [dx, dy]`, `rot`, `flip` | Placement. `cover` clamps to fill unless `free: true`. `focus` is the image point centred in the panel. |
| `border: false`, `stroke`, `edges: [1,0,1,1]` | No border, border width, or per-edge borders for bleeds (edge i = point i to i+1). |
| `halo: 12` | White ring under an overlapping inset. |
| `vignette: true` | Fades the edges to white. |
| `fadeTop: 0.22` | Feathers the top of the art (under big SFX). |
| `burst: { center: [x,y], count, inner, seed, under: true }` | Radiating speed lines (`under` puts them behind the art). |
| `pops: [[[u,v], ...], ...]` | Frame-break polygons in image px, redrawn above the borders with a white halo. |
| `bg` | Panel background colour (default white). |

## Balloon (`overlay().balloons`)

| Key | Meaning |
|---|---|
| `type` | `speech` (default), `small`, `wobble`, `shout`, `thought`, `caption`, `captionDark`. |
| `who: 'm'` | Mewtex: Patrick Hand SC, mixed case kept. |
| `text` | Exact line; `*word*` for emphasis. Non-Mewtex text is uppercased unless `upper: false`. |
| `x, y` | Balloon centre. |
| `w` | Wrap width (px). |
| `size` | Font px. |
| `rx, ry` | Force the ellipse radii (e.g. to cover a pre-drawn bubble). |
| `pad` | Padding. |
| `dy` | Text nudge. |
| `tail: [x, y, width?, bend?]`, `tails: [...]` | Tail tip(s); `bend` curves it (±0.1 to 0.25). |
| `seed`, `spikes` | Wobble or burst variation. |

## SFX (`overlay().sfx`)

| Key | Meaning |
|---|---|
| `text` | The sound. |
| `font: 'brush'` | Knewave; the default is Bangers. |
| `size`, `size2` | Start and end letter size (grow or shrink along the path). |
| `from`, `to`, `ctrl` | Quadratic path the letters follow (or `x, y` to centre). |
| `jitter` | Rotation noise in degrees. |
| `bounce` | Vertical noise. |
| `track` | Letter spacing. |
| `seed` | Variation. |
| `rotate` | Rotation. |
| `skew` | Skew. |
| `style: 'black' \| 'white' \| 'outline'` | Black on white halo / white with black outline / outlined white. |
| `outline` | Stroke width. |
| `layer` | Drawing layer. |

## draw (`overlay().draw`)

`(layers, { el, REG, speedBurst, ellipsePath }) => { ... }` for one-off vector work (the
centred "..." in the page 5 eye-strip gutter). Layers: `art`, `borders`, `pop`, `under`,
`balloons`, `sfx`, `top`.
