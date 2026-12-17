import type { Puzzle } from "./logic";

/** A real case used by the tests (and the first scheduled one): Waffles did it; Pepper and Juniper lie. */
export const SAMPLE: Puzzle = {
  scene: "Someone knocked the mug off the counter.",
  cats: ["Mochi", "Biscuit", "Pepper", "Juniper", "Waffles"],
  clues: [
    { text: "paw prints on the counter", there: false },
    { text: "fur on the curtain", there: true },
    { text: "water on the floor", there: true },
    { text: "crumbs under the table", there: true },
  ],
  statements: [
    { kind: "culprit", cat: 1, is: false },
    { kind: "culprit", cat: 4, is: true },
    { kind: "clue", clue: 2, is: true },
    { kind: "liars", count: 2 },
    { kind: "clue", clue: 3, is: false },
    { kind: "clue", clue: 1, is: false },
    { kind: "clue", clue: 3, is: false },
    { kind: "honest", cat: 4, is: false },
    { kind: "clue", clue: 3, is: true },
    { kind: "culprit", cat: 1, is: false },
  ],
  culprit: 4,
  liars: [2, 3],
};
