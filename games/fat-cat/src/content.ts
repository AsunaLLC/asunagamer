/** Fat Cat's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle, QUESTIONS } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) {
    throw new Error(`expected { questions: ${QUESTIONS} different { question, answer (positive number), unit, source } }`);
  }
  return raw;
}

/**
 * The questions are the content. The answer key is all three in order, so the same set never repeats;
 * src/logic.test.ts also checks that no single question comes back on another day or playtest level.
 */
export function contentKeys(p: Puzzle): ContentKeys {
  const questions = p.questions.map((q) => q.question);
  return { answer: questions.join(" / "), options: questions };
}
