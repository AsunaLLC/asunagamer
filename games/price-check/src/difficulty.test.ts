/**
 * Difficulty simulation for the levels (content/levels) and the queued daily.
 *
 * Price Check is a knowledge game, so the bots are shoppers with noisy price
 * memory. What they "know" is the latest BLS average price (Nov 2026), or the
 * last published price scaled by food-at-home CPI for discontinued series.
 * The inference is calibration: an older market ("Dec 1995") means prices
 * were lower, and every receipt line shows how much lower. The skipper
 * ignores both; the strong bot uses the date and updates on each receipt.
 * Numbers are recorded in ../LEVELS.md.
 */
import { describe, expect, it } from "vitest";
import { parsePuzzle, type Puzzle } from "./content";
import { summarize } from "./logic";

const RUNS = 500;

// Latest BLS average prices in cents (FRED APU series, Nov 2026 unless noted).
const NOW: Record<string, number> = {
  "Large eggs": 230, "Whole milk": 419, "White bread": 188, "Ice cream": 574, Tomatoes: 253,
  Gasoline: 395, "Chicken breast": 402, "Pork chops": 423, "White potatoes": 96,
  "Navel oranges": 173, // Sep 2026, last published
  "Cheddar cheese": 578, "Potato chips": 673, "Ground coffee": 933,
  "Red Delicious apples": 178, // Oct 2017 $1.315 x food-at-home CPI to Nov 2026
  "Peanut butter": 336, // Dec 2017 $2.48 x food-at-home CPI to Nov 2026
  "Ground beef": 676, "Whole chicken": 201, Bacon: 636, "White flour": 53, Bananas: 65,
};

// Food-at-home CPI (CUUR0000SAF11) for the market's month over Nov 2026.
const LEVEL: Record<string, number> = { "Nov 2026": 1, "Dec 2024": 0.9531, "Dec 2019": 0.7471, "Dec 1995": 0.4645 };

/** How far off a shopper's memory of today's prices is (log scale). */
const MEMORY = 0.15;
/** How far off a strong player's sense of inflation is, for an older market. */
const INFLATION_SENSE = 0.15;
/** How much one item's price moved differently from the rest (coffee doubled). */
const DRIFT = 0.25;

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
const normal = (r: Rand) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

/** A bot sees the puzzle and the prices revealed so far, and names a price in cents. */
type Bot = (puzzle: Puzzle, r: Rand) => (index: number, revealed: number[]) => number;

const level = (p: Puzzle) => LEVEL[p.market.split(" · ")[1] ?? ""] ?? 1;
const memory = (p: Puzzle, r: Rand, sd = MEMORY) => p.items.map((item) => NOW[item.name]! * Math.exp(sd * normal(r)));

/** Knows today's prices (to within `sd`), deflates them for the date, and recalibrates on every receipt line. */
const calibrated = (sd: number): Bot => (p, r) => {
  const known = memory(p, r, sd);
  const older = level(p) < 0.99;
  const priorSd = older ? INFLATION_SENSE : 0.05;
  const prior = Math.log(level(p)) + priorSd * normal(r);
  const obsVar = sd ** 2 + DRIFT ** 2;
  return (i, revealed) => {
    let precision = 1 / priorSd ** 2;
    let sum = prior * precision;
    revealed.forEach((actual, j) => {
      sum += Math.log(actual / known[j]!) / obsVar;
      precision += 1 / obsVar;
    });
    return known[i]! * Math.exp(sum / precision);
  };
};

const bots: Record<string, Bot> = {
  /** Any price from 25 cents to $25, log-uniform. */
  random: (_p, r) => () => 25 * 100 ** r(),
  /** "Groceries are about $3.50." */
  naive: () => () => 350,
  /** Knows today's prices and ignores the date and the receipt. */
  skipper: (p, r) => {
    const known = memory(p, r);
    return (i) => known[i]!;
  },
  /** A decent shopper: today's prices to about ±15%, adjusted for the date and each receipt. */
  typical: calibrated(MEMORY),
  /** Someone who really knows prices: about ±6%. */
  strong: calibrated(0.06),
};

function tier(won: boolean, score: number, perfect: boolean) {
  return !won ? "missed" : perfect || score === 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : "cleared";
}

