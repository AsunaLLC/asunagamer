/**
 * Difficulty simulation (purrhaps-game-generation skill, depth gate) for range guesses.
 *
 * Fat Cat's difficulty lives in the content: how far a player's gut estimate is from the truth.
 * Each question gets a knowledge gap `sigma`, the spread of gut estimates in powers of ten:
 * 90% of first guesses land within 10^(1.645 sigma) of the answer. These are judgement calls,
 * written down in games/fat-cat/LEVELS.md, not measurements.
 *
 * Every question has its own tries. Bots think on a log scale: a bot believes log10(answer) ~
 * N(gut, belief), minus every range already crossed out, and picks the range (width and place) with
 * the best expected points: a catch is worth its tightness less 20 per earlier miss, a miss keeps a
 * chance on the next try, and a miss on the last try scores 0.
 * - random:  random ranges anywhere from 1 to 1 billion; ignores everything.
 * - naive:   knows nothing (a belief spread over many powers of ten), but plays the ranges well.
 * - skipper: knows as much as strong but skips the risk: always the widest range allowed (10 times)
 *            around its gut, so it rarely misses and scores little.
 * - typical: knows as much as strong but is overconfident (believes it is twice as sure as it is)
 *            and types round numbers.
 * - strong:  knows its own uncertainty and plays the ranges well.
 * - expert:  knows every answer almost exactly (people do know some facts: 88 piano keys) and plays well.
 *
 * Every level and every queued daily is simulated. `pnpm --filter @purrhaps/game-fat-cat test`
 * prints the tables.
 */
import { describe, expect, it } from "vitest";
import {
  addGuess,
  betweenQuestions,
  canTighten,
  lockIn,
  catchPoints,
  current,
  MAX_RATIO,
  nextQuestion,
  triesPerQuestion,
  type Puzzle,
  type Range,
  resultOf,
  type State,
  statusOf,
  triesUsed,
} from "./logic";

const pkg = Object.values(import.meta.glob<{ purrhaps: { maxTries: number } }>("../package.json", { eager: true, import: "default" }))[0]!;
const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 1000;

const levels = Object.values(
  import.meta.glob<{ levels: { name: string; puzzle: Puzzle }[] }>("../../../content/levels/fat-cat.json", { eager: true, import: "default" }),
)[0]!.levels;
const daily = Object.entries(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "fat-cat").map((p) => ({ name: `Daily ${file.split("/").pop()!.slice(0, 16)}`, puzzle: p.puzzle })));

/** Knowledge gap per question, matched on a phrase in the question. Unmatched questions fail the test below. */
const SIGMA: [phrase: string, sigma: number][] = [
  // Level l1: approachable
  ["teeth does an adult cat", 0.12],
  ["metres are there in one mile", 0.06],
  ["member states", 0.08],
  // Level l2: typical
  ["Statue of Liberty", 0.25],
  ["Sydney Harbour Bridge", 0.3],
  ["axis tilted", 0.08],
  // Level l3: hard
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

/**
 * Sim data for days still private: the content repo's sim/fat-cat.json (content/sim/ here), merged
 * into the tables above. It keeps future answers out of this public file. Absent, it adds nothing.
 */
const PRIVATE = Object.values(
  import.meta.glob<{ sigma?: [phrase: string, sigma: number][] }>("../../../content/sim/fat-cat.json", { eager: true, import: "default" }),
)[0];
SIGMA.push(...(PRIVATE?.sigma ?? []));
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

/** Standard normal CDF (Abramowitz and Stegun 7.1.26, error < 2e-7). */
function phi(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** Crossed-out ranges in log10 space, merged and sorted. */
function excluded(guesses: readonly Range[]): [number, number][] {
  const xs = guesses.map(([l, h]) => [Math.log10(l), Math.log10(h)] as [number, number]).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const x of xs) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]);
    else out.push([...x]);
  }
  return out;
}

/** Belief mass on [a, b] (log10), minus whatever is crossed out. */
function mass(a: number, b: number, mu: number, sigma: number, gone: readonly [number, number][]): number {
  const m = (lo: number, hi: number) => (hi > lo ? phi((hi - mu) / sigma) - phi((lo - mu) / sigma) : 0);
  let total = m(a, b);
  for (const [lo, hi] of gone) total -= m(Math.max(a, lo), Math.min(b, hi));
  return Math.max(0, total);
}

