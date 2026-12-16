/** Catwalk's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The hidden walk is both the answer and the content: a walk may never come back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const walk = p.route.map(([r, c]) => `${r}.${c}`).join(" ");
  return { answer: walk, options: [walk] };
}
