# Purrtent Pending: sources and licensing

Every drawing in this game is cropped from the drawing sheet of an expired US
patent. Each machine's facts (title, number, year, inventors, figure, the part
you work, the chain of moving parts and the note shown in the review) are in
[`tools/machines.json`](tools/machines.json) and were checked against the
patent's own text. `tools/prepare-drawings.py` builds the payloads in
`content/daily/` and `content/levels/purrtent-pending.json` from that file.

## The patents

| Used in | Title as filed | US patent | Granted | Inventors | Figures | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Level l1 (Junior clerk) | Artificial freezer | 3,254 | 1843 | Nancy M. Johnson | Sheet 1 | [patent](https://patents.google.com/patent/US3254A/en) · [sheet](https://patentimages.storage.googleapis.com/eb/51/77/2d5ab22c335065/US3254-drawings-page-1.png) |
| Level l1 (Junior clerk) | Endless conveyor or elevator | 470,918 | 1892 | Jesse W. Reno | Fig. 2 | [patent](https://patents.google.com/patent/US470918A/en) · [sheet](https://patentimages.storage.googleapis.com/7e/79/ce/78d4356175f9f3/US470918-drawings-page-2.png) |
| Daily | Coffee-mill | 351,290 | 1886 | Ferdinand Stamm | Fig. 1 | [patent](https://patents.google.com/patent/US351290A/en) · [sheet](https://patentimages.storage.googleapis.com/20/90/ff/029a5556bc3fc7/US351290-drawings-page-1.png) |
| Daily | Egg-beater | 955,672 | 1910 | Rasmus Nielsen and John Imirie | Figs. 1 and 2 | [patent](https://patents.google.com/patent/US955672A/en) · [sheet](https://patentimages.storage.googleapis.com/77/35/07/e32c967001489c/US955672-drawings-page-1.png) |
| Daily | Churn | 502,628 | 1893 | Ross A. Ludlow | Fig. 1 | [patent](https://patents.google.com/patent/US502628A/en) · [sheet](https://patentimages.storage.googleapis.com/a6/48/b0/8a60f99b9bf76d/US502628-drawings-page-1.png) |
| Level l2 (Senior examiner) | Pencil-sharpener | 594,114 | 1897 | John Lee Love | Figs. 1 and 2 | [patent](https://patents.google.com/patent/US594114A/en) · [sheet](https://patentimages.storage.googleapis.com/3e/e4/cc/95805d5497a2d9/US594114-drawings-page-1.png) |
| Level l2 (Senior examiner) | Apple-parer | 633,243 | 1899 | David F. Hunt | Fig. 2 | [patent](https://patents.google.com/patent/US633243A/en) · [sheet](https://patentimages.storage.googleapis.com/71/7c/a5/fbafb27517c179/US633243-drawings-page-1.png) |
| Level l2 (Senior examiner) | Ice-cream mold and disher | 576,395 | 1897 | Alfred L. Cralle | Figs. 1 and 2 | [patent](https://patents.google.com/patent/US576395A/en) · [sheet](https://patentimages.storage.googleapis.com/af/5b/05/308719c6aa1a09/US576395-drawings-page-1.png) |
| Level l3 (Chief of patents) | Egg-beater | 892,856 | 1908 | Earnest W. Ladd | Figs. 1 and 2 | [patent](https://patents.google.com/patent/US892856A/en) · [sheet](https://patentimages.storage.googleapis.com/4b/ab/11/b6b71303de67a8/US892856-drawings-page-1.png) |
| Level l3 (Chief of patents) | Phonograph or speaking-machine | 200,521 | 1878 | Thomas A. Edison | Fig. 2 | [patent](https://patents.google.com/patent/US200521A/en) · [sheet](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/0200521) |
| Level l3 (Chief of patents) | Window-cleaning device | 743,801 | 1903 | Mary Anderson | Figs. 2 and 6 | [patent](https://patents.google.com/patent/US743801A/en) · [sheet](https://patentimages.storage.googleapis.com/42/10/63/6c55c5b6922604/US743801-drawings-page-1.png) |

Edison's patent text comes from the USPTO scan (OCR checked by hand), since
the drawing sheet is taken from the USPTO PDF: "L is a tube, provided with a
longitudinal slot, and it is rotated by the clock-work at M ... The shaft X
passes into the tube L, and it is rotated by a pin ... the bearing P also
having a thread cut in it."

## How each chain was checked

For every machine the chain is the path the patent describes from the part
the operator works to the part that does the job, and every decoy is a part
the patent describes as fixed or as doing something else. Two examples:

- **351,290, coffee mill:** "The upper extremity of the shank or shaft n is
  adapted to receive a crank, I, by which the mill is operated"; the shank is
  the grinding nut H's; the "upper or stationary grinding-shell, C" never
  turns.
- **594,114, pencil sharpener:** "the said sharpener is carried around with
  the pivoted arm 12 ... rapidly revolved by means of the pinion 19 and the
  gear-teeth 9"; the teeth are on the fixed rim of the casing, so they are a
  decoy even though the pinion meshes with them.

## Why these are public domain

- US patent text and drawings are generally not subject to copyright. The
  USPTO's exceptions are a copyright or mask-work notice printed on the
  drawing (37 CFR 1.71(d)-(e), 1.84(s)). Every sheet used here was checked:
  none carries such a notice, and all predate the rule that allows one.
- All of these patents expired long ago (the latest was granted in 1910).
- The page images are Google Patents and USPTO scans of the USPTO documents.
  A faithful scan of a public-domain drawing adds no new copyright.

## Trademarks and brand names

The game shows each patent's own title and its inventors' names as facts.
Brand names never appear: the Ladd egg beater's patent mentions the "Dover"
beater it improves on, and the game doesn't.

## Retired in 0.2.0

Version 0.1.0 matched five famous inventions (mousetrap 528,671; bendy straw
2,094,268; walking spring toy 2,415,012; bullseye barcode 2,612,994; computer
mouse 3,541,541) to their names. The user's feedback (issue #13) was that it
was too easy and only relabelling. Those drawings are no longer bundled.
