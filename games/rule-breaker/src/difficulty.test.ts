/**
 * Difficulty simulation for the queued daily and the levels
 * (content/levels/rule-breaker.json). Bots from sim.ts play the real rules;
 * the targets are the purrhaps-game-generation skill's, plus "Purrfect is rare"
 * from the speedrun feedback. LEVELS.md records the numbers.
 */
import { describe, expect, it } from "vitest";
import levelFile from "../../../content/levels/rule-breaker.json";
import pkg from "../package.json";
import { parsePuzzle, qualityProblems } from "./content";
import { BOTS, simulate, type Summary } from "./sim";

const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 100;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const queued = Object.entries(days).flatMap(([file, d]) =>
  d.puzzles.filter((p) => p.game === "rule-breaker").map((p) => ({ name: `daily ${file.split("/").pop()}`, puzzle: p.puzzle })),
);

const sets = [...levelFile.levels, ...queued].map((l, i) => {
  const puzzle = parsePuzzle(l.puzzle);
  const run = (bot: keyof typeof BOTS, seed: number): Summary => simulate(puzzle, BOTS[bot], RUNS, 1000 * i + seed, MAX_TRIES);
  return { name: l.name, puzzle, random: run("random", 1), naive: run("naive", 2), skipper: run("skipper", 3), intuitive: run("intuitive", 4), strong: run("strong", 5) };
});
const levels = sets.slice(0, levelFile.levels.length);

describe("difficulty", { timeout: 120_000 }, () => {
  console.table(
    Object.fromEntries(
      sets.flatMap((l) =>
        (["random", "naive", "skipper", "intuitive", "strong"] as const).map((b) => [
          `${l.name} · ${b}`,
          { win: l[b].winRate, tries: l[b].medianTries, score: l[b].medianScore, purrfect: l[b].perfectRate },
        ]),
      ),
    ),
  );

  it.each(sets)("$name passes the content quality gate", ({ puzzle }) => {
    expect(qualityProblems(puzzle)).toEqual([]);
  });
  it.each(sets)("$name: random play rarely wins", ({ random }) => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it.each(sets)("$name: eyeballing the examples usually fails", ({ naive }) => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
  });
  it.each(sets)("$name: testing is necessary (never testing wins far less, and never Purrfect)", ({ skipper, strong }) => {
    const muchLessWins = strong.winRate - skipper.winRate >= 0.25;
    const muchSlower = skipper.medianTries - strong.medianTries >= 2;
    expect(muchLessWins || muchSlower).toBe(true);
    expect(skipper.perfectRate).toBe(0);
  });
  it.each(sets)("$name: a careful tester always wins with tries to spare", ({ strong }) => {
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
  });
  it.each(sets)("$name: Purrfect is rare", ({ strong, intuitive }) => {
    expect(strong.perfectRate).toBeLessThanOrEqual(0.2);
    expect(intuitive.perfectRate).toBeLessThanOrEqual(0.4);
  });
  it.each(sets)("$name: results spread across at least three Score tiers", (l) => {
    const seen = new Set([l.random, l.naive, l.skipper, l.intuitive, l.strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
  it("the levels run from approachable to hard", () => {
    const [easy, typical, hard] = levels.map((l) => l.intuitive);
    expect(easy!.medianScore).toBeGreaterThan(typical!.medianScore);
    expect(typical!.winRate).toBeGreaterThan(hard!.winRate);
    // l2 is a real step up from l1: a typical player usually, but not always, cracks it.
    expect(easy!.winRate - typical!.winRate).toBeGreaterThanOrEqual(0.1);
    expect(easy!.perfectRate).toBeGreaterThan(0);
  });
});
