/**
 * Line of sight and the look solver for Nap Spotter. DOM-free.
 *
 * The room is a SIZE x SIZE grid of tiles, row by row from the top. A tile is
 * floor or furniture. A lookout on a floor tile sees another tile when the
 * straight line from its tile's centre to that tile's centre touches no
 * furniture, not even a corner. That one rule is taught in the intro, and the
 * game shades what each look saw, so a grazing sightline is never a dispute.
 */

export const SIZE = 6;
export const CELLS = SIZE * SIZE;

export const rowOf = (c: number) => Math.floor(c / SIZE);
export const colOf = (c: number) => c % SIZE;
export const cellAt = (r: number, c: number) => r * SIZE + c;

/**
 * Does the segment between the centres of tiles a and b touch the closed
 * square of tile f? Exact, in integers: coordinates are doubled so centres
 * are odd and square edges even. Separating-axis test on x, y and the
 * segment's normal.
 */
export function touches(a: number, b: number, f: number): boolean {
  const ax = 2 * colOf(a) + 1;
  const ay = 2 * rowOf(a) + 1;
  const bx = 2 * colOf(b) + 1;
  const by = 2 * rowOf(b) + 1;
  const x0 = 2 * colOf(f);
  const y0 = 2 * rowOf(f);
  const x1 = x0 + 2;
  const y1 = y0 + 2;
  if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1) return false;
  if (Math.max(ay, by) < y0 || Math.min(ay, by) > y1) return false;
  const dx = bx - ax;
  const dy = by - ay;
  let pos = false;
  let neg = false;
  for (const [x, y] of [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ] as const) {
    const side = dx * (y - ay) - dy * (x - ax);
    if (side >= 0) pos = true;
    if (side <= 0) neg = true;
  }
  return pos && neg;
}

/** Can a lookout on tile a see tile b? Both must be floor. A tile always sees itself. */
export function canSee(blocked: readonly boolean[], a: number, b: number): boolean {
  if (blocked[a] || blocked[b]) return false;
  if (a === b) return true;
  for (let f = 0; f < CELLS; f++) if (blocked[f] && touches(a, b, f)) return false;
  return true;
}

/** For every tile, the tiles a lookout there would see (empty for furniture). */
export function sightTable(blocked: readonly boolean[]): boolean[][] {
  const t = Array.from({ length: CELLS }, () => Array<boolean>(CELLS).fill(false));
  for (let a = 0; a < CELLS; a++) {
    if (blocked[a]) continue;
    for (let b = a; b < CELLS; b++) {
      if (blocked[b]) continue;
      const v = canSee(blocked, a, b);
      t[a]![b] = v;
      t[b]![a] = v;
    }
  }
  return t;
}

/** How many of these cats a lookout on tile `at` sees. */
export function countSeen(sight: readonly (readonly boolean[])[], at: number, cats: readonly number[]): number {
  const row = sight[at]!;
  let n = 0;
  for (const c of cats) if (row[c]) n++;
  return n;
}

/** Every way to hide `k` cats on these floor tiles (sorted tile lists). */
export function hidings(floor: readonly number[], k: number): number[][] {
  const out: number[][] = [];
  const pick: number[] = [];
  const go = (from: number) => {
    if (pick.length === k) {
      out.push([...pick]);
      return;
    }
    for (let i = from; i < floor.length; i++) {
      pick.push(floor[i]!);
      go(i + 1);
      pick.pop();
    }
  };
  go(0);
  return out;
}

/** Most hidings `d` tries can always settle, with looks that answer 0..k. */
export function capacity(d: number, k: number): number {
  return d <= 0 ? 0 : (k + 1) ** (d - 1);
}

/** answers[i][h]: what a lookout on looks[i] reports for hiding h. */
export function answerTable(sight: readonly (readonly boolean[])[], sets: readonly (readonly number[])[], looks: readonly number[]): Uint8Array[] {
  return looks.map((at) => Uint8Array.from(sets, (s) => countSeen(sight, at, s)));
}

/** Can looks alone tell every hiding apart? If not, some answer is down to luck. */
export function allDistinct(answers: readonly Uint8Array[], count: number): boolean {
  const seen = new Set<string>();
  for (let h = 0; h < count; h++) seen.add(answers.map((a) => a[h]).join(""));
  return seen.size === count;
}

/**
 * Fewest tries (looks plus the final right check) that always find the cats,
 * whatever the hiding: an exact minimax over looks and checks on hidings
 * `0..count-1`, with `checks` checks allowed (a wrong one only rules itself
 * out). Returns `limit + 1` when it needs more than `limit`.
 */
export function minimaxTries(answers: readonly Uint8Array[], count: number, k: number, checks: number, limit = 8): number {
  return triesNeeded(answers, Array.from({ length: count }, (_, i) => i), k, checks, limit);
}

/** `minimaxTries` for a subset of the hidings (the ones still possible). */
export function triesNeeded(answers: readonly Uint8Array[], set: readonly number[], k: number, checks: number, limit = 8): number {
  const memo = new Map<string, boolean>();
  const within = (set: readonly number[], d: number, c: number): boolean => {
    if (c <= 0) return false;
    if (set.length <= Math.min(d, c)) return true; // check them one by one
    if (d <= 1 || set.length > capacity(d, k)) return false;
    const key = `${d}:${c}:${set.join(",")}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const cap = capacity(d - 1, k);
    const splits: { worst: number; parts: number[][] }[] = [];
    for (const a of answers) {
      const groups: number[][] = Array.from({ length: k + 1 }, () => []);
      for (const h of set) groups[a[h]!]!.push(h);
      const parts = groups.filter((g) => g.length > 0);
      if (parts.length < 2) continue;
      const worst = Math.max(...parts.map((g) => g.length));
      if (worst > cap) continue;
      splits.push({ worst, parts });
    }
    splits.sort((x, y) => x.worst - y.worst);
    let ok = splits.some(({ parts }) => parts.every((g) => within(g, d - 1, c)));
    // A check that misses rules out one hiding; worth it only on tiny sets.
    if (!ok && c > 1 && set.length - 1 <= cap) ok = set.some((h) => within(set.filter((t) => t !== h), d - 1, c - 1));
    memo.set(key, ok);
    return ok;
  };
  for (let d = 1; d <= limit; d++) if (within(set, d, checks)) return d;
  return limit + 1;
}
