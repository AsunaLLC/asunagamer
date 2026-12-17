/** Shedding Season's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The ladder of words is the answer; the top word's letters are what the player works with. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.rungs.map((r) => r.word).join(" "), options: [[...p.rungs[0]!.word].sort().join("")] };
}
