import { botRuns, describeLadder, seeded } from "@purrhaps/play/testing";
import library from "../../../content/levels/mewlingual.json";
import { parsePuzzle } from "./content";
import { answerOf, check, CHECKS, isSolved, newState, type Puzzle, resultOf, type State } from "./logic";
import { naiveBot, play, randomBot, strongBot } from "./sim";

const levels: Puzzle[] = library.levels.map((l) => parsePuzzle(l.puzzle));
const P = levels[0]!;

/** Line t is right on check at[t] (1..3), or never when it's 0. */
function solve(...at: number[]) {
  let s: State = newState();
  for (let c = 1; c <= CHECKS && !resultOf(P, s); c++) {
    const lines = s.lines.map((l, t) => (isSolved(P, s, t) ? l : at[t] === c ? answerOf(P, t) : [...answerOf(P, t).slice(1), `x${c}`]));
    s = check(P, { ...s, lines });
  }
  return resultOf(P, s)!;
}

const run = (r: ReturnType<typeof play>) => ({ outcome: r.won ? ("won" as const) : ("lost" as const), score: r.score, perfect: r.perfect });

describeLadder("Mewlingual", () => ({
  blank: [solve(0, 0, 0, 0), run(play(P, naiveBot, seeded(1)))],
  // Knowing nothing: random tray tiles on a random level.
  chance: botRuns(300, (r) => run(play(levels[Math.floor(r() * levels.length)]!, randomBot, r))),
  // One line right on the last check (1 point), or five points.
  scrape: [solve(3, 0, 0, 0), solve(1, 2, 0, 0)],
  // Six points (the old pass mark) and nine.
  solid: [solve(1, 1, 0, 0), solve(1, 1, 2, 3)],
  perfect: [solve(1, 1, 1, 1), run(play(P, strongBot, seeded(1)))],
  steps: [
    solve(0, 0, 0, 0),
    solve(3, 0, 0, 0),
    solve(2, 0, 0, 0),
    solve(1, 0, 0, 0),
    solve(1, 3, 0, 0),
    solve(1, 2, 0, 0),
    solve(1, 1, 0, 0),
    solve(1, 1, 3, 0),
    solve(1, 1, 2, 3),
    solve(1, 1, 1, 3),
    solve(1, 1, 1, 2),
    solve(1, 1, 1, 1),
  ],
}));
