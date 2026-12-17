import type { Puzzle } from "./logic";

/** A real ladder used by the tests (and the first scheduled puzzle). */
export const SAMPLE: Puzzle = {
  rungs: [
    { word: "STRANGE", clue: "Out of the ordinary" },
    { word: "GARNET", clue: "January's birthstone" },
    { word: "ANGER", clue: "Seeing red" },
    { word: "GEAR", clue: "Bike part you shift" },
    { word: "EAR", clue: "Listening organ" },
  ],
};
