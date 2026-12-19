/** Contempurraries's payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { closePairs, isValidPuzzle, puzzleProblem, type Puzzle, symmetries } from "./logic";
import { simulate } from "./sim";

export type { Puzzle };

/** Most placements besides the answer that may draw the same web (a mirror image, or two people with the same lines, makes 2). */
export const MAX_SYMMETRIES = 4;
/** Pairs that must be close calls (lives overlapping, or missing, by 10 years or less), so dates alone don't settle the web. */
export const MIN_CLOSE_PAIRS = 4;
export const CLOSE_YEARS = 10;
/** Bot gates for one puzzle (sim.ts): the era-sorting naive bot must mostly fail, and a strong player must nearly always win. */
export const MAX_NAIVE_WIN = 0.35;
export const MIN_STRONG_WIN = 0.9;
const RUNS = 400;

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error(`invalid Contempurraries puzzle: ${puzzleProblem(raw)}`);
  return raw;
}

/** The cast is both the answer and the content: the same set of people never comes back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const ids = p.people.map((x) => x.wikidata).sort();
  return { answer: ids.join(" "), options: ids };
}

/** What makes a valid puzzle too easy (difficulty.test.ts shows why these bars). */
export function qualityProblems(p: Puzzle, opts: { sims?: boolean } = {}): string[] {
  const problems: string[] = [];
  const sym = symmetries(p);
  if (sym > MAX_SYMMETRIES) problems.push(`the web has ${sym} matching placements (at most ${MAX_SYMMETRIES})`);
  const close = closePairs(p, CLOSE_YEARS);
  if (close < MIN_CLOSE_PAIRS) problems.push(`only ${close} close calls within ${CLOSE_YEARS} years (at least ${MIN_CLOSE_PAIRS})`);
  if (problems.length || opts.sims === false) return problems;
  const naive = simulate(p, "naive", RUNS).winRate;
  if (naive > MAX_NAIVE_WIN) problems.push(`sorting by era wins ${Math.round(naive * 100)}% (at most ${MAX_NAIVE_WIN * 100}%): pick closer contemporaries`);
  const strong = simulate(p, "strong", RUNS).winRate;
  if (strong < MIN_STRONG_WIN) problems.push(`a strong player wins only ${Math.round(strong * 100)}% (at least ${MIN_STRONG_WIN * 100}%): too many coin-flip pairs`);
  return problems;
}
