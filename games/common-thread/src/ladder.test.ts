import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { type Puzzle, resultOf, type State, statusOf } from "./logic";

const MAX = 12; // 4 tries per word
const levels = Object.values(
  import.meta.glob<{ levels: { puzzle: Puzzle }[] }>("../../../content/levels/common-thread.json", { eager: true, import: "default" }),
)[0]!.levels.map((l) => l.puzzle);
const P = levels[0]!;
const answers = P.rounds.map((r) => r.answer);

/** Find word i on try tries[i] (1..4), or never when it's 0. */
function play(...tries: number[]) {
  const guesses = answers.flatMap((a, i) => {
    const t = tries[i] ?? 0;
    const misses = Array.from({ length: t === 0 ? 4 : t - 1 }, (_, j) => `nope${i}${j}`);
    return t === 0 ? misses : [...misses, a];
  });
  return resultOf({ guesses }, P, MAX)!;
}

/** Mewtex walking across the keyboard: three to six random letters. */
const blind = (rand: () => number) =>
  Array.from({ length: 3 + Math.floor(rand() * 4) }, () => String.fromCharCode(65 + Math.floor(rand() * 26))).join("");

describeLadder("Common Thread", () => ({
  blank: play(0, 0, 0),
  chance: botRuns(300, (rand) => {
    const puzzle = levels[Math.floor(rand() * levels.length)]!;
    let state: State = { guesses: [] };
    while (statusOf(state, puzzle, MAX) === "playing") {
      state = { guesses: [...state.guesses, blind(rand)] };
    }
    return resultOf(state, puzzle, MAX)!;
  }),
  scrape: [play(4, 0, 0), play(4, 4, 4)],
  solid: [play(1, 2, 3), play(1, 1, 0)],
  perfect: play(1, 1, 1),
  steps: [play(0, 0, 0), play(4, 0, 0), play(1, 0, 0), play(1, 4, 0), play(1, 1, 0), play(1, 1, 4), play(1, 1, 1)],
}));
