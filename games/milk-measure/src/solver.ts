/**
 * Breadth-first search over bowl levels. DOM-free: the game uses it for par,
 * the content gate and the bots use it to plan.
 *
 * Three bowls of at most 15 hold at most 16^3 = 4,096 states, so a full
 * search is instant.
 */

/** Where milk comes from: the jug, or a bowl by index. */
export type Source = "jug" | number;
/** Where it goes: a bowl by index, or the sink. */
export type Dest = "sink" | number;

export interface Move {
  from: Source;
  to: Dest;
}

export type Levels = readonly number[];

const key = (levels: Levels) => levels.join(",");

/** The bowls after a move, or null when the move does nothing or makes no sense. */
export function pour(sizes: Levels, levels: Levels, move: Move): number[] | null {
  const { from, to } = move;
  const n = sizes.length;
  const bowl = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x < n;
  if (from === "jug") {
    if (!bowl(to) || levels[to]! >= sizes[to]!) return null;
    const next = [...levels];
    next[to] = sizes[to]!;
    return next;
  }
  if (!bowl(from) || levels[from]! <= 0) return null;
  if (to === "sink") {
    const next = [...levels];
    next[from] = 0;
    return next;
  }
  if (!bowl(to) || to === from || levels[to]! >= sizes[to]!) return null;
  const amount = Math.min(levels[from]!, sizes[to]! - levels[to]!);
  const next = [...levels];
  next[from] = levels[from]! - amount;
  next[to] = levels[to]! + amount;
  return next;
}

/** Every move that changes something, in a fixed order. */
export function legalMoves(sizes: Levels, levels: Levels): Move[] {
  const out: Move[] = [];
  const n = sizes.length;
  for (let i = 0; i < n; i++) {
    const options: Move[] = [{ from: "jug", to: i }, { from: i, to: "sink" }];
    for (let j = 0; j < n; j++) if (j !== i) options.push({ from: i, to: j });
    for (const m of options) if (pour(sizes, levels, m)) out.push(m);
  }
  return out;
}

export const hasTarget = (levels: Levels, target: number) => levels.includes(target);

/** The shortest list of moves from `levels` to a bowl holding `target`, or null if there is none. */
export function solve(sizes: Levels, target: number, levels: Levels = sizes.map(() => 0)): Move[] | null {
  if (hasTarget(levels, target)) return [];
  const back = new Map<string, { prev: string; move: Move } | null>([[key(levels), null]]);
  let frontier: number[][] = [[...levels]];
  while (frontier.length) {
    const next: number[][] = [];
    for (const s of frontier) {
      for (const m of legalMoves(sizes, s)) {
        const t = pour(sizes, s, m)!;
        const k = key(t);
        if (back.has(k)) continue;
        back.set(k, { prev: key(s), move: m });
        if (hasTarget(t, target)) {
          const path: Move[] = [];
          let at: string = k;
          for (let step = back.get(at); step; step = back.get(at)) {
            path.unshift(step.move);
            at = step.prev;
          }
          return path;
        }
        next.push(t);
      }
    }
    frontier = next;
  }
  return null;
}

/** Fewest moves from `levels` to the target (Infinity if unreachable). */
export function movesToGo(sizes: Levels, target: number, levels: Levels): number {
  return solve(sizes, target, levels)?.length ?? Infinity;
}