function simulate(puzzle: Puzzle, bot: Bot, seed: number) {
  const r = rng(seed);
  const prices = puzzle.items.map((i) => i.cents);
  const runs = Array.from({ length: RUNS }, () => {
    const guess = bot(puzzle, r);
    const guesses: number[] = [];
    for (let i = 0; i < prices.length; i++) guesses.push(Math.max(1, Math.round(guess(i, prices.slice(0, i)))));
    return summarize(guesses, prices);
  });
  const means = runs.map((x) => x.mean).sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of runs) {
    const t = tier(x.outcome === "won", x.score, x.perfect);
    tiers[t] = (tiers[t] ?? 0) + 1;
  }
  return {
    winRate: runs.filter((x) => x.outcome === "won").length / RUNS,
    /** Good or better: a score of 60 or more. */
    goodRate: runs.filter((x) => x.outcome === "won" && x.score >= 60).length / RUNS,
    medianAccuracy: means[Math.floor(RUNS / 2)]!,
    perfects: runs.filter((x) => x.perfect).length,
    tiers,
  };
}

const levelFiles = import.meta.glob<{ levels: { id: string; name: string; puzzle: unknown }[] }>(
  "../../../content/levels/price-check.json", { eager: true, import: "default" },
);
const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>(
  "../../../content/daily/*.json", { eager: true, import: "default" },
);
const levels = [
  ...Object.values(levelFiles).flatMap((f) => f.levels.map((l) => [`level ${l.id}: ${l.name}`, parsePuzzle(l.puzzle)] as const)),
  ...Object.values(days).flatMap((d) =>
    d.puzzles.filter((p) => p.game === "price-check").map((p) => [`daily: ${parsePuzzle(p.puzzle).market}`, parsePuzzle(p.puzzle)] as const)),
];

// Seeded by the puzzle's market, so renaming a level doesn't change its numbers.
const simulated = new Map(levels.map(([name, puzzle]) => {
  const seed = [...puzzle.market].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return [name, Object.fromEntries(Object.entries(bots).map(([bot, play], i) => [bot, simulate(puzzle, play, seed + i)]))] as const;
}));

// Over 30% clears it, so a typical shopper always clears; the ramp shows in reaching Good.
it("levels ramp from approachable to hard: a typical shopper reaches Good less often at each level", () => {
  const typical = levels.filter(([name]) => name.startsWith("level ")).map(([name]) => simulated.get(name)!.typical!.goodRate);
  expect(typical).toHaveLength(3);
  for (let i = 1; i < typical.length; i++) expect(typical[i]!).toBeLessThan(typical[i - 1]! - 0.05);
});

describe.each(levels)("difficulty of %s", (name, puzzle) => {
  const results = simulated.get(name)!;
  const { random, naive, skipper, typical, strong } = results as Record<string, ReturnType<typeof simulate>>;
  console.log(name);
  console.table(Object.fromEntries(Object.entries(results).map(([bot, s]) => [bot, { ...s, tiers: JSON.stringify(s.tiers) }])));

  it("every shopper has a known price for every item", () => {
    for (const item of puzzle.items) expect(NOW[item.name], item.name).toBeGreaterThan(0);
  });
  it("random play sits at the chance line: Knocked off at least 9 times in 10", () => expect(random!.winRate).toBeLessThanOrEqual(0.1));
  it("a flat $3.50 guess is never better than Cleared", () => expect(naive!.goodRate).toBe(0));
  it("a shopper who really knows prices is Good or better", () => {
    // Old markets: one item's price moves differently from the rest, so even an expert slips sometimes.
    expect(strong!.goodRate).toBeGreaterThanOrEqual(0.75);
    expect(strong!.medianAccuracy).toBeGreaterThan(70);
  });
  it("a typical shopper is Good or better some days and not others", () => {
    expect(typical!.winRate).toBeGreaterThanOrEqual(0.9);
    expect(typical!.goodRate).toBeGreaterThanOrEqual(0.25);
    expect(typical!.goodRate).toBeLessThanOrEqual(0.95);
  });
  it.runIf(level(puzzle) < 0.9)("an older market punishes ignoring the date and the receipt", () => {
    const fewerWins = strong!.goodRate - skipper!.goodRate >= 0.25;
    const lowerScore = strong!.medianAccuracy - skipper!.medianAccuracy >= 15;
    expect(fewerWins || lowerScore).toBe(true);
  });
  it("results spread across at least three Score tiers", () => {
    expect(new Set(Object.values(results).flatMap((s) => Object.keys(s.tiers))).size).toBeGreaterThanOrEqual(3);
  });
});
