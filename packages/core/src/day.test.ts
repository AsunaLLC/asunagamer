import { describe, expect, it } from "vitest";
import {
  dateForPuzzleNumber,
  latestPublishablePuzzleNumber,
  puzzleNumberForLocalDate,
  puzzleNumberForUtcDate,
  recentPuzzleNumbers,
} from "./day";

describe("puzzle numbering", () => {
  it("numbers the epoch date as puzzle #1 in local time", () => {
    expect(puzzleNumberForLocalDate(new Date(2026, 11, 1, 0, 0))).toBe(1);
    expect(puzzleNumberForLocalDate(new Date(2026, 11, 1, 23, 59))).toBe(1);
    expect(puzzleNumberForLocalDate(new Date(2026, 11, 2, 0, 0))).toBe(2);
  });

  it("is stable across DST transitions and years", () => {
    expect(puzzleNumberForLocalDate(new Date(2027, 2, 15, 12))).toBe(105);
    expect(puzzleNumberForLocalDate(new Date(2027, 11, 1, 12))).toBe(366);
  });

  it("round-trips puzzle numbers and dates", () => {
    expect(dateForPuzzleNumber(1)).toBe("2026-12-01");
    expect(dateForPuzzleNumber(32)).toBe("2027-01-01");
    expect(puzzleNumberForUtcDate(new Date("2027-01-01T05:00:00Z"))).toBe(32);
  });

  it("publishes one day ahead of UTC so UTC+14 always has its puzzle", () => {
    expect(latestPublishablePuzzleNumber(new Date("2026-12-10T00:00:00Z"))).toBe(11);
    expect(latestPublishablePuzzleNumber(new Date("2026-12-10T23:59:59Z"))).toBe(11);
  });
});

describe("recentPuzzleNumbers", () => {
  it("lists earlier puzzles newest first and stops at #1", () => {
    expect(recentPuzzleNumbers(16, 5)).toEqual([15, 14, 13, 12, 11]);
    expect(recentPuzzleNumbers(3, 5)).toEqual([2, 1]);
    expect(recentPuzzleNumbers(1, 5)).toEqual([]);
  });
});
