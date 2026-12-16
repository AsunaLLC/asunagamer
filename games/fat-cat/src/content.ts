/** Fat Cat's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected { question, answer (positive number), unit, source }");
  return raw;
}

/** The question is the content; the same answer to a different question is a different puzzle. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.question, options: [p.question] };
}
