# bake_jobs.py options (`manga/tools/bake.py` → `apply()`)

```python
SIGN_MASK = (115, 185)          # paper brighter than ~115-185 grey receives ink
JOBS = {
  'p2-1': [dict(quad=[[462, 216], [690, 203], [700, 345], [462, 393]],
                lines=['IF IT SHAKES,', 'HIT THE TOP.'], font='marker',
                margin=0.1, jitter=1.5, seed=3, mask=SIGN_MASK, wear=0.2, soft=0.7)],
}
```

A key maps to a list of jobs applied in order to `art/<key>.png`. Helper functions in the
jobs file are fine (Rinse Cycle's `shake_sign()` reuses one notice on four panels).

## Text layout (computed flat, then warped)

| Key | Meaning |
|---|---|
| `quad` | Corners TL, TR, BR, BL in image px (reading orientation). |
| `lines` | List of lines. |
| `font` | `marker` (Permanent Marker), `hand` (Gochi Hand), `stencil` (Oswald), `neon` and `ui` (Nunito), `lcd` (VT323). |
| `weight` | Variable-font weight (Oswald, Nunito). |
| `margin` | Fraction of the surface kept clear. |
| `fill` | Max fraction of the height used. |
| `sizes` | Fixed per-line size as a fraction of height (skips auto-fit). |
| `ys` | Per-line centre as a fraction of height. |
| `align` | `center`, `left` or `right`. |
| `spacing` | Line gap. |
| `jitter` | Per-line rotation noise in degrees (hand-written feel). |
| `stroke` | Faux-bold. |
| `seed` | Seed for jitter and wear. |
| `curve` | 0 to 1; cylinder wrap for bottles and tape. |
| `dots` | LED dot-matrix pitch in px. |

## Blend

| Key | Meaning |
|---|---|
| `mode='ink'` (default) | Multiply ink: `ink` darkness 0-255 (default 25), `opacity`. |
| `mask=(lo, hi)` | Ink only where the art is lighter than lo..hi (paper, tape, screen), which gives occlusion. |
| `wear`, `wearScale` | Blotchy breakup and grain (0 to 1). |
| `soft` | Gaussian softening in px after the warp (0.45-0.7). |
| `mode='neon'`, `glow` | Additive glow: core plus two blurred halos. |
| `mode='dead'`, `tube` | Paints an unlit tube grey (use before the lit pass). |
| `mode='backlit'`, `bleed` | Dark ink with a slight light bleed, for displays. |
