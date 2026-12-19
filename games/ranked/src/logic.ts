import { formatQuantity, METRIC, type UnitPrefs } from "@purrhaps/sdk/units";
import type { Puzzle } from "./content";
import type { Ranked } from "./score";

import { OUT_OF_PLACE_PASS, outOfPlaceScore } from "@purrhaps/play/pairs";

/** Clear it with this many entries or fewer out of place: the chance line (2% of random shuffles manage it). */
export const PASS_OUT_OF_PLACE = OUT_OF_PLACE_PASS;
/** The same pass line as players see it: this score or higher clears it. */
export const PASS_SCORE = outOfPlaceScore(PASS_OUT_OF_PLACE);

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
