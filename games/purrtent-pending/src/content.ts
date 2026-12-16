/** Purrtent Pending's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { type Puzzle, partOf, puzzleProblem } from "./logic";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(`expected three sourced patent machines: ${problem}`);
  return raw as Puzzle;
}

/** The chains are the answer; the patents are the content, so a machine set never comes back. */
export function contentKeys(p: Puzzle): ContentKeys {
  return {
    answer: p.machines
      .map((m) => `US ${m.patent}: ${[m.start, ...m.chain].map((id) => partOf(m, id)?.name ?? id).join(" > ")}`)
      .join(" / "),
    options: p.machines.map((m) => `US ${m.patent}`).sort(),
  };
}
