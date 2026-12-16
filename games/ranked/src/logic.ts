import type { Puzzle } from "./content";
import type { Ranked } from "./score";

/** Pairs in order needed to beat Mewtex, out of 28. */
export const PASS_PAIRS = 20;

/** The shelf as the player sees it: entries in answer order, each with a display value and a bar size. */
export function shelf(puzzle: Puzzle): { title: string; entries: (Ranked & { size: number })[] } {
  const largest = Math.max(...puzzle.entries.map((e) => e.value));
  return {
    title: puzzle.title,
    entries: puzzle.entries.map(({ label, value }) => ({
      label,
      value: `${value.toLocaleString("en-US")} ${puzzle.unit}`,
      size: value / largest,
    })),
  };
}
