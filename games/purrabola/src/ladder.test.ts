import { botRuns, describeLadder } from "@purrhaps/play/testing";
import playtest from "../../../content/levels/purrabola.json";
import { parsePuzzle } from "./content";
import { juggle, MAX_TRIES, resultOf, solutionOf, type State, statusOf } from "./logic";
import { deals, randomBot, type Seen } from "./sim";

const levels = playtest.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;
const truth = solutionOf(P);
const wrong = deals(P).filter((d) => !juggle(d).ok);

/** Crash `misses` runs with wrong deals, then juggle the working loop (or never, past the last run). */
const play = (misses: number) => {
  const runs = [...wrong.slice(0, Math.min(misses, MAX_TRIES)), ...(misses < MAX_TRIES ? [truth] : [])];
  return resultOf({ slots: [], runs }, P, MAX_TRIES)!;
};

describeLadder("Purrabola", () => ({
  blank: play(MAX_TRIES),
  // Deals the hand at random onto the gaps, never counting a throw.
  chance: botRuns(300, (r) => {
    const puzzle = levels[Math.floor(r() * levels.length)]!;
    const next = randomBot(puzzle, r);
    const seen: Seen[] = [];
    const state: State = { slots: [], runs: [] };
    while (statusOf(state, MAX_TRIES) === "playing") {
      const pattern = next(seen);
      state.runs.push(pattern);
      seen.push({ pattern, result: juggle(pattern) });
    }
    return resultOf(state, puzzle, MAX_TRIES)!;
  }),
  scrape: play(MAX_TRIES - 1),
  solid: play(0),
  perfect: play(0),
  steps: [play(2), play(1), play(0)],
}));
