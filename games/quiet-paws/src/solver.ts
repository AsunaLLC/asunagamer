/**
 * The quietest route (Dijkstra over the boards' creaks). DOM-free; used by the
 * game for par, by content checks and by the difficulty bots.
 */

/** Dijkstra from `start` to `end`, where stepping onto a board costs its creak. */
export function quietest(
  creak: readonly number[],
  rows: number,
  cols: number,
  start: number,
  end: number,
): { total: number; route: number[] } {
  const n = rows * cols;
  const dist = Array<number>(n).fill(Infinity);
  const prev = Array<number>(n).fill(-1);
  const done = Array<boolean>(n).fill(false);
  dist[start] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i]! < Infinity && (u < 0 || dist[i]! < dist[u]!)) u = i;
    if (u < 0 || u === end) break;
    done[u] = true;
    const r = Math.floor(u / cols);
    const c = u % cols;
    const next = [r > 0 ? u - cols : -1, r < rows - 1 ? u + cols : -1, c > 0 ? u - 1 : -1, c < cols - 1 ? u + 1 : -1];
    for (const v of next) {
      if (v < 0 || done[v]) continue;
      const d = dist[u]! + creak[v]!;
      if (d < dist[v]!) {
        dist[v] = d;
        prev[v] = u;
      }
    }
  }
  const route = [end];
  while (route[0] !== start) route.unshift(prev[route[0]!]!);
  return { total: dist[end]!, route };
}

/**
 * The quietest route that never steps away from the fridge (only towards it,
 * row or column): what a player who ignores detours finds at best.
 */
export function quietestStraight(
  creak: readonly number[],
  rows: number,
  cols: number,
  start: number,
  end: number,
): { total: number; route: number[] } {
  const towards = (u: number) => {
    const r = Math.floor(u / cols);
    const c = u % cols;
    const er = Math.floor(end / cols);
    const ec = end % cols;
    const out: number[] = [];
    if (r !== er) out.push(u + Math.sign(er - r) * cols);
    if (c !== ec) out.push(u + Math.sign(ec - c));
    return out;
  };
  const memo = new Map<number, { total: number; route: number[] }>();
  const go = (u: number): { total: number; route: number[] } => {
    if (u === end) return { total: 0, route: [end] };
    const hit = memo.get(u);
    if (hit) return hit;
    let best = { total: Infinity, route: [] as number[] };
    for (const v of towards(u)) {
      const rest = go(v);
      if (creak[v]! + rest.total < best.total) best = { total: creak[v]! + rest.total, route: [u, ...rest.route] };
    }
    memo.set(u, best);
    return best;
  };
  return go(start);
}

/** Direction changes along a route. */
export function turns(route: readonly number[]): number {
  let t = 0;
  for (let i = 2; i < route.length; i++) if (route[i]! - route[i - 1]! !== route[i - 1]! - route[i - 2]!) t++;
  return t;
}

/** Steps along a route that move away from the fridge (by Manhattan distance). */
export function detours(route: readonly number[], end: number, cols: number): number {
  const d = (u: number) => Math.abs(Math.floor(u / cols) - Math.floor(end / cols)) + Math.abs((u % cols) - (end % cols));
  let n = 0;
  for (let i = 1; i < route.length; i++) if (d(route[i]!) > d(route[i - 1]!)) n++;
  return n;
}
