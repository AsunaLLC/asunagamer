# Cat Scan data

`wikidata.json` is a snapshot of facts about the films listed in `pool.txt`
(English Wikipedia article titles), taken from [Wikidata](https://www.wikidata.org)
on the date in its `retrieved` field by `scripts/fetch-wikidata.ts`.

**Licence:** Wikidata's structured data is released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Each film keeps
its item id (QID), so every fact can be checked at
`https://www.wikidata.org/wiki/<QID>`.

Properties used by `scripts/make-puzzle.ts`:

| Fact | Wikidata | Rule |
| --- | --- | --- |
| Year | P577 publication date | earliest year |
| Runtime | P2047 duration | shortest value; a runtime scan is only offered when every value sits more than 3 minutes from its threshold, on the same side |
| Any Oscar / Best Picture | P166 award received | any award labelled "Academy Award for …" / Q102427 |
| Animated | P136 genre, P31 instance of | animated, anime or computer-animated film; "live-action/animated" films are left out |
| Black and white | P462 color | only black-and-white listed; mixed films are left out |
| Language | P364 original language | English (or American/British English) listed |
| Director | P57 director | names joined with "&" |

Films whose Wikidata record is incomplete or ambiguous for these facts (for
example missing Oscar wins, honorary-only Oscars, mixed colour) are skipped,
not corrected by hand; the list and reasons are in `EXCLUDE` in
`scripts/make-puzzle.ts`. The game only ever sees the payload in
`content/daily/cat-scan.json`; nothing is fetched at runtime.
