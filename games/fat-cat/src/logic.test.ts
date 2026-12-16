import { describe, expect, it } from "vitest";
import {
  bounds,
  closestIndex,
  formatNumber,
  isValidPuzzle,
  judge,
  LAST_TRY_SCORE,
  offBy,
  parseGuess,
  restoreState,
  resultOf,
  shareBody,
  statusOf,
} from "./logic";
import { contentKeys, parsePuzzle } from "./content";

const puzzle = { question: "How far is the Moon?", answer: 384_400, unit: "km", source: "NASA" };

describe("validation", () => {
  it("accepts a positive answer with text", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(isValidPuzzle({ ...puzzle, unit: "" })).toBe(true);
  });
  it.each([{ answer: 0 }, { answer: -3 }, { answer: "5" }, { answer: Infinity }, { question: "" }, { source: 4 }])(
    "rejects %j",
    (patch) => {
      expect(isValidPuzzle({ ...puzzle, ...patch })).toBe(false);
    },
  );
});

describe("parseGuess", () => {
  it.each([
    ["384,400", 384_400],
    [" 384 400 ", 384_400],
    ["1.5k", 1500],
    ["3m", 3_000_000],
    ["2bn", 2e9],
    ["2.5e6", 2_500_000],
    [".5", 0.5],
  ])("%s → %d", (input, n) => {
    expect(parseGuess(input)).toBe(n);
  });
  it.each(["", "abc", "-5", "0", "1.2.3", "5x", "1e99"])("rejects %j", (input) => {
    expect(parseGuess(input)).toBeNull();
  });
});

describe("judging", () => {
  it("bands guesses by how far off they are", () => {
    expect(judge(400_000, 384_400)).toEqual({ mark: "hit", direction: "lower" });
    expect(judge(300_000, 384_400)).toEqual({ mark: "near", direction: "higher" });
    expect(judge(1_000_000, 384_400)).toEqual({ mark: "miss", direction: "lower" });
    expect(judge(384_400, 384_400)).toEqual({ mark: "hit", direction: "exact" });
  });
  it("treats exactly 5% as a hit", () => {
    expect(judge(105, 100).mark).toBe("hit");
    expect(judge(125, 100).mark).toBe("near");
    expect(judge(126, 100).mark).toBe("miss");
  });
  it("tracks the narrowing range", () => {
    expect(bounds({ guesses: [100_000, 1_000_000, 200_000, 500_000] }, 384_400)).toEqual({ above: 200_000, below: 500_000 });
  });
});

describe("review", () => {
  it("says exactly how far off each guess was", () => {
    expect(offBy(384_400, 384_400)).toBe("Spot on");
    expect(offBy(390_000, 384_400)).toBe("1.5% high");
    expect(offBy(350_000, 384_400)).toBe("9.0% low");
    expect(offBy(200_000, 384_400)).toBe("48% low");
    expect(offBy(1_000_000, 384_400)).toBe("2.6× high");
  });
  it("keeps wild guesses short", () => {
    expect(offBy(2_500, 100)).toBe("25× high");
    expect(offBy(1e15, 384_400)).toBe("100×+ high");
    expect(offBy(1, 384_400)).toBe("99% low");
  });
  it("never rounds a guess into a closer colour band", () => {
    expect(judge(105.04, 100).mark).toBe("near");
    expect(offBy(105.04, 100)).toBe("5.1% high");
    expect(offBy(105, 100)).toBe("5.0% high");
    expect(offBy(125.2, 100)).toBe("26% high");
  });
  it("finds the closest guess by relative error, earliest on ties", () => {
    expect(closestIndex({ guesses: [] }, 100)).toBe(-1);
    expect(closestIndex({ guesses: [200, 80, 120, 90] }, 100)).toBe(3);
    expect(closestIndex({ guesses: [110, 90] }, 100)).toBe(0);
  });
});

describe("status, share and restore", () => {
  it("wins within 5% and loses after maxTries", () => {
    const state = { guesses: [1_000_000, 300_000, 390_000] };
    expect(statusOf(state, puzzle, 6)).toBe("won");
    expect(statusOf({ guesses: [1] }, puzzle, 1)).toBe("lost");
    expect(shareBody(state, puzzle)).toBe("🐾⬛⬇️\n🐾🟧⬆️\n🐾🟪🥛");
  });
  it("drops junk from saved state", () => {
    expect(restoreState({ guesses: [5, "6", -1, NaN, 7] }, 6).guesses).toEqual([5, 7]);
  });
  it("formats numbers for display", () => {
    expect(formatNumber(384_400)).toBe("384,400");
    expect(formatNumber(2.345)).toBe("2.35");
  });
});

