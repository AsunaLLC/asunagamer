import { describe, expect, it } from "vitest";
import { isValidPuzzle, markOrder, type Puzzle, restoreState, shareBody, solution, statusOf, swap } from "./logic";

const item = (label: string, value: number) => ({ label, value, display: String(value) });

const puzzle: Puzzle = {
  prompt: "Sort by year",
  top: "Earliest",
  bottom: "Latest",
  items: [item("D", 1937), item("B", 1886), item("F", 1973), item("A", 1883), item("E", 1931), item("C", 1889)],
};

describe("validation", () => {
  it("accepts a good puzzle", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
  });
  it("rejects ties, too few items and missing text", () => {
    expect(isValidPuzzle({ ...puzzle, items: [...puzzle.items.slice(0, 5), item("X", 1937)] })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, items: puzzle.items.slice(0, 3) })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, prompt: " " })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, items: [...puzzle.items.slice(0, 5), { label: "X", value: "1" }] })).toBe(false);
  });
});

describe("marking", () => {
  it("knows the solution", () => {
    expect(solution(puzzle)).toEqual([3, 1, 5, 4, 0, 2]);
  });
  it("marks right, one-off and further-off slots", () => {
    // Starting order: D B F A E C → ranks 4 1 5 0 3 2
    expect(markOrder([0, 1, 2, 3, 4, 5], puzzle)).toEqual(["miss", "hit", "miss", "miss", "near", "miss"]);
    expect(markOrder(solution(puzzle), puzzle).every((m) => m === "hit")).toBe(true);
  });
  it("swaps without mutating", () => {
    const order = [0, 1, 2];
    expect(swap(order, 0, 2)).toEqual([2, 1, 0]);
    expect(order).toEqual([0, 1, 2]);
  });
});

describe("status", () => {
  it("wins on a perfect order and loses after maxTries", () => {
    const miss = [0, 1, 2, 3, 4, 5];
    expect(statusOf({ guesses: [miss, solution(puzzle)] }, puzzle, 5)).toBe("won");
    expect(statusOf({ guesses: [miss] }, puzzle, 1)).toBe("lost");
    expect(statusOf({ guesses: [miss] }, puzzle, 5)).toBe("playing");
    expect(shareBody({ guesses: [miss, solution(puzzle)] }, puzzle)).toBe("⬛🟪⬛⬛🟧⬛\n🟪🟪🟪🟪🟪🟪");
  });
  it("restores only valid orders", () => {
    const saved = { guesses: [[0, 1, 2, 3, 4, 5], [0, 0, 1, 2, 3, 4], [1, 2], "x"] };
    expect(restoreState(saved, puzzle, 5).guesses).toEqual([[0, 1, 2, 3, 4, 5]]);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "pecking-order").map((p) => [file, p] as const));
  it("is scheduled at least once", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});
