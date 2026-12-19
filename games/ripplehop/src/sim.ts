/**
 * Pond generator and bot players, shared by the difficulty simulation and the
 * level script. DOM-free.
 */
import {
  apply,
  type Board,
  boardOf,
  type Cat,
  cellOf,
  FAR,
  type Move,
  moveProblem,
  MOVES,
  NEAR,
  type Pad,
  play,
  type Puzzle,
  qualityProblems,
  resultOf,
  runEnd,
  solve,
  type Spot,
  type State,
  statusOf,
  target,
  catOf,
  mapDistance,
  plannerMoves,
} from "./logic";

export type Rand = () => number;

/** Small seeded PRNG so runs are reproducible. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

export interface GenOptions {
  w?: number;
  h?: number;
  fish?: number;
  density?: number;
  minPar?: number;
  maxPar?: number;
}

function randomPad(x: number, y: number, r: Rand): Pad {
  if (r() < 0.12) return { x, y, period: 1, up: [0] };
  const period = 2 + Math.floor(r() * 4);
  const count = Math.max(1, Math.min(period - 1, Math.round(period * (0.45 + r() * 0.3))));
  const start = Math.floor(r() * period);
  const up = Array.from({ length: count }, (_, i) => (start + i) % period).sort((a, b) => a - b);
  return { x, y, period, up };
}

/** One random pond that passes the validator and the quality gate, or null. */
export function tryGenerate(r: Rand, o: GenOptions = {}): Puzzle | null {
  const w = o.w ?? 5;
  const h = o.h ?? 6;
  const density = o.density ?? 0.7;
  const pads: Pad[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (r() < density) pads.push(randomPad(x, y, r));
  const bottom = pads.filter((p) => p.y === h - 1);
  if (bottom.length === 0) return null;
  const start = pick(bottom, r).x;
  const fishCount = o.fish ?? 2 + Math.floor(r() * 2);
  const spots = pads.filter((p) => p.y < h - 1 && p.y > 0);
  const fish: Spot[] = [];
  while (fish.length < fishCount && spots.length) {
    const s = spots.splice(Math.floor(r() * spots.length), 1)[0]!;
    fish.push({ x: s.x, y: s.y });
  }
  const draft: Puzzle = { w, h, start, pads, fish, par: 0 };
  const route = solve(boardOf(draft));
  if (!route) return null;
  const puzzle = { ...draft, par: route.length };
  if (puzzle.par < (o.minPar ?? 11) || puzzle.par > (o.maxPar ?? 20)) return null;
  if (qualityProblems(puzzle).length) return null;
  return puzzle;
}

export function generate(r: Rand, o: GenOptions = {}): Puzzle {
  for (;;) {
    const p = tryGenerate(r, o);
    if (p) return p;
  }
}

// ------------------------------------------------------------------- bots

/** A bot picks the next move for the run in progress. */
export type Bot = (board: Board, cat: Cat, r: Rand, run: number) => Move;

const legal = (board: Board, cat: Cat) => MOVES.filter((m) => moveProblem(board, cat, m) === null);

/** Random: any allowed move. */
export const randomBot: Bot = (board, cat, r) => pick(legal(board, cat), r);

/** Naive: follows the map's shortest route; when the next pad is under water it waits, else hops anywhere. */
export const naiveBot: Bot = (board, cat, r) => {
  const moves = legal(board, cat);
  const here = mapDistance(board, cat.pos, cat.got);
  const closer = moves.filter((m) => m !== "W" && dist(board, cat, m) < here);
  if (closer.length) return pick(closer, r);
  if (moves.includes("W")) return "W";
  return pick(moves, r);
};

function dist(board: Board, cat: Cat, m: Move): number {
  const n = apply(board, cat, m);
  return n.pos === FAR ? 0 : mapDistance(board, n.pos, n.got);
}

/**
 * Skipper (ignores the beat cycles beyond the next beat): heads for the
 * nearest goal on the map, prefers waiting to stepping back, and never steps
 * where it would have no move at all on the beat after.
 */
export const skipperBot: Bot = (board, cat, r) => {
  const moves = legal(board, cat);
  const safe = moves.filter((m) => {
    const n = apply(board, cat, m);
    return n.pos === FAR || legal(board, n).length > 0;
  });
  const pool = safe.length ? safe : moves;
  const best = Math.min(...pool.map((m) => dist(board, cat, m)));
  const here = mapDistance(board, cat.pos, cat.got);
  if (best < here) return pick(pool.filter((m) => dist(board, cat, m) === best), r);
  if (pool.includes("W")) return "W";
  return pick(pool.filter((m) => dist(board, cat, m) === best), r);
};

/** The fish (or the bank) nearest on the map: a person's usual next goal. */
function nearestGoal(board: Board, cat: Cat): number {
  let best = FAR;
  let bestD = Infinity;
  for (const [cell, bit] of board.fish) {
    if (cat.got & bit) continue;
    const d = mapHops(board, cat.pos, cell);
    if (d < bestD) {
      bestD = d;
      best = cell;
    }
  }
  return best;
}

function mapHops(board: Board, from: number, to: number): number {
  const seen = new Set([from]);
  let layer = [from];
  for (let d = 0; layer.length; d++) {
    if (layer.includes(to)) return d;
    const next: number[] = [];
    for (const p of layer) {
      for (const m of ["U", "D", "L", "R"] as Move[]) {
        const t = target(board, p, m);
        if (t === null || t < 0 || seen.has(t) || !board.pads.has(t)) continue;
        seen.add(t);
        next.push(t);
      }
    }
    layer = next;
  }
  return Infinity;
}

/** Fastest moves from `cat` until it stands on `goal` (the far bank needs every fish). */
function legTo(board: Board, cat: Cat, goal: number, horizon: number): Move[] | null {
  let layer = new Map<string, { c: Cat; route: Move[] }>([[`${cat.pos}|${cat.got}`, { c: cat, route: [] }]]);
  for (let t = 0; t < horizon; t++) {
    const next = new Map<string, { c: Cat; route: Move[] }>();
    for (const { c, route } of layer.values()) {
      for (const m of legal(board, c)) {
        const n = apply(board, c, m);
        const rr = [...route, m];
        if (n.pos === goal) return rr;
        const k = `${n.pos}|${n.got}`;
        if (!next.has(k)) next.set(k, { c: n, route: rr });
      }
    }
    layer = next;
  }
  return null;
}

/**
 * Typical: a careful person. Picks the nearest fish on the map (then the
 * bank), plans the timing of that leg properly, but slips now and then: with
 * probability `slip` per beat it hops somewhere that looks fine for the next
 * beat instead.
 */
export function typicalBot(slip: number): Bot {
  return (board, cat, r) => {
    const moves = legal(board, cat);
    if (r() < slip) return pick(moves, r);
    const leg = legTo(board, cat, nearestGoal(board, cat), 12);
    if (leg && leg[0]) return leg[0];
    return skipperBot(board, cat, r, 0);
  };
}

/**
 * Lookahead: a person who plans `depth` beats ahead (see plannerMoves in
 * logic.ts). With probability `slip` per beat it just takes any move. With
 * `learns`, it looks one beat further after each lost run (it studied the trap).
 */
export function lookaheadBot(depth: number, slip = 0, learns = false): Bot {
  return (board, cat, r, run) => {
    const moves = legal(board, cat);
    if (r() < slip) return pick(moves, r);
    const best = plannerMoves(board, cat, depth + (learns ? run : 0));
    return pick(best.length ? best : moves, r);
  };
}

/** Strong: the solver's route from wherever the cat is. */
export const strongBot: Bot = (board, cat, r) => {
  const route = solve(board, cat, board.budget);
  return route?.[0] ?? pick(legal(board, cat), r);
};

export interface Outcome {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

/** Play a whole puzzle (every run) with one bot, through the real rules. */
export function playPuzzle(puzzle: Puzzle, bot: Bot, r: Rand, maxTries: number): Outcome {
  const board = boardOf(puzzle);
  let state: State = { runs: [], current: [] };
  let guard = 0;
  while (statusOf(board, state, maxTries) === "playing" && guard++ < 500) {
    const cat = catOf(board, state);
    if (runEnd(board, cat) !== null) break;
    const next = play(board, state, bot(board, cat, r, state.runs.length), maxTries);
    state = next.state;
  }
  const result = resultOf(board, state, maxTries)!;
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

export { cellOf };
