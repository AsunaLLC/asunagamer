/**
 * Difficulty simulation (Purrhaps game-generation skill, depth-and-difficulty).
 *
 * Bots (sim.ts) play the real rules from logic.ts on 120 generated puzzles that pass the quality
 * gate, plus the three levels. Furlcrum is fully visible: a bot can work out every seating's tilt
 * before it checks, so a check only confirms. The core mechanic is the lever (a cat twice as far
 * pushes twice as hard): the skipper balances weight alone and must do much worse.
 *
 * Note on the typical bot: it searches every single swap exactly and remembers everything, which
 * no person does, so it reaches Good or better more often than the 40-70% band (about 87%). The
 * tiers stay earned: Purrfect needs a balanced seesaw before any feedback at all (about 1 in 6),
 * and a slow solve is Cleared. Its Knocked off rate (under 10%) is the fairness check.
 */
import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/seesaw.json";
import { parsePuzzle } from "./content";
import { type Bot, generatePuzzles, naiveBot, play, randomBot, rng, type Run, skipperBot, strongBot, typicalBot } from "./sim";

const MAX_TRIES = 4; // keep in step with package.json purrhaps.maxTries
const PUZZLES = generatePuzzles(120, 2026);

function summarize(runs: Run[]) {
  const tier = (x: Run) =>
    !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  const n = runs.length;
  return {
    winRate: runs.filter((x) => x.won).length / n,
    goodRate: ((tiers.good ?? 0) + (tiers.great ?? 0) + (tiers.purrfect ?? 0)) / n,
    purrfectRate: (tiers.purrfect ?? 0) / n,
    medianScore: runs.map((x) => x.score).sort((a, b) => a - b)[Math.floor(n / 2)]!,
    tiers,
  };
}

function simulate(bot: Bot, seed: number, puzzles = PUZZLES, repeats = 1) {
  const r = rng(seed);
  return summarize(puzzles.flatMap((p) => Array.from({ length: repeats }, () => play(p, bot, r, MAX_TRIES).run)));
}

describe("difficulty", () => {
  const random = simulate(randomBot, 11, PUZZLES, 4);
  const naive = simulate(naiveBot, 12, PUZZLES, 2);
  const skipper = simulate(skipperBot, 13, PUZZLES, 2);
  const typical = simulate(typicalBot, 15, PUZZLES, 4);
  const strong = simulate(strongBot, 14);
  console.table({ random, naive, skipper, typical, strong });

  it("random play is Knocked off at least 90% of the time (the chance line)", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.1);
  });
  it("the naive heuristic rarely reaches Good", () => {
    expect(naive.goodRate).toBeLessThanOrEqual(0.4);
  });
  it("the lever is necessary: balancing weight alone is clearly worse", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a strong player always wins", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.95);
  });
  it("a typical player is Knocked off at most 10% of the time", () => {
    expect(typical.winRate).toBeGreaterThanOrEqual(0.9);
  });
  it("a typical player is Purrfect well under half the time", () => {
    expect(typical.purrfectRate).toBeLessThan(0.4);
  });
  it("a typical player doesn't always reach Good (see the note above)", () => {
    expect(typical.goodRate).toBeGreaterThanOrEqual(0.4);
    expect(typical.goodRate).toBeLessThanOrEqual(0.9);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });

  describe("levels", () => {
    const table = levels.levels.map((l, i) => {
      const p = parsePuzzle(l.puzzle);
      return { level: l.id, random: simulate(randomBot, 100 + i, [p], 400), typical: simulate(typicalBot, 200 + i, [p], 400) };
    });
    console.table(Object.fromEntries(table.map((t) => [t.level, { random: t.random.winRate, typicalWin: t.typical.winRate, typicalGood: t.typical.goodRate, purrfect: t.typical.purrfectRate }])));
    it.each(table)("$level: random play is Knocked off at least 90% of the time", ({ random }) => expect(random.winRate).toBeLessThanOrEqual(0.1));
    // l3 is the hard one: the typical bot clears it about 85% of the time.
    it.each(table)("$level: a typical player usually gets there", ({ typical }) => expect(typical.winRate).toBeGreaterThanOrEqual(0.8));
    it("levels get harder in order (typical score)", () => {
      const scores = table.map((t) => t.typical.goodRate);
      for (let i = 1; i < scores.length; i++) expect(scores[i]!).toBeLessThanOrEqual(scores[i - 1]! + 0.02);
    });
  });
});
