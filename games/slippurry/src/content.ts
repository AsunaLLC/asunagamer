/** Slippurry's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

const tiles = (cells: [number, number][]) => cells.map(([r, c]) => `${r}.${c}`).sort().join(" ");

/** The room is the puzzle: the same cat, bowls and furniture may never come back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const room = `cat ${p.cat.join(".")} bowls ${tiles(p.bowls)} furniture ${tiles(p.furniture)}`;
  return { answer: room, options: [room] };
}
