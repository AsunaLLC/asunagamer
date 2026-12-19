# Time Warp levels

Three levels for the random spin, easiest first, in
[`content/levels/time-warp.json`](../../content/levels/time-warp.json).
None reuses a queued day's answer, content or single milestone
(`src/logic.test.ts` checks this and runs each level through `parsePuzzle`).

| id | Level | Span | Closest call |
| --- | --- | --- | --- |
| l1 | Big moments (approachable) | 1969 to 2010 | Channel Tunnel and Hong Kong handover, 3 years apart |
| l2 | Pop culture (typical) | 1964 to 2004 | Jaws and Star Wars, 2 years apart |
| l3 | The '80s and '90s (hard) | 1980 to 1997 | Windows 95, Dolly the sheep and Diana's death, a year apart each |

Every entry is a widely known event a player can place roughly but not pin
down at once (user, 2026-12-19: "they should be generic events people would
know but cannot immediately pinpoint when and have to think. the 1st level is
good in this sense"). The old l2 (online firsts) and l3 (space race, three
events within 23 days) were replaced for being too hard, and so were the
queued space and travel days (Voyager 1 and 2 two weeks apart, two 1869
events).

## Sources

- **Big moments:** Apollo 11 Moon walk 20 Jul 1969; Sony Walkman on sale in Japan 1 Jul 1979 (Nippon.com); first Macintosh 24 Jan 1984; Berlin Wall falls 9 Nov 1989; Channel Tunnel opens 6 May 1994; Hong Kong handover 1 Jul 1997; euro cash 1 Jan 2002; Burj Khalifa opens 4 Jan 2010.
- **Pop culture:** The Beatles on The Ed Sullivan Show 9 Feb 1964; Jaws 20 Jun 1975; Star Wars 25 May 1977; MTV launches 1 Aug 1981; Live Aid 13 Jul 1985; Harry Potter and the Philosopher's Stone published 26 Jun 1997; first iPod unveiled 23 Oct 2001; Facebook launches 4 Feb 2004.
- **The '80s and '90s:** John Lennon shot 8 Dec 1980; Charles and Diana marry 29 Jul 1981; Chernobyl 26 Apr 1986; Mandela released 11 Feb 1990; Soviet Union dissolved 26 Dec 1991; Windows 95 on sale 24 Aug 1995; Dolly the sheep born 5 Jul 1996; Diana dies 31 Aug 1997.

## Simulation

`src/difficulty.test.ts`, re-run on every `pnpm test`. Players see a 0-100
score; internally 0 out of place scores 100, 1 → 85, 2 → 65 (the pass line),
3 → 30, 4 → 20, more → 10.

Recall bots guess each date with Gaussian noise and lock in the order of their
guesses, named by median error: naive about 10 years, casual (the typical
player) about 3 years, strong about 6 months. Random locks in a random order;
skipper locks in the dealt order. 4,000 runs per bot per level. Cells are win
rate and median score.

| Level | random | skipper | naive | casual | strong (perfect) |
| --- | --- | --- | --- | --- | --- |
| l1 Big moments | 2%, 0 | 0%, 0 | 25%, 0 | 92%, 80 | 100% (100%), 100 |
| l2 Pop culture | 2%, 0 | 0%, 0 | 25%, 0 | 87%, 40 | 100% (96%), 100 |
| l3 The '80s and '90s | 2%, 0 | 0%, 0 | 9%, 0 | 43%, 0 | 100% (48%), 80 |
| *Queued daily payloads (3)* | 2%, 0 | 0%, 0 | 46%, 0 | 85%, 80 | 100% (86%), 100 |
| *60 generated timelines* | 2%, 0 | 0%, 0 | 6%, 0 | 25%, 0 | 89% (21%), 80 |

Every level passes the gates (random rarely wins, the dealt order loses, naive
recall usually loses, strong recall wins at least 85% and sometimes perfectly,
three or more tiers), and the casual win rate falls 92% → 87% → 43%.

The bots only model recall. On l3, reasoning (Diana married before she died,
Mandela walked free before the Soviet Union ended) should lift real players
above the casual bot.
