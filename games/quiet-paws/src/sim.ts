/**
 * Bots and a board generator for the difficulty simulations
 * (difficulty.test.ts, levels.test.ts, ladder.test.ts). Not used by the game UI.
 *
 * - random: wanders to the fridge at random (never the same board twice).
 * - straight: never steps away from the fridge; the quietest such route.
 *   This skips the core idea (a detour can be quieter).
 * - greedy: always steps onto the quietest board next to it.
 * - typical: plans the whole route, but misjudges each board's creak by a
 *   couple of points (a person adding up numbers by eye). Three fresh tries.
 * - careful: the same with half the error.
 * - strong: the quietest route.
 */
import { type Board, boardOf, COLS, MAX_CREAK, MAX_ROWS, MIN_ROWS, neighbours, noise, type Puzzle, resultOf, type State, statusOf } from "./logic";
import { detours, quietest, quietestStraight } from "./solver";

export const MAX_TRIES = 3; // keep in step with package.json purrhaps.maxTries

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rand = () => number;
export const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
const between = (lo: number, hi: number, r: Rand) => lo + Math.floor(r() * (hi - lo + 1));

export type Bot = (board: Board, state: State, r: Rand) => number[];

/** A random walk from the cat to the fridge that never reuses a board. */
export function randomRoute(board: Board, r: Rand): number[] {
  for (;;) {
    const route = [board.start];
    const seen = new Set(route);
    for (;;) {
      const head = route.at(-1)!;
      if (head === board.end) return route;
      const options = neighbours(head, board.rows, board.cols).filter((c) => !seen.has(c));
      if (!options.length) break;
      const next = pick(options, r);
      route.push(next);
      seen.add(next);
    }
  }
}

/** Plan on what you saw: every board's creak shifted by up to ±`error`, then sorted into quiet, medium and loud if `glance`. */
function planned(board: Board, error: number, glance: boolean, r: Rand): number[] {
  const seen = board.creak.map((v) => {
    const w = Math.max(0.5, v + (r() * 2 - 1) * error);
    return glance ? (w <= 3.5 ? 1 : w <= 6.5 ? 5 : 9) : w;
  });
  return quietest(seen, board.rows, board.cols, board.start, board.end).route;
}

export const randomBot: Bot = (board, _s, r) => randomRoute(board, r);
export const straightBot: Bot = (board) => quietestStraight(board.creak, board.rows, board.cols, board.start, board.end).route;
export const greedyBot: Bot = (board, _s, r) => {
  const route = [board.start];
  const seen = new Set(route);
  while (route.at(-1) !== board.end) {
    const options = neighbours(route.at(-1)!, board.rows, board.cols).filter((c) => !seen.has(c));
    if (!options.length) return randomRoute(board, r);
    const next = options.includes(board.end) ? board.end : options.reduce((a, b) => (board.creak[b]! < board.creak[a]! ? b : a));
    route.push(next);
    seen.add(next);
  }
  return route;
};
/** Sketch `count` routes from quick glances at the floor, add each one up properly, and submit the quietest. */
function sketches(board: Board, count: number, r: Rand): number[] {
  let best: number[] = [];
  for (let i = 0; i < count; i++) {
    const route = planned(board, i === 0 ? 0 : 1.5, true, r);
    if (!best.length || noise(route, board) < noise(best, board)) best = route;
  }
  return best;
}
/** Typical: sketches three routes by eye each try and submits the quietest of them. */
export const typicalBot: Bot = (board, _s, r) => sketches(board, 3, r);
/** Careful: sketches ten routes by eye each try, adds them all up and submits the quietest. */
export const carefulBot: Bot = (board, _s, r) => sketches(board, 10, r);
export const strongBot: Bot = (board) => board.best;

export interface Stats {
  winRate: number;
  purrfectRate: number;
  meanScore: number;
  meanAccuracy: number;
  tiers: Record<string, number>;
}

const tierOf = (won: boolean, score: number) =>
  !won ? "missed" : score === 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : "cleared";

