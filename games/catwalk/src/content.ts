/** Catwalk's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { boardOf, type Puzzle, puzzleProblem } from "./logic";
import { routesMatching } from "./solver";

export type { Puzzle };

/** Why a payload can't be played, including "more than one walk fits the clues", or null. */
export function contentProblem(raw: unknown): string | null {
  const problem = puzzleProblem(raw);
  if (problem) return problem;
  const fits = routesMatching(boardOf(raw as Puzzle), 2).length;
  return fits === 1 ? null : "more than one walk fits the row counts, column counts and paw prints: add a paw print";
}

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = contentProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The hidden walk is both the answer and the content: a walk may never come back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const walk = p.route.map(([r, c]) => `${r}.${c}`).join(" ");
  return { answer: walk, options: [walk] };
}
