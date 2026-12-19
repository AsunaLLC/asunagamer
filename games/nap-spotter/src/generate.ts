/**
 * A room generator for tests and for writing puzzles: furniture pieces placed
 * at random, cushions mostly beside furniture, two cats; kept only if valid.
 * Run `pnpm --filter @purrhaps/game-nap-spotter rooms` to print a few.
 */
import { CELLS, cellAt, colOf, isValidPuzzle, type Kind, type Piece, type Puzzle, rowOf, SIZE } from "./logic";

import { qualityProblems } from "./content";
import { type Rand, rng } from "./rng";

export { type Rand, rng };

const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

/** Shapes per kind, as [dr, dc] offsets. */
const SHAPES: Record<Kind, [number, number][][]> = {
  sofa: [
    [[0, 0], [0, 1]],
    [[0, 0], [1, 0]],
    [[0, 0], [0, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [1, 0]],
  ],
  bed: [
    [[0, 0], [0, 1], [1, 0], [1, 1]],
  ],
  shelf: [
    [[0, 0], [0, 1], [0, 2]],
    [[0, 0], [1, 0], [2, 0]],
  ],
  table: [
    [[0, 0], [0, 1]],
    [[0, 0], [1, 0]],
  ],
  plant: [[[0, 0]]],
  box: [[[0, 0]], [[0, 0], [0, 1]]],
};
const BAG: Kind[] = ["sofa", "bed", "shelf", "table", "plant", "plant", "box", "box", "shelf", "sofa"];

export interface RoomOptions {
  cushions?: [number, number];
}

/** One random room (may be invalid; see `generate`). */
export function room(r: Rand, opts: RoomOptions = {}): Puzzle {
  const [lo, hi] = opts.cushions ?? [12, 14];
  const taken = new Set<number>();
  const furniture: Piece[] = [];
  const target = 9 + Math.floor(r() * 5);
  for (let guard = 0; taken.size < target && guard < 200; guard++) {
    const kind = pick(BAG, r);
    const shape = pick(SHAPES[kind], r);
    const r0 = Math.floor(r() * SIZE);
    const c0 = Math.floor(r() * SIZE);
    const cells = shape.map(([dr, dc]) => [r0 + dr, c0 + dc] as [number, number]);
    if (!cells.every(([a, b]) => a < SIZE && b < SIZE)) continue;
    const tiles = cells.map(([a, b]) => cellAt(a, b));
    if (tiles.some((t) => taken.has(t))) continue;
    if (taken.size + tiles.length > 14) continue;
    for (const t of tiles) taken.add(t);
    furniture.push({ kind, cells });
  }
  const floor = [...Array(CELLS).keys()].filter((t) => !taken.has(t));
  const nextTo = (t: number) =>
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dr, dc]) => taken.has(cellAt(rowOf(t) + dr!, colOf(t) + dc!)) && rowOf(t) + dr! >= 0 && rowOf(t) + dr! < SIZE && colOf(t) + dc! >= 0 && colOf(t) + dc! < SIZE);
  const count = lo + Math.floor(r() * (hi - lo + 1));
  const cushions: number[] = [];
  const pool = [...floor].sort(() => r() - 0.5);
  // Cats like a nook: most cushions sit beside furniture.
  for (const t of pool.filter(nextTo)) if (cushions.length < count && r() < 0.8) cushions.push(t);
  for (const t of pool) if (cushions.length < count && !cushions.includes(t)) cushions.push(t);
  cushions.sort((a, b) => a - b);
  const a = Math.floor(r() * cushions.length);
  let b = Math.floor(r() * (cushions.length - 1));
  if (b >= a) b++;
  const at = (t: number) => [rowOf(t), colOf(t)] as [number, number];
  return { furniture, cushions: cushions.map(at), cats: [at(cushions[a]!), at(cushions[b]!)].sort((x, y) => x[0] - y[0] || x[1] - y[1]) };
}

export function generate(count: number, seed = 1, opts: RoomOptions = {}): Puzzle[] {
  const r = rng(seed);
  const out: Puzzle[] = [];
  while (out.length < count) {
    const p = room(r, opts);
    if (isValidPuzzle(p) && qualityProblems(p).length === 0) out.push(p);
  }
  return out;
}
