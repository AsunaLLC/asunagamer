/** The how-to-play demo board (never a real puzzle). DOM-free, so tests can check it. */
import type { Puzzle } from "./logic";

/** 5x5, par 3: the 2 jumps up to a 3, across to a 2, up onto the fish. Its other first jump wanders off. */
export const DEMO: Puzzle = {
  grid: [
    [3, 4, 2, 0, 3],
    [2, 3, 3, 1, 4],
    [3, 4, 1, 2, 3],
    [2, 2, 3, 4, 4],
    [2, 3, 1, 2, 3],
  ],
  start: [4, 0],
  fish: [0, 3],
};
