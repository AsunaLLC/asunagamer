import { puzzleNumberAt, puzzleStartsAt } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { BOOT_DAY, BOOT_DAY_CONFIG, bootScript } from "./boot";
import { parseRequestedPuzzleNumber } from "./day";

type Day = (config: object, now: Date, search: string, play: boolean) => number | null;
const day = new Function(`return (${BOOT_DAY});`)() as Day;

describe("boot script", () => {
  // 8,760 time-zone conversions: fast alone, slow on a busy CI runner.
  it("picks the same day as puzzleNumberAt, hour by hour through both DST changes", { timeout: 30_000 }, () => {
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 3_600_000) {
      const now = new Date(t);
      expect(day(BOOT_DAY_CONFIG, now, "", false)).toBe(puzzleNumberAt(now));
    }
    const midnight = new Date("2027-03-14T08:00:00Z"); // midnight PST, the day clocks spring forward
    expect(day(BOOT_DAY_CONFIG, new Date(midnight.getTime() - 1), "", false)).toBe(puzzleNumberAt(midnight) - 1);
  });

  it("honours ?n= only on the play page", () => {
    const now = new Date(puzzleStartsAt(5).getTime() + 10 * 3_600_000);
    const today = puzzleNumberAt(now);
    expect(day(BOOT_DAY_CONFIG, now, "?n=3", false)).toBe(today);
    expect(day(BOOT_DAY_CONFIG, now, "", true)).toBe(today);
    for (const search of ["?n=3", "?n=03", "?n=0", "?n=-1", "?n=2.5", "?n=abc", "?x=1&n=7", "?n=99999999999999999999"]) {
      expect(day(BOOT_DAY_CONFIG, now, search, true)).toBe(parseRequestedPuzzleNumber(search) ?? today);
    }
  });

  it("leaves other days to the app when past days are locked", () => {
    const now = new Date(puzzleStartsAt(5).getTime() + 10 * 3_600_000);
    const today = puzzleNumberAt(now);
    const locked = { ...BOOT_DAY_CONFIG, lock: true };
    expect(day(locked, now, "?n=3", true)).toBeNull();
    expect(day(locked, now, `?n=${today}`, true)).toBe(today);
    expect(day(locked, now, "?n=3", false)).toBe(today);
  });

  it("is a self-contained script", () => {
    expect(() => new Function(bootScript())).not.toThrow();
  });
});
