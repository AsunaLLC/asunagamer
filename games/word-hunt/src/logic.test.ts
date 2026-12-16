import { describe, expect, it } from "vitest";
import { isAllowedGuess, letterMarks, restoreState, scoreGuess, shareBody, statusOf } from "./logic";

describe("scoreGuess", () => {
  it("marks hits, near misses and misses", () => {
    expect(scoreGuess("crate", "crane")).toEqual(["hit", "hit", "hit", "miss", "hit"]);
    expect(scoreGuess("nacre", "crane")).toEqual(["near", "near", "near", "near", "hit"]);
  });

  it("does not over-count repeated letters", () => {
    // Answer has one "e": only the exact-position "e" counts.
    expect(scoreGuess("geese", "crane")).toEqual(["miss", "miss", "miss", "miss", "hit"]);
    // Answer has one "e": the first "e" is near, the second is a miss.
    expect(scoreGuess("speed", "abide")).toEqual(["miss", "miss", "near", "miss", "near"]);
    // A hit consumes the letter before near matches are counted.
    expect(scoreGuess("eerie", "abide")).toEqual(["miss", "miss", "miss", "near", "hit"]);
  });
});

describe("isAllowedGuess", () => {
  it("accepts dictionary words, simple plurals and the answer", () => {
    expect(isAllowedGuess("crane", "pixel")).toBe(true);
    expect(isAllowedGuess("hands", "pixel")).toBe(true);
    expect(isAllowedGuess("pixel", "pixel")).toBe(true);
  });

  it("rejects non-words and malformed input", () => {
    expect(isAllowedGuess("zzzzz", "crane")).toBe(false);
    expect(isAllowedGuess("cran", "crane")).toBe(false);
    expect(isAllowedGuess("CRANE", "crane")).toBe(false);
  });
});

describe("game status", () => {
  it("tracks won, lost and playing", () => {
    expect(statusOf({ guesses: ["slate"] }, "crane", 6)).toBe("playing");
    expect(statusOf({ guesses: ["slate", "crane"] }, "crane", 6)).toBe("won");
    expect(statusOf({ guesses: Array(6).fill("slate") }, "crane", 6)).toBe("lost");
  });

  it("builds keyboard colours from the best mark per letter", () => {
    const marks = letterMarks({ guesses: ["nacre", "crane"] }, "crane");
    expect(marks.get("c")).toBe("hit");
    expect(marks.get("n")).toBe("hit");
  });

  it("builds a spoiler-free share grid", () => {
    expect(shareBody({ guesses: ["slate", "crane"] }, "crane")).toBe("⬛⬛🟦⬛🟦\n🟦🟦🟦🟦🟦");
  });

  it("sanitizes restored state", () => {
    expect(restoreState(null, 6)).toEqual({ guesses: [] });
    expect(restoreState({ guesses: ["crane", 3, "BAD!!"] }, 6)).toEqual({ guesses: ["crane"] });
  });
});
