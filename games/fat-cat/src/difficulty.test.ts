/**
 * Difficulty simulation (purrhaps-game-generation skill, depth gate), run on the playtest levels.
 *
 * Fat Cat's difficulty lives in the content: how far a player's gut estimate is from the truth.
 * Each level gets a knowledge gap `sigma`, the spread of gut estimates in powers of ten
 * (0.12 means most first guesses land within about x1.3 of the answer). These are judgement
 * calls, written down in games/fat-cat/PLAYTEST.md, not measurements of real players.
 *
 * - random:  log-uniform guesses from 1 to 1 billion; ignores all feedback.
 * - naive:   knows nothing (a belief spread over many powers of ten); bisects with the arrows only.
 * - skipper: has the level's gut knowledge but ignores the arrows and colours (fresh gut guess each time).
 * - typical: gut first guess, then bisects its belief with the arrows only, typing round numbers (2 significant figures).
 * - strong:  gut first guess, then bisects its belief with the arrows and the 5% / 25% bands, exact numbers.
 *
 * Results go in games/fat-cat/PLAYTEST.md (`pnpm --filter @purrhaps/game-fat-cat test` prints the table).
 */
import { describe, expect, it } from "vitest";
import { judge, type Puzzle, resultOf, type State, statusOf } from "./logic";

const MAX_TRIES = 6; // keep in step with package.json purrhaps.maxTries
const RUNS = 2000;

const files = import.meta.glob<{ levels: { name: string; puzzle: Puzzle }[] }>("../../../content/playtest/fat-cat.json", {
  eager: true,
  import: "default",
});
const LEVELS = Object.values(files)[0]!.levels;

/**
 * Knowledge gap per level, in powers of ten: 90% of first guesses land within 10^(1.645 sigma) of the answer.
 * Cat teeth 19-47, Lady Liberty 36-240 m, Trans-Siberian 2,500-35,000 km. At 0.4 (hard level, 2,000-44,000 km)
 * even the strong bot drops to 98.7%: about the widest gap six paws can fairly cover.
 */
const SIGMA: Record<string, number> = { "Cat teeth": 0.12, "Lady Liberty": 0.25, "Trans-Siberian": 0.35 };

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
function gauss(r: Rand): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}
/** A gut estimate: the truth times 10^(sigma * N(0, 1)). */
const gut = (answer: number, sigma: number, r: Rand) => answer * 10 ** (sigma * gauss(r));

/** Round like a person typing a number, keeping it strictly inside (lo, hi) when it can. */
function typed(x: number, lo: number, hi: number): number {
  for (const figures of [2, 3, 4]) {
    const n = Number(x.toPrecision(figures));
    if (n > lo && n < hi) return n;
  }
  return x;
}

/** What the feedback so far says about the answer: an open range (lo, hi]. */
function feasible(state: State, answer: number, useBands: boolean): { lo: number; hi: number } {
  let lo = 0;
  let hi = Infinity;
  for (const g of state.guesses) {
    const { mark, direction } = judge(g, answer);
    if (direction === "higher") {
      lo = Math.max(lo, useBands && mark === "miss" ? g / 0.75 : g);
      if (useBands && mark === "near") hi = Math.min(hi, g / 0.75);
    } else if (direction === "lower") {
      hi = Math.min(hi, useBands && mark === "miss" ? g / 1.25 : g);
      if (useBands && mark === "near") lo = Math.max(lo, g / 1.25);
    }
  }
  return { lo, hi };
}

/** Standard normal CDF (Abramowitz and Stegun 7.1.26, error < 2e-7). */
function phi(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/**
 * The bot believes log10(answer) ~ N(log10(center), sigma). Its next guess is the median of that belief,
 * cut down to what the feedback still allows: Bayesian bisection, which steps out sensibly when the gut was wrong.
 */
function posteriorMedian(state: State, answer: number, center: number, sigma: number, useBands: boolean) {
  const f = feasible(state, answer, useBands);
  const mu = Math.log10(center);
  const a = f.lo > 0 ? (Math.log10(f.lo) - mu) / sigma : -Infinity;
  const b = f.hi < Infinity ? (Math.log10(f.hi) - mu) / sigma : Infinity;
  const pa = a === -Infinity ? 0 : phi(a);
  const pb = b === Infinity ? 1 : phi(b);
  let guess: number;
  if (pb - pa < 1e-9) {
    // Far out in the tail: the belief says nothing useful, so bisect what's left in log space.
    guess = f.hi === Infinity ? f.lo * 10 ** sigma : f.lo === 0 ? f.hi / 10 ** sigma : Math.sqrt(f.lo * f.hi);
  } else {
    const target = (pa + pb) / 2;
    let lo = Math.max(a, -12);
    let hi = Math.min(b, 12);
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (phi(mid) < target) lo = mid;
      else hi = mid;
    }
    guess = 10 ** (mu + sigma * ((lo + hi) / 2));
  }
  return { guess, lo: f.lo, hi: f.hi };
}

