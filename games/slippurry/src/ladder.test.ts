import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { generate } from "./generate";
import { activeRun, type Board, boardOf, canCushion, dash, type Dir, DIRS, dashProblem, freeTiles, giveUp, quit, resultOf, type State, statusOf, totalDashes } from "./logic";

const boards = generate(12, 5).map(boardOf);
const B = boards[0]!;
const fresh = (): State => ({ runs: [], draft: [] });
const BACK: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

/** `runs` called-back runs of `waste` dashes back and forth, then Mewtex's route. */
function play(board: Board, runs: number, waste: number) {
  const { cushions, dashes } = board.solution;
  let s: State = { ...fresh(), draft: cushions };
  for (let i = 0; i < runs; i++) {
    for (let k = 0; k < waste; k++) s = dash(s, board, k % 2 === 0 ? dashes[0]! : BACK[dashes[0]!]);
    s = quit(s, board);
  }
  for (const d of dashes) s = dash(s, board, d);
  return resultOf(s, board)!;
}

describeLadder("Slippurry", () => ({
  openEnded: true,
  // Asking for the answer, at once or after a run.
  blank: [resultOf(giveUp(fresh(), B), B)!, resultOf(giveUp(dash(fresh(), B, DIRS.find((d) => !dashProblem(fresh(), B, d))!), B), B)!],
  // Random cushions, then random dashes, calling the cat back now and then, until it happens to win or 1,000 dashes.
  chance: botRuns(120, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    let s = fresh();
    while (statusOf(s, board) === "playing" && totalDashes(s) < 1000) {
      if (!activeRun(s, board)) s = { ...s, draft: freeTiles(board).filter((c) => canCushion(board, c)).sort(() => r() - 0.5).slice(0, board.cushions) };
      s = dash(s, board, DIRS[Math.floor(r() * 4)]!);
      if (r() < 0.05) s = quit(s, board);
    }
    return resultOf(giveUp(s, board), board)!;
  }),
  // Far more dashes than it needs, in one more run or in many.
  scrape: [play(B, 1, 5 * B.par), play(B, 50, B.par)],
  // A run or two to try things out is still Good.
  solid: [play(B, 1, 2), play(B, 2, Math.floor(B.par / 2))],
  perfect: play(B, 0, 0),
  steps: [resultOf(giveUp(fresh(), B), B)!, play(B, 50, B.par), play(B, 3, B.par), play(B, 1, B.par), play(B, 1, 2), play(B, 1, 1), play(B, 0, 0)],
}));
