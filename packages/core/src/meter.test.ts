import { describe, expect, it } from "vitest";
import { DAY_TARGET, dayMeter, dayVerdict, dayPoints, dayTier, LOSS_CAP, meterShareLine, meterStep, mewtexStreaks } from "./meter";
import type { PuzzleResult } from "./results";

const r = (puzzleNumber: number, slot: number, score: number, outcome: "won" | "lost" = "won"): PuzzleResult => ({
  puzzleNumber,
  slot,
  gameId: `g${slot}`,
  outcome,
  tries: 1,
  maxTries: 3,
  shareBody: "",
  score,
  perfect: score === 100,
  completedAt: "2026-12-18T00:00:00Z",
});

describe("dayPoints", () => {
  it("counts a win's score and caps a loss", () => {
    expect(dayPoints(r(1, 1, 65))).toBe(65);
    expect(dayPoints(r(1, 1, 50, "lost"))).toBe(LOSS_CAP);
    expect(dayPoints(r(1, 1, 12, "lost"))).toBe(12);
    // A last-try win (40) still beats the best loss.
    expect(dayPoints(r(1, 1, 40))).toBeGreaterThan(LOSS_CAP);
  });
});

describe("dayMeter", () => {
  it("fills by slot, marks Mewtex's line and the end of the day", () => {
    const part = dayMeter([r(1, 2, 85), r(1, 1, 100)], 3);
    expect(part).toMatchObject({ total: 185, max: 300, target: DAY_TARGET, done: false, beat: false });
    expect(part.segments.map((s) => s.slot)).toEqual([1, 2]);
    expect(part.segments[0]).toMatchObject({ points: 100, tier: "purrfect" });
    const full = dayMeter([r(1, 1, 100), r(1, 2, 85), r(1, 3, 30, "lost")], 3);
    expect(full).toMatchObject({ total: 215, done: true, beat: true, purrfect: false });
    expect(dayMeter([r(1, 1, 100), r(1, 2, 100), r(1, 3, 100)], 3).purrfect).toBe(true);
  });

  it("ignores other days and repeats of a slot", () => {
    expect(dayMeter([r(1, 1, 70), r(1, 1, 100), r(2, 2, 90)], 3, 1).total).toBe(70);
  });

  it("writes a spoiler-free share line", () => {
    expect(meterShareLine(dayMeter([r(1, 1, 100), r(1, 2, 85), r(1, 3, 40)], 3))).toBe("Purr meter 225/300 · you beat Mewtex");
    expect(meterShareLine(dayMeter([r(1, 1, 70), r(1, 2, 65), r(1, 3, 0, "lost")], 3))).toBe("Purr meter 135/300 · 65 short of Mewtex");
    expect(meterShareLine(dayMeter([r(1, 1, 100), r(1, 2, 100), r(1, 3, 100)], 3))).toBe("Purr meter 300/300 · a Purrfect day");
  });
});

describe("dayTier", () => {
  it("is nothing until a puzzle is finished, then the tier of the day so far", () => {
    expect(dayTier([])).toBeNull();
    expect(dayTier([r(1, 1, 72)])).toBe("good");
    expect(dayTier([r(1, 1, 100)])).toBe("purrfect");
  });

  it("knocks off a day without a win and keeps Purrfect for a sweep", () => {
    expect(dayTier([r(1, 1, 0, "lost"), r(1, 2, 20, "lost"), r(1, 3, 50, "lost")])).toBe("missed");
    expect(dayTier([r(1, 1, 100), r(1, 2, 100), r(1, 3, 100)])).toBe("purrfect");
    // 299/300 averages 99.7: Great, not Purrfect.
    expect(dayTier([r(1, 1, 100), r(1, 2, 100), r(1, 3, 99)])).toBe("great");
  });

  it("follows the meter: the average points a puzzle added, a loss capped", () => {
    // The user's day: 272/300.
    expect(dayTier([r(1, 1, 100), r(1, 2, 96), r(1, 3, 76)])).toBe("great");
    expect(dayTier([r(1, 1, 100), r(1, 2, 80), r(1, 3, 0, "lost")])).toBe("good");
    // A 64-point loss adds only LOSS_CAP: (100 + 80 + 30) / 3 = 70, Good (its raw score would make it 81, Great).
    expect(dayTier([r(1, 1, 100), r(1, 2, 80), r(1, 3, 64, "lost")])).toBe("good");
    expect(dayTier([r(1, 1, 50), r(1, 2, 0, "lost"), r(1, 3, 0, "lost")])).toBe("cleared");
  });

  it("is the meter's tier", () => {
    expect(dayMeter([r(1, 1, 100), r(1, 2, 96), r(1, 3, 76)], 3).tier).toBe("great");
    expect(dayMeter([r(1, 2, 85)], 3).tier).toBe("great");
    expect(dayMeter([], 3).tier).toBeNull();
  });
});

describe("meterStep", () => {
  it("says which puzzle carried the meter over the line, from earlier slots only", () => {
    const day = [r(1, 1, 100), r(1, 2, 85), r(1, 3, 40)];
    expect(meterStep(day, 1, 3)).toMatchObject({ before: 0, crossed: false });
    expect(meterStep(day, 2, 3)).toMatchObject({ before: 100, crossed: false });
    expect(meterStep(day, 2, 3).after.total).toBe(185);
    expect(meterStep(day, 3, 3)).toMatchObject({ before: 185, crossed: true });
    // Once over, later puzzles don't cross it again.
    expect(meterStep([r(1, 1, 100), r(1, 2, 100), r(1, 3, 90)], 3, 3).crossed).toBe(false);
    expect(meterStep(day, 3, 3).after).toMatchObject({ total: 225, done: true, beat: true });
  });
});

describe("mewtexStreaks", () => {
  const day = (n: number, a: number, b: number, c: number) => [r(n, 1, a), r(n, 2, b), r(n, 3, c)];
  it("counts finished days over the line, ending today or yesterday", () => {
    const results = [...day(1, 100, 100, 0), ...day(2, 80, 70, 60), ...day(3, 100, 70, 40), ...day(4, 90, 90, 90), r(5, 1, 100)];
    // Day 1 (200) and 4 (270) beat it; 2 (210) too; 3 (210) too. Day 5 isn't finished.
    expect(mewtexStreaks(results, 5, 3)).toEqual({ current: 4, best: 4, days: 4 });
    expect(mewtexStreaks([...day(1, 90, 90, 90), ...day(2, 10, 10, 10), ...day(3, 90, 90, 90)], 3, 3)).toEqual({ current: 1, best: 1, days: 2 });
  });
});

describe("dayVerdict", () => {
  it("is Purrfect for a sweep, beat over the line, short under it", () => {
    expect(dayVerdict({ purrfect: true, beat: true })).toBe("purrfect");
    expect(dayVerdict({ purrfect: false, beat: true })).toBe("beat");
    expect(dayVerdict({ purrfect: false, beat: false })).toBe("short");
  });

  it("matches a real day's meter", () => {
    const day = (score: number) => [1, 2, 3].map((slot) => r(1, slot, score));
    expect(dayVerdict(dayMeter(day(100), 3))).toBe("purrfect");
    expect(dayVerdict(dayMeter(day(70), 3))).toBe("beat");
    expect(dayVerdict(dayMeter(day(60), 3))).toBe("short");
  });
});
