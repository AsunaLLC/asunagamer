import { formatQuantity, METRIC, type UnitPrefs } from "@purrhaps/sdk/units";
import type { Puzzle } from "./content";
import type { Ranked } from "./score";

/**
 * The shelf as the player sees it: entries in answer order, each with a display value (in the
 * player's units) and a bar size. Only the values shown change with units, never the order.
 */
export function shelf(puzzle: Puzzle, units: UnitPrefs = METRIC): { title: string; entries: (Ranked & { size: number })[] } {
  const largest = Math.max(...puzzle.entries.map((e) => e.value));
  return {
    title: puzzle.title,
    entries: puzzle.entries.map(({ label, value }) => ({
      label,
      value: formatQuantity(value, puzzle.unit, units),
      size: value / largest,
    })),
  };
}
