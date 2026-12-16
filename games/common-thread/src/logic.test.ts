import { describe, expect, it } from "vitest";
import { hints, isCorrect, isValidPuzzle, normalize, type Puzzle, restoreState, reviewLine, shareBody, splitLink, statusOf } from "./logic";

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
  it("adds a hint for each miss", () => {
    expect(hints(puzzle, 0)).toEqual({ clues: ["CAKE", "SWISS", "BLUE"], length: null, first: null });
    expect(hints(puzzle, 1).clues).toHaveLength(4);
    expect(hints(puzzle, 2)).toMatchObject({ length: 6, first: null });
    expect(hints(puzzle, 3)).toMatchObject({ length: 6, first: "C" });
  });
  it("wins, loses and shares", () => {
    expect(statusOf({ guesses: ["bread", "Cheese"] }, puzzle, 5)).toBe("won");
    expect(statusOf({ guesses: ["bread"] }, puzzle, 1)).toBe("lost");
    expect(shareBody({ guesses: ["bread", "milk", "cheese"] }, puzzle)).toBe("⬛⬛🟪");
  });
  it("restores only sensible guesses", () => {
    expect(restoreState({ guesses: ["bread", 3, "", "!!", "cheese"] }, 5).guesses).toEqual(["bread", "cheese"]);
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
    expect(reviewLine({ guesses: ["cheese"] }, puzzle, 5)).toBe("Found the thread on the first guess.");
    expect(reviewLine({ guesses: ["bread", "cheese"] }, puzzle, 5)).toBe("Found the thread on guess 2 of 5.");
    expect(reviewLine({ guesses: ["bread"] }, puzzle, 1)).toBe("Out of paws. The thread was CHEESE.");
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ game: string; puzzle: unknown }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).filter(([, d]) => d.game === "common-thread");
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});
