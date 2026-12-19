/** Tallywhisker's payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import pkg from "../package.json";
import { type Puzzle, puzzleProblem } from "./logic";
import { simulate } from "./sim";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The target is the answer; the eight cards are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.target.label, options: p.cards.map((c) => c.label) };
}

/** Runs per bot in the quality gate. Seeded, so the verdict never changes. */
const RUNS = 200;

/**
 * Quality gate for `pnpm mewtex check`: a player who reasons from the totals
 * must nearly always win, and one who trusts their guesses and ignores the
 * totals must usually lose. Judged by the bots in sim.ts.
 */
export function qualityProblems(p: Puzzle): string[] {
  const problems: string[] = [];
  const max = pkg.purrhaps.maxTries;
  const strong = simulate(p, "strong", RUNS, 11, max);
  const naive = simulate(p, "naive", RUNS, 12, max);
  if (strong.winRate < 0.95) problems.push(`a player who uses every total wins only ${pct(strong.winRate)}; it must be at least 95%`);
  if (naive.winRate > 0.45) problems.push(`ignoring the totals still wins ${pct(naive.winRate)}; it must be at most 45% (hide a card people misjudge)`);
  return problems;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
