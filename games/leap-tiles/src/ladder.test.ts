import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/leap-tiles.json";
import { type Board, boardOf, landings, type Puzzle, resultOf, SLACK, shortestRoute, type State, UNDO } from "./logic";
import { playOut, randomBot } from "./sim";

const boards = (library.levels as unknown as { puzzle: Puzzle }[]).map((l) => boardOf(l.puzzle));
const B = boards[0]!;

/** `wasted` jumps out from the start and undone, then the shortest route (or, past the cap, never). */
function play(board: Board, wasted: number): ReturnType<typeof resultOf> & object {
  const away = landings(board.numbers, board.size, board.start)[0]!;
  const moves: number[] = [];
  for (let i = 0; i < wasted && i < board.cap; i++) moves.push(away, UNDO);
  if (wasted <= SLACK) moves.push(...shortestRoute(board).slice(1));
  const state: State = { moves };
  return resultOf(state, board)!;
}

describeLadder("Purrhop", () => ({
  blank: play(B, B.cap),
  // Any legal jump, Undo out of a dead end: what a player who doesn't plan gets.
  chance: botRuns(300, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    return resultOf(playOut(board, randomBot, r), board)!;
  }),
  scrape: play(B, SLACK),
  solid: [play(B, 1), play(B, 2)],
  perfect: boards.map((b) => play(b, 0)),
  steps: [play(B, B.cap), ...Array.from({ length: SLACK + 1 }, (_, i) => play(B, SLACK - i))],
}));
