/** Wiki Pulse's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { isValidPuzzle, type Puzzle } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  if (!isValidPuzzle(raw)) {
    throw new Error("expected six subjects, five weekly pageview graphs (one per subject but the decoy) and their sources");
  }
  return raw;
}

/** Which subject sits behind each graph is the answer; the line-up of subjects is the content. */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: p.graphs.map((g) => p.subjects[g.subject]?.name ?? "").join(" | "),
    options: p.subjects.map((s) => s.name),
  };
}
