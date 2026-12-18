# Deep Scratch levels

Three levels for the level library (random spin), easiest first, in
`content/levels/deep-scratch.json` with stable ids `l1` to `l3` (built by
`scripts/build-levels.ts` from `data/levels-snapshot.json`; a rewritten level
needs a new id). None is the queued daily ("Countries that drive on the
left"), and none repeats its answer or content (`src/levels.test.ts` checks
this with `findRepeats`). Every level passes `parsePuzzle` and
`qualityProblems` (`src/content.ts`, run by `pnpm mewtex check` on levels and
dailies): every name and alias reaches its own entry, the five most-read
answers alone score under 40, and at least 20 wrong answers cost a try.

| Id | Level | Answers | Deep cuts | Wrong answers that cost a paw | Free near misses |
| --- | --- | --- | --- | --- | --- |
| l1 | Approachable: Shakespeare's plays | 38 (the usual canon) | 10 | 142 plays and works by others (Marlowe, Jonson, Stoppard, Ibsen, Greek tragedy, *West Side Story*) | his poems, doubtful plays (*Edward III*), "Henry IV" / "Henry VI" without a part |
| l2 | Typical: Landlocked countries | 43 UN members (Caspian counts as a lake) | 8 | 150 UN members that reach the sea (Bosnia, DR Congo, Jordan) | Vatican City, Kosovo, territories |
| l3 | Hard: Countries that border China | 14 (land borders) | 5 | 178 UN members (Japan and South Korea: sea border only; Thailand, Bangladesh, Uzbekistan) | China itself, Hong Kong, Macau, Taiwan, plain "Korea" |

Least-read answers (the deep cuts): Shakespeare's *Henry VI* parts, *The Two
Noble Kinsmen*, *King John*, *Timon*, *Pericles*; for landlocked countries,
Malawi, Burundi, Zambia, Lesotho, Chad, CAR, Botswana, Niger; for China's
neighbours, Tajikistan, Laos, Bhutan, Mongolia, Kyrgyzstan.

## Data

Pageviews are English Wikipedia user views, Dec 2025 to Nov 2026 (same window
as the daily), from the Wikimedia Pageviews API. Membership comes from English
Wikipedia (revisions pinned in the snapshot: Landlocked country oldid
1390506701, Borders of China oldid 1390380088); play titles, aliases and
authors come from Wikidata (CC0). Details in `data/README.md`.

## Bot simulations

`src/difficulty.test.ts`, 60 runs per bot per list: the list itself plus 59
variants (60 to 100% of its answers, pageviews shaken by up to about 2x).
Score is the median 0..100; tiers are Purrfect / Great / Good / Cleared /
missed (Knocked off).

| Bot | Plays like |
| --- | --- |
| random | names anything the game recognizes |
| naive | half-knows the rule, reaches for famous names |
| obvious | knows the list, names the most famous answers |
| skipper | knows the list, ignores obscurity |
| typical | knows the scoring but recalls only part of the list and slips in wrong answers (assumed: Shakespeare 12 recalled / 15% traps, landlocked 14 / 35%, China 7 / 40%) |
| gambler | knows 80% of the list, digs for obscure answers with a fuzzy sense of obscurity, a third of its deep guesses are wrong |
| strong | knows the list and the pageviews |

### l1. Approachable: Shakespeare's plays

| Bot | Win rate | Median tries | Median score | Purrfects | Tiers |
| --- | --- | --- | --- | --- | --- |
| random | 0% | 8 | 19 | 0 | missed 60 |
| naive | 38% | 8 | 13 | 0 | cleared 23, missed 37 |
| obvious | 100% | 5 | 19 | 0 | cleared 60 |
| skipper | 100% | 5 | 65 | 0 | cleared 23, good 28, great 9 |
| typical | 98% | 6 | 48 | 0 | cleared 52, good 7, missed 1 |
| gambler | 97% | 7 | 98 | 19 | purrfect 19, great 39, missed 2 |
| strong | 100% | 5 | 100 | 60 | purrfect 60 |

### l2. Typical: Landlocked countries

| Bot | Win rate | Median tries | Median score | Purrfects | Tiers |
| --- | --- | --- | --- | --- | --- |
| random | 0% | 8 | 18 | 0 | missed 60 |
| naive | 33% | 8 | 12 | 0 | cleared 20, missed 40 |
| obvious | 100% | 5 | 20 | 0 | cleared 60 |
| skipper | 100% | 5 | 64 | 0 | cleared 25, good 33, great 2 |
| typical | 95% | 7 | 52 | 0 | cleared 45, good 12, missed 3 |
| gambler | 97% | 7 | 91 | 3 | purrfect 3, great 47, good 8, missed 2 |
| strong | 100% | 5 | 100 | 60 | purrfect 60 |

### l3. Hard: Countries that border China

| Bot | Win rate | Median tries | Median score | Purrfects | Tiers |
| --- | --- | --- | --- | --- | --- |
| random | 0% | 8 | 0 | 0 | missed 60 |
| naive | 32% | 8 | 22 | 0 | cleared 19, missed 41 |
| obvious | 100% | 5 | 39 | 0 | cleared 60 |
| skipper | 100% | 5 | 68 | 0 | cleared 12, good 33, great 15 |
| typical | 87% | 7 | 60 | 0 | cleared 22, good 29, great 1, missed 8 |
| gambler | 97% | 7 | 90 | 1 | purrfect 1, great 51, good 6, missed 2 |
| strong | 100% | 5 | 100 | 60 | purrfect 60 |

### Gates (all three levels pass)

- random clears at most 10% (0% on all three)
- naive clears at most 40% (32 to 38%)
- obvious answers always clear, median under 40 (19 / 20 / 39)
- strong beats the skipper by at least 25 points (35 / 36 / 32)
- strong always wins, with 3 tries spare, and is always perfect
- gambler wins more than half the time and outscores the skipper
- every level spreads over at least four Score tiers
- a typical player clears each level less often than the one before
  (98% / 95% / 87%) and uses more tries on the hard one (median 7 vs 6)
- the quality gate (`qualityProblems`) passes on every level and the daily

### Borderline

- **The hard level is hard to clear, not hard to score.** With only 14
  answers, each one ranks high, so obvious answers already reach 39 and a
  typical player's median (60) beats the approachable level's (48). The
  difficulty is the narrow list and its traps.
- **The typical bot's recall and trap rates are assumptions**, chosen to
  encode the labels; the other bots are measured against the real lists.
- Shakespeare is the first non-geography list: it tests whether the mechanic
  works beyond countries.
- Re-checked 2026-12-18 for the level library: the game's rules and payload
  are unchanged since these sims (same numbers), and no level shares a
  category or answer set with any queued daily.
