/**
 * Route enumeration for tests and bots (not used by the game UI).
 *
 * Lists every walk from the flap to the bowl with exactly `length` tiles that
 * agrees with what the player knows: it covers every lit tile and no dark one.
 */
import { colOf, neighbours, rowOf } from "./logic";

const dist = (a: number, b: number) => Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b));

export interface Clues {
  start: number;
  end: number;
  length: number;
  /** Tile → on the route (lit) or not (dark). */
  known?: ReadonlyMap<number, boolean>;
}

export function routesMatching({ start, end, length, known = new Map() }: Clues, limit = Infinity): number[][] {
  const lit = [...known].filter(([, on]) => on).map(([c]) => c);
  const out: number[][] = [];
  const path = [start];
  const seen = new Set(path);
  const walk = (head: number) => {
    if (out.length >= limit) return;
    const left = length - path.length; // tiles still to add
    if (left === 0) {
      if (head === end && lit.every((c) => seen.has(c))) out.push([...path]);
      return;
    }
    if (dist(head, end) > left) return;
    // Every lit tile still to visit must be reachable on the way to the bowl.
    for (const c of lit) if (!seen.has(c) && dist(head, c) + dist(c, end) > left) return;
    for (const n of neighbours(head)) {
      if (seen.has(n) || known.get(n) === false) continue;
      if (n === end && left !== 1) continue;
      seen.add(n);
      path.push(n);
      walk(n);
      path.pop();
      seen.delete(n);
    }
  };
  if (known.get(start) !== false) walk(start);
  return out;
}
