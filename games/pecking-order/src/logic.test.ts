import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  dragCentre,
  dropSlot,
  isValidPuzzle,
  markOrder,
  move,
  type Puzzle,
  restoreState,
  resultOf,
  reveal,
  scoreOf,
  shareBody,
  solution,
  statusOf,
} from "./logic";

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
  it("moves an item and closes the gap, without mutating", () => {
    const order = [0, 1, 2, 3];
    expect(move(order, 0, 2)).toEqual([1, 2, 0, 3]);
    expect(move(order, 3, 0)).toEqual([3, 0, 1, 2]);
    expect(move(order, 1, 1)).toEqual([0, 1, 2, 3]);
    expect(order).toEqual([0, 1, 2, 3]);
  });
});

describe("dragging", () => {
  // Four 50px slots with 10px gaps: centres at 25, 85, 145, 205.
  const mids = [25, 85, 145, 205];
  it("stays put until the dragged centre passes a neighbour's centre", () => {
    expect(dropSlot(mids, 1, 85)).toBe(1);
    expect(dropSlot(mids, 1, 140)).toBe(1);
    expect(dropSlot(mids, 1, 150)).toBe(2);
    expect(dropSlot(mids, 1, 30)).toBe(1);
    expect(dropSlot(mids, 1, 20)).toBe(0);
  });
  it("can travel several slots in one drag, and never past the ends", () => {
    expect(dropSlot(mids, 0, 210)).toBe(3);
    expect(dropSlot(mids, 3, -500)).toBe(0);
    expect(dropSlot(mids, 3, 9999)).toBe(3);
  });
  it("keeps the dragged card in the list, but lets a tall card reach either end", () => {
    // A two-line 80px card on top, then three 40px cards, 10px apart.
    const tops = [0, 90, 140, 190];
    const heights = [80, 40, 40, 40];
    const mids2 = tops.map((t, i) => t + heights[i]! / 2);
    const bottom = dragCentre(tops, heights, 0, 9999);
    expect(bottom).toBeLessThanOrEqual(230);
    expect(dropSlot(mids2, 0, bottom)).toBe(3);
    // And the mirror image: the tall card at the bottom, dragged to the top.
    const upTops = [0, 50, 100, 150];
    const upHeights = [40, 40, 40, 80];
    const top = dragCentre(upTops, upHeights, 3, -9999);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(dropSlot(upTops.map((t, i) => t + upHeights[i]! / 2), 3, top)).toBe(0);
    expect(dragCentre(tops, heights, 1, -9999)).toBe(20);
  });
});

describe("reveal", () => {
  it("lists the real order with where the last submission had each item", () => {
    // Last order D B F A E C; real order A B C E D F.
    const rows = reveal({ guesses: [[0, 1, 2, 3, 4, 5]] }, puzzle);
    expect(rows.map((r) => r.item)).toEqual(solution(puzzle));
    expect(rows.map((r) => r.yours)).toEqual([3, 1, 5, 4, 0, 2]);
    expect(rows.map((r) => r.mark)).toEqual(["miss", "hit", "miss", "near", "miss", "miss"]);
  });
  it("is all hits after a win", () => {
    expect(reveal({ guesses: [[0, 1, 2, 3, 4, 5], solution(puzzle)] }, puzzle).every((r) => r.mark === "hit")).toBe(true);
  });
});

describe("status", () => {
  it("wins on a perfect order and loses after maxTries", () => {
    const miss = [0, 1, 2, 3, 4, 5];
    expect(statusOf({ guesses: [miss, solution(puzzle)] }, puzzle, 5)).toBe("won");
    expect(statusOf({ guesses: [miss] }, puzzle, 1)).toBe("lost");
    expect(statusOf({ guesses: [miss] }, puzzle, 5)).toBe("playing");
  });
  it("restores only valid orders", () => {
    const saved = { guesses: [[0, 1, 2, 3, 4, 5], [0, 0, 1, 2, 3, 4], [1, 2], "x"] };
    expect(restoreState(saved, puzzle, 5).guesses).toEqual([[0, 1, 2, 3, 4, 5]]);
  });
});

describe("scoring", () => {
  const miss = [0, 1, 2, 3, 4, 5]; // 1 of 6 in place
  const sorted = solution(puzzle);
  const won = (misses: number) => ({ guesses: [...Array.from({ length: misses }, () => miss), sorted] });

  it("is Purrfect only for a first-try sort", () => {
    expect(scoreOf(won(0), puzzle, 5)).toEqual({ score: 100, perfect: true, scoreLabel: "Sorted in 1/5 · top cat!" });
    expect(scoreOf(won(1), puzzle, 5)).toEqual({ score: 85, perfect: false, scoreLabel: "Sorted in 2/5" });
  });
  it("passes any sort within the paws, stepping down to 40 on the last one", () => {
    expect([2, 3, 4].map((m) => scoreOf(won(m), puzzle, 5).score)).toEqual([70, 55, 40]);
    expect(resultOf(won(4), puzzle, 5)).toMatchObject({ outcome: "won", tries: 5, perfect: false, scoreLabel: "Sorted in 5/5" });
  });
  it("gives a loss a little credit for cards in place, always below the slowest clear", () => {
    const lost = { guesses: [miss, miss, miss, miss, [3, 1, 5, 4, 2, 0]] }; // last try: 4 of 6 in place
    const result = resultOf(lost, puzzle, 5);
    expect(result).toMatchObject({ outcome: "lost", tries: 5, perfect: false, scoreLabel: "Out of paws · 4/6 in place" });
    expect(result.score).toBe(26);
    expect(result.score).toBeLessThan(40);
  });
  it("shares squares and paws, never the items", () => {
    expect(shareBody(won(1), puzzle, 5)).toBe("⬛🟪⬛⬛🟧⬛\n🟪🟪🟪🟪🟪🟪\n🐾🐾🐾");
    expect(shareBody(won(4), puzzle, 5)).not.toContain("🐾");
    expect(shareBody({ guesses: [miss, miss, miss, miss, miss] }, puzzle, 5).split("\n").at(-1)).toBe("😿");
    const text = shareBody(won(4), puzzle, 5) + scoreOf(won(4), puzzle, 5).scoreLabel;
    for (const it of puzzle.items) expect(text).not.toContain(it.display);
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

describe("playtest levels", () => {
  const files = import.meta.glob<{ game: string; levels: { name: string; puzzle: unknown }[] }>("../../../content/playtest/pecking-order.json", {
    eager: true,
    import: "default",
  });
  const file = Object.values(files)[0]!;
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });

  it("has three named levels for this game", () => {
    expect(file.game).toBe("pecking-order");
    expect(file.levels.map((l) => l.name.length > 0)).toEqual([true, true, true]);
  });
  it.each(file.levels.map((l) => [l.name, l.puzzle] as const))("%s passes the daily validation", (_, puzzle) => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });
  it("repeats no queued answer or content, so any level could become a real day", () => {
    const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "pecking-order"));
    const keyed = [...queued.map((p) => p.puzzle), ...file.levels.map((l) => l.puzzle)].map((puzzle, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "pecking-order",
      keys: contentKeys(parsePuzzle(puzzle)),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });
});

