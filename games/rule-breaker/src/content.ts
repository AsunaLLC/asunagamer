/** Rule Breaker's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem, tileKey } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The rule is the answer; the tiles shown are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: JSON.stringify(p.rule),
    options: [...p.follows.map((t) => `follows ${tileKey(t)}`), ...p.breaks.map((t) => `breaks ${tileKey(t)}`), ...p.mystery.map((t) => `mystery ${tileKey(t)}`)],
  };
}
