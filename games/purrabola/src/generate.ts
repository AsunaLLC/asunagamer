/**
 * A puzzle generator for the difficulty simulation and for writing levels.
 * DOM-free and seeded, so runs are reproducible. Not used by the game bundle:
 * every real puzzle comes in the payload.
 */
import { completions, greedyOdds, MAX_HEIGHT, type Puzzle, qualityProblems } from "./logic";

export type Rand = () => number;

/** Small seeded PRNG (mulberry32). */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randInt = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

export function shuffled<T>(xs: readonly T[], r: Rand): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** A random working pattern: a random landing permutation, each throw its shortest or next height. */
export function randomPattern(n: number, r: Rand): number[] {
  const to = shuffled([...Array(n).keys()], r);
  return to.map((t, i) => {
    const d = (t - i + n) % n || n;
    return d + n <= MAX_HEIGHT && r() < 0.35 ? d + n : d;
  });
}

export interface GenOptions {
  beats: [number, number];
  blanks: [number, number];
  decoys: [number, number];
  balls: [number, number];
}

/** What a daily puzzle looks like: 7-9 beats, 5-6 gaps, 1-2 decoys, 3-5 balls. */
export const DAILY: GenOptions = { beats: [7, 9], blanks: [5, 6], decoys: [1, 2], balls: [3, 5] };
/** Daily puzzles keep the plodding odds (`greedyOdds`) at or under this. */
export const DAILY_GREEDY_ODDS = 0.05;

/** A uniquely solvable puzzle drawn from `opts`. */
export function generate(r: Rand, opts: GenOptions = DAILY): Puzzle {
  for (;;) {
    const n = randInt(r, opts.beats[0], opts.beats[1]);
    const pattern = randomPattern(n, r);
    const total = pattern.reduce((a, b) => a + b, 0);
    const balls = total / n;
    if (balls < opts.balls[0] || balls > opts.balls[1]) continue;
    if (new Set(pattern).size < 3) continue;
    const k = Math.min(n - 1, randInt(r, opts.blanks[0], opts.blanks[1]));
    const blanks = new Set(shuffled([...Array(n).keys()], r).slice(0, k));
    const fixed = pattern.map((h, i) => (blanks.has(i) ? null : h));
    const decoys = Array.from({ length: randInt(r, opts.decoys[0], opts.decoys[1]) }, () => randInt(r, 1, MAX_HEIGHT));
    const hand = shuffled([...pattern.filter((_, i) => blanks.has(i)), ...decoys], r);
    const p: Puzzle = { beats: n, fixed, hand, balls };
    if (completions(p, 2).length === 1) return p;
  }
}

/** A daily-grade puzzle: `DAILY` shape, passes `qualityProblems`, plodding works at most 5%. */
export function generateDaily(r: Rand, opts: GenOptions = DAILY, maxOdds = DAILY_GREEDY_ODDS): Puzzle {
  for (;;) {
    const p = generate(r, opts);
    if (greedyOdds(p) <= maxOdds && qualityProblems(p).length === 0) return p;
  }
}
