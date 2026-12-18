/** Purrtent Pending's daily payload checks and uniqueness keys. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { MAX_MACHINES, PAWS_PER_MACHINE, type Puzzle, partOf, puzzleProblem } from "./logic";
import { depthProblems, measure } from "./sim";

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

/** Tries the host gives this game (package.json maxTries): three per machine. */
const MAX_TRIES = PAWS_PER_MACHINE * MAX_MACHINES;

/**
 * The depth bar, by bot simulation: random and part-to-nearest-part play
 * rarely win, brute force from the jams loses to reading the drawing, and a
 * reader who knows every link always wins on one run each. 200 seeded games
 * per bot (about half a second), so `pnpm mewtex check` runs it, not
 * `pnpm assemble`; src/difficulty.test.ts reports 400.
 */
export function qualityProblems(p: Puzzle): string[] {
  return depthProblems(measure(p, MAX_TRIES, 200), p, MAX_TRIES);
}
