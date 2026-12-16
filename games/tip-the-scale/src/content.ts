/** Tip the Scale's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected { weights: [...] } with one weight per shape");
  return raw;
}

/** The weights are both the answer and the whole content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.weights.join(","), options: [p.weights.join(",")] };
}
