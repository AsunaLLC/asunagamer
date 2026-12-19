import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/wiki-pulse.json";
import { parsePuzzle } from "./content";
import { type Answer, applyAnswer, fitsFor, progressOf, type Puzzle, resultOf, type State } from "./logic";

const levels: Puzzle[] = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;
const truth = P.graphs.map((g) => g.subject);

/** Answer graph by graph: `plan[g]` is the try it's right on (1, 2 or 3), or 0 (every try wrong). */
function play(plan: number[], puzzle: Puzzle = P) {
  let state: State = { pounces: [] };
  for (let g = 0; g < puzzle.graphs.length; g++) {
    const wrong = fitsFor(progressOf(state, puzzle), g).filter((s) => s !== truth[g]);
    const misses = plan[g] === 0 ? 3 : plan[g]! - 1;
    const answers: Answer[] = wrong.slice(0, misses).map((s) => ({ graph: g, subject: s }));
    if (plan[g] !== 0) answers.push({ graph: g, subject: truth[g]! });
    for (const a of answers) state = applyAnswer(state, puzzle, a) ?? state;
  }
  return resultOf(progressOf(state, puzzle))!;
}

describeLadder("Wiki Pulse", () => ({
  blank: [play([0, 0, 0, 0, 0]), play([1, 1, 1, 0, 0]), play([2, 1, 1, 1, 0])],
  // A random name that still fits, every answer.
  chance: botRuns(500, (r) => {
    const puzzle = levels[Math.floor(r() * levels.length)]!;
    let state: State = { pounces: [] };
    for (let p = progressOf(state, puzzle); p.status === "playing"; p = progressOf(state, puzzle)) {
      const g = p.matched.findIndex((m) => m === null);
      const fits = fitsFor(p, g);
      state = applyAnswer(state, puzzle, { graph: g, subject: fits[Math.floor(r() * fits.length)]! })!;
    }
    return resultOf(progressOf(state, puzzle))!;
  }),
  // Four right first try and the last one missed: the playtest result that used to be Knocked off.
  scrape: [play([1, 1, 1, 1, 0]), play([2, 2, 1, 1, 1])],
  solid: [play([2, 1, 1, 1, 1])],
  perfect: play([1, 1, 1, 1, 1]),
  steps: [play([0, 0, 0, 0, 0]), play([1, 0, 0, 0, 0]), play([1, 1, 0, 0, 0]), play([1, 1, 1, 0, 0]), play([2, 1, 1, 1, 0]), play([1, 1, 1, 1, 0]), play([2, 2, 1, 1, 1]), play([2, 1, 1, 1, 1]), play([1, 1, 1, 1, 1])],
}));
