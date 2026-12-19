import { botRuns, describeLadder } from "@purrhaps/play/testing";
import library from "../../../content/levels/mewphabet.json";
import { parsePuzzle } from "./content";
import { answerOf, type Puzzle } from "./logic";
import { playBot, playFiling, randomBot, strongBot } from "./sim";

const levels: Puzzle[] = library.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;

/** The words listed filed in their gaps, every other word one gap off. */
const filing = (right: number[], puzzle: Puzzle = P) =>
  playFiling(puzzle, answerOf(puzzle).map((g, i) => (right.includes(i) ? g : g === 0 ? 1 : g - 1))).result;

/** All five words in one gap: at most one is right. */
const pile = (gap: number, puzzle: Puzzle = P) => playFiling(puzzle, answerOf(puzzle).map(() => gap)).result;

describeLadder("Mewphabet", () => ({
  blank: [filing([]), filing([2]), pile(0), ...levels.map((l) => filing([], l))],
  // Every word in a random gap, on a random level.
  chance: botRuns(600, (r) => playBot(randomBot, levels[Math.floor(r() * levels.length)]!, r).result),
  scrape: [filing([0, 1]), filing([3, 4]), ...levels.map((l) => filing([1, 2], l))],
  solid: [filing([0, 1, 2, 3]), filing([1, 2, 3, 4])],
  perfect: [filing([0, 1, 2, 3, 4]), ...levels.map((l) => playBot(strongBot, l, () => 0.5).result)],
  steps: [filing([]), filing([0]), filing([0, 1]), filing([0, 1, 2]), filing([0, 1, 2, 3]), filing([0, 1, 2, 3, 4])],
}));

