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

  it.each(levels)("$name: random play almost never wins (one sort, five of six to pass)", ({ random }) => {
    expect(random.winRate).toBeLessThanOrEqual(0.15);
  });
  it.each(levels)("$name: eyeballing the examples never earns a Purrfect", ({ naive }) => {
    expect(naive.medianScore).toBeLessThan(100);
    expect(naive.perfectRate).toBeLessThanOrEqual(0.1);
  });
  // Warm-up has only two candidate rules, so a sort with no tests still gets five of six: Good, never Purrfect.
  it.each(levels)("$name: testing is necessary (never testing is clearly worse, and never Purrfect)", ({ name, skipper, strong }) => {
    expect(strong.medianScore - skipper.medianScore).toBeGreaterThanOrEqual(name === "Warm-up" ? 25 : 60);
    expect(skipper.perfectRate).toBe(0);
  });
  it.each(levels)("$name: a strong player almost always passes", ({ strong }) => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.9);
  });
  it.each(levels)("$name: results spread across at least three Score tiers", (l) => {
    const seen = new Set([l.random, l.naive, l.skipper, l.intuitive, l.strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
  it("runs from approachable to hard: a player who only imagines one- and two-feature rules can't crack the hard one", () => {
    const [easy, typical, hard] = levels.map((l) => l.intuitive);
    expect(easy!.winRate).toBeGreaterThanOrEqual(typical!.winRate);
    expect(typical!.winRate).toBeGreaterThanOrEqual(hard!.winRate);
    expect(hard!.winRate).toBeLessThan(0.5);
  });
});
