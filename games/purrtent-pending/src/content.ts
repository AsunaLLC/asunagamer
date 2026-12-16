/** Purrtent Pending's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected five sourced patent drawings with answers and decoys");
  return raw;
}

/** The inventions are the answer; the patents and decoys are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: p.drawings.map((d) => d.answer).join(" / "),
    options: [...p.drawings.map((d) => `US ${d.patent}`), ...p.decoys].sort(),
  };
}