const WIDTHS = [1.01, 1.02, 1.1, 1.25, 1.5, 2, 3, 5, MAX_RATIO].map(Math.log10);

/** Rough value of still having another try on this question after a miss. */
const KEEP_GOING = 25;
/** On a question's last try a catch also protects the average from a 0, so it's worth a little more. */
const LAST_TRY_BONUS = 30;

/** The range with the best expected value on this try, given the misses so far and whether it's the last try. */
function bestRange(mu: number, sigma: number, gone: readonly [number, number][], misses: number, last: boolean): [number, number] {
  const starts: number[] = [];
  for (let k = -40; k <= 40; k++) starts.push(mu + (k * 3.5 * sigma) / 40);
  let best: [number, number] = [mu - WIDTHS[WIDTHS.length - 1]! / 2, mu + WIDTHS[WIDTHS.length - 1]! / 2];
  let bestValue = -Infinity;
  for (const w of WIDTHS) {
    const candidates = [...starts.map((s) => s - w / 2), ...gone.flatMap(([lo, hi]) => [hi, lo - w])];
    const points = catchPoints([1, 10 ** w], misses);
    for (const a of candidates) {
      const p = mass(a, a + w, mu, sigma, gone);
      const value = last ? p * (points + LAST_TRY_BONUS) : p * points + (1 - p) * KEEP_GOING;
      if (value > bestValue) [bestValue, best] = [value, [a, a + w]];
    }
  }
  return best;
}

/** Round outward like a person typing a range: two significant figures, never narrower than meant. */
function typedRange([a, b]: [number, number]): Range {
  const down = (x: number) => {
    const e = 10 ** (Math.floor(Math.log10(x)) - 1);
    return Math.floor(x / e) * e;
  };
  const up = (x: number) => {
    const e = 10 ** (Math.floor(Math.log10(x)) - 1);
    return Math.ceil(x / e) * e;
  };
  const low = down(10 ** a);
  const high = Math.min(up(10 ** b), low * MAX_RATIO);
  return [low, high];
}

const exactRange = ([a, b]: [number, number]): Range => {
  const low = 10 ** a;
  return [low, Math.min(10 ** b, low * MAX_RATIO)];
};

interface Ctx {
  answer: number;
  sigma: number;
  guesses: readonly Range[];
  /** This is the question's last try. */
  last: boolean;
}
/** A bot answers one question at a time; it is told the answer only to draw its gut feeling. */
type Bot = (r: Rand) => (ctx: Ctx) => Range;

const randomBot: Bot = (r) => () => {
  const a = 9 * r();
  return exactRange([a, a + r()]);
};

const naiveBot: Bot = (r) => {
  let mu = 0;
  let asked = -1;
  return ({ answer, guesses, last }) => {
    if (asked !== answer) [asked, mu] = [answer, 2 + 5 * r()];
    return exactRange(bestRange(mu, 1.5, excluded(guesses), guesses.length, last));
  };
};

const skipperBot: Bot = (r) => {
  let mu = 0;
  let asked = -1;
  return ({ answer, sigma, guesses }) => {
    if (asked !== answer) [asked, mu] = [answer, Math.log10(answer) + sigma * gauss(r)];
    const w = Math.log10(MAX_RATIO);
    // Centre on the gut, or step past the crossed-out ranges on the side the gut leans to.
    const gone = excluded(guesses);
    const last = gone.find(([lo, hi]) => lo < mu + w / 2 && hi > mu - w / 2);
    if (!last) return exactRange([mu - w / 2, mu + w / 2]);
    return exactRange(mu >= (last[0] + last[1]) / 2 ? [last[1], last[1] + w] : [last[0] - w, last[0]]);
  };
};

function informed(confidence: number, round: boolean, knows?: number): Bot {
  return (r) => {
    let mu = 0;
    let asked = -1;
    return ({ answer, sigma: gap, guesses, last }) => {
      const sigma = knows ?? gap;
      if (asked !== answer) [asked, mu] = [answer, Math.log10(answer) + sigma * gauss(r)];
      const window = bestRange(mu, sigma / confidence, excluded(guesses), guesses.length, last);
      return round ? typedRange(window) : exactRange(window);
    };
  };
}

