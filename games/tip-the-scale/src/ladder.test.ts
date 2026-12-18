import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { BOTS, EVERY_PUZZLE, MAX_TRIES, play as botPlay } from "./bots";
import { type Action, type Puzzle, resultOf } from "./logic";

const P: Puzzle = { weights: [3, 1, 4, 2, 5] };
const weigh: Action = { kind: "weigh", left: [0], right: [1] };
const wrong: Action = { kind: "answer", weights: [1, 2, 3, 4, 5] };
const right: Action = { kind: "answer", weights: P.weights };
const finish = (actions: Action[]) => {
  for (let n = 1; n <= actions.length; n++) {
    const r = resultOf({ actions: actions.slice(0, n) }, P, MAX_TRIES);
    if (r) return r;
  }
  throw new Error("game not over");
};
const weighThenAnswer = (weighings: number) => finish([...Array<Action>(weighings).fill(weigh), right]);

describeLadder("Tip the Scale", () => ({
  blank: [finish([wrong, wrong, wrong]), finish([...Array<Action>(MAX_TRIES).fill(weigh)])],
  // Any legal move: a random weighing or a random answer.
  chance: botRuns(500, (r) => botPlay(EVERY_PUZZLE[Math.floor(r() * EVERY_PUZZLE.length)]!, BOTS.random, Math.floor(r() * 1e9))),
  scrape: weighThenAnswer(MAX_TRIES - 1),
  solid: weighThenAnswer(3),
  perfect: weighThenAnswer(0),
  steps: [finish([wrong, wrong, wrong]), weighThenAnswer(6), weighThenAnswer(5), weighThenAnswer(3), weighThenAnswer(0)],
}));
