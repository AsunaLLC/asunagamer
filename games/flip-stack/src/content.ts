/** Purrflip's payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { naiveFlips, type Puzzle, puzzleProblem, solve, tidyParChance } from "./logic";

export type { Puzzle };

/** The fewest flips a day may need. */
export const MIN_PAR = 5;
/** How many flips more than par the "bring the biggest down" habit must take. */
export const MIN_NAIVE_GAP = 3;
/** The most often one-flip-ahead tidying may stumble onto par. */
export const MAX_TIDY_PAR = 0.5;

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return { stack: [...(raw as Puzzle).stack] };
}

/** The starting stack is the whole puzzle: it may never come back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const stack = p.stack.join(" ");
  return { answer: stack, options: [stack] };
}

/**
 * A stack worth a day: enough flips, the obvious habit clearly worse than par,
 * and par out of reach of plain tidying more often than not: it takes a plan.
 */
export function qualityProblems(p: Puzzle): string[] {
  const problems: string[] = [];
  const par = solve(p.stack).length;
  const naive = naiveFlips(p.stack).length;
  if (par < MIN_PAR) problems.push(`par is ${par}; a day needs at least ${MIN_PAR} flips`);
  if (naive - par < MIN_NAIVE_GAP) problems.push(`biggest-down takes ${naive} flips against par ${par}; it needs at least ${MIN_NAIVE_GAP} more`);
  const tidy = tidyParChance(p.stack, par);
  if (tidy > MAX_TIDY_PAR) problems.push(`tidying up one flip at a time reaches par ${Math.round(tidy * 100)}% of the time; at most ${MAX_TIDY_PAR * 100}%`);
  return problems;
}
