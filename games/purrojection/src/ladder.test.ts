import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { generate } from "./generate";
import { apply, type Board, boardOf, type Move, resultOf, type State, statusOf } from "./logic";

const MAX = 5;
const boards = generate(40, 7).map(boardOf);
const B = boards.find((b) => b.par <= 3 && b.candidates.length >= b.par + 3)!;
const wrong = B.candidates.filter((f) => f.some((h, i) => h !== B.heights[i]));
/** `misses` wrong builds, then the right one (if the fort still stands). */
const play = (board: Board, misses: number) => {
  let state: State = { moves: [] };
  const moves: Move[] = [...wrong.slice(0, misses).map((build) => ({ build })), { build: board.heights }];
  for (const m of moves) if (statusOf(state, board, MAX) === "playing") state = apply(state, board, MAX, m);
  return resultOf(state, board, MAX)!;
};

describeLadder("Purrojection", () => ({
  blank: play(B, B.par + 2),
  // A random fort that fits the shadows, never one already tried.
  chance: botRuns(300, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    let state: State = { moves: [] };
    while (statusOf(state, board, MAX) === "playing") {
      const left = board.candidates.filter((f) => !state.moves.some((m) => "build" in m && m.build.every((h, i) => h === f[i])));
      state = apply(state, board, MAX, { build: left[Math.floor(r() * left.length)]! });
    }
    return resultOf(state, board, MAX)!;
  }),
  scrape: play(B, B.par + 1),
  solid: play(B, B.par),
  perfect: play(B, 0),
  steps: [play(B, B.par + 2), play(B, B.par + 1), play(B, B.par), play(B, 0)],
}));
