/** Littermates's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) throw new Error("expected sourced rounds of four species with their family tree");
  return raw;
}

/** Each round's closest pair is the answer; the species line-up is the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  const rounds = p.rounds.map((r) => r.species.map((s) => s.latin).sort().join("+"));
  return { answer: p.rounds.map((r) => r.clade).join(" / "), options: rounds };
}
