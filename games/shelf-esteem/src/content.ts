/** Shelf Esteem's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The shelf to remember is the answer; the things on offer (shelf plus decoys) are the options. */
export function contentKeys(p: Puzzle): ContentKeys {
  const shelf = p.shelf.map((row) => row.map((t) => t ?? "-").join(",")).join(" | ");
  const things = [...p.shelf.flat().filter((t): t is string => t !== null), ...p.decoys].sort();
  return { answer: shelf, options: things };
}
