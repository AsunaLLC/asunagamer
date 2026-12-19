import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { generate } from "./generate";
import { type Board, boardOf, naiveFlips, resultOf, stackAfter, type State, statusOf, tap } from "./logic";

const boards = [...generate(4, 6, 21), ...generate(4, 9, 22)].map(boardOf);
const B = boards[0]!;

/** `wasted` back-and-forth flips of the bottom box (each pair undoes itself), then Mewtex's best. */
function play(board: Board, wasted: number): ReturnType<typeof resultOf> & object {
  let s: State = { flips: [] };
  const n = board.puzzle.stack.length;
  for (let i = 0; i < wasted && statusOf(s, board) === "playing"; i++) s = tap(s, board, n - 1);
  const rest = wasted % 2 === 0 ? board.best : naiveFlips(stackAfter(board.puzzle, s.flips));
  for (const k of rest) s = tap(s, board, k);
  while (statusOf(s, board) === "playing") s = tap(s, board, 1);
  return resultOf(s, board)!;
}

describeLadder("Purrflip", () => ({
  // Not sorted in the scored flips: the bottom box back and forth until they run out (sorting it after is unscored).
  blank: play(B, B.cap),
  chance: botRuns(300, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    let s: State = { flips: [] };
    while (statusOf(s, board) === "playing") s = tap(s, board, 1 + Math.floor(r() * (board.puzzle.stack.length - 1)));
    return resultOf(s, board)!;
  }),
  // Sorted with the last scored flip.
  scrape: play(B, B.cap - B.par),
  // One wasted pair over par: 2 over.
  solid: play(B, 2),
  perfect: play(B, 0),
  steps: [play(B, B.cap), play(B, B.cap - B.par), play(B, 4), play(B, 2), play(B, 0)],
}));
