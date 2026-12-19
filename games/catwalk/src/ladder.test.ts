import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/catwalk.json";
import { boardOf, type Puzzle, resultOf, type State, statusOf } from "./logic";
import { everyRoute, MAX_TRIES, randomBot } from "./sim";

const boards = (playtest.levels as unknown as { puzzle: Puzzle }[]).map((l) => boardOf(l.puzzle));
const B = boards[0]!;
const wrong = everyRoute(B).filter((r) => r.some((c) => !B.onRoute.has(c)));
/** Wrong walks for the first `misses` tries, then the right one (or never, past the last try). */
const play = (misses: number) => {
  const guesses = [...wrong.slice(0, Math.min(misses, MAX_TRIES)), ...(misses < MAX_TRIES ? [B.route] : [])];
  return resultOf({ guesses }, B, MAX_TRIES)!;
};

describeLadder("Catwalk", () => ({
  blank: play(MAX_TRIES),
  // A route at random from those that fit the board, ignoring every clue.
  chance: botRuns(300, (r) => {
    const board = boards[Math.floor(r() * boards.length)]!;
    const state: State = { guesses: [] };
    while (statusOf(state, board, MAX_TRIES) === "playing") state.guesses.push(randomBot(board, state, r));
    return resultOf(state, board, MAX_TRIES)!;
  }),
  scrape: play(MAX_TRIES - 1),
  solid: play(2),
  perfect: [play(0), play(1)],
  steps: [play(4), play(3), play(2), play(1), play(0)],
}));
