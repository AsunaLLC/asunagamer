/**
 * Difficulty simulation (references/depth-and-difficulty.md in the game skill).
 *
 * Bots play the real rules from logic.ts on the three levels plus generated
 * ponds that pass the quality gate. Keep it committed so a rules change can't
 * quietly make the game trivial or impossible.
 *
 * Typical is a person who plans three beats ahead, slips one beat in ten, and
 * looks one beat further after each lost run. The quality gate rejects ponds
 * that a three-beat planner finishes within par + 1, so Purrfect needs a plan
 * that sees further than the next few hops.
 */
import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/ripplehop.json";
import { parsePuzzle } from "./content";
import type { Puzzle } from "./logic";
import { type Bot, generate, lookaheadBot, naiveBot, type Outcome, playPuzzle, randomBot, rng, skipperBot, strongBot } from "./sim";
import pkg from "../package.json";

const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 60;

const puzzles: Puzzle[] = (() => {
  const r = rng(7);
  const out = levels.levels.map((l) => parsePuzzle(l.puzzle));
  while (out.length < RUNS) out.push(generate(r));
  return out;
})();

function summarize(runs: Outcome[]) {
  const tier = (x: Outcome) =>
    !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  const sorted = (f: (x: Outcome) => number) => runs.map(f).sort((a, b) => a - b)[Math.floor(runs.length / 2)]!;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    medianTries: sorted((x) => x.tries),
    medianScore: sorted((x) => x.score),
    tiers,
  };
}

const simulate = (bot: Bot, seed: number) => {
  const r = rng(seed);
  return summarize(puzzles.map((p) => playPuzzle(p, bot, r, MAX_TRIES)));
};

describe("difficulty", { timeout: 120_000 }, () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const skipper = simulate(skipperBot, 13);
  const typical = simulate(lookaheadBot(3, 0.1, true), 15);
  const strong = simulate(strongBot, 14);
  const show = (x: ReturnType<typeof summarize>) => ({ ...x, winRate: x.winRate.toFixed(2), tiers: JSON.stringify(x.tiers) });
  console.table({ random: show(random), naive: show(naive), skipper: show(skipper), typical: show(typical), strong: show(strong) });

  it("random play rarely wins", () => expect(random.winRate).toBeLessThanOrEqual(0.05));
  it("the naive heuristic often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.4));
  it("the core mechanic is necessary (ignoring the beat cycles is clearly worse)", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a strong player nearly always wins, at par", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.95);
    expect((strong.tiers.purrfect ?? 0) / RUNS).toBeGreaterThanOrEqual(0.95);
  });
  it("a typical player wins 40-70% of the time", () => {
    expect(typical.winRate).toBeGreaterThanOrEqual(0.4);
    expect(typical.winRate).toBeLessThanOrEqual(0.7);
  });
  it("Purrfect is rare for a typical player", () => {
    const wins = Math.max(1, typical.winRate * RUNS);
    expect((typical.tiers.purrfect ?? 0) / wins).toBeLessThan(0.5);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});

describe("levels get harder in order", { timeout: 120_000 }, () => {
  const winRate = (p: Puzzle) => {
    const r = rng(5);
    return Array.from({ length: 50 }, () => playPuzzle(p, lookaheadBot(3, 0.1, true), r, MAX_TRIES)).filter((o) => o.won).length / 50;
  };
  const rates = levels.levels.map((l) => winRate(parsePuzzle(l.puzzle)));
  console.log("typical win rate by level", rates);
  it("each level is no easier than the one before", () => {
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeLessThanOrEqual(rates[i - 1]!);
  });
  it("the strong bot makes par on every level", () => {
    for (const l of levels.levels) expect(playPuzzle(parsePuzzle(l.puzzle), strongBot, rng(1), MAX_TRIES).perfect).toBe(true);
  });
});
