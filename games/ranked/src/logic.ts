import type { Puzzle } from "./content";
import type { Ranked } from "./score";

import { OUT_OF_PLACE_PASS, outOfPlaceScore } from "@purrhaps/play/pairs";

/** Beat Mewtex with this many entries or fewer out of place. */
export const PASS_OUT_OF_PLACE = OUT_OF_PLACE_PASS;
/** The same pass line as players see it: this score or higher wins. */
export const PASS_SCORE = outOfPlaceScore(PASS_OUT_OF_PLACE);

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
