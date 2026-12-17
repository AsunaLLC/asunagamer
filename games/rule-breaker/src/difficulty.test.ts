/**
 * Difficulty simulation for the playtest levels (content/playtest/rule-breaker.json).
 * Bots from sim.ts play the real rules; the targets are the purrhaps-game-generation
 * skill's, and PLAYTEST.md records the full numbers. Rule Breaker misses two of
 * them by construction (see "Known gaps" there), so those two are checked against
 * what the rules allow and flagged rather than silently dropped.
 */
import { describe, expect, it } from "vitest";
import playtest from "../../../content/playtest/rule-breaker.json";
import pkg from "../package.json";
import { parsePuzzle } from "./content";
import { BOTS, simulate, type Summary } from "./sim";

const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 100;

const levels = playtest.levels.map((l, i) => {
  const puzzle = parsePuzzle(l.puzzle);
  const run = (bot: keyof typeof BOTS, seed: number): Summary => simulate(puzzle, BOTS[bot], RUNS, 1000 * i + seed, MAX_TRIES);
  return { name: l.name, random: run("random", 1), naive: run("naive", 2), skipper: run("skipper", 3), intuitive: run("intuitive", 4), strong: run("strong", 5) };
});

describe("playtest difficulty", { timeout: 60_000 }, () => {
  console.table(
    Object.fromEntries(
      levels.flatMap((l) =>
        (["random", "naive", "skipper", "intuitive", "strong"] as const).map((b) => [
          `${l.name} · ${b}`,
          { win: l[b].winRate, tries: l[b].medianTries, score: l[b].medianScore, purrfect: l[b].perfectRate },
        ]),
      ),
    ),
  );

  it.each(levels)("$name: random play rarely wins (8 paws at 1 in 64 per sort caps this near 6-9%)", ({ random }) => {
    expect(random.winRate).toBeLessThanOrEqual(0.1);
  });
  it.each(levels)("$name: eyeballing the examples usually fails", ({ naive }) => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
  });
  // Warm-up has only two candidate rules, so one wrong sort (three paws) settles it:
  // never testing costs 10 there, and at least 20 on every other level (PLAYTEST.md, gap 2).
  it.each(levels)("$name: testing is necessary (never testing costs points, and never Purrfect)", ({ name, skipper, strong }) => {
    expect(strong.medianScore - skipper.medianScore).toBeGreaterThanOrEqual(name === "Warm-up" ? 10 : 20);
    expect(skipper.perfectRate).toBe(0);
  });
  it.each(levels)("$name: a strong player always wins with paws to spare", ({ strong }) => {
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
  });
  it.each(levels)("$name: results spread across at least three Score tiers", (l) => {
    const seen = new Set([l.random, l.naive, l.skipper, l.intuitive, l.strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
  it("runs from approachable to hard, with Purrfects possible", () => {
    const [easy, typical, hard] = levels.map((l) => l.intuitive);
    expect(easy!.perfectRate).toBeGreaterThan(typical!.perfectRate);
    expect(typical!.perfectRate).toBeGreaterThan(hard!.perfectRate);
    expect(hard!.medianScore).toBeLessThan(100);
    expect(levels.some((l) => l.strong.perfectRate > 0.5)).toBe(true);
  });
});
