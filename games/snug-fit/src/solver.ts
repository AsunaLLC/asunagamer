/**
 * Exact solver: every way the pieces fill the bed. Pieces with the same shape
 * are interchangeable, so swapping two of them is not a new way. DOM-free.
 */
import { type Board, canonicalKey, type Cell, newState, shapeKey, type Spot, type State, turned } from "./logic";

export interface Placement {
  piece: number;
  turn: number;
  spot: Spot;
}

interface Orientation {
  /** Quarter turns from the kind's first piece; use `turnFor` for any other piece. */
  turn: number;
  cells: Cell[];
}

export interface Kind {
  pieces: number[];
  orientations: Orientation[];
}

/** The quarter turns that make `piece` lie as `cells` (pieces of one shape may start turned differently). */
export function turnFor(board: Board, piece: number, cells: readonly Cell[]): number {
  const key = shapeKey(cells);
  for (let t = 0; t < 4; t++) if (shapeKey(turned(board.pieces[piece]!, t)) === key) return t;
  throw new Error(`piece ${piece} can't lie that way`);
}

/** Pieces grouped by shape, with each shape's distinct turns. */
export function kindsOf(board: Board): Kind[] {
  const byKey = new Map<string, Kind>();
  board.pieces.forEach((cells, i) => {
    const key = canonicalKey(cells);
    let kind = byKey.get(key);
    if (!kind) {
      const seen = new Set<string>();
      const orientations: Orientation[] = [];
      for (let t = 0; t < 4; t++) {
        const o = turned(cells, t);
        const k = shapeKey(o);
        if (!seen.has(k)) {
          seen.add(k);
          orientations.push({ turn: t, cells: o });
        }
      }
      kind = { pieces: [], orientations };
      byKey.set(key, kind);
    }
    kind.pieces.push(i);
  });
  return [...byKey.values()];
}

/**
 * Up to `limit` ways to fill the bed, given the squares already `filled`
 * (bed indices) by pieces not in `free`. Default: from an empty bed.
 */
export function solve(board: Board, limit = 2, filled: ReadonlySet<number> = new Set(), free?: ReadonlySet<number>): Placement[][] {
  const { rows, cols } = board;
  const grid = new Uint8Array(rows * cols);
  for (let i = 0; i < grid.length; i++) grid[i] = board.bed.has(i) && !filled.has(i) ? 0 : 1;
  const kinds = kindsOf(board)
    .map((k) => ({ ...k, pieces: free ? k.pieces.filter((p) => free.has(p)) : k.pieces }))
    .filter((k) => k.pieces.length > 0);
  const used = kinds.map(() => 0);
  const out: Placement[][] = [];
  const path: Placement[] = [];

  function dfs(from: number) {
    let target = from;
    while (target < grid.length && grid[target]) target++;
    if (target === grid.length) {
      out.push([...path]);
      return;
    }
    const tr = Math.floor(target / cols);
    const tc = target % cols;
    for (let k = 0; k < kinds.length; k++) {
      const kind = kinds[k]!;
      if (used[k]! >= kind.pieces.length) continue;
      for (const o of kind.orientations) {
        const [ar, ac] = o.cells[0]!;
        const sr = tr - ar;
        const sc = tc - ac;
        const squares: number[] = [];
        let ok = true;
        for (const [r, c] of o.cells) {
          const rr = r + sr;
          const cc = c + sc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || grid[rr * cols + cc]) {
            ok = false;
            break;
          }
          squares.push(rr * cols + cc);
        }
        if (!ok) continue;
        for (const s of squares) grid[s] = 1;
        const piece = kind.pieces[used[k]!]!;
        path.push({ piece, turn: turnFor(board, piece, o.cells), spot: { r: sr, c: sc } });
        used[k]!++;
        dfs(target + 1);
        used[k]!--;
        path.pop();
        for (const s of squares) grid[s] = 0;
        if (out.length >= limit) return;
      }
    }
  }
  dfs(0);
  return out;
}

/** The bed with `placements` lying on it: for showing an answer, never a position the player made. */
export function laidOut(board: Board, placements: readonly Placement[]): State {
  const s = newState(board);
  for (const p of placements) {
    s.turns[p.piece] = p.turn;
    s.spots[p.piece] = p.spot;
  }
  return s;
}

export const countSolutions = (board: Board, limit = 3) => solve(board, limit).length;
