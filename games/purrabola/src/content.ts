/** Purrabola's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { canonicalRotation, type Puzzle, puzzleProblem, qualityProblems, solutionOf } from "./logic";

export type { Puzzle };
export { qualityProblems };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  const p = raw as Puzzle;
  return { beats: p.beats, fixed: [...p.fixed], hand: [...p.hand], balls: p.balls };
}

/**
 * The answer is the finished pattern, read from its largest rotation so a
 * rotated repeat counts as the same pattern. The content is the board as dealt.
 */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: canonicalRotation(solutionOf(p)),
    options: [`${p.fixed.map((h) => h ?? "_").join("")} hand ${[...p.hand].sort((a, b) => a - b).join("")}`],
  };
}
