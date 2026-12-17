/** Rule Breaker's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import pkg from "../package.json";
import { matches, type Puzzle, puzzleProblem, tileKey } from "./logic";
import { belief, BOTS, simulate } from "./sim";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The rule is the answer; the tiles shown are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: JSON.stringify(p.rule),
    options: [...p.follows.map((t) => `follows ${tileKey(t)}`), ...p.breaks.map((t) => `breaks ${tileKey(t)}`), ...p.mystery.map((t) => `mystery ${tileKey(t)}`)],
  };
}

/**
 * What the examples alone give away: how likely the likeliest sort is, and
 * where the true sort ranks among the guesses (1 = the likeliest), judged by
 * the bots' rule space in sim.ts.
 */
export function giveaway(p: Puzzle): { top: number; rank: number } {
  const b = belief(p, { actions: [] });
  const truth = p.mystery.reduce((bits, t, i) => bits | (matches(p.rule, t) ? 1 << i : 0), 0);
  const ranked = [...b.mass.entries()].sort((x, y) => y[1] - x[1]);
  return { top: (ranked[0]?.[1] ?? 0) / b.total, rank: ranked.findIndex(([cls]) => cls === truth) + 1 || ranked.length + 1 };
}

/** Quality gate for `pnpm mewtex check`: testing must matter, and a careful tester must win. */
export function qualityProblems(p: Puzzle): string[] {
  const problems: string[] = [];
  const { top, rank } = giveaway(p);
  if (top > 0.5) problems.push(`the examples alone make one sort ${Math.round(top * 100)}% likely; add examples that keep several rules open`);
  if (rank < 3) problems.push(`the true sort is guess #${rank} from the examples alone, so sorting without testing wins; make the obvious rule wrong`);
  const maxTries = pkg.purrhaps.maxTries;
  const strong = simulate(p, BOTS.strong, 10, 1, maxTries);
  if (strong.winRate < 1 || maxTries - strong.medianTries < 2) problems.push("a careful tester can't win with 2 tries to spare");
  return problems;
}
