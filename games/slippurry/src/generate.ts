/** A room generator for tests and for writing days: random rooms, kept only if valid. */
import { CELLS, isValidPuzzle, type Puzzle, SIZE } from "./logic";

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rand = () => number;

/** Rooms as a generator would make them: random furniture and bowls, kept only if valid. */
export function generate(count: number, seed = 1): Puzzle[] {
  const r = rng(seed);
  const out: Puzzle[] = [];
  while (out.length < count) {
    const cells = [...Array(CELLS).keys()].sort(() => r() - 0.5);
    const at = (c: number): [number, number] => [Math.floor(c / SIZE), c % SIZE];
    const nFurniture = 6 + Math.floor(r() * 6);
    const nBowls = 3 + Math.floor(r() * 2);
    const p: Puzzle = {
      cat: at(cells[0]!),
      bowls: cells.slice(1, 1 + nBowls).map(at),
      furniture: cells.slice(1 + nBowls, 1 + nBowls + nFurniture).map(at),
      cushions: 2,
    };
    if (isValidPuzzle(p)) out.push(p);
  }
  return out;
}

