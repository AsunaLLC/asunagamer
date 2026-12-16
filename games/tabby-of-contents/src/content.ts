/** Tabby of Contents's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected six sourced Wikipedia articles with their contents");
  return raw;
}

/** The articles are both the answer and the content: a set of articles never comes back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const titles = p.articles.map((a) => a.title).sort();
  return { answer: titles.join(" / "), options: titles };
}
