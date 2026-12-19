/**
 * Difficulty simulation (references/depth-and-difficulty.md in the
 * purrhaps-game-generation skill). Bots play the real rules from logic.ts on
 * 300 daily-grade generated puzzles, the levels and anything scheduled.
 *
 * Design notes from earlier runs of this file:
 * - Three runs let the typical counter win 77-85%: after one failed run it
 *   has seen most of the arcs. Two runs (par 1 plus one spare) bring it into
 *   the 40-70% band.
 * - Runs that stopped at the first crash left run 2 almost as blind as run 1,
 *   so Purrfect was half of the typical counter's wins. A run now plays the
 *   whole loop and marks every crash, which makes the second run a real
 *   repair and Purrfect about a third of the wins.
 * - Unfiltered puzzles let filling the gaps left to right (counting, never
 *   planning) win 54%. Daily puzzles keep those odds at 5% or less
 *   (`greedyOdds`) and need 120+ ways to deal the hand (`dealCount`).
 */
import { describe, expect, it } from "vitest";
import { generateDaily, rng } from "./generate";
import { parsePuzzle } from "./content";
import { MAX_TRIES, type Puzzle } from "./logic";
import { type Bot, naiveBot, play, randomBot, type Run, skipperBot, strongBot, typicalBot } from "./sim";

const PUZZLES = 300;
/** The typical counter: slips on 1 in 20 counts inside the loop, 1 in 5 that wrap past its end. */
const typical = typicalBot(0.05, 0.2);

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "purrabola")
  .map((p) => parsePuzzle(p.puzzle));

const levels = Object.values(
  import.meta.glob<{ levels: { id: string; puzzle: unknown }[] }>("../../../content/levels/purrabola.json", { eager: true, import: "default" }),
)
  .flatMap((f) => f.levels)
  .map((l) => ({ id: l.id, puzzle: parsePuzzle(l.puzzle) }));

const gen = rng(1);
const puzzles: Puzzle[] = [...scheduled, ...levels.map((l) => l.puzzle)];
while (puzzles.length < PUZZLES) puzzles.push(generateDaily(gen));

function summarize(runs: Run[]) {
  const tier = (x: Run) => (!x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared");
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  const tries = runs.map((x) => (x.won ? x.tries : MAX_TRIES + 1)).sort((a, b) => a - b);
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    medianTries: tries[Math.floor(tries.length / 2)]!,
    tiers,
  };
}

function simulate(bot: Bot, seed: number, on: readonly Puzzle[] = puzzles) {
  const r = rng(seed);
  return summarize(on.map((p) => play(p, bot, r, MAX_TRIES)));
}

describe("difficulty", () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const skipper = simulate(skipperBot, 13);
  const typ = simulate(typical, 15);
  const strong = simulate(strongBot, 14);
  const row = (x: ReturnType<typeof summarize>) => ({ win: x.winRate.toFixed(3), median: x.medianTries, ...x.tiers });
  console.table({ random: row(random), naive: row(naive), skipper: row(skipper), typical: row(typ), strong: row(strong) });

  it("random dealing rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it("filling the gaps in order without planning often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
  });
  it("counting is necessary: reading only the crash marks is far worse", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a strong player always wins on the first run", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.95);
    expect((strong.tiers.purrfect ?? 0) / PUZZLES).toBeGreaterThanOrEqual(0.95);
  });
  it("a typical counter wins 40-70%", () => {
    expect(typ.winRate).toBeGreaterThanOrEqual(0.4);
    expect(typ.winRate).toBeLessThanOrEqual(0.7);
  });
  it("Purrfect is under half of a typical counter's wins", () => {
    expect((typ.tiers.purrfect ?? 0) / (typ.winRate * PUZZLES)).toBeLessThan(0.5);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, typ, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});

describe("levels", () => {
  // Each level played 400 times by the typical counter.
  const rates = levels.map((l) => {
    const r = rng(7);
    const runs = Array.from({ length: 400 }, () => play(l.puzzle, typical, r, MAX_TRIES));
    return { id: l.id, typical: summarize(runs).winRate, strong: play(l.puzzle, strongBot, r, MAX_TRIES) };
  });
  console.table(rates.map((x) => ({ id: x.id, typical: x.typical })));

  it("there are at least three", () => expect(levels.length).toBeGreaterThanOrEqual(3));
  it("a strong player solves each on the first run", () => {
    for (const x of rates) expect(x.strong.perfect).toBe(true);
  });
  it("get harder in order", () => {
    for (let i = 1; i < rates.length; i++) expect(rates[i]!.typical).toBeLessThan(rates[i - 1]!.typical);
  });
  it("the hardest still leaves a typical counter a fair chance", () => {
    expect(rates.at(-1)!.typical).toBeGreaterThanOrEqual(0.25);
  });
});
