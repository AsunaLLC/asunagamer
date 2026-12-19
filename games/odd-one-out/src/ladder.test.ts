import { botRuns, describeLadder } from "@purrhaps/play/testing";
import { type Puzzle, summarize } from "./logic";
import { levels as levelLibrary } from "./levels";

const levels: Puzzle[] = levelLibrary().map((l) => l.puzzle);
const P = levels[0]!;

/** Right in the rounds listed, wrong everywhere else. */
const play = (right: number[], puzzle: Puzzle = P) =>
  summarize(puzzle, puzzle.rounds.map((r, i) => (right.includes(i) ? r.odd : r.choices.find((c) => c !== r.odd)!)));

describeLadder("Odd One Out", () => ({
  blank: [play([]), play([0, 1])],
  chance: botRuns(500, (rand) => {
    const puzzle = levels[Math.floor(rand() * levels.length)]!;
    return summarize(puzzle, puzzle.rounds.map((r) => r.choices[Math.floor(rand() * r.choices.length)]!));
  }),
  scrape: [play([0, 1, 2, 3]), play([2, 3, 4, 5])],
  solid: play([0, 1, 2, 3, 4]),
  perfect: play([0, 1, 2, 3, 4, 5]),
  steps: [play([]), play([0]), play([0, 1]), play([0, 1, 2]), play([0, 1, 2, 3]), play([0, 1, 2, 3, 4]), play([0, 1, 2, 3, 4, 5])],
}));
