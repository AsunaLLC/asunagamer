/**
 * Difficulty simulation (references/depth-and-difficulty.md in the game-generation skill).
 * Bots play the real rules on 60 generated puzzles that pass the same content gate as Mewtex's.
 *
 * - random: random tray tiles.
 * - naive: lines up the words, keeps English word order, adds no endings (later checks add the endings it can place).
 * - skipper: gets every word and ending for free but never reads the examples' grammar; guesses orders with its checks.
 * - typical: reads 3 examples closely before the first check and 2 more after each, guessing the rest.
 * - typical (slips): reads 4, then 1 more, and slips on one tile in 1 line of 5.
 * - strong: reads every example and lines up every word (the content gate guarantees this solves every line).
 *
 * Ladder terms: any line right is Cleared, 6 of 12 points is Good, 12 is Purrfect.
 * Numbers (seeded; see console table): see the ledger notes.
 */
import { describe, expect, it } from "vitest";
import { type Bot, generate, naiveBot, play, randomBot, readerBot, rng, skipperBot, strongBot, summarize, type Summary } from "./sim";

const PUZZLES = 60;
const RUNS = 10;

const puzzles = (() => {
  const r = rng(7);
  return Array.from({ length: PUZZLES }, () => generate(r));
})();

function run(bot: Bot): Summary {
  return summarize(puzzles.flatMap((p, i) => Array.from({ length: RUNS }, (_, k) => play(p, bot, rng(i * 100 + k)))));
}

describe("difficulty", () => {
  const s = {
    random: run(randomBot),
    naive: run(naiveBot),
    skipper: run(skipperBot),
    typical: run(readerBot(3, 2)),
    typicalSlips: run(readerBot(4, 1, 0.2)),
    strong: run(strongBot),
  };
  console.table(
    Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { win: v.winRate, "good+": v.goodRate, perfect: v.perfectRate, medianPoints: v.medianPoints, ...v.tiers }])),
  );

  it("random tiles are Knocked off at least 90% of the time", () => expect(s.random.missedRate).toBeGreaterThanOrEqual(0.9));
  it("English word order with the right words is Knocked off", () => {
    expect(s.naive.missedRate).toBeGreaterThanOrEqual(0.9);
    expect(s.naive.medianPoints).toBe(0);
  });
  it("skipping the grammar is clearly worse than reading it", () => {
    expect(s.strong.goodRate - s.skipper.goodRate).toBeGreaterThanOrEqual(0.25);
    expect(s.typical.goodRate - s.skipper.goodRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a typical reader is rarely Knocked off, Good or better 40-70%, and Purrfect stays rare", () => {
    for (const t of [s.typical, s.typicalSlips]) {
      expect(t.missedRate).toBeLessThanOrEqual(0.1);
      expect(t.goodRate).toBeGreaterThanOrEqual(0.4);
      expect(t.goodRate).toBeLessThanOrEqual(0.7);
      expect(t.perfectRate).toBeLessThan(t.goodRate / 4);
    }
  });
  it("a careful reader always wins, Purrfect", () => {
    expect(s.strong.winRate).toBeGreaterThanOrEqual(0.95);
    expect(s.strong.perfectRate).toBeGreaterThanOrEqual(0.9);
  });
  it("results spread across at least three tiers", () => {
    const tiers = new Set(Object.values(s).flatMap((v) => Object.keys(v.tiers)));
    expect(tiers.size).toBeGreaterThanOrEqual(3);
  });
});
