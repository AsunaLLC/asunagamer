/**
 * Difficulty simulation (purrhaps-game-generation, depth-and-difficulty.md).
 *
 * Bots play the real rules from logic.ts on 150 generated webs of seven
 * near-contemporaries (sim.ts `generatePuzzle`, kept only when they pass the
 * same quality gate as real puzzles) and on the three levels. A bot's
 * knowledge is a noisy belief about every birth and death year; see sim.ts.
 *
 * Bots that remember dates perfectly would always win on check 1, so what is
 * measured is how far rough dates plus the count take a player. The strong
 * and skipper bots know the dates equally well (about 8 years off); only the
 * strong one reasons from the counts.
 */
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/contempurraries.json";
import pkg from "../package.json";
import { MAX_NAIVE_WIN, qualityProblems } from "./content";
import type { Puzzle } from "./logic";
import { BOTS, generatePuzzle, MAX_TRIES, makeBot, play, rng, simulate, summarize, type Summary } from "./sim";

const PUZZLES = 100;

function puzzles(): Puzzle[] {
  const r = rng(1);
  // The structural gates, plus a quick version of the naive-bot gate (the full one plays 400 runs and is too slow here).
  const fit = (p: Puzzle) => qualityProblems(p, { sims: false }).length === 0 && simulate(p, "naive", 40, 3).winRate <= MAX_NAIVE_WIN;
  return Array.from({ length: PUZZLES }, () => generatePuzzle(r, undefined, fit));
}

function run(list: Puzzle[], bot: keyof typeof BOTS, seed: number): Summary {
  const r = rng(seed);
  return summarize(list.map((p) => play(p, makeBot(p, BOTS[bot], r), MAX_TRIES)));
}

const purrfectShare = (s: Summary) => (s.tiers.purrfect ?? 0) / Math.max(1, s.winRate * PUZZLES);

describe("difficulty on generated webs", () => {
  const list = puzzles();
  const random = run(list, "random", 11);
  const naive = run(list, "naive", 12);
  const skipper = run(list, "skipper", 13);
  const casual = run(list, "casual", 14);
  const typical = run(list, "typical", 15);
  const strong = run(list, "strong", 16);
  console.table({ random, naive, skipper, casual, typical, strong });
  console.log(JSON.stringify(Object.fromEntries(Object.entries({ random, naive, skipper, casual, typical, strong }).map(([k, s]) => [k, s.tiers]))));

  it("uses the package's tries", () => expect(pkg.purrhaps.maxTries).toBe(MAX_TRIES));
  it("random play rarely wins", () => expect(random.winRate).toBeLessThanOrEqual(0.05));
  it("sorting by era without reading lifespans or counts often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.4));
  it("the count is necessary: knowing dates without reasoning from it is clearly worse", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a strong player nearly always wins", () => expect(strong.winRate).toBeGreaterThanOrEqual(0.95));
  it("a typical player wins 40-70% of the time", () => {
    expect(typical.winRate).toBeGreaterThanOrEqual(0.4);
    expect(typical.winRate).toBeLessThanOrEqual(0.7);
  });
  // Well under half of its wins (the skill's bar); about a quarter in practice.
  it("Purrfect is rare for a typical player", () => expect(purrfectShare(typical)).toBeLessThan(0.35));
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, casual, typical, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe("difficulty on the levels", () => {
  const levels = library.levels as { id: string; puzzle: Puzzle }[];
  const rows = Object.fromEntries(
    levels.map((l) => {
      const one = (bot: keyof typeof BOTS, seed: number) => {
        const r = rng(seed);
        return summarize(Array.from({ length: 300 }, () => play(l.puzzle, makeBot(l.puzzle, BOTS[bot], r), MAX_TRIES)));
      };
      return [l.id, { random: one("random", 1), naive: one("naive", 2), skipper: one("skipper", 3), typical: one("typical", 4), strong: one("strong", 5) }];
    }),
  );
  console.table(
    Object.fromEntries(
      Object.entries(rows).map(([id, r]) => [id, Object.fromEntries(Object.entries(r).map(([k, s]) => [k, `${Math.round(s.winRate * 100)}% (P ${s.tiers.purrfect ?? 0})`]))]),
    ),
  );

  it.each(levels.map((l) => l.id))("%s: random rarely wins, naive mostly fails, strong nearly always wins", (id) => {
    const r = rows[id]!;
    expect(r.random.winRate).toBeLessThanOrEqual(0.05);
    expect(r.naive.winRate).toBeLessThanOrEqual(0.35);
    expect(r.strong.winRate).toBeGreaterThanOrEqual(0.9);
    expect(r.strong.winRate - r.skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("the levels get harder in order", () => {
    const wins = levels.map((l) => rows[l.id]!.typical.winRate);
    for (let i = 1; i < wins.length; i++) expect(wins[i]!).toBeLessThan(wins[i - 1]!);
  });
});
