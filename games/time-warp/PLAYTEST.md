# Time Warp playtest

Three fresh levels for the level library (random spin) live in
[`content/levels/time-warp.json`](../../content/levels/time-warp.json).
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

Committed as `src/difficulty.test.ts`, which re-runs on every `pnpm test`.

**Scoring.** Players see one number, for example "Score 80". The closer the
order is to the real one, the higher the score, and a perfect order scores 100.
Internally the score comes from how many milestones you'd have to move to fix
the order: 0 moves scores 100, then 1 → 90, 2 → 80, 3 → 60, 4 → 30, 5 → 20 and
more → 10. A score of 60 or more beats Mewtex.

**Bots.** Time Warp is decided by recall, so three bots guess each date with
Gaussian noise and lock in the order of their guesses. They are named by their
median recall error:

- **naive:** about 10 years
- **casual:** about 3 years
- **strong:** about 6 months

There are two more bots:

- **random:** locks in a uniformly random order.
- **skipper:** locks in the dealt order without moving anything. The game deals
  by the payload's content seed, so this is exactly what a player sees.

Each bot plays each level 4,000 times. Cells show the win rate and the median score.

| Level | Dealt order | random | skipper | naive | casual | strong (perfect) |
| --- | --- | --- | --- | --- | --- | --- |
| Online firsts | Score 20 | 16%, 30 | 0%, 20 | 43%, 30 | 89%, 80 | 100% (94%), 100 |
| Space race | Score 30 | 16%, 30 | 0%, 30 | 30%, 30 | 63%, 60 | 100% (17%), 90 |
| Potter books and films | Score 20 | 16%, 30 | 0%, 20 | 25%, 30 | 47%, 30 | 100% (11%), 80 |
| *Queued daily payloads (2)* | | 16%, 30 | 0%, 30 | 66%, 60 | 95%, 80 | 100% (55%), 100 |
| *60 generated timelines, 5 to 25 year spans* | | 16%, 30 | 12%, 30 | 31%, 30 | 62%, 60 | 98% (21%), 90 |

**Gates.** Every level passes the gates in `difficulty.test.ts`:

- Random play wins at most 20%. About 17% of all orders score 60 or more, so a
  blind shuffle wins now and then, but it rarely scores above 60.
- Locking in the dealt order loses.
- Naive recall wins at most 45%, and its median score is below the pass line.
- Strong recall wins at least 99% and sometimes scores a perfect 100.
- Outcomes spread across at least three Score tiers.

**Ramp.** The casual bot's win rate falls from 89% to 63% to 47% across the
three levels, so they go from approachable to typical to hard.

**Caveat.** The bots only model recall. People can also reason ("first
American in space" comes before "first American in orbit", and book 5 before
book 6), so players should beat the casual bot on levels 2 and 3. That gap is
what to judge in the playtest.
