/**
 * Bot players for difficulty simulations. DOM-free and never imported by the
 * game bundle; `difficulty.test.ts` drives them against the real rules.
 *
 * Knowledge model: the target and the three shown cards are known exactly.
 * For each hidden card a bot draws how well it knows it (KNOWLEDGE, a
 * log-normal spread) and a guess v * exp(spread * z), which it treats as a
 * Gaussian belief with that spread.
 * Bots differ in how they use the measured totals:
 * - random: any stack it hasn't measured;
 * - naive: trusts its guesses, measures the stack whose guessed total is
 *   closest, then the next closest, never learning from a total;
 * - skipper: learns from the latest total only, never from the difference
 *   between two measures (it forgets earlier ones);
 * - typical: after each measure blames the miss on that stack's cards, in
 *   proportion to how unsure it was of each, but doesn't track how totals
 *   relate (no covariance), and goes for the closest-looking stack;
 * - strong: exact Gaussian conditioning on every total, and measures the
 *   stack most likely to land in the band.
 */
import { ALL_STACKS, CARD_COUNT, isHit, type Puzzle, resultOf, type Stack, type State, statusOf, TOLERANCE } from "./logic";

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

export function gauss(r: Rand): number {
  const u = Math.max(1e-12, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

/** How well a player knows a hidden card: log-normal spread of their guess (familiar or vague). Shown cards are known exactly. */
export const KNOWLEDGE = [0.25, 0.45] as const;
/**
 * How much less a bot knows than the strong player (its spreads are scaled by
 * this). The typical player knows a little less; every other bot knows as much
 * as the strong one, so the comparison isolates how they use the totals.
 */
export const SHARPNESS: Record<keyof typeof BOTS, number> = { random: 1, naive: 1, skipper: 1, typical: 1.2, strong: 1 };

export interface Belief {
  mean: number[];
  /** Covariance, row-major CARD_COUNT x CARD_COUNT. */
  cov: number[];
}

export function priorBelief(puzzle: Puzzle, r: Rand, sharpness = 1): Belief {
  const mean: number[] = [];
  const cov = Array<number>(CARD_COUNT * CARD_COUNT).fill(0);
  puzzle.cards.forEach((c, i) => {
    if (c.shown) {
      mean.push(c.value);
      return;
    }
    const spread = KNOWLEDGE[Math.floor(r() * KNOWLEDGE.length)]! * sharpness;
    const guess = c.value * Math.exp(spread * gauss(r));
    mean.push(guess);
    cov[i * CARD_COUNT + i] = (spread * guess) ** 2;
  });
  return { mean, cov };
}

const bits = (s: Stack): number[] => Array.from({ length: CARD_COUNT }, (_, i) => ((s >> i) & 1 ? 1 : 0));

/** Exact Gaussian conditioning on "the cards in `stack` total `total`". */
export function condition(b: Belief, stack: Stack, total: number): Belief {
  const a = bits(stack);
  const n = CARD_COUNT;
  const sa = Array.from({ length: n }, (_, i) => a.reduce((s, aj, j) => s + b.cov[i * n + j]! * aj, 0));
  const denom = a.reduce((s, ai, i) => s + ai * sa[i]!, 0);
  if (denom <= 1e-12) return b;
  const resid = total - a.reduce((s, ai, i) => s + ai * b.mean[i]!, 0);
  const mean = b.mean.map((m, i) => m + (sa[i]! * resid) / denom);
  const cov = b.cov.map((c, k) => c - (sa[Math.floor(k / n)]! * sa[k % n]!) / denom);
  return { mean, cov };
}

/** Blame the miss on the stack's cards in proportion to their variance, ignoring covariance. */
export function blame(b: Belief, stack: Stack, total: number): Belief {
  const n = CARD_COUNT;
  const a = bits(stack);
  const vars = b.mean.map((_, i) => b.cov[i * n + i]!);
  const denom = a.reduce((s, ai, i) => s + ai * vars[i]!, 0);
  if (denom <= 1e-12) return b;
  const resid = total - a.reduce((s, ai, i) => s + ai * b.mean[i]!, 0);
  const mean = b.mean.map((m, i) => (a[i] ? m + (vars[i]! * resid) / denom : m));
  const cov = Array<number>(n * n).fill(0);
  vars.forEach((v, i) => (cov[i * n + i] = a[i] ? (v * (denom - v)) / denom : v));
  return { mean, cov };
}

const PHI = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}

export function stackMean(b: Belief, s: Stack): number {
  let m = 0;
  for (let i = 0; i < CARD_COUNT; i++) if (s & (1 << i)) m += b.mean[i]!;
  return m;
}

function stackVar(b: Belief, s: Stack): number {
  let v = 0;
  for (let i = 0; i < CARD_COUNT; i++) {
    if (!(s & (1 << i))) continue;
    for (let j = 0; j < CARD_COUNT; j++) if (s & (1 << j)) v += b.cov[i * CARD_COUNT + j]!;
  }
  return Math.max(0, v);
}

/** Chance the stack lands in the band, under the belief. */
export function hitChance(b: Belief, s: Stack, target: number): number {
  const m = stackMean(b, s);
  const sd = Math.sqrt(stackVar(b, s));
  const lo = target * (1 - TOLERANCE);
  const hi = target * (1 + TOLERANCE);
  if (sd < 1e-9) return m >= lo && m <= hi ? 1 : 0;
  return PHI((hi - m) / sd) - PHI((lo - m) / sd);
}

export type Bot = (puzzle: Puzzle, measured: { stack: Stack; total: number }[], prior: Belief, r: Rand) => Stack;

const untried = (measured: { stack: Stack }[]) => {
  const done = new Set(measured.map((m) => m.stack));
  const out: Stack[] = [];
  for (let s = 1; s <= ALL_STACKS; s++) if (!done.has(s)) out.push(s);
  return out;
};

const closest = (b: Belief, options: Stack[], target: number) =>
  options.reduce((best, s) => (Math.abs(stackMean(b, s) - target) < Math.abs(stackMean(b, best) - target) ? s : best));

const likeliest = (b: Belief, options: Stack[], target: number) =>
  options.reduce(
    (best, s) => {
      const p = hitChance(b, s, target);
      return p > best.p ? { s, p } : best;
    },
    { s: options[0]!, p: -1 },
  ).s;

export const BOTS: Record<"random" | "naive" | "skipper" | "typical" | "strong", Bot> = {
  random: (_p, measured, _b, r) => {
    const options = untried(measured);
    return options[Math.floor(r() * options.length)]!;
  },
  naive: (p, measured, prior) => closest(prior, untried(measured), p.target.value),
  skipper: (p, measured, prior) => {
    const last = measured.at(-1);
    const b = last ? condition(prior, last.stack, last.total) : prior;
    return likeliest(b, untried(measured), p.target.value);
  },
  typical: (p, measured, prior) => {
    const b = measured.reduce((acc, m) => blame(acc, m.stack, m.total), prior);
    return closest(b, untried(measured), p.target.value);
  },
  strong: (p, measured, prior) => {
    const b = measured.reduce((acc, m) => condition(acc, m.stack, m.total), prior);
    return likeliest(b, untried(measured), p.target.value);
  },
};

export interface Summary {
  winRate: number;
  medianTries: number;
  medianScore: number;
  perfectRate: number;
  tiers: Record<string, number>;
}

export function tierOf(outcome: "won" | "lost", score: number, perfect: boolean): string {
  if (outcome === "lost") return "missed";
  if (perfect || score === 100) return "purrfect";
  return score >= 80 ? "great" : score >= 60 ? "good" : "cleared";
}

export type BotName = keyof typeof BOTS;

/** Play one game: the bot measures until it wins or runs out. */
export function playOnce(puzzle: Puzzle, name: BotName, r: Rand, maxTries: number): State {
  const bot = BOTS[name];
  const prior = priorBelief(puzzle, r, SHARPNESS[name]);
  const state: State = { measures: [] };
  const measured: { stack: Stack; total: number }[] = [];
  while (statusOf(state, puzzle, maxTries) === "playing") {
    const s = bot(puzzle, measured, prior, r);
    state.measures.push(s);
    let total = 0;
    for (let i = 0; i < CARD_COUNT; i++) if (s & (1 << i)) total += puzzle.cards[i]!.value;
    measured.push({ stack: s, total });
    if (isHit(puzzle, s)) break;
  }
  return state;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};

export function simulate(puzzle: Puzzle, name: BotName, runs: number, seed: number, maxTries: number): Summary {
  const r = rng(seed);
  const tiers: Record<string, number> = {};
  let wins = 0;
  let perfects = 0;
  const tries: number[] = [];
  const scores: number[] = [];
  for (let k = 0; k < runs; k++) {
    const state = playOnce(puzzle, name, r, maxTries);
    const res = resultOf(state, puzzle, maxTries);
    const tier = tierOf(res.outcome, res.score!, res.perfect!);
    tiers[tier] = (tiers[tier] ?? 0) + 1;
    if (res.outcome === "won") {
      wins++;
      tries.push(state.measures.length);
    } else tries.push(maxTries + 1);
    if (res.perfect) perfects++;
    scores.push(res.score!);
  }
  return { winRate: wins / runs, medianTries: median(tries), medianScore: median(scores), perfectRate: perfects / runs, tiers };
}
