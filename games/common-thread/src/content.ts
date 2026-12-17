/** Common Thread's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, normalize, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) {
    throw new Error(
      "expected three rounds, each with four clues, four links that each contain their clue and the answer, and a 2–15 letter answer used by no other round",
    );
  }
  return raw;
}

/**
 * The answer key is the three words, sorted, so the same trio in any order is a repeat. `logic.test.ts` also checks
 * that no single word comes back in a later puzzle.
 */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: p.rounds.map((r) => normalize(r.answer)).sort().join(" "),
    options: p.rounds.flatMap((r) => r.clues),
  };
}
