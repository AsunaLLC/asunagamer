/** Tip the Scale's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected { weights: [...], clues?: [{ left, right }], tries?: n } with weights 1 to 5, one per shape, and at most 2 valid clues");
  return raw;
}

/** The weights are the answer and the content; clues and tries only set the difficulty. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.weights.join(","), options: [p.weights.join(",")] };
}
