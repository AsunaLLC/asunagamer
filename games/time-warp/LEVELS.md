# Time Warp levels

Three levels for the random spin, easiest first, in
[`content/levels/time-warp.json`](../../content/levels/time-warp.json).
None reuses a queued day's answer, content or single milestone
(`src/logic.test.ts` checks this and runs each level through `parsePuzzle`).

| id | Level | Span | Closest call |
| --- | --- | --- | --- |
| l1 | Big moments (approachable) | 1969 to 2010 | Channel Tunnel and Hong Kong handover, 3 years apart |
| l2 | Pop culture (typical) | 1964 to 2004 | Jaws and Star Wars, 2 years apart |
| l3 | The '80s and '90s (hard) | 1980 to 1998 | Diana's death and Google's founding, a year apart |

Every entry is a widely known event a player can place roughly but not pin
down at once (user, 2026-12-19: "they should be generic events people would
know but cannot immediately pinpoint when and have to think. the 1st level is
good in this sense"). The old l2 (online firsts) and l3 (space race, three
events within 23 days) were replaced for being too hard, and so were the
queued space and travel days (Voyager 1 and 2 two weeks apart, two 1869
events). On 2026-12-24 ("too hard, many events are not something average
person would remotely know") the unpublished video game day (#6 after the launch
reorder: Japanese release dates, Tetris's creation) was rewritten with famous
games spread over decades, Days 25, 31 and 38 (sport, music, books; pairs a
year apart and six books from 1949-1954) got famous milestones at least four
years apart, and l3 swapped Dolly the sheep for Google.

## Sources

- **Big moments:** Apollo 11 Moon walk 20 Jul 1969; Sony Walkman on sale in Japan 1 Jul 1979 (Nippon.com); first Macintosh 24 Jan 1984; Berlin Wall falls 9 Nov 1989; Channel Tunnel opens 6 May 1994; Hong Kong handover 1 Jul 1997; euro cash 1 Jan 2002; Burj Khalifa opens 4 Jan 2010.
- **Pop culture:** The Beatles on The Ed Sullivan Show 9 Feb 1964; Jaws 20 Jun 1975; Star Wars 25 May 1977; MTV launches 1 Aug 1981; Live Aid 13 Jul 1985; Harry Potter and the Philosopher's Stone published 26 Jun 1997; first iPod unveiled 23 Oct 2001; Facebook launches 4 Feb 2004.
- **The '80s and '90s:** John Lennon shot 8 Dec 1980; Charles and Diana marry 29 Jul 1981; Chernobyl 26 Apr 1986; Mandela released 11 Feb 1990; Soviet Union dissolved 26 Dec 1991; Windows 95 on sale 24 Aug 1995; Diana dies 31 Aug 1997; Google incorporated 4 Sep 1998.

## Scoring

Two submissions. Right on the first scores 100 (the only Purrfect). If not,
each row in the wrong place shows an arrow (in its grip's place) pointing the
way it belongs from the slot it was submitted in; the arrow travels with the
row and goes once the row has moved past that slot. Right
on the second scores 85, 70 or 50 for a first order with 1, 2, or 3 or more
rows out of place. Still wrong after the second: 30 (Cleared) with 6 or more
of the 8 in the right spot (in practice, two swapped), else 0 (Knocked off).
An unsolved result reads "6/8 in the right spot" instead of a score. A board
saved by the old one-try game (one submission) gets no near-miss credit, so
its result is unchanged.

**The near-miss exception (Time Warp only, owner-approved).** A player who
knows no dates but follows every arrow ends 6 of 8 right 9.0% of the time and
sorts it 4.1% (40,000 runs, `src/ladder.test.ts`), so random play is Knocked
off 86.9% of the time, under the shared 90% chance line. The owner chose the
friendlier near miss knowing this; the ladder test holds Time Warp to 85%
through `chanceException`, and every other game keeps 90%.

## Simulation

`src/difficulty.test.ts`, re-run on every `pnpm test`. Recall bots guess each
date with Gaussian noise and submit the order of their guesses; if that's
wrong, they submit the order closest to their guesses that agrees with every
arrow. They are named by median error: naive about 10 years, casual (the
typical player) about 3 years, strong about 6 months. Random submits two blind
shuffles; skipper submits the dealt order twice; arrows knows no dates but
submits a random order that agrees with every arrow. 4,000 runs per bot per
level. Cells are win rate (sorted + near miss), near-miss rate and mean score.

| Level | random | skipper | arrows | naive | casual | strong |
| --- | --- | --- | --- | --- | --- | --- |
| l1 Big moments | 0% | 0% | 13%, 8%, 5 | 38%, 13%, 20 | 93%, 2%, 74 | 100%, 0%, 100 |
| l2 Pop culture | 0% | 0% | 13%, 8%, 5 | 38%, 12%, 20 | 88%, 1%, 68 | 100%, 0%, 99 |
| l3 The '80s and '90s | 0% | 0% | 13%, 8%, 5 | 22%, 10%, 10 | 59%, 7%, 37 | 100%, 0%, 92 |
| *Queued daily payloads (5)* | 0% | 0% | 13%, 8%, 5 | 59%, 9%, 40 | 92%, 2%, 80 | 100%, 0%, 99 |
| *60 generated timelines* | 0% | 0% | 13%, 8%, 5 | 18%, 10%, 7 | 36%, 11%, 19 | 90%, 2%, 73 |

Every level passes the gates: guessing never sorts it (random and skipper 0%,
the arrow reader sorts at most 10% and near-misses at most 15%), naive recall
wins at most half the time, strong recall wins at least 95% and is often
Purrfect, results land in three or more tiers, and the casual mean score falls
74 → 68 → 37.

The bots only model recall. Real players also reason ("Diana married before
she died") and rethink a row once its arrow points, so they should beat the
casual bot's second submission.
