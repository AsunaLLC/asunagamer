import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/milk-measure.json";
import { boardOf, type Move, play, type Puzzle, resultOf, type State } from "./logic";
import { playOut, randomBot } from "./sim";

const boards = library.levels.map((l) => boardOf(l.puzzle as Puzzle));
const B = boards[0]!;
const waste: Move[] = [{ from: "jug", to: 0 }, { from: 0, to: "sink" }];

/** `extra` wasted moves (pairs of fill A, empty A), then Mewtex's solution. */
function run(extra: number) {
  if (extra % 2) throw new Error("waste comes in pairs");
  let state: State = { moves: [] };
  for (let i = 0; i < extra; i++) state = play(state, B, waste[i % 2]!);
  for (const m of B.solution) state = play(state, B, m);
  return resultOf(state, B)!;
}

describeLadder("Milk Measure", () => ({
  // Fill and empty a bowl until the scored moves run out.
  blank: (() => {
    let state: State = { moves: [] };
    for (let i = 0; i < B.limit; i++) state = play(state, B, waste[i % 2]!);
    return resultOf(state, B)!;
  })(),
  // Random pours on every level until a bowl holds the target or the moves run out.
  chance: botRuns(300, (r) => playOut(boards[Math.floor(r() * boards.length)]!, randomBot, r).result),
  // The slowest scored finish: the last scored move.
  scrape: run(B.limit - B.par),
  // Two moves over par: every level has a real route that long, so it's Good.
  solid: run(2),
  perfect: run(0),
  steps: [run(B.limit - B.par), run(B.par + 2), run(B.par), run(4), run(2), run(0)],
}));
