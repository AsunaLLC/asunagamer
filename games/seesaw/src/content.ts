/** Furlcrum's payload checks, quality gate and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { boardKey, chancePerCheck, greedySeating, isValidPuzzle, type Puzzle, type Seating, solutions, tilt, toSeating } from "./logic";

export type { Puzzle };

/** A random seating balances at most this often, so four random checks stay under the chance line. */
export const MAX_CHANCE_PER_CHECK = 0.02;
/** At most this many balanced seesaws (a seesaw and its mirror count as two): few answers, many near misses. */
export const MAX_SOLUTIONS = 8;

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected 5 or 6 cat weights (whole numbers 1 to 12) that can balance the seesaw");
  return { weights: [...raw.weights] };
}

/** Problems that make a valid puzzle too easy to ship; empty means it is good to go. */
export function qualityProblems(p: Puzzle): string[] {
  const problems: string[] = [];
  const chance = chancePerCheck(p);
  if (chance > MAX_CHANCE_PER_CHECK) problems.push(`a random seating balances ${(chance * 100).toFixed(1)}% of the time (max ${MAX_CHANCE_PER_CHECK * 100}%)`);
  const count = solutions(p).length;
  if (count > MAX_SOLUTIONS) problems.push(`${count} balanced seesaws (max ${MAX_SOLUTIONS}): too many ways to win`);
  const first = greedySeating(p);
  if (tilt(p, first) === 0) problems.push("the obvious first try (heaviest cat first, keep it level) already balances");
  else if (oneSwapFixes(p, first)) problems.push("one swap fixes the obvious first try");
  return problems;
}

/** Does swapping two seats (cats or an empty seat) balance this seating? */
function oneSwapFixes(p: Puzzle, s: Seating): boolean {
  for (let a = 0; a < s.length; a++) {
    for (let b = a + 1; b < s.length; b++) {
      const t = [...s];
      [t[a], t[b]] = [t[b]!, t[a]!];
      if (tilt(p, t) === 0) return true;
    }
  }
  return false;
}

/**
 * The answer is the set of balanced seesaws; the options are the cats' weights. Neither may come back
 * on another day.
 */
export function contentKeys(p: Puzzle): ContentKeys {
  const answers = solutions(p)
    .map((s) => boardKey(p, toSeating(s)))
    .sort();
  return { answer: answers.join(" / "), options: [...p.weights].sort((a, b) => a - b).map(String) };
}