describe("scoring (attempts model)", () => {
  const p100 = { ...puzzle, answer: 100 };
  it("is still playing until a hit or the last paw", () => {
    expect(resultOf({ guesses: [] }, p100, 6)).toBeNull();
    expect(resultOf({ guesses: [200, 50] }, p100, 6)).toBeNull();
  });
  it("makes a first-try pounce Purrfect", () => {
    expect(resultOf({ guesses: [104] }, p100, 6)).toEqual({
      outcome: "won",
      tries: 1,
      shareBody: "🐾🟪🥛",
      scoreLabel: "Purrfect pounce · 1/6",
      score: 100,
      perfect: true,
    });
  });
  it("steps slower wins down evenly to 40 on the last paw", () => {
    const scores = [1, 2, 3, 4, 5].map((misses) => {
      const r = resultOf({ guesses: [...Array<number>(misses).fill(200), 100] }, p100, 6)!;
      expect(r.outcome).toBe("won");
      expect(r.perfect).toBe(false);
      expect(r.scoreLabel).toBe(`Got the cream · ${misses + 1}/6`);
      return r.score;
    });
    expect(scores).toEqual([88, 76, 64, 52, 40]);
  });
  it("counts exactly 5% off as a win and just past it as a loss", () => {
    expect(resultOf({ guesses: [95] }, p100, 1)?.outcome).toBe("won");
    const lost = resultOf({ guesses: [94.9] }, p100, 1)!;
    expect(lost).toMatchObject({ outcome: "lost", tries: 1, perfect: false, scoreLabel: "No cream · 5.1% low" });
    expect(lost.score).toBe(33);
  });
  it("gives a loss partial credit for the closest guess, always below the slowest win", () => {
    const near = resultOf({ guesses: [300, 50, 80, 120, 90, 111] }, p100, 6)!;
    expect(near).toMatchObject({ outcome: "lost", tries: 6, perfect: false, scoreLabel: "No cream · 10% low" });
    expect(near.score).toBe(32);
    expect(near.score).toBeLessThan(LAST_TRY_SCORE);
    const wild = resultOf({ guesses: Array<number>(6).fill(1_000) }, p100, 6)!;
    expect(wild).toMatchObject({ score: 0, scoreLabel: "No cream · 10× high" });
  });
  it("keeps the label short and the share card free of numbers", () => {
    const r = resultOf({ guesses: [1_000_000, 200_000, 300_000, 350_000, 450_000, 420_000] }, puzzle, 6)!;
    expect(r.scoreLabel.length).toBeLessThanOrEqual(80);
    expect(r.shareBody).not.toMatch(/\d/);
    expect(r.shareBody).toBe("🐾⬛⬇️\n🐾⬛⬆️\n🐾🟧⬆️\n🐾🟧⬆️\n🐾🟧⬇️\n🐾🟧⬇️");
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "fat-cat").map((p) => [file, p] as const));
  it("is scheduled at least once", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});

describe("playtest levels", () => {
  const files = import.meta.glob<{ game: string; levels: { name: string; puzzle: unknown }[] }>("../../../content/playtest/fat-cat.json", {
    eager: true,
    import: "default",
  });
  const playtest = Object.values(files)[0]!;
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "fat-cat").map((p) => parsePuzzle(p.puzzle)));

  it("has three named levels for this game", () => {
    expect(playtest.game).toBe("fat-cat");
    expect(playtest.levels).toHaveLength(3);
    expect(new Set(playtest.levels.map((l) => l.name)).size).toBe(3);
  });
  it.each(playtest.levels.map((l) => [l.name, l.puzzle] as const))("%s passes parsePuzzle and is unused in the queue", (_, raw) => {
    const puzzle = parsePuzzle(raw);
    const used = new Set(queued.flatMap((q) => [contentKeys(q).answer, ...contentKeys(q).options]));
    expect(used.has(contentKeys(puzzle).answer)).toBe(false);
    expect(queued.some((q) => q.answer === puzzle.answer)).toBe(false);
  });
});