export function playOnce(board: Board, bot: Bot, r: Rand) {
  const state: State = { tries: [] };
  while (statusOf(state, board, MAX_TRIES) === "playing") state.tries.push(bot(board, state, r));
  return { state, result: resultOf(state, board, MAX_TRIES)! };
}

export function simulate(puzzles: readonly Puzzle[], bot: Bot, seed: number): Stats {
  const r = rng(seed);
  const runs = puzzles.map((p) => {
    const board = boardOf(p);
    const { state, result } = playOnce(board, bot, r);
    const best = Math.min(...state.tries.map((t) => noise(t, board)));
    return { won: result.outcome === "won", score: result.score ?? 0, accuracy: (100 * board.par) / best };
  });
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x.won, x.score)] = (tiers[tierOf(x.won, x.score)] ?? 0) + 1;
  const mean = (f: (x: (typeof runs)[number]) => number) => Math.round((runs.reduce((n, x) => n + f(x), 0) / runs.length) * 10) / 10;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    purrfectRate: runs.filter((x) => x.score === 100).length / runs.length,
    meanScore: mean((x) => x.score),
    meanAccuracy: mean((x) => x.accuracy),
    tiers,
  };
}

/**
 * How much a board rewards real planning: how far short of par the shortcuts
 * fall (straight, greedy, a glance) and how often adding up carefully still
 * misses (near-tie routes). Higher is harder. Deterministic.
 */
export function difficultyOf(p: Puzzle): number {
  const b = boardOf(p);
  const r = rng(7);
  const gap = (bot: Bot, n = 1) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += 1 - b.par / noise(bot(b, { tries: [] }, r), b);
    return sum / n;
  };
  return 3 * gap(straightBot) + gap(greedyBot) + gap(typicalBot, 2) + 2 * gap(carefulBot, 3);
}

/**
 * A board like Mewtex would write: a random floor, then boards changed one at a
 * time, keeping each change that makes the quiet route wind further from the
 * straight one (hill climbing on difficultyOf).
 */
export function generate(r: Rand, rows = between(MIN_ROWS, MAX_ROWS, r), steps = 400): Puzzle {
  const cols = COLS;
  const cat: [number, number] = [rows - 1, between(0, 1, r)];
  const fridge: [number, number] = [between(0, 1, r), between(cols - 2, cols - 1, r)];
  const creaks = Array.from({ length: rows }, () => Array.from({ length: cols }, () => between(1, MAX_CREAK, r)));
  creaks[cat[0]]![cat[1]] = 0;
  creaks[fridge[0]]![fridge[1]] = 0;
  let p: Puzzle = { creaks, cat, fridge };
  let value = difficultyOf(p);
  for (let k = 0; k < steps; k++) {
    const rr = between(0, rows - 1, r);
    const cc = between(0, cols - 1, r);
    if (p.creaks[rr]![cc] === 0) continue;
    const next = { ...p, creaks: p.creaks.map((row) => [...row]) };
    next.creaks[rr]![cc] = between(1, MAX_CREAK, r);
    const v = difficultyOf(next);
    if (v >= value) {
      p = next;
      value = v;
    }
  }
  return p;
}

/** A route whose total lands in lo..hi (depth-first, random order, pruned by the quietest way home). Null if none found. */
export function routeWithin(board: Board, lo: number, hi: number, r: Rand, budget = 300_000): number[] | null {
  const home = board.creak.map((_, u) => quietest(board.creak, board.rows, board.cols, u, board.end).total);
  const path = [board.start];
  const seen = new Set(path);
  let work = 0;
  const go = (total: number): boolean => {
    if (++work > budget) return false;
    const head = path.at(-1)!;
    if (head === board.end) return total >= lo && total <= hi;
    const options = neighbours(head, board.rows, board.cols).filter((c) => !seen.has(c));
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [options[i], options[j]] = [options[j]!, options[i]!];
    }
    for (const c of options) {
      const t = total + board.creak[c]!;
      if (t + home[c]! > hi) continue;
      path.push(c);
      seen.add(c);
      if (go(t)) return true;
      path.pop();
      seen.delete(c);
    }
    return false;
  };
  return go(0) ? [...path] : null;
}
