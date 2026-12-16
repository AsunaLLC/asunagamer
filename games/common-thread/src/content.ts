/** Common Thread's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) {
    throw new Error("expected four clues, four links that each contain their clue and the answer, and a 2–15 letter answer");
  }
  return raw;
}

export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.answer, options: p.clues };
}
