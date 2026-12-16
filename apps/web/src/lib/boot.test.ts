import { puzzleNumberAt } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { BOOT_DAY, BOOT_DAY_CONFIG, bootScript } from "./boot";
import { parseRequestedPuzzleNumber } from "./day";

type Day = (config: object, now: Date, simulatedDays: number, search: string, play: boolean) => number | null;
const day = new Function(`return (${BOOT_DAY});`)() as Day;

describe("boot script", () => {
  // 8,760 time-zone conversions: fast alone, slow on a busy CI runner.
  it("picks the same day as puzzleNumberAt, hour by hour through both DST changes", { timeout: 30_000 }, () => {
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 3_600_000) {
      const now = new Date(t);
      expect(day(BOOT_DAY_CONFIG, now, 0, "", false)).toBe(puzzleNumberAt(now));
    }
    const midnight = new Date("2027-03-14T08:00:00Z"); // midnight PST, the day clocks spring forward
    expect(day(BOOT_DAY_CONFIG, new Date(midnight.getTime() - 1), 0, "", false)).toBe(puzzleNumberAt(midnight) - 1);
  });

  it("adds simulated days and honours ?n= only on the play page", () => {
    const now = new Date("2026-12-20T18:00:00Z");
    const today = puzzleNumberAt(now);
    expect(day(BOOT_DAY_CONFIG, now, 2, "?n=3", false)).toBe(today + 2);
    expect(day(BOOT_DAY_CONFIG, now, 0, "", true)).toBe(today);
    for (const search of ["?n=3", "?n=03", "?n=0", "?n=-1", "?n=2.5", "?n=abc", "?x=1&n=7", "?n=99999999999999999999"]) {
      expect(day(BOOT_DAY_CONFIG, now, 0, search, true)).toBe(parseRequestedPuzzleNumber(search) ?? today);
    }
  });

  it("is a self-contained script", () => {
    expect(() => new Function(bootScript())).not.toThrow();
  });
});
