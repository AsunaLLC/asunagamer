import { describe, expect, it } from "vitest";
import { computePersonalStats, type PuzzleResult } from "./index";

function result(puzzleNumber: number, tries: number, overrides: Partial<PuzzleResult> = {}): PuzzleResult {
  return {
    puzzleNumber,
    gameId: "word-hunt",
    outcome: "won",
    tries,
    maxTries: 6,
    shareBody: "",
    completedAt: "2026-12-16T10:00:00Z",
    ...overrides,
  };
}

describe("computePersonalStats", () => {
  it("orders completed puzzles without mutating input and ignores future simulated days everywhere", () => {
    const first = result(1, 3);
    const today = result(3, 2);
    const future = result(4, 1, { gameId: "future" });
    const results = [first, future, today];
    const personal = computePersonalStats(results, 3);
    expect(results).toEqual([first, future, today]);
    expect(personal.history).toEqual([today, first]);
    // One puzzle a day isn't a finished day: streaks need all three.
    expect(personal.stats).toMatchObject({ played: 2, won: 2, maxStreak: 0, distribution: { 2: 1, 3: 1 } });
    expect(personal.games).toHaveLength(1);
    expect(personal.yesterday).toEqual([]);
  });

  it("counts a streak day once all three of its puzzles are finished", () => {
    const day = (n: number) => [1, 2, 3].map((slot) => result(n, 2, { slot, gameId: `g${slot}` }));
    const personal = computePersonalStats([...day(1), ...day(2), result(3, 2)], 3);
    expect(personal.stats).toMatchObject({ currentStreak: 2, maxStreak: 2, daysCompleted: 2 });
    expect(personal.yesterday.map((y) => y.result.slot)).toEqual([1, 2, 3]);
  });

  it("counts losses in game win rates but only wins in try statistics", () => {
    const { games } = computePersonalStats([
      result(1, 6, { outcome: "lost", gameId: "other" }),
      result(2, 2),
      result(3, 6, { outcome: "lost" }),
      result(4, 5),
    ], 4);
    expect(games).toEqual([
      { gameId: "word-hunt", played: 3, won: 2, winRate: 67, averageWinTries: 3.5, bestWinTries: 2 },
      { gameId: "other", played: 1, won: 0, winRate: 0, averageWinTries: null, bestWinTries: null },
    ]);
  });

  it("compares yesterday only with earlier wins for the same game and try limit", () => {
    const yesterday = result(6, 5);
    const personal = computePersonalStats([
      result(1, 3),
      result(2, 2),
      result(3, 1, { gameId: "other" }),
      result(4, 1, { maxTries: 4 }),
      result(5, 6, { outcome: "lost" }),
      yesterday,
      result(7, 1),
    ], 7);
    expect(personal.yesterday).toEqual([{ result: yesterday, previousWinAverage: 2.5 }]);
  });

  it("keeps yesterday's loss even when there are no earlier wins to compare", () => {
    const yesterday = result(1, 6, { outcome: "lost" });
    const personal = computePersonalStats([yesterday, result(2, 2)], 2);
    expect(personal.yesterday).toEqual([{ result: yesterday, previousWinAverage: null }]);
  });
});
