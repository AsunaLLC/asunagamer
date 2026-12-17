/** Purrjury's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem, sentence } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The verdict is the answer; what the cats say is the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  const liars = [...p.liars].sort().map((i) => p.cats[i]).join(", ");
  return {
    answer: `${p.scene} ${p.cats[p.culprit]} did it; liars: ${liars || "none"}`,
    options: p.statements.map((s, k) => `${p.cats[Math.floor(k / 2)]}: ${sentence(p, Math.floor(k / 2), s)}`),
  };
}
