# Sources

Tabby of Contents shows the real section headings of English Wikipedia
articles. The headings are Wikipedia text, licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) by the
Wikipedia contributors of each article. The game credits every article, with
its revision and date, in the results review.

Headings were read from the Wikipedia API at authoring time with
`pnpm --filter @purrhaps/game-tabby-of-contents fetch-contents` (see
`scripts/fetch-contents.ts`), pinned to the revisions below, on 2026-12-16.
Subheadings deeper than one level and reference sections (See also,
References, Notes, External links, Further reading and similar) are left out,
and the remaining headings are renumbered the way Wikipedia numbers them. The
headings are otherwise unchanged. The game makes no network requests.

## Puzzle (day #8 in `content/daily/`)

| Card | Article | Revision | Revision date |
| --- | --- | --- | --- |
| A | [Stubbs (cat)](https://en.wikipedia.org/w/index.php?oldid=1387422672) | 1387422672 | 2026-11-23 |
| B | [Emu War](https://en.wikipedia.org/w/index.php?oldid=1386571001) | 1386571001 | 2026-11-19 |
| C | [Tanganyika laughter epidemic](https://en.wikipedia.org/w/index.php?oldid=1381363546) | 1381363546 | 2026-10-21 |
| D | [Anglo-Zanzibar War](https://en.wikipedia.org/w/index.php?oldid=1388690911) | 1388690911 | 2026-11-29 |
| E | [Larry (cat)](https://en.wikipedia.org/w/index.php?oldid=1391371466) | 1391371466 | 2026-12-13 |
| F | [Dancing plague of 1518](https://en.wikipedia.org/w/index.php?oldid=1390704958) | 1390704958 | 2026-12-10 |

The short descriptions shown in the review come from the same revisions.

To rebuild the payload exactly (then paste it into its day; never change a published day):

```sh
pnpm --filter @purrhaps/game-tabby-of-contents fetch-contents -- \
  --out data/puzzle.json \
  "Stubbs (cat)@1387422672" "Emu War@1386571001" \
  "Tanganyika laughter epidemic@1381363546" "Anglo-Zanzibar War@1388690911" \
  "Larry (cat)@1391371466" "Dancing plague of 1518@1390704958"
```

## How-to-play demo (`src/demo.ts`)

| Article | Revision | Revision date | Used |
| --- | --- | --- | --- |
| [Kentucky meat shower](https://en.wikipedia.org/w/index.php?oldid=1391218156) | 1391218156 | 2026-12-13 | First four headings |
| [Boaty McBoatface](https://en.wikipedia.org/w/index.php?oldid=1388586499) | 1388586499 | 2026-11-28 | Title only |
| [Mike the Headless Chicken](https://en.wikipedia.org/w/index.php?oldid=1385410423) | 1385410423 | 2026-11-13 | Title only |

## Playtest levels (`content/playtest/tabby-of-contents.json`)

Eighteen more articles, three levels of six, credited with their revisions in
[PLAYTEST.md](PLAYTEST.md).
