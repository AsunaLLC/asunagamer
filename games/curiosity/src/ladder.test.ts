import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/curiosity.json";
import { type Move, play, type Puzzle, resultOf, type State, statusOf } from "./logic";
import { fileFromPuzzle, MAX_TRIES, randomBot } from "./sim";

const levels = (playtest.levels as unknown as { puzzle: Puzzle }[]).map((l) => l.puzzle);
const P = levels[0]!;
/** `peeks` peeks and `wrong` wrong names, then the right name (unless `solve` is false). */
const run = (peeks: number, wrong: number, solve = true) => {
  const moves: Move[] = [
    ...Array.from({ length: peeks }, (_, i): Move => ({ kind: "peek", field: i })),
    ...Array.from({ length: wrong }, (_, i): Move => ({ kind: "pounce", name: `Nobody ${i}` })),
    ...(solve ? [{ kind: "pounce", name: P.answer } as Move] : []),
  ];
  const state = moves.reduce<State>((s, m) => play(s, P, MAX_TRIES, m) ?? s, { moves: [] });
  return resultOf(state, P, MAX_TRIES);
};

describeLadder("Curiosity", () => ({
  blank: [run(0, MAX_TRIES, false), run(3, MAX_TRIES - 3, false)],
  // Any legal move, any name from the pool.
  chance: botRuns(300, (r) => {
    const file = fileFromPuzzle(levels[Math.floor(r() * levels.length)]!);
    const next = randomBot(file, Math.floor(r() * 1e9));
    let state: State = { moves: [] };
    while (statusOf(state, file.puzzle, MAX_TRIES) === "playing") {
      state = play(state, file.puzzle, MAX_TRIES, next(state)) ?? play(state, file.puzzle, MAX_TRIES, { kind: "pounce", name: `Nobody ${state.moves.length}` })!;
    }
    return resultOf(state, file.puzzle, MAX_TRIES);
  }),
  scrape: run(3, MAX_TRIES - 4),
  solid: run(2, 0),
  perfect: [run(0, 0), run(1, 0)],
  steps: [run(0, MAX_TRIES, false), run(3, 2), run(3, 1), run(3, 0), run(2, 0), run(1, 0), run(0, 0)],
}));
