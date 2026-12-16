/** Scratch Off's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { parsePuzzle as parseBoard, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const board = parseBoard(raw);
  if (!board) {
    throw new Error("expected a sourced Wikipedia intro with paw stickers ({word}), the answer locked ({{word}}), and the article as the answer");
  }
  return board.puzzle;
}

/** The article is the answer; the redacted paragraph is the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: p.answer, options: [p.text] };
}
