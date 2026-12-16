/** Curiosity's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected a sourced Wikidata fact file with an answer and its accepted names");
  return raw;
}

/** The famous person is the answer; their Wikidata item is the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.answer, options: [p.source.item] };
}
