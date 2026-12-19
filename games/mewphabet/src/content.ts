/** Mewphabet's daily payload checks, uniqueness keys and quality gate. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { boundaryChains, type Puzzle, puzzleProblem } from "./logic";
import { abcBot, atLeast, meanRight, naiveBot, tally } from "./sim";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem !== null) throw new Error(`Mewphabet puzzle: ${problem}`);
  return raw as Puzzle;
}

/** The secret alphabet is the answer; the five words to file are the content. Neither ever comes back. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.letters, options: [...p.newWords] };
}

/** Words whose gap needs a chain of two or more letter pairs: at least this many, so the page can't just be read off. */
export const MIN_CHAINED = 3;

/**
 * The difficulty bar every payload must clear (simulated, deterministic): the normal A to Z alphabet files at
 * most 1.5 words on average, a reader who never chains two clues files three or more right at most 40% of the
 * time, and at least three words need a chain.
 */
export function qualityProblems(p: Puzzle): string[] {
  const problems: string[] = [];
  const chained = p.newWords.filter((w) => Math.max(...boundaryChains(p, w)) >= 2).length;
  if (chained < MIN_CHAINED) problems.push(`only ${chained} of the new words need a chain of clues (want ${MIN_CHAINED})`);
  const abc = tally(abcBot, [p], 200, 11);
  const abcMean = meanRight(abc);
  if (abcMean > 1.5) problems.push(`the normal A to Z order files ${abcMean.toFixed(2)} words on average (max 1.5)`);
  const naive = tally(naiveBot, [p], 400, 12);
  const naiveThree = atLeast(naive, 3);
  if (naiveThree > 0.4) problems.push(`a reader who never chains clues files three or more ${(naiveThree * 100).toFixed(0)}% of the time (max 40%)`);
  return problems;
}
