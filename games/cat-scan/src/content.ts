/** Cat Scan's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected a Cat Scan board: 16 cards, questions and a target card");
  return raw;
}

/** The hidden film is the answer; the board of cards is the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.target, options: p.cards.map((c) => c.id).sort() };
}
