import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { addGuess, betweenQuestions, canTighten, lockIn, nextQuestion, type Puzzle, type Range, resultOf, type State, statusOf } from "./logic";

const MAX = 9;
const levels = Object.values(
  import.meta.glob<{ levels: { puzzle: Puzzle }[] }>("../../../content/levels/fat-cat.json", { eager: true, import: "default" }),
)[0]!.levels.map((l) => l.puzzle);
const P = levels[0]!;

/** Play one range per try from `pick(question index, answer, try)` until the game ends. */
function play(puzzle: Puzzle, pick: (q: number, answer: number, attempt: number) => Range) {
  let state: State = { guesses: [[]] };
  let refused = 0;
  while (statusOf(state, puzzle, MAX) === "playing") {
    if (betweenQuestions(state, puzzle, MAX)) {
      state = nextQuestion(state, puzzle, MAX);
      continue;
    }
    if (canTighten(state, puzzle, MAX)) {
      state = lockIn(state, puzzle, MAX);
      continue;
    }
    const q = state.guesses.length - 1;
    const after = addGuess(state, puzzle, MAX, pick(q, puzzle.questions[q]!.answer, state.guesses[q]!.length));
    // A range inside one already crossed out is refused for free: pick again.
    if (after === state && ++refused > 50) throw new Error("bot keeps sending refused ranges");
    state = after;
  }
  return resultOf(state, puzzle, MAX)!;
}

const miss = (a: number, t: number): Range => [a * 20 * (t + 1), a * 20 * (t + 1) * 2];
const loose = (a: number): Range => [a / 2, a * 5];
const snug = (a: number): Range => [a / 1.4, a * 1.4];

describeLadder("Fat Cat", () => ({
  blank: [play(P, (_, a, t) => miss(a, t)), play(P, (q, a, t) => (q === 0 ? [a, a] : miss(a, t)))],
  // Random ranges anywhere from 1 to a billion, up to 10 times wide.
  chance: botRuns(500, (rand) =>
    play(levels[Math.floor(rand() * levels.length)]!, () => {
      const a = 9 * rand();
      return [10 ** a, 10 ** (a + rand())];
    }),
  ),
  scrape: [play(P, (q, a, t) => (q < 2 ? loose(a) : miss(a, t))), play(P, (_, a) => loose(a))],
  solid: play(P, (_, a) => snug(a)),
  perfect: play(P, (_, a) => [a, a]),
  steps: [
    play(P, (q, a, t) => (q < 2 ? loose(a) : miss(a, t))),
    play(P, (_, a) => loose(a)),
    play(P, (q, a) => (q === 0 ? snug(a) : loose(a))),
    play(P, (_, a) => snug(a)),
    play(P, (_, a) => [a, a]),
  ],
}));
