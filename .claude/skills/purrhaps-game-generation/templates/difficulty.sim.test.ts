/**
 * Difficulty simulation: copy to games/<id>/src/difficulty.test.ts.
 *
 * Bots play the real rules from logic.ts and the test asserts the targets in
 * references/depth-and-difficulty.md. Keep it committed so a rules change
 * can't silently make the game trivial or impossible.
 *
 * Filled in for Tip the Scale as a worked example. On that game the
 * mechanic-skipper check FAILS, which is the point: its per-shape answer
 * feedback lets a bot win without ever weighing. Replace the four bots and
 * the puzzle source for your game.
 */
import { describe, expect, it } from "vitest";
import {
  type Action,
  candidates,
  isValidWeighing,
  type Puzzle,
  resultOf,
  SHAPE_COUNT,
  type State,
  statusOf,
  weigh,
} from "./logic";

const MAX_TRIES = 10; // keep in step with package.json purrhaps.maxTries
const RUNS = 120;

// ---------------------------------------------------------------- helpers

/** Small seeded PRNG so runs are reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

/** Puzzles to test against: today's payload plus generated ones. */
function puzzles(count: number): Puzzle[] {
  const r = rng(1);
  const out: Puzzle[] = [{ weights: [4, 1, 6, 2, 5] }]; // today's payload
  while (out.length < count) {
    const pool = [1, 2, 3, 4, 5, 6];
    const weights = Array.from({ length: SHAPE_COUNT }, () => pool.splice(Math.floor(r() * pool.length), 1)[0]!);
    out.push({ weights });
  }
  return out;
}

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

/** Drive one bot through one puzzle using the real rules. */
function play(puzzle: Puzzle, nextMove: (state: State) => Action, r: Rand): Run {
  const state: State = { actions: [] };
  while (statusOf(state, puzzle, MAX_TRIES) === "playing") state.actions.push(nextMove(state));
  const result = resultOf(state, puzzle, MAX_TRIES)!;
  void r;
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

function summarize(runs: Run[]) {
  const sorted = runs.map((x) => x.tries).sort((a, b) => a - b);
  const tier = (x: Run) =>
    !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    medianTries: sorted[Math.floor(sorted.length / 2)]!,
    medianScore: runs.map((x) => x.score).sort((a, b) => a - b)[Math.floor(runs.length / 2)]!,
    tiers,
  };
}

function simulate(bot: (puzzle: Puzzle, r: Rand) => (state: State) => Action, seed: number) {
  const r = rng(seed);
  return summarize(puzzles(RUNS).map((p) => play(p, bot(p, r), r)));
}

// ------------------------------------------------------------------- bots

/** Random: any legal move. */
const randomBot = (_p: Puzzle, r: Rand) => (): Action => {
  if (r() < 0.5) {
    const pool = [1, 2, 3, 4, 5, 6];
    return { kind: "answer", weights: Array.from({ length: SHAPE_COUNT }, () => pool.splice(Math.floor(r() * pool.length), 1)[0]!) };
  }
  return randomWeighing(r);
};

function randomWeighing(r: Rand): Action {
  for (;;) {
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < SHAPE_COUNT; i++) {
      const x = r();
      if (x < 0.3) left.push(i);
      else if (x < 0.6) right.push(i);
    }
    if (isValidWeighing(left, right)) return { kind: "weigh", left, right };
  }
}

/** Naive: compares shapes one against one in order, then guesses a consistent answer. */
const naiveBot = (_p: Puzzle, r: Rand) => (state: State): Action => {
  const pairs = [[0, 1], [2, 3], [1, 4], [0, 2]] as const;
  const weighed = state.actions.filter((a) => a.kind === "weigh").length;
  const pair = pairs[weighed];
  if (pair) return { kind: "weigh", left: [pair[0]], right: [pair[1]] };
  return { kind: "answer", weights: pick(candidates(state, _p), r) };
};

