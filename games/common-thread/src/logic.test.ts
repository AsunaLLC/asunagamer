import { describe, expect, it } from "vitest";
import { parsePuzzle } from "./content";
import { hints, isCorrect, isValidPuzzle, normalize, PASS, type Puzzle, restoreState, resultOf, reviewLine, scoreOf, shareBody, splitLink, statusOf } from "./logic";

const puzzle: Puzzle = {
  clues: ["CAKE", "SWISS", "BLUE", "COTTAGE"],
  answer: "CHEESE",
  links: ["cheesecake", "Swiss cheese", "blue cheese", "cottage cheese"],
};

describe("validation", () => {
  it("accepts a puzzle whose links contain clue and answer", () => {
    expect(isValidPuzzle(puzzle)).toBe(true);
  });
  it("rejects wrong clue counts and links that don't fit", () => {
    expect(isValidPuzzle({ ...puzzle, clues: puzzle.clues.slice(0, 3) })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, links: ["cheesecake", "Swiss roll", "blue cheese", "cottage cheese"] })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, answer: "" })).toBe(false);
    expect(isValidPuzzle({ ...puzzle, accept: [3] })).toBe(false);
  });
});

describe("guessing", () => {
  it("ignores case, spaces and punctuation", () => {
    expect(normalize(" Chee-se! ")).toBe("cheese");
    expect(isCorrect("cheese", puzzle)).toBe(true);
    expect(isCorrect("cheeses", puzzle)).toBe(false);
    expect(isCorrect("cheeses", { ...puzzle, accept: ["cheeses"] })).toBe(true);
  });
  it("starts with two clues and adds one per miss or skip, nothing else", () => {
    expect(hints(puzzle, 0)).toEqual({ clues: ["CAKE", "SWISS"] });
    expect(hints(puzzle, 1).clues).toHaveLength(3);
    expect(hints(puzzle, 2).clues).toHaveLength(4);
    expect(hints(puzzle, 5).clues).toHaveLength(4);
  });
  it("a skip uses a try, never wins and shares as orange", () => {
    expect(isCorrect(PASS, puzzle)).toBe(false);
    expect(statusOf({ guesses: [PASS, "cheese"] }, puzzle, 3)).toBe("won");
    expect(shareBody({ guesses: [PASS, "cheese"] }, puzzle, 3)).toBe("🟧🟪 🐾");
    expect(restoreState({ guesses: [PASS, "bread"] }, 3).guesses).toEqual([PASS, "bread"]);
  });
  it("wins, loses and shares", () => {
    expect(statusOf({ guesses: ["bread", "Cheese"] }, puzzle, 5)).toBe("won");
    expect(statusOf({ guesses: ["bread"] }, puzzle, 1)).toBe("lost");
    expect(shareBody({ guesses: ["bread", "milk", "cheese"] }, puzzle, 5)).toBe("⬛⬛🟪 🐾🐾");
    expect(shareBody({ guesses: ["bread", "cheese"] }, puzzle, 3)).toBe("⬛🟪 🐾");
    expect(shareBody({ guesses: ["a", "b", "c", "d", "cheese"] }, puzzle, 5)).toBe("⬛⬛⬛⬛🟪");
    expect(shareBody({ guesses: ["bread"] }, puzzle, 1)).toBe("⬛ 😿");
  });
  it("restores only sensible guesses", () => {
    expect(restoreState({ guesses: ["bread", 3, "", "!!", "cheese"] }, 5).guesses).toEqual(["bread", "cheese"]);
  });
});

describe("scoring", () => {
  const found = (n: number) => ({ guesses: [...["a", "b", "c", "d"].slice(0, n - 1), "cheese"] });
  it("scores three tries as Purrfect, Good, Cleared", () => {
    expect([1, 2, 3].map((n) => scoreOf(found(n), puzzle, 3).score)).toEqual([100, 70, 40]);
  });
  it("steps from Purrfect on the first guess down to a pass on the last", () => {
    expect([1, 2, 3, 4, 5].map((n) => scoreOf(found(n), puzzle, 5).score)).toEqual([100, 85, 70, 55, 40]);
    expect(scoreOf(found(1), puzzle, 5)).toEqual({ score: 100, perfect: true, scoreLabel: "Solved in 1/5" });
    expect(scoreOf(found(2), puzzle, 5)).toEqual({ score: 85, perfect: false, scoreLabel: "Solved in 2/5" });
    expect(scoreOf(found(1), puzzle, 1).score).toBe(100);
  });
  it("scores a loss as zero and reports a complete, spoiler-free result", () => {
    const lost = { guesses: ["a", "b", "c", "d", "e"] };
    expect(resultOf(lost, puzzle, 5)).toEqual({ outcome: "lost", tries: 5, shareBody: "⬛⬛⬛⬛⬛ 😿", score: 0, perfect: false, scoreLabel: "Out of tries" });
    const won = resultOf(found(3), puzzle, 5);
    expect(won).toMatchObject({ outcome: "won", tries: 3, score: 70, perfect: false });
    expect(`${won.scoreLabel} ${won.shareBody}`.toLowerCase()).not.toContain("cheese");
  });
});

describe("results review", () => {
  it("splits each link around the answer, keeping its own spelling", () => {
    expect(splitLink("cheesecake", "CAKE", "CHEESE")).toEqual(["", "cheese", "cake"]);
    expect(splitLink("Swiss cheese", "SWISS", "CHEESE")).toEqual(["Swiss ", "cheese", ""]);
    expect(splitLink("ice-cream cone", "CONE", "icecream")).toEqual(["", "ice-cream", " cone"]);
  });
  it("prefers the answer outside the clue", () => {
    expect(splitLink("fireman fire", "FIREMAN", "FIRE")).toEqual(["fireman ", "fire", ""]);
  });
  it("names the answer and when it was found", () => {
    expect(reviewLine({ guesses: ["cheese"] }, puzzle, 5)).toBe("Found the thread from just two clues.");
    expect(reviewLine({ guesses: ["bread", "cheese"] }, puzzle, 5)).toBe("Found the thread on guess 2 of 5.");
    expect(reviewLine({ guesses: ["bread"] }, puzzle, 1)).toBe("Out of paws. The thread was CHEESE.");
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "common-thread").map((p) => [file, p] as const));
  it("is scheduled at least once", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});

describe("playtest levels", () => {
  const files = import.meta.glob<{ game: string; levels: { name: string; puzzle: unknown }[] }>("../../../content/playtest/common-thread.json", {
    eager: true,
    import: "default",
  });
  const levels = Object.values(files).flatMap((f) => f.levels);
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "common-thread").map((p) => p.puzzle));
  const optionSet = (p: Puzzle) => p.clues.map(normalize).sort().join("|");

  it("are three named levels for this game", () => {
    expect(Object.values(files).map((f) => f.game)).toEqual(["common-thread"]);
    expect(levels.map((l) => l.name.trim().length > 0)).toEqual([true, true, true]);
  });
  it.each(levels)("$name passes parsePuzzle", ({ puzzle }) => {
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });
  it("could be promoted: no answer or clue set already in the queue, and none repeated", () => {
    const mineAll = [...queued, ...levels.map((l) => parsePuzzle(l.puzzle))];
    expect(new Set(mineAll.map((p) => normalize(p.answer))).size).toBe(mineAll.length);
    expect(new Set(mineAll.map(optionSet)).size).toBe(mineAll.length);
  });
});
