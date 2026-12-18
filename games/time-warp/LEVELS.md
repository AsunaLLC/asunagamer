# Time Warp levels

Three levels for the random spin, easiest first, in
[`content/levels/time-warp.json`](../../content/levels/time-warp.json).
None reuses a queued day's answer, content or single milestone
(`src/logic.test.ts` checks this and runs each level through `parsePuzzle`).

| id | Level | Span | Closest call |
| --- | --- | --- | --- |
| l1 | Big moments (approachable) | 1969 to 2010 | Channel Tunnel and Hong Kong handover, 3 years apart |
| l2 | Online firsts (typical) | 1993 to 2012 | Gmail and the first tweet, 2 years apart |
| l3 | Space race (hard) | 1957 to 1968 | Gagarin and Shepard, 23 days apart |

## Sources

- **Big moments:** Apollo 11 Moon walk 20 Jul 1969; Sony Walkman on sale in Japan 1 Jul 1979 (Nippon.com); first Macintosh 24 Jan 1984; Berlin Wall falls 9 Nov 1989; Channel Tunnel opens 6 May 1994; Hong Kong handover 1 Jul 1997; euro cash 1 Jan 2002; Burj Khalifa opens 4 Jan 2010.
- **Online firsts:** CERN puts the Web in the public domain 30 Apr 1993 (CERN; Pew Research); Amazon.com opens 16 Jul 1995; Google incorporated 4 Sep 1998 (Wikipedia); Wikipedia launches 15 Jan 2001; Gmail 1 Apr 2004; first tweet 21 Mar 2006; Bitcoin genesis block 3 Jan 2009; Gangnam Style reaches a billion views 21 Dec 2012 (History.com).
- **Space race:** Sputnik 1 4 Oct 1957 and Explorer 1 31 Jan 1958 (US National Archives); Gagarin 12 Apr 1961 (ESA); Shepard 5 May 1961; Glenn 20 Feb 1962; Tereshkova 16 Jun 1963 and Apollo 8 24 Dec 1968 (Britannica); Leonov 18 Mar 1965.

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
| l1 Big moments | 2%, 20 | 0%, 20 | 25%, 30 | 92%, 85 | 100% (100%), 100 |
| l2 Online firsts | 2%, 20 | 0%, 10 | 10%, 20 | 52%, 65 | 100% (94%), 100 |
| l3 Space race | 2%, 20 | 0%, 20 | 5%, 20 | 21%, 30 | 95% (17%), 85 |
| *Queued daily payloads (3)* | 2%, 20 | 0%, 20 | 43%, 30 | 85%, 85 | 100% (60%), 100 |
| *60 generated timelines* | 2%, 20 | 0%, 20 | 6%, 20 | 25%, 30 | 89% (21%), 85 |

Every level passes the gates (random rarely wins, the dealt order loses, naive
recall usually loses, strong recall wins at least 85% and sometimes perfectly,
three or more tiers), and the casual win rate falls 92% → 52% → 21%.

The bots only model recall. On l3, reasoning ("first American in space" before
"first American in orbit") should lift real players above the casual bot.
