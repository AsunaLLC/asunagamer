import { describe, expect, it } from "vitest";
import { aboveChance, averageParts, bandScore, clampScore, grade, ladderTier, routeScore, solveScore } from "./grade";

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

describe("routeScore", () => {
  const tierOf = (score: number) => ladderTier(grade({ score }));

  it("puts the shortest, the next and the one after on Purrfect, Great and Good", () => {
    expect([7, 8, 9].map((u) => tierOf(routeScore(true, u, [7, 8, 9], 12)))).toEqual(["purrfect", "great", "good"]);
  });

  it("is Cleared past the third real length, down to 40 on the last scored move", () => {
    expect([10, 11, 12].map((u) => routeScore(true, u, [7, 8, 9], 12))).toEqual([55, 48, 40]);
    expect(tierOf(routeScore(true, 10, [7, 8, 9], 12))).toBe("cleared");
  });

  it("lands a count between two real lengths on the longer one's rung", () => {
    // Real routes of 6, 8 and 10 moves (parity): 7 moves is Great, 9 is Good.
    expect([6, 7, 8, 9, 10, 11].map((u) => tierOf(routeScore(true, u, [6, 8, 10], 14)))).toEqual(["purrfect", "great", "great", "good", "good", "cleared"]);
  });

  it("scores 0 unsolved or past the budget", () => {
    expect(routeScore(false, 7, [7, 8, 9], 12)).toBe(0);
    expect(routeScore(true, 13, [7, 8, 9], 12)).toBe(0);
  });

  it("handles fewer than three real lengths", () => {
    expect([5, 6, 7].map((u) => tierOf(routeScore(true, u, [5], 7)))).toEqual(["purrfect", "cleared", "cleared"]);
  });
});
