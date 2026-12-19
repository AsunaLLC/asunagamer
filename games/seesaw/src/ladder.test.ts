import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { check, emptySeating, type Puzzle, resultOf, type State, toSeating } from "./logic";
import { play, randomBot } from "./sim";

const MAX = 4;
// Level l2's cats: 4 6 6 7 11 9.
const P: Puzzle = { weights: [4, 6, 6, 7, 11, 9] };
// Left (seat 3, 2, 1) | right (seat 1, 2, 3), as cat indices.
const BALANCED = [1, 3, 4, 0, 2, 5]; // 6*3 + 7*2 + 11*1 = 43 = 4*1 + 6*2 + 9*3
const TIPPED = [[0, 1, 2, 3, 4, 5], [5, 4, 3, 2, 1, 0], [0, 1, 3, 2, 4, 5], [4, 0, 1, 2, 5, 3]];

/** Check each seating in turn (stopping at the end of the game). */
function run(seatings: number[][]): ReturnType<typeof resultOf> {
  let state: State = { seats: emptySeating(), checks: [] };
  for (const s of seatings) state = check({ seats: toSeating(s), checks: state.checks }, P, MAX);
  return resultOf(state, P, MAX);
}
const solvedOn = (n: number) => run([...TIPPED.slice(0, n - 1), BALANCED]);

describeLadder("Furlcrum", () => ({
  blank: [run(TIPPED.slice(0, 4)), resultOf({ seats: emptySeating(), checks: [] }, P, MAX)],
  // Every check a random seating.
  chance: botRuns(500, (r) => resultOf(play(P, randomBot, r, MAX).state, P, MAX)),
  scrape: solvedOn(4),
  solid: [solvedOn(2), solvedOn(3)],
  perfect: solvedOn(1),
  steps: [run(TIPPED.slice(0, 4)), solvedOn(4), solvedOn(3), solvedOn(2), solvedOn(1)],
}));
