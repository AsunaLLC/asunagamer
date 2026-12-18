import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { pounce, type Puzzle, resultOf, type State, statusOf, pounceProblem } from "./logic";
import { SAMPLE } from "./sample";

const P = SAMPLE;
const MAX = 4;
const bottom = P.rungs.length - 1;
const play = (moves: [number, string][], p: Puzzle = P) => {
  let s: State = { pounces: [] };
  for (const [i, w] of moves) if (statusOf(s, p, MAX) === "playing") s = pounce(s, p, MAX, i, w);
  return resultOf(s, p, MAX)!;
};
const all = P.rungs.map((r, i) => [i, r.word] as [number, string]);
const slips: [number, string][] = [[3, "RATE"], [3, "TEAR"], [3, "SEAR"], [3, "NEAR"]];
/** Slips on rung 1, still legal once the rungs below are solved. */
const highSlips: [number, string][] = [[1, "RANGES"], [1, "TANGER"], [1, "GANTER"], [1, "ARGENT"]];

describeLadder("Shedding Season", () => ({
  blank: play(slips),
  // Jumbles of the fur ball's letters on a random open rung.
  chance: botRuns(300, (r) => {
    let s: State = { pounces: [] };
    for (let guard = 0; guard < 200 && statusOf(s, P, MAX) === "playing"; guard++) {
      const i = Math.floor(r() * P.rungs.length);
      const word = [...P.rungs[0]!.word].sort(() => r() - 0.5).slice(0, P.rungs[i]!.word.length).join("");
      if (!pounceProblem(s, P, MAX, i, word)) s = pounce(s, P, MAX, i, word);
    }
    return resultOf(s, P, MAX)!;
  }),
  scrape: play([[bottom, P.rungs[bottom]!.word], ...slips]),
  solid: play([[3, "RATE"], [3, "TEAR"], ...all]),
  perfect: play(all),
  steps: [play(slips), play([[bottom, P.rungs[bottom]!.word], ...slips]), play([...all.slice(2), ...highSlips]), play([[3, "RATE"], [3, "TEAR"], [3, "SEAR"], ...all]), play([[3, "RATE"], ...all]), play(all)],
}));
