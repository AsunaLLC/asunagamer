import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { generate } from "./generate";
import { type Board, boardOf, flipsUsed, giveUp, naiveFlips, resultOf, stackAfter, type State, statusOf, tap } from "./logic";

const boards = [...generate(4, 6, 21), ...generate(4, 9, 22)].map(boardOf);
const B = boards[0]!;

/** `wasted` flips of the bottom box, then the rest of the way. */
function play(board: Board, wasted: number): ReturnType<typeof resultOf> & object {
  let s: State = { flips: [] };
  const n = board.puzzle.stack.length;
  for (let i = 0; i < wasted; i++) s = tap(s, board, n - 1);
  const rest = wasted % 2 === 0 ? board.best : naiveFlips(stackAfter(board.puzzle, s.flips));
  for (const k of rest) s = tap(s, board, k);
  return resultOf(s, board)!;
}

describeLadder("Purrflip", () => ({
  openEnded: true,
  // Asking for the answer, at once or after a while.
  blank: [resultOf(giveUp({ flips: [] }, B), B)!, resultOf(giveUp({ flips: [2, 3, 2] }, B), B)!],
  // Random flips until the stack happens to be sorted, or 1,000 flips.
  chance: botRuns(200, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    let s: State = { flips: [] };
    while (statusOf(s, board) === "playing" && flipsUsed(s) < 1000) s = tap(s, board, 1 + Math.floor(r() * (board.puzzle.stack.length - 1)));
    return resultOf(giveUp(s, board), board)!;
  }),
  // Far more flips than it needs.
  scrape: [play(B, 4 * B.par), play(B, 300)],
  // Twice the fewest flips is still Good.
  solid: [play(B, 2), play(B, B.par + (B.par % 2))],
  perfect: play(B, 0),
  steps: [resultOf(giveUp({ flips: [] }, B), B)!, play(B, 300), play(B, 20), play(B, 4), play(B, 2), play(B, 0)],
}));
