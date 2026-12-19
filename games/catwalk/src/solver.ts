/**
 * Walk enumeration: the uniqueness check in content.ts, tests and bots.
 *
 * Lists every walk from the flap to the bowl with exactly `length` tiles that
 * fits the clues given: the row counts, the column counts (either may be left
 * out) and the paw-print tiles it must pass.
 */
import { colOf, neighbours, rowOf, SIZE } from "./logic";

const dist = (a: number, b: number) => Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b));

export interface Clues {
  start: number;
  end: number;
  length: number;
  /** Tiles per row; leave a row out with Infinity. */
  rowCounts?: readonly number[];
  /** Tiles per column; leave a column out with Infinity. */
  colCounts?: readonly number[];
  /** Tiles the walk must use. */
  given?: readonly number[];
}

export function routesMatching({ start, end, length, rowCounts, colCounts, given = [] }: Clues, limit = Infinity): number[][] {
  const out: number[][] = [];
  const path = [start];
  const seen = new Set(path);
  const rows = Array<number>(SIZE).fill(0);
  const cols = Array<number>(SIZE).fill(0);
  const fits = (c: number) =>
    (!rowCounts || rows[rowOf(c)]! < rowCounts[rowOf(c)]!) && (!colCounts || cols[colOf(c)]! < colCounts[colOf(c)]!);
  const exact = (have: number[], want?: readonly number[]) => !want || want.every((n, i) => n === Infinity || have[i] === n);
  const add = (c: number, d: number) => {
    rows[rowOf(c)]! += d;
    cols[colOf(c)]! += d;
  };
  const walk = (head: number) => {
    if (out.length >= limit) return;
    const left = length - path.length; // tiles still to add
    if (left === 0) {
      if (head === end && given.every((c) => seen.has(c)) && exact(rows, rowCounts) && exact(cols, colCounts)) out.push([...path]);
      return;
    }
    if (dist(head, end) > left) return;
    // Every paw print still to visit must be reachable on the way to the bowl.
    for (const c of given) if (!seen.has(c) && dist(head, c) + dist(c, end) > left) return;
    for (const n of neighbours(head)) {
      if (seen.has(n) || !fits(n)) continue;
      if (n === end && left !== 1) continue;
      seen.add(n);
      path.push(n);
      add(n, 1);
      walk(n);
      add(n, -1);
      path.pop();
      seen.delete(n);
    }
  };
  if (fits(start)) {
    add(start, 1);
    walk(start);
  }
  return out;
}
