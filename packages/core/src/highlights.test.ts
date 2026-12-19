import { describe, expect, it } from "vitest";
import { meterTrend, personalBests } from "./highlights";
import type { PuzzleResult } from "./results";

const r = (puzzleNumber: number, slot: number, score: number, outcome: "won" | "lost" = "won"): PuzzleResult => ({
  puzzleNumber,
  slot,
  gameId: `g${puzzleNumber}-${slot}`,
  outcome,
  tries: 1,
  maxTries: 3,
  shareBody: "",
  score,
  perfect: score === 100,
  completedAt: "2026-12-18T00:00:00Z",
});

const day = (n: number, ...scores: number[]) => scores.map((s, i) => r(n, i + 1, s, s === 0 ? "lost" : "won"));

describe("meterTrend", () => {
  it("gives one point a day through today, with gaps for days not played", () => {
    const points = meterTrend([...day(2, 100, 90, 80), ...day(4, 70)], 5, 30, 3);
    expect(points.map((p) => p.puzzleNumber)).toEqual([1, 2, 3, 4, 5]);
    expect(points[0]).toEqual({ puzzleNumber: 1, total: null, done: false, tier: null });
    expect(points[1]).toMatchObject({ total: 270, done: true, tier: "great" });
    expect(points[3]).toMatchObject({ total: 70, done: false, tier: "good" });
  });

  it("looks back a fixed number of days and ignores later ones", () => {
    const points = meterTrend([...day(1, 100, 100, 100), ...day(40, 60, 60, 60), ...day(41, 90)], 40, 30, 3);
    expect(points).toHaveLength(30);
    expect(points[0]!.puzzleNumber).toBe(11);
    expect(points.at(-1)).toMatchObject({ puzzleNumber: 40, total: 180, done: true });
  });
});

describe("personalBests", () => {
  it("has nothing to show for a brand-new player", () => {
    expect(personalBests([], 3)).toEqual({ bestDay: null, purrfectRun: 0, currentPurrfectRun: 0 });
  });

  it("only counts finished days for the best day, and keeps the first to reach it", () => {
    const bests = personalBests([...day(1, 100, 100), ...day(2, 90, 80, 30), ...day(3, 100, 70, 30), ...day(4, 100, 100, 100)], 3);
    expect(bests.bestDay).toEqual({ puzzleNumber: 4, total: 300, tier: "purrfect" });
    expect(personalBests([...day(2, 90, 80, 30), ...day(3, 100, 70, 30)], 3).bestDay).toEqual({ puzzleNumber: 2, total: 200, tier: "good" });
  });

  it("finds the longest Purrfect run in play order, across days", () => {
    // Out of order on purpose: day 2 slot 1 follows day 1 slot 3.
    const results = [r(2, 1, 100), r(1, 3, 100), r(1, 1, 100), r(1, 2, 40), r(2, 2, 100), r(2, 3, 0, "lost"), r(3, 1, 100)];
    expect(personalBests(results, 3)).toMatchObject({ purrfectRun: 3, currentPurrfectRun: 1 });
  });
});
