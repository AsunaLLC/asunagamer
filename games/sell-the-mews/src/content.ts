/** Sell the Mews' daily payload checks, quality gate and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { analyse, finalMoney, headlineMonths, puzzleProblem, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The story (company and window) is the answer; its headlines are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: `${p.company} ${p.months[0]} to ${p.months.at(-1)}`,
    options: p.chapters.flat().map((h) => h.text),
  };
}

/** Random moves must not do well: above this share of the best run the story is too forgiving. */
export const MAX_CHANCE_PERCENT = 50;
/** The best run must beat holding by at least this multiple, or there's no story to time. */
export const MIN_BEST_OVER_HOLD = 1.5;
/** A headline whose tone the next three months contradict (good news, then a fall of this much). */
export const DECOY_MOVE = 0.1;
export const MIN_DECOYS = 2;

/**
 * Stories that would play badly even though they're valid. A story ships only
 * if timing matters (holding is Knocked off and the best run is well above
 * it), random switching rarely gets lucky (the chance line is low), the best
 * run needs moves after chapter 1, and some headlines mislead.
 */
export function qualityProblems(p: Puzzle): string[] {
  const out: string[] = [];
  const a = analyse(p);
  if (a.holdPercent >= a.chancePercent) out.push(`holding scores ${a.holdPercent}%, at or above the chance line (${a.chancePercent}%)`);
  if (a.chancePercent > MAX_CHANCE_PERCENT) out.push(`random moves get ${a.chancePercent}% of the best run (at most ${MAX_CHANCE_PERCENT}%)`);
  if (a.best < a.hold * MIN_BEST_OVER_HOLD) out.push(`the best run is only ${(a.best / a.hold).toFixed(2)}x holding`);
  if (a.bestPlan.length < 2) out.push("the best run needs at least two moves");
  const span = p.months.length / 3;
  if (!a.bestPlan.some((m) => m >= span)) out.push("the best run never moves after chapter 1");
  const months = headlineMonths(p).flat();
  const tones = p.chapters.flat().map((h) => h.tone);
  const last = p.close.length - 1;
  const decoys = months.filter((m, i) => {
    const later = p.close[Math.min(last, m + 3)]! / p.close[m]! - 1;
    return (tones[i] === "good" && later <= -DECOY_MOVE) || (tones[i] === "bad" && later >= DECOY_MOVE);
  }).length;
  if (decoys < MIN_DECOYS) out.push(`only ${decoys} headline(s) mislead (good news before a fall or bad news before a rise); need ${MIN_DECOYS}`);
  if (finalMoney(p, []) <= 0) out.push("prices must stay positive");
  return out;
}
