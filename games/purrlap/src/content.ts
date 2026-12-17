/** Purrlap's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The three facts are the answer to remember; the eight things are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: [...p.rings].sort().join(" / "), options: p.items.map((i) => i.label) };
}
