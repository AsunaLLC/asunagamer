/**
 * Puzzle generator for writing levels and days (`pnpm tsx games/snug-fit/scripts/generate.ts`)
 * and for the difficulty simulation. Never imported by the game bundle: every
 * puzzle reaches the game in its payload.
 */
import { canonicalKey, type Cell, connected, normalize, type Puzzle, shapeKey, turned } from "./logic";
import type { Rand } from "./sim";

/** Every shape of 3 to 5 squares, one per shape up to turning (mirror images are different shapes). */
export function allShapes(): Cell[][] {
  let frontier: Cell[][] = [[[0, 0]]];
  const out: Cell[][] = [];
  for (let n = 2; n <= 5; n++) {
    const next = new Map<string, Cell[]>();
    for (const shape of frontier) {
      const keys = new Set(shape.map(([r, c]) => `${r},${c}`));
      for (const [r, c] of shape) {
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          if (keys.has(`${r + dr},${c + dc}`)) continue;
          const grown = normalize([...shape, [r + dr, c + dc]]);
          next.set(canonicalKey(grown), grown);
        }
      }
    }
    frontier = [...next.values()];
    if (n >= 3) out.push(...frontier);
  }
  return out;
}

export const toRows = (cells: readonly Cell[]): string[] => {
  const rows = Math.max(...cells.map(([r]) => r)) + 1;
  const cols = Math.max(...cells.map(([, c]) => c)) + 1;
  const grid = Array.from({ length: rows }, () => Array<string>(cols).fill("."));
  for (const [r, c] of cells) grid[r]![c] = "#";
  return grid.map((row) => row.join(""));
};

/** A bed: a rectangle with corners and notches bitten out, still in one piece. */
export function randomBed(r: Rand, rows: number, cols: number, bites: number): Cell[] | null {
  const inside = new Set<string>();
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) inside.add(`${i},${j}`);
  for (let b = 0; b < bites; b++) {
    const h = 1 + Math.floor(r() * 2);
    const w = 1 + Math.floor(r() * 2);
    const edge = Math.floor(r() * 4);
    // Bite from an edge, anywhere along it.
    const top = edge === 0 ? 0 : edge === 2 ? rows - h : Math.floor(r() * (rows - h + 1));
    const left = edge === 3 ? 0 : edge === 1 ? cols - w : Math.floor(r() * (cols - w + 1));
    if (edge === 0 || edge === 2 || edge === 1 || edge === 3) {
      for (let i = top; i < top + h; i++) for (let j = left; j < left + w; j++) inside.delete(`${i},${j}`);
    }
  }
  const cells = normalize([...inside].map((k) => k.split(",").map(Number) as unknown as Cell));
  if (!connected(cells)) return null;
  const size = { rows: Math.max(...cells.map(([a]) => a)) + 1, cols: Math.max(...cells.map(([, a]) => a)) + 1 };
  if (size.rows !== rows || size.cols !== cols) return null;
  return cells;
}

/** Fill `bed` with random shapes (biggest first), or null if the attempt gets lost. */
export function randomTiling(r: Rand, bed: readonly Cell[], shapes: readonly Cell[][], minSize = 4): Cell[][] | null {
  const rows = Math.max(...bed.map(([a]) => a)) + 1;
  const cols = Math.max(...bed.map(([, a]) => a)) + 1;
  const grid = new Uint8Array(rows * cols).fill(1);
  for (const [a, b] of bed) grid[a * cols + b] = 0;
  const orientations = shapes.flatMap((s) => {
    const seen = new Set<string>();
    return [0, 1, 2, 3].map((t) => turned(s, t)).filter((o) => !seen.has(shapeKey(o)) && !!seen.add(shapeKey(o)));
  });
  const pieces: Cell[][] = [];
  let budget = 4000;
  function dfs(): boolean {
    if (--budget < 0) return false;
    let target = 0;
    while (target < grid.length && grid[target]) target++;
    if (target === grid.length) return true;
    const tr = Math.floor(target / cols);
    const tc = target % cols;
    const order = orientations
      .map((o) => ({ o, k: r() + (o.length >= minSize ? 1 : 0) + (o.length === 5 ? 0.3 : 0) }))
      .sort((x, y) => y.k - x.k)
      .map((x) => x.o);
    for (const o of order) {
      const [ar, ac] = o[0]!;
      const cells = o.map(([a, b]) => [a + tr - ar, b + tc - ac] as const);
      if (cells.some(([a, b]) => a < 0 || b < 0 || a >= rows || b >= cols || grid[a * cols + b])) continue;
      for (const [a, b] of cells) grid[a * cols + b] = 1;
      pieces.push(cells.map(([a, b]) => [a, b] as Cell));
      if (dfs()) return true;
      pieces.pop();
      for (const [a, b] of cells) grid[a * cols + b] = 0;
    }
    return false;
  }
  return dfs() ? pieces : null;
}

function shuffled<T>(r: Rand, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A puzzle from a bed and its tiling, each piece shown in the tray at a random turn. */
export function toPuzzle(r: Rand, bed: readonly Cell[], tiling: readonly Cell[][]): Puzzle {
  return {
    bed: toRows(bed),
    pieces: shuffled(r, tiling).map((p) => toRows(turned(normalize(p), Math.floor(r() * 4)))),
  };
}
