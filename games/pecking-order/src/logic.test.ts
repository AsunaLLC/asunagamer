import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import { IMPERIAL, UK } from "@purrhaps/sdk/units";
import {
  displayOf,
  isValidPuzzle,
  markOrder,
  NEAR_SCORE,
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

describe("measured puzzles", () => {
  const peaks: Puzzle = {
    prompt: "Sort these mountains by height, lowest first.",
    top: "Lowest",
    bottom: "Highest",
    unit: "m",
    items: [{ label: "Ben Nevis", value: 1345 }, { label: "Everest", value: 8849 }, { label: "Mont Blanc", value: 4806 }, { label: "Kilimanjaro", value: 5895 }],
  };
  it("needs no display text and shows values in the player's units, in the same order", () => {
    expect(isValidPuzzle(peaks)).toBe(true);
    expect(isValidPuzzle({ ...peaks, unit: undefined })).toBe(false);
    expect(displayOf(peaks.items[1]!, peaks)).toBe("8,849 m");
    expect(displayOf(peaks.items[1]!, peaks, IMPERIAL)).toBe("29,030 ft");
    expect(displayOf(peaks.items[1]!, peaks, UK)).toBe("8,849 m");
    expect(solution(peaks)).toEqual([0, 2, 3, 1]);
  });
  it("keeps a written display for puzzles without a unit", () => {
    expect(displayOf(puzzle.items[0]!, puzzle, IMPERIAL)).toBe("1937");
  });
});

describe("marking", () => {
  it("knows the solution", () => {
    expect(solution(puzzle)).toEqual([3, 1, 5, 4, 0, 2]);
  });
  it("marks each slot right or not, never how far off", () => {
    // Starting order: D B F A E C → ranks 4 1 5 0 3 2 (E is one place off, still just "miss")
    expect(markOrder([0, 1, 2, 3, 4, 5], puzzle)).toEqual(["miss", "hit", "miss", "miss", "miss", "miss"]);
    expect(markOrder(solution(puzzle), puzzle).every((m) => m === "hit")).toBe(true);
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
    expect(scoreOf(won(0), puzzle, 5)).toEqual({ score: 100, perfect: true, scoreLabel: "Solved in 1/5" });
    expect(scoreOf(won(1), puzzle, 5)).toEqual({ score: 85, perfect: false, scoreLabel: "Solved in 2/5" });
  });
  it("passes any sort within the lives, stepping down to 40 on the last one", () => {
    expect([2, 3, 4].map((m) => scoreOf(won(m), puzzle, 5).score)).toEqual([70, 55, 40]);
    expect(resultOf(won(4), puzzle, 5)).toMatchObject({ outcome: "won", tries: 5, perfect: false, scoreLabel: "Solved in 5/5" });
  });
  it("clears out of lives when the last try is nearly sorted, below the slowest sort", () => {
    const near = { guesses: [miss, miss, miss, miss, [3, 1, 5, 4, 2, 0]] }; // last try: 4 of 6 in place
    expect(resultOf(near, puzzle, 5)).toMatchObject({ outcome: "won", tries: 5, score: NEAR_SCORE, perfect: false, scoreLabel: "4/6 in place" });
    expect(NEAR_SCORE).toBeLessThan(40);
  });
  it("is Knocked off when the last try has three or more out of place", () => {
    const lost = { guesses: [miss, miss, miss, miss, miss] };
    expect(resultOf(lost, puzzle, 5)).toMatchObject({ outcome: "lost", tries: 5, score: 0, perfect: false, scoreLabel: "Out of tries" });
  });
  it("shares squares and paws, never the items", () => {
    expect(shareBody(won(1), puzzle, 5)).toBe("⬛🟪⬛⬛⬛⬛\n🟪🟪🟪🟪🟪🟪\n🐾🐾🐾");
    expect(shareBody(won(4), puzzle, 5)).not.toContain("🐾");
    expect(shareBody({ guesses: [miss, miss, miss, miss, miss] }, puzzle, 5).split("\n").at(-1)).toBe("😿");
    const text = shareBody(won(4), puzzle, 5) + scoreOf(won(4), puzzle, 5).scoreLabel;
    for (const it of puzzle.items) expect(text).not.toContain(it.display!);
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

describe("levels", () => {
  const files = import.meta.glob<{ game: string; levels: { id: string; name: string; puzzle: unknown }[] }>("../../../content/levels/pecking-order.json", {
    eager: true,
    import: "default",
  });
  const file = Object.values(files)[0]!;
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });

  it("has three named levels for this game, l1 to l3", () => {
    expect(file.game).toBe("pecking-order");
    expect(file.levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    expect(file.levels.every((l) => l.name.trim().length > 0)).toBe(true);
  });
  it.each(file.levels.map((l) => [l.name, l.puzzle] as const))("%s starts with no row in its right place", (_, puzzle) => {
    const p = parsePuzzle(puzzle);
    expect(markOrder(p.items.map((_, i) => i), p).filter((m) => m === "hit")).toEqual([]);
  });
  it.each(file.levels.map((l) => [l.name, l.puzzle] as const))("%s passes the daily validation", (_, puzzle) => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });
  it("repeats no daily answer or content, nor each other", () => {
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