export const BOTS = {
  random: randomBot,
  naive: naiveBot,
  skipper: skipperBot,
  typical: informed(2, true),
  strong: informed(1, false),
  expert: informed(1, false, 0.0005),
};

type Tier = "purrfect" | "great" | "good" | "cleared" | "missed";
export function simulate(puzzle: Puzzle, bot: Bot, seed: number, maxTries = MAX_TRIES, runs = RUNS) {
  const r = rng(seed);
  const sigmas = puzzle.questions.map((q) => sigmaOf(q.question)!);
  const tiers: Record<Tier, number> = { purrfect: 0, great: 0, good: 0, cleared: 0, missed: 0 };
  const tries: number[] = [];
  const scores: number[] = [];
  let wins = 0;
  for (let i = 0; i < runs; i++) {
    const play = bot(r);
    let state: State = { guesses: [[]] };
    let stuck = 0;
    while (statusOf(state, puzzle, maxTries) === "playing") {
      if (betweenQuestions(state, puzzle, maxTries)) {
        state = nextQuestion(state, puzzle, maxTries);
        continue;
      }
      // These bots bank a catch straight away; tightening is reported separately below.
      if (canTighten(state, puzzle, maxTries)) {
        state = lockIn(state, puzzle, maxTries);
        continue;
      }
      const { index, question, guesses } = current(state, puzzle);
      const last = guesses.length === triesPerQuestion(maxTries) - 1;
      const after = addGuess(state, puzzle, maxTries, play({ answer: question.answer, sigma: sigmas[index]!, guesses, last }));
      // A refused range (inside one already crossed out) costs nothing; a bot that keeps sending one gives up.
      if (after === state && ++stuck > 50) break;
      state = after;
    }
    const result = resultOf(state, puzzle, maxTries) ?? { outcome: "lost" as const, tries: triesUsed(state), score: 0, perfect: false };
    const won = result.outcome === "won";
    if (won) wins++;
    tries.push(result.tries);
    scores.push(result.score);
    tiers[!won ? "missed" : result.perfect || result.score === 100 ? "purrfect" : result.score >= 80 ? "great" : result.score >= 60 ? "good" : "cleared"]++;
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

const PUZZLES = [...levels, ...daily];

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

  it.each(results)("$name: random ranges rarely win", ({ random }) => {
    expect(random.winPct).toBeLessThanOrEqual(10);
  });
  it.each(results)("$name: knowing nothing usually fails", ({ naive }) => {
    expect(naive.winPct).toBeLessThanOrEqual(40);
  });
  // Points-model version of "skipping the core mechanic is clearly worse": always taking the widest
  // range never risks a try, but it scores far less than choosing the width.
  it.each(results)("$name: always playing the widest range is clearly worse", ({ skipper, strong }) => {
    expect(strong.meanScore - skipper.meanScore).toBeGreaterThanOrEqual(25);
  });
  it.each(results)("$name: a strong player clears it with tries to spare", ({ strong }) => {
    // Clearing takes two catches, so a strong player who misses two answers (about 1 run in 30) is Knocked off.
    expect(strong.winPct).toBeGreaterThanOrEqual(95);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
  });
  it.each(results)("$name: results spread across at least three Score tiers", (row) => {
    const bots = [row.naive, row.skipper, row.typical, row.strong];
    const seen = (["purrfect", "great", "good", "cleared", "missed"] as const).filter((t) => bots.some((b) => b[t] >= 2));
    expect(seen.length).toBeGreaterThanOrEqual(3);
  });
  it.each(results)("$name: knowing the answers almost exactly can reach Purrfect", ({ expert }) => {
    expect(expert.purrfect).toBeGreaterThan(0);
  });
  it("levels get harder in order (approachable, typical, hard)", () => {
    const scores = results.slice(0, 3).map((r) => r.typical.meanScore);
    expect(scores[0]).toBeGreaterThan(scores[1]!);
    expect(scores[1]).toBeGreaterThan(scores[2]!);
  });
});
