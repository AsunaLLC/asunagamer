# Time Warp playtest

Three fresh levels for the local speedrun live in
[`content/playtest/time-warp.json`](../../content/playtest/time-warp.json).
None of them reuses a queued day's answer, content or any single milestone, so
each could become a real day as is. `src/logic.test.ts` runs every level
through `parsePuzzle` and checks that nothing repeats.

| # | Level | Span | Closest call | Pitch |
| --- | --- | --- | --- | --- |
| 1 | Online firsts (approachable) | 1993 to 2012 | Gmail and the first tweet, 2 years apart | Familiar web milestones about 3 years apart. Google before Gmail is a free inference. |
| 2 | Space race (typical) | 1957 to 1968 | Gagarin and Shepard, 23 days apart | "First human", "first American", "first American in orbit" and "first woman" reward reasoning as much as recall. |
| 3 | Potter books and films (hard) | 2000 to 2007 | Film 5 and book 7, 10 days apart | Books stay in number order and so do films; the challenge is interleaving them. |

## Sources

Every date was checked against the sources below.

- **Online firsts:**
  - CERN puts the Web in the public domain, 30 Apr 1993 (CERN; Pew Research web timeline).
  - Amazon.com opens, 16 Jul 1995.
  - Google is incorporated, 4 Sep 1998 (Wikipedia: Google).
  - Wikipedia launches, 15 Jan 2001.
  - Gmail launches, 1 Apr 2004.
  - First tweet, 21 Mar 2006.
  - Bitcoin genesis block, 3 Jan 2009.
  - Gangnam Style is the first YouTube video to reach a billion views, 21 Dec 2012 (History.com).
- **Space race:**
  - Sputnik 1, 4 Oct 1957, and Explorer 1, 31 Jan 1958 (US National Archives space timeline).
  - Gagarin, 12 Apr 1961 (ESA).
  - Shepard, 5 May 1961.
  - Glenn, 20 Feb 1962.
  - Tereshkova, 16 Jun 1963, and Apollo 8 around the Moon, 24 Dec 1968 (Britannica space race timeline).
  - Leonov, 18 Mar 1965.
- **Potter:**
  - Book dates are UK and US publication days.
  - Film dates are US openings: Chamber of Secrets 15 Nov 2002, Goblet of Fire 18 Nov 2005 and Order of the Phoenix 11 Jul 2007 (Box Office Mojo); Prisoner of Azkaban 4 Jun 2004 (Wikipedia; its UK opening was 31 May).

## Simulation

Committed as `src/difficulty.test.ts`, which re-runs on every `pnpm test`. Time
Warp is decided by recall, so three bots guess each date with Gaussian noise
and lock in the order of their guesses. They are named by their median recall
error:

- **naive:** about 10 years
- **casual:** about 3 years
- **strong:** about 6 months

There are two more bots:

- **random:** locks in a uniformly random order.
- **skipper:** locks in the dealt order without moving anything. The game deals
  by the payload's content seed, so this is exactly what a player sees.

The pass bar is 20 of 28 pairs. 4,000 runs per bot per level.

| Level | Dealt order | random | skipper | naive | casual | strong (purrfect) |
| --- | --- | --- | --- | --- | --- | --- |
| Online firsts | 10/28 | 8% | 0% | 38%, median 18 | 98%, median 24 | 100% (94%), median 28 |
| Space race | 13/28 | 8% | 0% | 21%, median 16 | 65%, median 21 | 100% (17%), median 27 |
| Potter books and films | 16/28 | 8% | 0% | 16%, median 16 | 43%, median 19 | 100% (11%), median 26 |
| *Queued daily (pop culture)* | 12/28 | 8% | 0% | 43%, median 19 | 98%, median 24 | 100% (59%), median 28 |
| *60 generated timelines, 5 to 25 year spans* | median 14 | 8% | 8% | 24% | 65% | 100% (21%) |

All three levels pass the generation gates:

- Random play wins at most 10%.
- Locking in the dealt order loses.
- Naive recall wins at most 40%, with a losing median.
- Strong recall wins at least 99% and sometimes scores a purrfect 28.
- Outcomes spread across four tiers: Knocked off, Good, Great and Purrfect.

The casual bot falls from 98% to 65% to 43% across the three levels, so they
ramp from approachable to typical to hard.

The queued daily's naive win rate (43%) is just over the 40% bar. Its eight
milestones are spread about three years apart, like level 1 but without a
tight cluster.

The bots only model recall. People can also reason ("first American in space"
before "first American in orbit", book 5 before book 6), so players should do
better than the casual bot on levels 2 and 3. That is the gap to judge in the
playtest.
