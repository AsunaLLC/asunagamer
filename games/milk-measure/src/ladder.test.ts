import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/milk-measure.json";
import { boardOf, giveUp, type Move, play, type Puzzle, resultOf, type State } from "./logic";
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
  openEnded: true,
  // Asking for the answer, at once or after a while.
  blank: [resultOf(giveUp({ moves: [] }, B), B)!, resultOf(giveUp({ moves: waste }, B), B)!],
  // Random pours until a bowl happens to hold the target, or 1,000 moves.
  chance: botRuns(300, (r) => playOut(boards[Math.floor(r() * boards.length)]!, randomBot, r, 1000).result),
  // Far more moves than it needs.
  scrape: [run(4 * B.par), run(300)],
  // Twice the fewest moves is still Good.
  solid: [run(2), run(B.par)],
  perfect: run(0),
  steps: [resultOf(giveUp({ moves: [] }, B), B)!, run(300), run(20), run(B.par), run(4), run(2), run(0)],
}));
