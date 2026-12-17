# Ricochet playtest boards

Playtest verdict on 0.6.0 (one shot through twelve prints): **Fix, "Too
easy"**, "this one was way too easy" after a Purrfect 12/12 on Corner
pocket. One shot is one decision, so 0.7.0 changes the rules rather than the
boards.

## Rules in 0.7.0

- Twelve **numbered** paw prints light **only in number order**. Rolling over
  print 7 while print 4 is next does nothing.
- **Four shots.** The ball stays where it stops and the next shot starts there,
  so every shot is also about setting up the next one.
- **Win at 6 of 12**, perfect at 12. Score = round(lit / 12 × 100).
- The payload carries **Mewtex's route**: up to four shots that light all
  twelve. The quality gate replays it, and the finished review can show it.
- Optional `friction` (132–400) as before; these boards use 200 or 260.

Boards: the queued daily (replaced, since the old one had no route and the
rules changed) and three playtest levels in
[`content/playtest/ricochet.json`](../../content/playtest/ricochet.json).
`src/difficulty.test.ts` re-runs a smaller version of these bots on every
board.

## Bots

| Bot | Plays like |
| --- | --- |
| Random | Uniform aim and power, every shot |
| Naive | Aims straight at the next print, random power that reaches it |
| Bank-free | Best shot that lights everything before touching a wall (no planned banks) |
| Planner | Imagines direct and one-bank aims at the next print at 18 powers, picks the best, fires with aim error |
| Route-knower | Knows Mewtex's route and fires it with aim error (an upper bound on players) |
| Strong | Beam search over 720 angles × 19 powers per shot |

## Numbers (1,000 runs for random and naive, 200 for planners, 300 for route-knowers)

| | Daily (queued) | Warm-up lap | Zigzag | Long way round |
| --- | --- | --- | --- | --- |
| Felt | 200 | 200 | 260 | 200 |
| Intended | typical | approachable | typical | hard |
| **Random** wins (gate ≤ 5%) | 0.0% | 0.0% | 0.1% | 0.1% |
| **Naive** wins (≤ 40%) | 3.0%, median 4 | 8.5%, median 4 | 6.2%, median 4 | 5.5%, median 4 |
| **Bank-free** best | 4, never wins | 4 | 4 | 4 |
| **Planner**, exact aim | wins 100%, median 7 | 100%, 7 | 100%, 10 | 100%, 10 |
| **Planner**, ±1° ±3 power | 94%, median 7, perfect 0% | 100%, 8, 0% | 96%, 7, 0% | 82%, 7, 0% |
| **Planner**, ±2° ±6 | 84%, median 7, perfect 0% | 97%, 7, 0.5% | 81%, 6, 0% | 62%, 6, 0% |
| **Planner**, ±3° ±10 | 71%, median 6, perfect 0% | 86%, 7, 0.5% | 66%, 6, 0% | 50%, 6, 0% |
| **Route-knower**, ±1° ±4 | perfect 16%, wins 61% | 21%, 76% | 15%, 84% | 10%, 55% |
| **Route-knower**, ±2° ±8 | perfect 3.7% | 2.7% | 4.7% | 2.0% |
| **Strong** | 12/12 | 12/12 | 12/12 | 12/12 |

Against the old one-shot rules: on the old queued board a random shot won
28.9% of the time and a full-power shot in a random direction 90.3%.

What the numbers say:

- **Banking is necessary.** Without planned banks the best possible result is 4
  prints, below the win bar, on every board.
- **Thinking wins, luck doesn't.** Random and aim-at-the-print play almost
  never reach 6. A player who works out direct and one-bank shots usually
  wins (50–97% depending on board and aim).
- **Purrfect is rare.** Planners almost never clear all twelve (0–0.5%). It
  takes finding a route like Mewtex's, and even someone who knows the route
  only clears it 10–21% of the time at ±1° aim.
- **Spread.** Naive play lands in Knocked off (median 4), planners in Cleared
  and Good (6–8; 6 = 50, 8 = 67), strong play in Great and Purrfect, so results
  span all five tiers.
- **Decisions.** Four shots, each chosen from where the last one stopped.

Boards were made by designing a four-shot route first (three prints per
shot, at least one wall bounce between prints in a shot), then measured as
above. Generator and sim scripts are kept outside the repo.
