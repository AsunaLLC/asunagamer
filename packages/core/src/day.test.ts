import { describe, expect, it } from "vitest";
import {
  dateForPuzzleNumber,
  intlZonedPartsForTest,
  latestPublishablePuzzleNumber,
  msUntilNextPuzzle,
  puzzleNumberAt,
  puzzleStartsAt,
  zonedPartsForTest,
} from "./day";

const HOUR = 3_600_000;

describe("puzzle numbering (Seattle midnight)", () => {
  it("starts puzzle #1 at midnight Pacific on the epoch date", () => {
    expect(puzzleNumberAt(new Date("2026-12-24T07:59:59Z"))).toBe(0); // 23:59:59 PST Dec 23
    expect(puzzleNumberAt(new Date("2026-12-24T08:00:00Z"))).toBe(1); // 00:00 PST Dec 24
    expect(puzzleNumberAt(new Date("2026-12-25T07:59:59Z"))).toBe(1);
    expect(puzzleNumberAt(new Date("2026-12-25T08:00:00Z"))).toBe(2);
  });

  it("is the same puzzle for everyone at the same instant", () => {
    // 09:00 in Tokyo on Dec 25 is still Dec 24 in Seattle.
    expect(puzzleNumberAt(new Date("2026-12-25T00:00:00+09:00"))).toBe(1);
  });

  it("follows daylight saving time", () => {
    // DST starts 2027-03-14: midnight that day is still PST (08:00Z),
    // the next midnight is PDT (07:00Z).
    expect(puzzleStartsAt(81).toISOString()).toBe("2027-03-14T08:00:00.000Z");
    expect(puzzleStartsAt(82).toISOString()).toBe("2027-03-15T07:00:00.000Z");
    expect(puzzleNumberAt(new Date("2027-03-15T06:59:59Z"))).toBe(81);
    expect(puzzleNumberAt(new Date("2027-03-15T07:00:00Z"))).toBe(82);
    // DST ends 2027-11-07.
    expect(puzzleStartsAt(319).toISOString()).toBe("2027-11-07T07:00:00.000Z");
    expect(puzzleStartsAt(320).toISOString()).toBe("2027-11-08T08:00:00.000Z");
  });

  it("counts down to the next Seattle midnight, including 23h and 25h days", () => {
    expect(msUntilNextPuzzle(new Date("2026-12-24T08:00:00Z"))).toBe(24 * HOUR);
    expect(msUntilNextPuzzle(new Date("2026-12-25T07:00:00Z"))).toBe(1 * HOUR);
    expect(msUntilNextPuzzle(new Date("2027-03-14T08:00:00Z"))).toBe(23 * HOUR);
    expect(msUntilNextPuzzle(new Date("2027-11-07T07:00:00Z"))).toBe(25 * HOUR);
  });

  it("maps puzzle numbers to Pacific calendar dates", () => {
    expect(dateForPuzzleNumber(1)).toBe("2026-12-24");
    expect(dateForPuzzleNumber(9)).toBe("2027-01-01");
  });

  it("publishes the requested number of days ahead", () => {
    const now = new Date("2026-12-28T20:00:00Z"); // Dec 28 Pacific = #5
    expect(latestPublishablePuzzleNumber(now)).toBe(6);
    expect(latestPublishablePuzzleNumber(now, 7)).toBe(12);
  });
});

// About 9,000 Intl calls (0.1 s locally): a wide margin for slow, busy CI runners.
describe("the cached zone offset", { timeout: 60_000 }, () => {
  it("matches Intl exactly, every hour of 2027 and around each clock change", () => {
    const start = Date.UTC(2027, 0, 1);
    const instants: number[] = [];
    // The last millisecond of each hour: a cached offset from the wrong hour would show there.
    for (let h = 0; h < 366 * 24; h++) instants.push(start + h * 3_600_000 + 3_599_999);
    // Both 2027 clock changes, second by second around them (10:00 and 09:00 UTC).
    for (const change of [Date.UTC(2027, 2, 14, 10), Date.UTC(2027, 10, 7, 9)]) {
      for (let s = -5; s <= 5; s++) instants.push(change + s * 1000);
    }
    for (const ms of instants) {
      const d = new Date(ms);
      expect(zonedPartsForTest(d), d.toISOString()).toEqual(intlZonedPartsForTest(d));
    }
  });
});
