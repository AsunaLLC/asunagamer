import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { generate } from "./generate";
import { accuse, answerOf, parOf, type Puzzle, resultOf, sniff, type State } from "./logic";
import { SAMPLE } from "./sample";

const MAX = 6;
const P = SAMPLE;
const right = answerOf(P);
const fresh = (): State => ({ sniffs: [], accusation: null });
/** Sniff the first `n` clues, then accuse. */
const play = (n: number, liars = right.liars, culprit = right.culprit, p: Puzzle = P) => {
  let s = fresh();
  for (let i = 0; i < n; i++) s = sniff(s, p, MAX, i);
  return resultOf(accuse(s, p, { culprit, liars }), p, MAX)!;
};
const par = parOf(P);
const puzzles = [P, ...generate(20, 9)];

describeLadder("Purrjury", () => ({
  blank: [play(0, right.liars, (right.culprit + 1) % P.cats.length), play(par, right.liars ^ 3)],
  // A random culprit and random liars, no sniffing.
  chance: botRuns(500, (r) => {
    const p = puzzles[Math.floor(r() * puzzles.length)]!;
    return play(0, Math.floor(r() * (1 << p.cats.length)), Math.floor(r() * p.cats.length), p);
  }),
  scrape: play(par, right.liars ^ 1),
  solid: play(par + 1),
  perfect: play(par),
  steps: [play(par, right.liars ^ 3), play(par, right.liars ^ 1), play(par + 1), play(par)],
}));
