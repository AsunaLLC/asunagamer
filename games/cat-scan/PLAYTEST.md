# Cat Scan playtest levels

Three fresh boards for the local speedrun, in `content/playtest/cat-scan.json`
(names: Approachable, Typical, Hard). None is the queued daily. Each passes
`parsePuzzle`, has a hidden film that has never been on an earlier board, and
a card set (`contentKeys`) unused in the queue, so any of them could later be
promoted to a real day. `src/logic.test.ts` and `src/difficulty.test.ts`
check every level.

## Simulations

Exact distributions (every branch followed, no sampling), 6 scans, par 4 on every board.
Bots are in `src/sim.ts`:

- **Random**: any scan that can run.
- **Blind bisection**: always the most even split, no lookahead (the obvious play).
- **List tapping**: always the first, or always the last, scan on the list.
- **Careful**: never picks a scan that could strand the hidden film, but doesn't
  aim for par. Its 4 / 5 / 6 scans are Purrfect / Great / Cleared.
- **Solver**: any minimax-optimal scan.

Targets (game-generation skill): random ≤ 5%, blind bisection ≤ 40%, solver at
par with ≥ 2 lives spare. Difficulty is set by where a careful player lands.

| Board | Hidden film | Random wins | Blind bisection wins | List tapping wins | Careful: Purrfect / Great / Cleared | Careful strands it | Solver at par | Films seen on an earlier board |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Daily (reference) | Dr. No | 4.44% | 25.0% | 0% | 21% / 52% / 28% | 0% | 100% | - |
| Approachable | Trainspotting | 3.68% | 25.0% | 0% | 44% / 36% / 19% | 0% | 100% | 1 |
| Typical | The Breakfast Club | 3.73% | 25.0% | 0% | 30% / 40% / 30% | 0% | 100% | 7 |
| Hard | Ghostbusters | 4.88% | 25.0% | 0% | 9% / 39% / 52% | 0% | 100% | 3 |

The difficulty comes from the board, not from film knowledge: the preview shows
every film's answer before a scan runs. Harder boards have more scans that look
like good splits but use up a kind of fact the end game needs.

## How they were made

`scripts/make-puzzle.ts` with the full search budget (25,000 annealing steps × 3
restarts), the profile's careful-player target and a heavy penalty above 4%
random wins. `--avoid` keeps earlier boards' films from being the hidden film;
`--reuse-cost 0.04` (0.06 for Hard) lets a few come back as other cards, because
the 5% random bar wasn't reachable with only never-seen films (best was 5.4%).
Run from `games/cat-scan`:

```sh
pnpm make-puzzle --steps 25000 --restarts 3 --par 4 --pool 200 --profile approachable --avoid ../../content/daily/2026-12-16T14-09-32Z.json --reuse-cost 0.04 --seed 403 --out approachable.json
pnpm make-puzzle --steps 25000 --restarts 3 --par 4 --pool 200 --profile typical --avoid ../../content/daily/2026-12-16T14-09-32Z.json,approachable.json --reuse-cost 0.04 --seed 501 --out typical.json
pnpm make-puzzle --steps 25000 --restarts 3 --par 4 --pool 200 --profile hard --avoid ../../content/daily/2026-12-16T14-09-32Z.json,approachable.json,typical.json --reuse-cost 0.06 --seed 602 --out hard.json
```

Then each output's `puzzle` went into the level file. Reruns after code changes
can land on different boards; the tests check the committed ones.
