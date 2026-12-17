import type { Puzzle } from "./logic";

/** A real puzzle used by the tests (and the first scheduled one). */
export const SAMPLE: Puzzle = {
  rings: ["Landlocked", "Head of state is a monarch", "Crossed by the Equator"],
  items: [
    { label: "Uganda", in: [true, false, true] },
    { label: "Lesotho", in: [true, true, false] },
    { label: "Bhutan", in: [true, true, false] },
    { label: "Bolivia", in: [true, false, false] },
    { label: "Norway", in: [false, true, false] },
    { label: "Ecuador", in: [false, false, true] },
    { label: "Indonesia", in: [false, false, true] },
    { label: "Chile", in: [false, false, false] },
  ],
  source: "Wikipedia: List of landlocked countries; List of current monarchies; Equator (countries it passes through).",
};
