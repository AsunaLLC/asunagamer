import { botRuns, describeLadder } from "@purrhaps/play/testing";
import levels from "../../../content/levels/nap-spotter.json";
import { BOTS, MAX_TRIES } from "./bots";
import { apply, type Board, boardOf, type Move, type Puzzle, resultOf, type State, statusOf } from "./logic";

const boards = levels.levels.map((l) => boardOf(l.puzzle as Puzzle));
const B = boards[0]!;
const wrong = B.hidings.find((h) => h.join() !== B.cats.join())!;

/** `n` looks from the first floor tiles, then a check: right, or a wrong pair. */
function play(n: number, right = true) {
  const moves: Move[] = [...B.floor.slice(0, n).map((t) => ({ look: t })), { check: right ? B.cats : wrong }];
  const state = moves.reduce<State>((s, m) => apply(s, B, MAX_TRIES, m), { moves: [] });
  return resultOf(state, B, MAX_TRIES)!;
}

describeLadder("Nap Spotter", () => ({
  blank: [play(0, false), play(B.par, false)],
  // Looks from random tiles and checks a random pair of cushions, ignoring every answer.
  chance: botRuns(300, (r) => {
    const board: Board = boards[Math.floor(r() * boards.length)]!;
    let state: State = { moves: [] };
    while (statusOf(state, board, MAX_TRIES) === "playing") state = apply(state, board, MAX_TRIES, BOTS.random!(board, state, r));
    return resultOf(state, board, MAX_TRIES)!;
  }),
  // Found both, but only on the spare try.
  scrape: play(B.par),
  solid: play(B.par - 1),
  perfect: [play(B.par - 1), play(2)],
  steps: [play(B.par, false), play(B.par), play(B.par - 1), play(3), play(0)],
}));
