import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/purrcession.json";
import { parsePuzzle, type Puzzle, truths } from "./content";
import { CHECKS, check, movePin, newState, resultOf, type State } from "./logic";

const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[1]!;
const ORDER = [0, 1, 2, 3];

/** Finish a game on `puzzle` with the same pins at every check. */
function finish(puzzle: Puzzle, pins: number[]) {
  let s: State = newState();
  pins.forEach((m, i) => (s = movePin(s, i, m, puzzle)));
  for (let c = 0; c < CHECKS; c++) s = check(s)!;
  return resultOf(s, puzzle, ORDER)!;
}
/** Every pin `off` months late (or early, when negative). */
const off = (...months: number[]) => finish(P, truths(P).map((t, i) => t + (months[i] ?? months[0]!)));

describeLadder("Purrcession", () => ({
  blank: [off(60), off(-40), finish(P, [0, 0, 0, 0])],
  // Four pins anywhere on the chart.
  chance: botRuns(600, (r) => {
    const puzzle = levels[Math.floor(r() * levels.length)]!;
    return finish(puzzle, puzzle.events.map(() => Math.floor(r() * puzzle.values.length)));
  }),
  // Two pins half a year out and two lost: just over the line.
  scrape: [off(6, -6, 40, -40), off(12, 13, 14, -15)],
  solid: [off(5, -4, 6, -7), off(2, 0, 9, -3)],
  perfect: [off(0), off(1, -1, 0, 1)],
  steps: [off(40), off(20), off(15), off(12), off(8), off(5), off(3), off(1)],
}));
