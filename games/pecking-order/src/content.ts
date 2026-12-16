/** Pecking Order's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle, solution } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected { prompt, top, bottom, items: 4–8 items with distinct values }");
  return raw;
}

export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: `${p.prompt}: ${solution(p).map((i) => p.items[i]!.label).join(" > ")}`,
    options: p.items.map((i) => i.label),
  };
}
