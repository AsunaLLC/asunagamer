# Purrtent Pending: sources and licensing

Every drawing in this game is cropped from the drawing sheet of an expired US
patent. The facts shown in the results review (answer, patent number, year,
title, inventors, figure, note) live in
`content/daily/purrtent-pending.json` and were checked against the patent
documents below.

## The patents

| Image id | Answer | US patent | Title as filed | Inventors | Filed | Granted | Figures used | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `mousetrap` | Mousetrap | 528,671 | Animal-trap | William C. Hooker | | 1894-11-06 | Fig. 1 | https://patents.google.com/patent/US528671A/en |
| `straw` | Bendy straw | 2,094,268 | Drinking tube | Joseph B. Friedman | 1936-11-07 | 1937-09-28 | Fig. 1 | https://patents.google.com/patent/US2094268A/en |
| `spring` | Walking spring toy | 2,415,012 | Toy and process of use | Richard T. James | 1946-08-21 | 1947-01-28 | Fig. 7 (sheet 3) | https://patents.google.com/patent/US2415012A/en |
| `barcode` | Barcode | 2,612,994 | Classifying apparatus and method | Norman J. Woodland, Bernard Silver | 1949-10-20 | 1952-10-07 | Fig. 10 | https://patents.google.com/patent/US2612994A/en |
| `mouse` | Computer mouse | 3,541,541 | X-Y position indicator for a display system | Douglas C. Engelbart | 1967-06-21 | 1970-11-17 | Figs. 2 and 3 | https://patents.google.com/patent/US3541541A/en |

The review notes paraphrase each patent's own description:

- **528,671**: "a spring-actuated jaw ... instantly sprung at the slightest
  attempt of an animal to obtain the bait."
- **2,094,268**: straws "bent and broken over the rim of the bottle or glass";
  the invention adds a corrugated, flexible section.
- **2,415,012**: a helical spring toy that "will walk on ... a set of steps ...
  without application of external force beyond the starting force".
- **2,612,994**: "The straight line pattern is modified into the circular
  pattern of Fig. 10 in order that orientation of the pattern be made
  unnecessary", read by photo-sensitive apparatus.
- **3,541,541**: "X and Y position wheels mounted perpendicular to each other"
  that track movement over a desk top to position a cursor.

## Why these are public domain

- US patent text and drawings are generally not subject to copyright. The
  USPTO's exceptions are a copyright or mask-work notice printed on the
  drawing under 37 CFR 1.71(d)-(e) and 1.84(s). Each sheet used here was
  checked by eye: none carries such a notice (the rule allowing them dates
  from long after these patents).
- All five patents expired decades ago (the latest was granted in 1970, with a
  17-year term).
- The page images are Google Patents scans of the USPTO documents. A faithful
  scan of a public-domain drawing adds no new copyright.

## Trademarks

Answers and decoys are plain descriptions, not product names: "Walking spring
toy", not a brand of spring toy, and "Bendy straw", not a brand of flexible
straw. `logic.test.ts` guards against a list of brand names.

## How the images were made

`tools/prepare-drawings.py` (Python with Pillow, NumPy and SciPy; not part of
the build) does the following for each image:

1. Takes the full drawing sheet (2320 × 3408 px page image).
2. Crops to the figures listed above, then whitens the header, title,
   inventor names, signatures and fragments of neighbouring figures so
   nothing names the invention.
3. Removes scan specks and trims the margins.
4. Scales to 640 px on the long side, keeps the ink as 1-bit alpha in the
   Purrhaps ink colour, and saves it as lossless WebP.

The crops keep the original figure labels and reference numerals.
