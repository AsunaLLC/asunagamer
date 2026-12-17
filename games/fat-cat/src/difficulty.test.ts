/**
 * Difficulty simulation (purrhaps-game-generation skill, depth gate) for the three-question puzzle.
 *
 * Fat Cat's difficulty lives in the content: how far a player's gut estimate is from the truth.
 * Each question gets a knowledge gap `sigma`, the spread of gut estimates in powers of ten:
 * 90% of first guesses land within 10^(1.645 sigma) of the answer (0.12 is about x1.6 either way).
 * These are judgement calls, written down in games/fat-cat/PLAYTEST.md, not measurements.
 *
 * Bots answer the three questions in order from one shared pool of tries:
 * - random:  log-uniform guesses from 1 to 1 billion; ignores all feedback.
 * - naive:   knows nothing (a belief spread over many powers of ten); bisects with the arrows only.
 * - skipper: has the gut knowledge but ignores the arrows and colours (a fresh gut guess each time).
 * - typical: gut first guess, then bisects its belief with the arrows only, typing round numbers.
 * - strong:  gut first guess, then bisects its belief with the arrows and the 5% / 25% bands.
 *
 * Every playtest level and every queued daily is simulated. `pnpm --filter @purrhaps/game-fat-cat test`
 * prints the tables.
 */
import { describe, expect, it } from "vitest";
import { addGuess, current, judge, nextQuestion, type Puzzle, betweenQuestions, resultOf, type State, statusOf } from "./logic";

const pkg = Object.values(import.meta.glob<{ purrhaps: { maxTries: number } }>("../package.json", { eager: true, import: "default" }))[0]!;
const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 2000;

const playtest = Object.values(
  import.meta.glob<{ levels: { name: string; puzzle: Puzzle }[] }>("../../../content/playtest/fat-cat.json", { eager: true, import: "default" }),
)[0]!.levels;
const daily = Object.entries(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "fat-cat").map((p) => ({ name: `Daily ${file.split("/").pop()!.slice(0, 16)}`, puzzle: p.puzzle })));

/** Knowledge gap per question, matched on a phrase in the question. Unmatched questions fail the test below. */
const SIGMA: [phrase: string, sigma: number][] = [
  // Playtest: approachable
  ["teeth does an adult cat", 0.12],
  ["metres are there in one mile", 0.06],
  ["member states", 0.08],
  // Playtest: typical
  ["Statue of Liberty", 0.25],
  ["Sydney Harbour Bridge", 0.3],
  ["axis tilted", 0.08],
  // Playtest: hard
  ["Trans-Siberian", 0.35],
  ["Earth from the Sun", 0.3],
  ["light travel", 0.12],
  // Queued dailies
  ["Moon from Earth", 0.3],
  ["Burj Khalifa", 0.15],
  ["piano", 0.06],
  ["Mount Everest", 0.08],
  ["Channel Tunnel", 0.25],
  ["bones", 0.12],
  ["Golden Gate", 0.3],
  ["Mars take to orbit", 0.15],
  ["marathon", 0.04],
];
const sigmaOf = (question: string) => SIGMA.find(([phrase]) => question.includes(phrase))?.[1];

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

