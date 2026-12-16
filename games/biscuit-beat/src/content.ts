/** Biscuit Beat's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The paw pattern is the answer; the groove (tempo, key, mode) and pattern together are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  const pattern = p.sections.map((s) => `${s.ring}/${s.cards}`).join(" ");
  return { answer: pattern, options: [`${p.tempo} ${p.key} ${p.mode} ${pattern}`] };
}
