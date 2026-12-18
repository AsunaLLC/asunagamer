# Ricochet levels

The three levels in [`content/levels/ricochet.json`](../../content/levels/ricochet.json),
easiest first, for the random spin. None shares a board with a daily puzzle
(`pnpm mewtex check`). `src/difficulty.test.ts` re-runs a smaller version of
these bots on every level and every queued daily board.

Rules (0.8.0): twelve numbered prints light only in number order, four shots,
the ball stays where it stops, **win at 7 of 12**, perfect at 12. Every
payload carries Mewtex's full-clear route, which the quality gate replays.

History: the playtest verdict on 0.6.0 (one shot) was Fix, "Too easy": "this
one was way too easy". 0.7.0 made it four shots in order, and 0.8.0 raised the
win bar from 6 to 7. At 7 the old middle level (Zigzag, 45%) played almost the
same as the hard one (40.5%), so l2 is now Fast felt.

## Bots

| Bot | Plays like |
| --- | --- |
| Random | Uniform aim and power, every shot |
| Naive | Aims straight at the next print, random power that reaches it |
| Bank-free | Best shot that lights everything before touching a wall |
| Planner (typical) | Imagines direct and one-bank aims at the next print at 18 powers, picks the best, fires with aim error |
| Route-knower | Knows Mewtex's route and fires it with aim error (an upper bound on players) |

## Numbers at win 7 (1,000 runs for random and naive, 200 for planners, 300 for route-knowers)

| | l1 Warm-up lap | l2 Fast felt | l3 Long way round | Daily (queued) |
| --- | --- | --- | --- | --- |
| Felt | 200 | 132 (standard) | 200 | 200 |
| Random wins | 0% | 0.2% | 0% | 0% |
| Naive wins | 2%, median 4 | 7%, median 5 | 0.6%, median 4 | 0.3%, median 4 |
| Bank-free best | 4 prints | 4 | 4 | 4 |
| Planner ±1°, ±3 power | 92.5%, median 8 | 81%, median 8 | 71.5%, median 7 | 81%, median 7 |
| **Planner ±2°, ±6 (typical)** | **75%**, median 7 | **59.5%**, median 7 | **40.5%**, median 6 | **59.5%**, median 7 |
| Planner ±3°, ±10 | 55%, median 7 | 47.5%, median 6 | 22%, median 6 | 40.5%, median 6 |
| Planner perfect (±2°) | 0.5% | 0% | 0% | 0% |
| Route-knower ±1°, ±4: perfect | 21% | 22% | 10% | 16% |
| Route-knower ±2°, ±8: perfect | 2.7% | 3% | 2% | 3.7% |

The ramp: a typical player wins about three in four on l1, three in five on
l2 and two in five on l3. Banking is necessary on every level (bank-free play
tops out at 4), random play never wins, and Purrfect needs a planned route.

Boards were made by designing a four-shot route first (three prints per
shot, at least one wall bounce between prints in a shot), then measured as
above. Generator and sim scripts are kept outside the repo.
