import type { CatalogDay } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { type DayActivity, parseDayActivity } from "./admin-data";
import { comparisonText, dayTitle, previousPuzzleText, puzzleLines, startedAtLeast, winText } from "./admin-day";

const counts = (over: Record<string, unknown> = {}) => ({ puzzles: [], visits: 0, dayCompletes: 0, shares: 0, randomLoads: 0, randomFinishes: 0, ...over });
const reply = (over: Record<string, unknown> = {}) => ({
  day: "2026-12-29", number: 6, env: "production", now: "2026-12-29T21:41:00Z", today: true, current: counts(), previous: counts(), ...over,
});
const activity = (over: Record<string, unknown> = {}): DayActivity => parseDayActivity(reply(over), (over.number as number) ?? 6, "production");
const puzzle = { loads: 0, starts: 0, finishes: 0, wins: 0, avgScore: null };
const day = {
  puzzleNumber: 6, date: "2026-12-29",
  puzzles: [{ slot: 2, title: "Second", puzzleId: "b" }, { slot: 1, title: "First", puzzleId: "a" }, { slot: 3, title: "Third", puzzleId: "c" }],
} as unknown as CatalogDay;

describe("parseDayActivity", () => {
  it("refuses another day's or deployment's reply", () => {
    expect(() => parseDayActivity(reply(), 5, "production")).toThrow("Unexpected reply");
    expect(() => parseDayActivity(reply(), 6, "staging")).toThrow("Unexpected reply");
    expect(() => parseDayActivity([], 6, "production")).toThrow();
  });
});

describe("the day's wording", () => {
  it("names the day by its Seattle date", () => {
    expect(dayTitle(6, 6)).toBe("Today · Day 6 · Tue, Dec 29");
    expect(dayTitle(5, 6)).toBe("Yesterday · Day 5 · Mon, Dec 28");
    expect(dayTitle(1, 6)).toBe("Day 1 · Thu, Dec 24");
  });

  it("says which stretches of time are compared", () => {
    expect(comparisonText(activity())).toBe("So far today, up to 1:41 PM in Seattle, compared with yesterday up to the same time.");
    expect(comparisonText(activity({ today: false, number: 5 }))).toBe("The full day, compared with the full day before (Day 4).");
    expect(comparisonText(activity({ today: false, number: 1, previous: null }))).toBe("The full day. Day 1 has no day before it.");
    expect(comparisonText(activity({ today: false, previous: null }))).toContain("over 90 days old");
    expect(comparisonText(activity({ today: false, current: null, previous: null }))).toContain("kept for 90 days");
  });
});

describe("the day's puzzles", () => {
  it("lists its own three in order, with zeros, and ignores any other puzzle", () => {
    const { current } = activity({ current: counts({ puzzles: [{ ...puzzle, puzzleId: "b", loads: 4 }, { ...puzzle, puzzleId: "z", loads: 9 }] }) });
    expect(puzzleLines(day, current).map((p) => [p.slot, p.title, p.counts.loads])).toEqual([[1, "First", 0], [2, "Second", 4], [3, "Third", 0]]);
  });

  it("counts a finish without a recorded start as started", () => {
    // Shedding Season on Day 5: two clean wins, so no wrong guess and no start.
    expect(startedAtLeast({ ...puzzle, loads: 3, finishes: 2 })).toBe(2);
    expect(startedAtLeast({ ...puzzle, starts: 5, finishes: 2 })).toBe(5);
  });

  it("shows wins as counts until there are enough for a percentage", () => {
    expect(winText(puzzle)).toBe("–");
    expect(winText({ ...puzzle, finishes: 9, wins: 6 })).toBe("6 of 9");
    expect(winText({ ...puzzle, finishes: 12, wins: 8 })).toBe("67%");
  });

  it("describes the same place in the day before", () => {
    const line = { slot: 1, title: "Purrlap", counts: { ...puzzle, loads: 1, finishes: 2 } };
    expect(previousPuzzleText(activity(), line)).toBe("Yesterday by 1:41 PM, puzzle 1 was Purrlap: 1 open, 2 finished.");
    expect(previousPuzzleText(activity({ today: false }), line)).toBe("Day 5, puzzle 1 was Purrlap: 1 open, 2 finished.");
  });
});
