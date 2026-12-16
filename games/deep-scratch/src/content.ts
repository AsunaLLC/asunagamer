/** Deep Scratch's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) {
    throw new Error("expected a prompt, a pageview period, answers with views and aliases, and other names with notes");
  }
  return raw;
}

/** The category is what the player has to name; its answers are the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return { answer: `${p.prompt} (${p.detail})`, options: p.answers.map((a) => a.name) };
}
