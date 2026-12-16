# Deep Scratch data

Today's list: **Countries that drive on the left** (UN member states only).
Everything the game needs is baked into the puzzle payload; the game makes no
network requests.

| File | What it is |
| --- | --- |
| `snapshot.json` | Raw fetch, kept for auditing and offline rebuilds. Written by `scripts/fetch-snapshot.ts`. |
| `puzzle.json` | The daily payload. Written by `scripts/build-puzzle.ts`; the mewtex-daily skill puts it into a day in `content/daily/`. |
| `playtest-snapshot.json` | Raw fetch for the three playtest levels. Written by `scripts/fetch-playtest.ts`; `scripts/build-playtest.ts` turns it into `content/playtest/deep-scratch.json` (see `../PLAYTEST.md`). |

## Sources

- **Wikidata** (CC0), via the SPARQL endpoint `https://query.wikidata.org/sparql`,
  fetched 2026-12-16 (`fetchedAt` in the snapshot):
  - the 193 current UN member states: sovereign states (P31 Q3624078) with a UN
    membership (P463 Q1065) statement without an end time, not dissolved (P576);
  - each one's current driving side (P1622, statements without an end time):
    54 left (Q11920728), 139 right (Q14565199);
  - English labels, English aliases and English Wikipedia sitelinks;
  - every other place with an ISO 3166-1 alpha-2 code (P297), plus Kosovo,
    Northern Cyprus and Somaliland, so territories are recognized and cost nothing.
- **Wikimedia Pageviews API** (`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/{article}/monthly/20251201/20261130`):
  monthly English Wikipedia views by human users (agent `user`) for each of
  the 54 answers' articles, summed over **December 2025 to November 2026**.
- **Cross-check:** the 54 answers match the "Worldwide distribution by country"
  table of the English Wikipedia article
  [Left- and right-hand traffic](https://en.wikipedia.org/wiki/Left-_and_right-hand_traffic)
  (read 2026-12-16: "Of the 195 countries currently recognised by the United
  Nations, 141 use RHT and 54 use LHT"). `src/logic.test.ts` pins that list.

## Curation (in `scripts/build-puzzle.ts`)

- Display names: "Denmark", "Netherlands", "China", "Micronesia" instead of
  the Wikidata labels for the kingdoms, the PRC and the FSM.
- Extra aliases players type: UK parts (England, Scotland, Wales, Northern
  Ireland), short forms (UK, USA, PNG, SVG, UAE), old names (Swaziland,
  Ceylon, Burma, Siam) and halves of two-part names (Trinidad, Antigua, Nevis).
- Wikidata aliases dropped: codes of three letters or fewer, non-Latin scripts,
  IDs and very long official forms.
- When two places share a name, an answer beats a wrong answer, which beats a
  non-member.

## Scoring

Points come from pageview rank within the list (`pointsTable` in
`src/logic.ts`): the 10 least-read answers are deep cuts worth 20; the rest
step from 2 (most-read) to 19. Five answers make the 0–100 score.

## Playtest levels (`playtest-snapshot.json`, fetched 2026-12-16)

Same pageview window and API as the daily.

- **Shakespeare's plays:** the 38-play canon (the First Folio's 36 plus
  *Pericles* and *The Two Noble Kinsmen*), as Wikidata items with their
  English labels, aliases and Wikipedia articles. Wrong answers: 38 famous
  plays and works by other writers, listed by English Wikipedia title with
  their authors in `scripts/fetch-playtest.ts`, plus Wikidata's dramatic works
  by other authors with at least 15 language editions. Free near misses: his
  poems and 12 lost or doubtful plays (Wikidata), and "Henry IV" / "Henry VI"
  without a part.
- **Landlocked countries:** the list section of English Wikipedia's
  [Landlocked country](https://en.wikipedia.org/w/index.php?title=Landlocked_country&oldid=1390506701)
  (43 UN members; Kosovo, Transnistria, South Ossetia and Vatican City are not
  members). It counts Azerbaijan, Kazakhstan and Turkmenistan as landlocked
  (the Caspian is a lake); the level says so. Wikidata's landlocked flag
  (P31 Q123480) lists only 36 members, so it isn't used.
- **Countries that border China:** the land-border table of English
  Wikipedia's [Borders of China](https://en.wikipedia.org/w/index.php?title=Borders_of_China&oldid=1390380088)
  (14 countries, citing the CIA World Factbook). Wikidata's "shares border
  with" (P47) also lists sea neighbours Japan and South Korea, so it isn't
  used; those two cost a paw with "only shares a sea border with China".

Country names and aliases for both country levels come from `snapshot.json`.

## Refreshing

```sh
pnpm --filter @purrhaps/game-deep-scratch fetch-data     # re-fetch the snapshot
pnpm --filter @purrhaps/game-deep-scratch build-puzzle   # rebuild the payload
pnpm --filter @purrhaps/game-deep-scratch fetch-playtest  # re-fetch the playtest data
pnpm --filter @purrhaps/game-deep-scratch build-playtest  # rebuild content/playtest/deep-scratch.json
```

Never rebuild once the day has been published: players may already have
played it.