type Bot = (puzzle: Puzzle, sigma: number, r: Rand) => (state: State) => number;

const randomBot: Bot = (_p, _s, r) => () => 10 ** (9 * r());

const naiveBot: Bot = (p, _s, r) => {
  // No idea at all: a flat belief over many powers of ten centred somewhere between 100 and 10 million.
  const center = 10 ** (2 + 5 * r());
  return (state) => {
    const { guess, lo, hi } = posteriorMedian(state, p.answer, center, 3, false);
    return typed(guess, lo, hi);
  };
};

const skipperBot: Bot = (p, sigma, r) => () => typed(gut(p.answer, sigma, r), 0, Infinity);

function informed(useBands: boolean, round: boolean): Bot {
  return (p, sigma, r) => {
    const first = gut(p.answer, sigma, r);
    return (state) => {
      if (state.guesses.length === 0) return round ? typed(first, 0, Infinity) : first;
      const { guess, lo, hi } = posteriorMedian(state, p.answer, first, sigma, useBands);
      return round ? typed(guess, lo, hi) : guess;
    };
  };
}

const BOTS = { random: randomBot, naive: naiveBot, skipper: skipperBot, typical: informed(false, true), strong: informed(true, false) };

type Tier = "purrfect" | "great" | "good" | "cleared" | "missed";
function simulate(puzzle: Puzzle, sigma: number, bot: Bot, seed: number) {
  const r = rng(seed);
  const tiers: Record<Tier, number> = { purrfect: 0, great: 0, good: 0, cleared: 0, missed: 0 };
  const tries: number[] = [];
  const scores: number[] = [];
  let wins = 0;
  for (let i = 0; i < RUNS; i++) {
    const next = bot(puzzle, sigma, r);
    const state: State = { guesses: [] };
    while (statusOf(state, puzzle, MAX_TRIES) === "playing") state.guesses.push(next(state));
    const result = resultOf(state, puzzle, MAX_TRIES)!;
    const won = result.outcome === "won";
    if (won) wins++;
    tries.push(result.tries);
    scores.push(result.score);
    tiers[!won ? "missed" : result.perfect ? "purrfect" : result.score >= 80 ? "great" : result.score >= 60 ? "good" : "cleared"]++;
  }
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const pct = (n: number) => Math.round((n / RUNS) * 1000) / 10;
  return {
    winPct: pct(wins),
    medianTries: median(tries),
    meanScore: Math.round(scores.reduce((a, b) => a + b, 0) / RUNS),
    purrfect: pct(tiers.purrfect),
    great: pct(tiers.great),
    good: pct(tiers.good),
    cleared: pct(tiers.cleared),
    missed: pct(tiers.missed),
  };
}

describe("playtest level difficulty", () => {
  const results = LEVELS.map((level, i) => {
    const sigma = SIGMA[level.name]!;
    const rows = Object.fromEntries(Object.entries(BOTS).map(([name, bot], j) => [name, simulate(level.puzzle, sigma, bot, 100 * i + j + 1)]));
    console.log(`\n${level.name} (answer ${level.puzzle.answer} ${level.puzzle.unit}, sigma ${sigma})`);
    console.table(rows);
    return { name: level.name, sigma, ...rows } as { name: string; sigma: number } & Record<keyof typeof BOTS, ReturnType<typeof simulate>>;
  });

  it("has a knowledge gap for every level", () => {
    for (const level of LEVELS) expect(SIGMA[level.name]).toBeTypeOf("number");
  });
  it.each(results)("$name: random play rarely wins", ({ random }) => {
    expect(random.winPct).toBeLessThanOrEqual(5);
  });
  it.each(results)("$name: ignoring the arrows and colours is clearly worse", ({ skipper, strong }) => {
    expect(strong.winPct - skipper.winPct).toBeGreaterThanOrEqual(25);
  });
  it.each(results)("$name: a strong player wins with lives to spare and sometimes Purrfect", ({ strong }) => {
    expect(strong.winPct).toBeGreaterThanOrEqual(99);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.purrfect).toBeGreaterThan(0);
  });
  it.each(results)("$name: typical results spread across at least three Score tiers", ({ typical }) => {
    const seen = (["purrfect", "great", "good", "cleared", "missed"] as const).filter((t) => typical[t] >= 2);
    expect(seen.length).toBeGreaterThanOrEqual(3);
  });
  it("levels get harder in order (approachable, typical, hard)", () => {
    const scores = results.map((r) => r.typical.meanScore);
    expect(scores[0]).toBeGreaterThan(scores[1]!);
    expect(scores[1]).toBeGreaterThan(scores[2]!);
  });
});
