/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots (src/sim.ts) play the real rules on the levels, any scheduled days and
 * a pool of 40 generated beds that pass the quality gate (sim-pool.json, made
 * with src/generate.ts): random, naive (greedy, left to right), skipper (never
 * turns a piece), typical (tightest spot first, avoids small holes, sometimes
 * sees a dead end before it commits) and strong (solves it first).
 */
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/snug-fit.json";
import type { Puzzle } from "./logic";
import { naiveBot, randomBot, simulate, skipperBot, strongBot, typicalBot } from "./sim";
import pool from "./sim-pool.json";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "snug-fit")
  .map((p) => p.puzzle as Puzzle);

const puzzles: Puzzle[] = [...library.levels.map((l) => l.puzzle as Puzzle), ...dailies, ...(pool as Puzzle[])];
/** Each puzzle `n` times. */
const runs = (n: number) => puzzles.flatMap((p) => Array<Puzzle>(n).fill(p));

describe("difficulty", { timeout: 300_000 }, () => {
  const random = simulate(runs(3), randomBot, 11);
  const naive = simulate(runs(1), naiveBot, 12);
  const skipper = simulate(runs(3), skipperBot, 13);
  const typical = simulate(runs(5), typicalBot, 15);
  const strong = simulate(runs(1), (b) => strongBot(b), 14);
  const row = (s: typeof random) => ({ win: s.winRate, goodOrBetter: s.goodRate, mean: Math.round(s.meanScore), perfectRate: s.perfectRate, medianMoves: s.medianMoves, ...s.tiers });
  console.table({ random: row(random), naive: row(naive), skipper: row(skipper), typical: row(typical), strong: row(strong) });

  it("random play is Knocked off at least 90% of the time", () => expect(random.winRate).toBeLessThanOrEqual(0.1));
  it("greedy left-to-right filling rarely reaches Good", () => {
    const good = naive.results.filter((r) => r.outcome === "won" && (r.score ?? 0) >= 60).length / naive.results.length;
    expect(good).toBeLessThanOrEqual(0.4);
  });
  it("turning pieces is necessary", () => expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25));
  // No move limit: a typical player nearly always fills the bed, and the move count spreads the scores.
  it("a typical player fills the bed, reaches Good or better 40-90% of the time and is rarely Purrfect", () => {
    expect(typical.winRate).toBeGreaterThanOrEqual(0.9);
    expect(typical.goodRate).toBeGreaterThanOrEqual(0.4);
    expect(typical.goodRate).toBeLessThanOrEqual(0.9);
    expect(typical.perfectRate).toBeLessThan(0.4);
  });
  it("a strong player always fills the bed at par", () => {
    expect(strong.winRate).toBe(1);
    expect(strong.perfectRate).toBe(1);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
