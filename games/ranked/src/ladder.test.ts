import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { outcomeOf, TRIES } from "./score";

const RIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const WRONG = [7, 6, 5, 4, 3, 2, 1, 0];
const shuffled = (r: () => number) => {
  const a = [...RIGHT];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};
/** Submit until sorted or out of submissions, with each order from `next`. */
const play = (next: (k: number) => number[]) => {
  const guesses: number[][] = [];
  for (let k = 0; k < TRIES; k++) {
    guesses.push(next(k));
    if (guesses.at(-1)!.every((id, i) => id === i)) break;
  }
  return outcomeOf(guesses);
};

describeLadder("Ranked", () => ({
  blank: [play(() => WRONG), play(() => [2, 1, 0, 4, 3, 5, 6, 7])],
  // A fresh random order each submission.
  chance: botRuns(500, (r) => play(() => shuffled(r))),
  // Out of submissions with one row in the wrong place.
  scrape: play(() => [1, 2, 3, 4, 5, 6, 7, 0]),
  solid: play((k) => (k === 0 ? WRONG : RIGHT)),
  perfect: play(() => RIGHT),
  steps: [
    play(() => WRONG),
    play(() => [1, 2, 3, 4, 5, 6, 7, 0]),
    play((k) => (k < 2 ? WRONG : RIGHT)),
    play((k) => (k < 1 ? WRONG : RIGHT)),
    play(() => RIGHT),
  ],
}));
