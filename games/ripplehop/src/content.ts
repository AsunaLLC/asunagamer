/** Ripplehop's payload checks and uniqueness keys. DOM-free: `pnpm assemble` and `pnpm mewtex check` import it. */
import type { ContentKeys } from "@purrhaps/core";
import { layoutKey, type Puzzle, puzzleProblem, qualityProblems } from "./logic";

export type { Puzzle };
export { qualityProblems };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The pond (pads, cycles, fish and start, the same under a left-right mirror) is the answer and the content: it never comes back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const layout = layoutKey(p);
  return { answer: layout, options: [layout] };
}
