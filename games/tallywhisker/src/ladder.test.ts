import { botRuns, describeLadder } from "@purrhaps/play/testing";
import levelFile from "../../../content/levels/tallywhisker.json";
import pkg from "../package.json";
import { parsePuzzle } from "./content";
import { ALL_STACKS, hits, isHit, resultOf, type Stack } from "./logic";
import { playOnce } from "./sim";

const MAX = pkg.purrhaps.maxTries;
const puzzles = levelFile.levels.map((l) => parsePuzzle(l.puzzle));
const P = puzzles[0]!;
const WIN = hits(P)[0]!;
const misses: Stack[] = [];
for (let s = 1; s <= ALL_STACKS && misses.length < MAX; s++) if (!isHit(P, s)) misses.push(s);

/** Missed stacks for the first `wrong` measures, then a winning one (or none, past the last try). */
const play = (wrong: number) => {
  const measures = [...misses.slice(0, Math.min(wrong, MAX)), ...(wrong < MAX ? [WIN] : [])];
  return resultOf({ measures }, P, MAX);
};

describeLadder("Tallywhisker", () => ({
  blank: play(MAX),
  // Any stack it hasn't measured yet, ignoring every size and total.
  chance: botRuns(300, (r) => {
    const puzzle = puzzles[Math.floor(r() * puzzles.length)]!;
    return resultOf(playOnce(puzzle, "random", r, MAX), puzzle, MAX);
  }),
  scrape: play(MAX - 1),
  solid: play(2),
  perfect: [play(0), play(1)],
  steps: [play(5), play(4), play(3), play(2), play(1), play(0)],
}));
