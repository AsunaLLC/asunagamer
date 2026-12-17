/** A fort generator for tests and for writing days: random forts, kept only if valid. */
import { CELLS, isValidPuzzle, MAX_HEIGHT, type Puzzle, SIZE } from "./logic";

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

export function generate(count: number, seed = 1): Puzzle[] {
  const r = rng(seed);
  const out: Puzzle[] = [];
  while (out.length < count) {
    const stacks = 8 + Math.floor(r() * 5);
    const cells = [...Array(CELLS).keys()].sort(() => r() - 0.5).slice(0, stacks);
    const heights = Array<number>(CELLS).fill(0);
    for (const c of cells) heights[c] = 1 + Math.floor(r() * MAX_HEIGHT);
    const p: Puzzle = { fort: Array.from({ length: SIZE }, (_, i) => heights.slice(i * SIZE, i * SIZE + SIZE)) };
    if (isValidPuzzle(p)) out.push(p);
  }
  return out;
}