/** What the feedback so far says about the answer: an open range (lo, hi). */
function feasible(guesses: readonly number[], answer: number, useBands: boolean): { lo: number; hi: number } {
  let lo = 0;
  let hi = Infinity;
  for (const g of guesses) {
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
function posteriorMedian(guesses: readonly number[], answer: number, center: number, sigma: number, useBands: boolean) {
  const f = feasible(guesses, answer, useBands);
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

/** A bot answers one question at a time: it's told the question's answer only to look up feedback. */
type Bot = (answer: number, sigma: number, r: Rand) => (guesses: readonly number[]) => number;

const randomBot: Bot = (_a, _s, r) => () => 10 ** (9 * r());

const naiveBot: Bot = (answer, _s, r) => {
  const center = 10 ** (2 + 5 * r());
  return (guesses) => {
    const { guess, lo, hi } = posteriorMedian(guesses, answer, center, 3, false);
    return typed(guess, lo, hi);
  };
};

const skipperBot: Bot = (answer, sigma, r) => () => typed(gut(answer, sigma, r), 0, Infinity);

function informed(useBands: boolean, round: boolean): Bot {
  return (answer, sigma, r) => {
    const first = gut(answer, sigma, r);
    return (guesses) => {
      if (guesses.length === 0) return round ? typed(first, 0, Infinity) : first;
      const { guess, lo, hi } = posteriorMedian(guesses, answer, first, sigma, useBands);
      return round ? typed(guess, lo, hi) : guess;
    };
  };
}

export const BOTS = { random: randomBot, naive: naiveBot, skipper: skipperBot, typical: informed(false, true), strong: informed(true, false) };

type Tier = "purrfect" | "great" | "good" | "cleared" | "missed";
export function simulate(puzzle: Puzzle, bot: Bot, seed: number, maxTries = MAX_TRIES, runs = RUNS) {
  const r = rng(seed);
  const sigmas = puzzle.questions.map((q) => sigmaOf(q.question)!);
  const tiers: Record<Tier, number> = { purrfect: 0, great: 0, good: 0, cleared: 0, missed: 0 };
  const tries: number[] = [];
  const scores: number[] = [];
  let wins = 0;
  for (let i = 0; i < runs; i++) {
    const players = puzzle.questions.map((q, j) => bot(q.answer, sigmas[j]!, r));
    let state: State = { guesses: [[]] };
    while (statusOf(state, puzzle, maxTries) === "playing") {
      if (betweenQuestions(state, puzzle, maxTries)) {
        state = nextQuestion(state, puzzle, maxTries);
        continue;
      }
      const { index, guesses } = current(state, puzzle);
      state = addGuess(state, puzzle, maxTries, players[index]!(guesses));
    }
    const result = resultOf(state, puzzle, maxTries)!;
    const won = result.outcome === "won";
    if (won) wins++;
    tries.push(result.tries);
    scores.push(result.score);
    tiers[!won ? "missed" : result.perfect ? "purrfect" : result.score >= 80 ? "great" : result.score >= 60 ? "good" : "cleared"]++;
  }
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const pct = (n: number) => Math.round((n / runs) * 1000) / 10;
  return {
    winPct: pct(wins),
    medianTries: median(tries),
    meanScore: Math.round(scores.reduce((a, b) => a + b, 0) / runs),
    purrfect: pct(tiers.purrfect),
    great: pct(tiers.great),
    good: pct(tiers.good),
    cleared: pct(tiers.cleared),
    missed: pct(tiers.missed),
  };
}

const PUZZLES = [...playtest, ...daily];

describe("difficulty", () => {
  it("has a knowledge gap for every question", () => {
    for (const { puzzle } of PUZZLES) for (const q of puzzle.questions) expect(sigmaOf(q.question), q.question).toBeTypeOf("number");
  });

  const results = PUZZLES.map(({ name, puzzle }, i) => {
    const rows = Object.fromEntries(Object.entries(BOTS).map(([bot, play], j) => [bot, simulate(puzzle, play, 100 * i + j + 1)]));
    console.log(`\n${name}: ${puzzle.questions.map((q) => `${q.answer} ${q.unit}`).join(", ")} (${MAX_TRIES} tries)`);
    console.table(rows);
    return { name, ...rows } as { name: string } & Record<keyof typeof BOTS, ReturnType<typeof simulate>>;
  });

  it.each(results)("$name: random play never wins", ({ random }) => {
    expect(random.winPct).toBeLessThanOrEqual(5);
  });
  it.each(results)("$name: the naive heuristic usually fails", ({ naive }) => {
    expect(naive.winPct).toBeLessThanOrEqual(40);
  });
  it.each(results)("$name: ignoring the arrows and colours is clearly worse", ({ skipper, strong }) => {
    expect(strong.winPct - skipper.winPct).toBeGreaterThanOrEqual(25);
  });
  it.each(results)("$name: a strong player wins with tries to spare and sometimes Purrfect", ({ strong }) => {
    expect(strong.winPct).toBeGreaterThanOrEqual(99);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.purrfect).toBeGreaterThan(0);
  });
  it.each(results)("$name: typical results spread across at least three Score tiers", ({ typical }) => {
    const seen = (["purrfect", "great", "good", "cleared", "missed"] as const).filter((t) => typical[t] >= 2);
    expect(seen.length).toBeGreaterThanOrEqual(3);
  });
  it("playtest levels get harder in order (approachable, typical, hard)", () => {
    const scores = results.slice(0, 3).map((r) => r.typical.meanScore);
    expect(scores[0]).toBeGreaterThan(scores[1]!);
    expect(scores[1]).toBeGreaterThan(scores[2]!);
  });
});
