import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/leap-tiles.json";
import { type Board, boardOf, giveUp, landings, type Puzzle, resultOf, shortestRoute, type State, step, UNDO } from "./logic";
import { pick, playOut, randomBot } from "./sim";

const boards = (library.levels as unknown as { puzzle: Puzzle }[]).map((l) => boardOf(l.puzzle));
const B = boards[0]!;
const gaveUp = (moves: number[]) => resultOf(giveUp({ moves }, B), B)!;

/** `wasted` jumps out from the start and undone, then the shortest route. */
function play(board: Board, wasted: number): ReturnType<typeof resultOf> & object {
  const away = landings(board.numbers, board.size, board.start)[0]!;
  const moves = [...Array.from({ length: wasted }, () => [away, UNDO]).flat(), ...shortestRoute(board).slice(1)];
  return resultOf(moves.reduce<State>((s, m) => step(s, board, m), { moves: [] }), board)!;
}

describeLadder("Purrhop", () => ({
  openEnded: true,
  // Asking for the answer, at once or after a while.
  blank: [gaveUp([]), gaveUp(shortestRoute(B).slice(1, 4))],
  // Any legal jump, Undo out of a dead end, until it happens on the fish or 1,000 jumps: what a player who doesn't plan gets.
  chance: botRuns(300, (r) => {
    const board = pick(boards, r);
    return resultOf(playOut(board, randomBot, r, 1000), board)!;
  }),
  // Far more jumps than it needs.
  scrape: [play(B, 4 * B.par), play(B, 300)],
  // Twice the fewest jumps is still Good.
  solid: [play(B, 1), play(B, B.par)],
  perfect: boards.map((b) => play(b, 0)),
  steps: [gaveUp([]), ...[300, 20, 5, 4, 3, 2, 1, 0].map((n) => play(B, n))],
}));
