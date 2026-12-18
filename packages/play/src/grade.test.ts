import { describe, expect, it } from "vitest";
import { aboveChance, averageParts, bandScore, clampScore, grade, ladderTier, solveScore } from "./grade";

describe("grade", () => {
  it("decides the outcome from the score alone", () => {
    expect(grade({ score: 0 })).toEqual({ outcome: "lost", score: 0, perfect: false });
    expect(grade({ score: 1 })).toEqual({ outcome: "won", score: 1, perfect: false });
    expect(grade({ score: 100 })).toEqual({ outcome: "won", score: 100, perfect: true });
  });

  it("never makes a loss perfect", () => {
    expect(grade({ score: 0, perfect: true }).perfect).toBe(false);
    expect(grade({ score: 70, perfect: true }).perfect).toBe(true);
  });

  it("rounds and clamps", () => {
    expect(grade({ score: 0.4 }).outcome).toBe("lost");
    expect(grade({ score: 150 }).score).toBe(100);
    expect(clampScore(Number.NaN)).toBe(0);
  });
});

describe("aboveChance", () => {
  it("is 0 at or below chance and 100 at max", () => {
    expect(aboveChance(12, 12, 24)).toBe(0);
    expect(aboveChance(3, 12, 24)).toBe(0);
    expect(aboveChance(24, 12, 24)).toBe(100);
    expect(aboveChance(18, 12, 24)).toBe(50);
  });

  it("gives anything above chance at least 1", () => {
    expect(aboveChance(12.01, 12, 24)).toBe(1);
  });
});

describe("averageParts", () => {
  it("averages, and one part done is never 0", () => {
    expect(averageParts([])).toBe(0);
    expect(averageParts([0, 0, 0])).toBe(0);
    expect(averageParts([1, 0, 0])).toBe(1);
    expect(averageParts([100, 50, 0])).toBe(50);
  });
});

describe("solveScore", () => {
  it("runs from 100 at best to 40 at worst; unsolved is 0", () => {
    expect(solveScore(false, 1, 1, 6)).toBe(0);
    expect(solveScore(true, 1, 1, 6)).toBe(100);
    expect(solveScore(true, 6, 1, 6)).toBe(40);
    expect(ladderTier(grade({ score: solveScore(true, 6, 1, 6) }))).toBe("cleared");
  });
});

describe("ladderTier", () => {
  it("matches the bands", () => {
    const t = (score: number) => ladderTier(grade({ score }));
    expect([0, 1, 59, 60, 79, 80, 99, 100].map(t)).toEqual([
      "missed", "cleared", "cleared", "good", "good", "great", "great", "purrfect",
    ]);
  });
});

describe("bandScore", () => {
  it("is 0 at chance, Cleared below good, Good at good and 100 at max", () => {
    expect([0, 30, 31, 47.5, 64.9, 65, 82.5, 99.4, 100].map((x) => bandScore(x, 30, 65))).toEqual([0, 0, 2, 30, 59, 60, 80, 99, 100]);
  });
  it("never lets an above-chance measure score 0", () => {
    expect(bandScore(30.01, 30, 65)).toBe(1);
  });
});
