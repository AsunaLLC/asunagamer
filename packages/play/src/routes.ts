/**
 * The route lengths an open-ended puzzle really has. DOM-free.
 *
 * A real route is a way to solve the puzzle that never comes back to a
 * position it has already been in: no undo padding and no pointless
 * back-and-forth. Its length is its number of moves. The shortest is the
 * puzzle's par ("Purrfect in N"); the next lengths that real routes have are
 * the next rungs of the score ladder (`openSolveScore` in ./grade).
 *
 * Each game says what a position is and how to move (`RouteGraph`); this
 * finds, in order, the lengths some real route has: for each length L, a
 * depth-first search over routes of exactly L moves, cut short wherever the
 * game's lower bound on the moves left says L can't be met.
 */

export interface RouteGraph<P> {
  start: P;
  /** A key for a position: two positions with the same key are the same position. */
  key(p: P): string;
  /** The positions one move away. */
  next(p: P): Iterable<P>;
  /** Solved: a route ends the first time it reaches a solved position. */
  solved(p: P): boolean;
  /** A lower bound on the moves still needed from `p` (0 if unknown). The tighter, the faster. */
  movesLeft(p: P): number;
}

/** Positions looked at before a search gives up, so a puzzle never stalls the page. */
export const SEARCH_LIMIT = 2_000_000;

/**
 * The first `count` lengths, from shortest up to `max`, that some real route
 * has. Fewer when there aren't that many up to `max`. Throws if the search
 * would take longer than SEARCH_LIMIT positions; content checks keep every
 * puzzle well inside it.
 */
export function routeLengths<P>(graph: RouteGraph<P>, max: number, count = 3): number[] {
  const found: number[] = [];
  let looked = 0;
  const onRoute = new Set<string>();
  const reach = (p: P, depth: number, length: number): boolean => {
    if (++looked > SEARCH_LIMIT) throw new Error(`route search passed ${SEARCH_LIMIT} positions`);
    if (graph.solved(p)) return depth === length;
    if (depth === length || depth + graph.movesLeft(p) > length) return false;
    for (const q of graph.next(p)) {
      const k = graph.key(q);
      if (onRoute.has(k)) continue;
      onRoute.add(k);
      const hit = reach(q, depth + 1, length);
      onRoute.delete(k);
      if (hit) return true;
    }
    return false;
  };
  for (let length = Math.max(0, graph.movesLeft(graph.start)); length <= max && found.length < count; length++) {
    onRoute.clear();
    onRoute.add(graph.key(graph.start));
    if (reach(graph.start, 0, length)) found.push(length);
  }
  return found;
}

/**
 * Exact moves left from every position reachable from `start` (Infinity where
 * the puzzle can't be solved any more), for puzzles small enough to list every
 * position. A perfect `movesLeft` for `routeLengths`.
 */
export function movesLeftTable<P>(graph: Omit<RouteGraph<P>, "movesLeft">): (p: P) => number {
  const nodes = new Map<string, P>();
  const back = new Map<string, string[]>();
  const queue: P[] = [graph.start];
  nodes.set(graph.key(graph.start), graph.start);
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]!;
    const k = graph.key(p);
    if (graph.solved(p)) continue;
    for (const q of graph.next(p)) {
      const qk = graph.key(q);
      if (!back.has(qk)) back.set(qk, []);
      back.get(qk)!.push(k);
      if (!nodes.has(qk)) {
        nodes.set(qk, q);
        queue.push(q);
      }
    }
  }
  const dist = new Map<string, number>();
  let frontier = [...nodes.entries()].filter(([, p]) => graph.solved(p)).map(([k]) => k);
  for (const k of frontier) dist.set(k, 0);
  for (let d = 1; frontier.length; d++) {
    const nextFrontier: string[] = [];
    for (const k of frontier) {
      for (const from of back.get(k) ?? []) {
        if (dist.has(from)) continue;
        dist.set(from, d);
        nextFrontier.push(from);
      }
    }
    frontier = nextFrontier;
  }
  return (p) => dist.get(graph.key(p)) ?? Infinity;
}