/** Mechanic-skipper: never weighs; submits answers consistent with earlier marks. */
const skipperBot = (p: Puzzle, r: Rand) => (state: State): Action => ({ kind: "answer", weights: pick(candidates(state, p), r) });

/**
 * Typical: plays like a decent person. Uses the core mechanic, but picks its
 * weighings with no search and answers a little early. Replace with your
 * game's own "careful but imperfect" strategy.
 */
const typicalBot = (p: Puzzle, r: Rand) => (state: State): Action => {
  const left = candidates(state, p);
  if (left.length <= 3) return { kind: "answer", weights: pick(left, r) };
  for (;;) {
    const l = [Math.floor(r() * SHAPE_COUNT)];
    const rr = [Math.floor(r() * SHAPE_COUNT)];
    if (isValidWeighing(l, rr)) return { kind: "weigh", left: l, right: rr };
  }
};

/** Strong: greedy weighing that best splits the remaining candidates, answers when one is left. */
const strongBot = (p: Puzzle) => (state: State): Action => {
  const left = candidates(state, p);
  if (left.length === 1) return { kind: "answer", weights: left[0]! };
  let best: Action | null = null;
  let bestWorst = Infinity;
  for (let mask = 1; mask < 3 ** SHAPE_COUNT; mask++) {
    const l: number[] = [];
    const rr: number[] = [];
    for (let i = 0, m = mask; i < SHAPE_COUNT; i++, m = Math.floor(m / 3)) {
      if (m % 3 === 1) l.push(i);
      else if (m % 3 === 2) rr.push(i);
    }
    if (!isValidWeighing(l, rr)) continue;
    const buckets = new Map<string, number>();
    for (const c of left) {
      const k = weigh(c, l, rr);
      buckets.set(k, (buckets.get(k) ?? 0) + 1);
    }
    const worst = Math.max(...buckets.values());
    if (worst < bestWorst) {
      bestWorst = worst;
      best = { kind: "weigh", left: l, right: rr };
    }
  }
  return best ?? { kind: "answer", weights: left[0]! };
};

// ------------------------------------------------------------- the targets

describe("difficulty", () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const skipper = simulate(skipperBot, 13);
  const typical = simulate(typicalBot, 15);
  const strong = simulate(strongBot, 14);
  console.table({ random, naive, skipper, typical, strong });

  /** Share of runs that reached Good or better. */
  const goodRate = (s: typeof random) => ((s.tiers.good ?? 0) + (s.tiers.great ?? 0) + (s.tiers.purrfect ?? 0)) / RUNS;

  // The chance line (docs/creating-a-game.md, "The score ladder"): random play
  // is Knocked off at least 90% of the time, and the clear line sits just above it.
  it("random play is Knocked off at least 90% of the time", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.1);
  });
  it("the naive heuristic rarely reaches Good", () => {
    expect(goodRate(naive)).toBeLessThanOrEqual(0.4);
  });
  it("the core mechanic is necessary (skipping it is clearly worse)", () => {
    const muchLessWins = strong.winRate - skipper.winRate >= 0.25;
    const muchSlower = skipper.medianTries - strong.medianTries >= 2;
    expect(muchLessWins || muchSlower).toBe(true);
  });
  it("a strong player nearly always wins", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.95);
  });
  // The difficulty gate (depth-and-difficulty.md): a typical player nearly
  // always clears, reaches Good or better 40-70% of the time, and Purrfect is
  // rare. If a bot that remembers everything can't get under 70%, document why
  // and make the tiers earned instead.
  it("a typical player is Knocked off at most 10% of the time", () => {
    expect(typical.winRate).toBeGreaterThanOrEqual(0.9);
  });
  it("a typical player reaches Good or better 40-70% of the time", () => {
    expect(goodRate(typical)).toBeGreaterThanOrEqual(0.4);
    expect(goodRate(typical)).toBeLessThanOrEqual(0.7);
  });
  it("Purrfect is rare for a typical player", () => {
    expect((typical.tiers.purrfect ?? 0) / RUNS).toBeLessThan(0.4);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
