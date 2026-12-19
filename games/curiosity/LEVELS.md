# Purrsona levels

Three fact files for the level library (the random spin), in
`content/levels/curiosity.json`, easiest first. None is a queued daily (so far
only Freddie Mercury), and each passes `parsePuzzle` with an answer and
Wikidata item no day or other level uses, so any of them could later become a
real day. Ids are stable: a rewritten puzzle gets a new id (`l4`, …) and a
retired id is never reused.

Re-checked on 2026-12-18 against the current rules (six lives, the 0.4.x
copy): every fact still matches Wikidata and the numbers below are unchanged.

| Id | Level | Subject (spoiler) | Rows | Typical player wins | Typical Purrfect | Naive wins | Never peeks | Strong player |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| l1 | Approachable | Whitney Houston (Q34389) | 10 | 55% | 15% | 5% | 0% | wins in 3 |
| l2 | Typical | David Bowie (Q5383) | 10 | 40% | 0% | 13% | 0% | wins in 2 |
| l3 | Hard | Leonard Cohen (Q1276) | 10 | 30% | 10% | 0% | 0% | wins in 2 |
| | *First daily file, for comparison* | *Freddie Mercury* | *10* | *78%* | *55%* | *15%* | *0%* | *wins in 2* |

Across today's file plus 59 generated ones, the typical player wins 60%, which
is the cap every level is tested against. All three levels are harder than the
first daily file, which turned out easier than average.

How the bots play (`src/sim.ts`, also used by `src/difficulty.test.ts`):

- **Typical:** picks the row it expects to narrow things down most, and only
  knows facts about famous people part of the time. 40 knowledge seeds per
  level.
- **Naive:** has the same knowledge but peeks rows top to bottom.
- **Never peeks:** knows everything but only pounces, through the most
  famous names that fit.
- **Strong:** knows every fact in the 1,034-musician Wikidata pool and peeks
  as well as it can.

The win and Purrfect rates are for six lives. A strong player always wins with
at least three lives to spare, so every level is fair.

`src/levels.test.ts` checks, for each level:

- it passes validation and every row has its Wikidata sources;
- its answer is in the autocomplete and isn't spelled out in any row;
- its answer and Wikidata item are not used anywhere in the queue;
- the bot targets above hold, and the levels get harder in order.

The test prints the table.

Regenerate the levels with `pnpm --filter @purrhaps/game-curiosity levels`
(`scripts/levels.ts`). Facts are checked claim by claim through the same
helpers as the daily file. The few value overrides in that script remove
Wikidata entries that read oddly in an infobox: Bowie's "Iso (record label)"
and his death place listed as a street; Cohen's "street artist",
"sophisti-pop" and "world music".
