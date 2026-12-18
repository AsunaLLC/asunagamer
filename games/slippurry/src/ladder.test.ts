import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { generate } from "./generate";
import { activeRun, type Board, boardOf, canCushion, dash, type Dir, DIRS, dashProblem, freeTiles, quit, resultOf, type State, statusOf } from "./logic";

const MAX = 3;
const boards = generate(12, 5).map(boardOf);
const B = boards[0]!;

/** A run: place `cushions`, dash `dirs` (skipping any that bump), and call the cat back if it's still out. */
function run(board: Board, state: State, cushions: number[], dirs: readonly Dir[]): State {
  let s: State = { ...state, draft: [...cushions] };
  for (const d of dirs) if (!dashProblem(s, board, MAX, d)) s = dash(s, board, MAX, d);
  return activeRun(s, board) ? quit(s, board) : s;
}
/** `wasted` runs that go nowhere useful (`waste` dashes each), then Mewtex's par run if any run is left. */
function play(board: Board, wasted: number, waste: number) {
  let s: State = { runs: [], draft: [] };
  const dirs = board.solution.dashes;
  // Undo the first dash of the plan over and over: back and forth, eating nothing new.
  const back: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
  for (let i = 0; i < wasted; i++) {
    const shuffle = Array.from({ length: waste }, (_, k) => (k % 2 === 0 ? dirs[0]! : back[dirs[0]!]));
    s = run(board, s, board.solution.cushions, shuffle);
  }
  if (statusOf(s, board, MAX) === "playing") s = run(board, s, board.solution.cushions, dirs);
  return resultOf(s, board, MAX)!;
}

describeLadder("Slippurry", () => ({
  blank: play(B, MAX, 2),
  // Random cushions, then random dashes, every run.
  chance: botRuns(300, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    let s: State = { runs: [], draft: [] };
    for (let guard = 0; guard < 200 && statusOf(s, board, MAX) === "playing"; guard++) {
      if (!activeRun(s, board)) s = { ...s, draft: freeTiles(board).filter((c) => canCushion(board, c)).sort(() => r() - 0.5).slice(0, board.cushions) };
      const legal = DIRS.filter((d) => !dashProblem(s, board, MAX, d));
      if (!legal.length) { s = quit(s, board); continue; }
      s = dash(s, board, MAX, legal[Math.floor(r() * legal.length)]!);
    }
    return resultOf(s, board, MAX)!;
  }),
  scrape: play(B, 2, B.budget),
  solid: play(B, 1, 2),
  perfect: play(B, 0, 0),
  steps: [play(B, 3, 2), play(B, 2, B.budget), play(B, 1, B.budget), play(B, 1, 4), play(B, 1, 2), play(B, 0, 0)],
}));
