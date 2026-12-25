import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/catwalk.json";
import { boardOf, giveUp, type Puzzle, resultOf, type State, statusOf, submitWalk, triesUsed } from "./logic";
import { everyRoute, pick } from "./sim";

const boards = (playtest.levels as unknown as { puzzle: Puzzle }[]).map((l) => boardOf(l.puzzle));
const B = boards[0]!;
const wrong = everyRoute(B).filter((r) => r.some((c) => !B.onRoute.has(c)));
const EMPTY: State = { guesses: [] };
const afterMisses = (misses: number) => wrong.slice(0, misses).reduce((s, w) => submitWalk(s, B, w), EMPTY);
/** `misses` wrong walks, then the right one. */
const play = (misses: number) => resultOf(submitWalk(afterMisses(misses), B, B.route), B)!;
const quit = (misses: number) => resultOf(giveUp(afterMisses(misses), B), B)!;

describeLadder("Catwalk", () => ({
  openEnded: true,
  // Asking for the answer, at once or after a while.
  blank: [quit(0), quit(5)],
  // Walks at random from those of the right length, ignoring every clue, then giving up after 40.
  chance: botRuns(200, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    let state = EMPTY;
    while (statusOf(state, board) === "playing" && triesUsed(state) < 40) state = submitWalk(state, board, pick(everyRoute(board), r));
    return resultOf(giveUp(state, board), board)!;
  }),
  scrape: [play(11), play(200)],
  // The fifth try is still Good.
  solid: [play(1), play(4)],
  perfect: play(0),
  steps: [quit(5), play(200), play(11), play(4), play(2), play(1), play(0)],
}));
