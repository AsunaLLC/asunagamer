/**
 * Bots and a puzzle generator for Furlcrum's difficulty and ladder tests. DOM-free and test-only.
 *
 * Every bot plays the real rules from logic.ts. A "move" is what a player can do between checks:
 * swap two cats' seats, or slide a cat to an empty seat.
 */
import { seeded } from "@purrhaps/play/testing";
import { qualityProblems } from "./content";
import {
  allSeatings,
  check,
  emptySeating,
  lever,
  type Puzzle,
  resultOf,
  SEAT_COUNT,
  type Seating,
  type State,
  statusOf,
  tilt,
  toSeating,
} from "./logic";

export type Rand = () => number;
export const rng = seeded;
const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

/** Every seating one move away. */
export function neighbours(s: Seating): Seating[] {
  const out: Seating[] = [];
  for (let a = 0; a < SEAT_COUNT; a++) {
    for (let b = a + 1; b < SEAT_COUNT; b++) {
      if (s[a] === null && s[b] === null) continue;
      const t = [...s];
      [t[a], t[b]] = [t[b]!, t[a]!];
      out.push(t);
    }
  }
  return out;
}

/** A person's first try: heaviest cat first, each onto the free seat that keeps it most level, sometimes a near pick instead. */
export function noisyGreedy(p: Puzzle, r: Rand, noise: number): Seating {
  const order = p.weights.map((_, i) => i).sort((a, b) => p.weights[b]! - p.weights[a]! || r() - 0.5);
  const seats = emptySeating();
  let t = 0;
  for (const cat of order) {
    const options = [];
    for (let s = 0; s < SEAT_COUNT; s++) if (seats[s] === null) options.push({ s, v: Math.abs(t + p.weights[cat]! * lever(s)) + r() * 0.1 });
    options.sort((a, b) => a.v - b.v);
    const chosen = r() < noise ? pick(options.slice(0, 3), r) : options[0]!;
    seats[chosen.s] = cat;
    t += p.weights[cat]! * lever(chosen.s);
  }
  return seats;
}

/** A bot looks at the state and says where the cats sit for the next check. */
export type Bot = (p: Puzzle, r: Rand) => (state: State) => Seating;

export interface Run {
  won: boolean;
  checks: number;
  score: number;
  perfect: boolean;
}

/** Drive one bot through one puzzle with the real rules. A seating already checked is nudged to a fresh one. */
export function play(p: Puzzle, bot: Bot, r: Rand, maxTries: number): { run: Run; state: State } {
  const next = bot(p, r);
  let state: State = { seats: emptySeating(), checks: [] };
  while (statusOf(state, p, maxTries) === "playing") {
    let seats = next(state);
    let after = check({ seats, checks: state.checks }, p, maxTries);
    while (after.checks.length === state.checks.length) {
      seats = pick(neighbours(seats), r);
      after = check({ seats, checks: state.checks }, p, maxTries);
    }
    state = after;
  }
  const result = resultOf(state, p, maxTries);
  return { run: { won: result.outcome === "won", checks: state.checks.length, score: result.score ?? 0, perfect: !!result.perfect }, state };
}

const last = (state: State): Seating | null => {
  const c = state.checks.at(-1);
  return c ? toSeating(c) : null;
};

/** Random: any seating. */
export const randomBot: Bot = (p, r) => () => toSeating(pick(allSeatings(p.weights.length), r));

/** Naive: a fresh "keep it level" first try every check, never working from what the last check said. */
export const naiveBot: Bot = (p, r) => () => noisyGreedy(p, r, 0.7);

/**
 * Mechanic-skipper: ignores how far out a cat sits. It splits the cats into two sides of (nearly)
 * equal weight and seats them anywhere on their side, then tries another split.
 */
export const skipperBot: Bot = (p, r) => () => {
  const n = p.weights.length;
  let best: number[] = [];
  let bestGap = Infinity;
  for (let mask = 0; mask < 1 << n; mask++) {
    const left = [...Array(n).keys()].filter((i) => mask & (1 << i));
    if (left.length > 3 || n - left.length > 3) continue;
    const lw = left.reduce((a, i) => a + p.weights[i]!, 0);
    const gap = Math.abs(2 * lw - p.weights.reduce((a, b) => a + b, 0)) + r() * 0.9;
    if (gap < bestGap) {
      bestGap = gap;
      best = left;
    }
  }
  const seats = emptySeating();
  const shuffle = (xs: number[]) => xs.map((x) => ({ x, k: r() })).sort((a, b) => a.k - b.k).map((o) => o.x);
  const leftSeats = shuffle([0, 1, 2]);
  const rightSeats = shuffle([3, 4, 5]);
  for (let i = 0; i < n; i++) seats[best.includes(i) ? leftSeats.pop()! : rightSeats.pop()!] = i;
  return seats;
};

/**
 * Typical: a decent, unhurried person. Starts from a "keep it level" first try, then thinks one move
 * ahead before each check: always spots a single swap that balances it, spots a two-swap fix half
 * the time, otherwise makes the swap that leaves it most level, and starts over with a new first
 * try when no swap helps. Exhaustive within one move, so it is stronger than most people.
 */
export const typicalBot: Bot = (p, r) => {
  let seats: Seating | null = null;
  const step = (s: Seating): Seating => {
    const ns = neighbours(s);
    const exact = ns.filter((m) => tilt(p, m) === 0);
    if (exact.length) return pick(exact, r);
    if (r() < 0.5) for (const m of ns) if (neighbours(m).some((x) => tilt(p, x) === 0)) return m;
    const now = Math.abs(tilt(p, s));
    let bestAbs = Infinity;
    let best: Seating[] = [];
    for (const m of ns) {
      const v = Math.abs(tilt(p, m));
      if (v < bestAbs) [bestAbs, best] = [v, [m]];
      else if (v === bestAbs) best.push(m);
    }
    return bestAbs >= now ? noisyGreedy(p, r, 1) : pick(best, r);
  };
  return (state) => {
    seats = last(state) ? step(last(state)!) : noisyGreedy(p, r, 0.5);
    if (tilt(p, seats) !== 0) seats = step(seats);
    return seats;
  };
};

/** Strong: solves it before the first check. */
export const strongBot: Bot = (p) => () => toSeating(allSeatings(p.weights.length).find((s) => tilt(p, toSeating(s)) === 0)!);

/** Puzzles the way Mewtex writes them: 5 or 6 cats weighing 1 to 12 that pass the quality gate. */
export function generatePuzzles(count: number, seed: number): Puzzle[] {
  const r = rng(seed);
  const out: Puzzle[] = [];
  while (out.length < count) {
    const n = r() < 0.5 ? 5 : 6;
    const weights = Array.from({ length: n }, () => 1 + Math.floor(r() * 12));
    const p = { weights };
    try {
      if (!allSeatings(n).some((s) => tilt(p, toSeating(s)) === 0)) continue;
    } catch {
      continue;
    }
    if (qualityProblems(p).length === 0) out.push(p);
  }
  return out;
}
