import { describe, expect, it } from "vitest";
import { findRepeats, type KeyedPuzzle, normalizeKey } from "./content";

function keyed(puzzleNumber: number, slot: number, game: string, answer: string, options: string[]): KeyedPuzzle {
  return { puzzleNumber, slot, game, keys: { answer, options } };
}

describe("normalizeKey", () => {
  it("ignores case, accents, punctuation and spacing", () => {
    expect(normalizeKey("  Zoë   Saldaña! ")).toBe("zoe saldana");
    expect(normalizeKey("384,400")).toBe("384 400");
    expect(normalizeKey("3.5")).toBe("3.5");
  });
});

describe("findRepeats", () => {
  it("allows a game to come back with new content", () => {
    expect(
      findRepeats([
        keyed(1, 1, "common-thread", "FIRE", ["cease", "brand", "fly", "camp"]),
        keyed(4, 2, "common-thread", "TIDE", ["high", "riptide", "turn", "low"]),
        keyed(4, 3, "fat-cat", "FIRE", ["fire"]),
      ]),
    ).toEqual([]);
  });

  it("rejects a repeated answer within a game", () => {
    expect(
      findRepeats([
        keyed(1, 1, "common-thread", "FIRE", ["cease", "brand"]),
        keyed(5, 2, "common-thread", "fire", ["wild", "camp"]),
      ]),
    ).toEqual(['#5 puzzle 2 (common-thread) repeats the answer "fire" from #1']);
  });

  it("rejects the same set of options within a game, in any order", () => {
    expect(
      findRepeats([
        keyed(2, 1, "odd-one-out", "Fennec", ["Lynx", "Ocelot", "Fennec"]),
        keyed(3, 1, "odd-one-out", "Lynx", ["fennec", "lynx", "OCELOT"]),
      ]),
    ).toEqual(["#3 puzzle 1 (odd-one-out) repeats the content of #2"]);
  });

  it("counts a retired day's answers as used", () => {
    const retired = { ...keyed(0, 1, "common-thread", "fire", ["cease", "brand"]), label: "retired 2026-12-16T00-04-00Z.json" };
    expect(findRepeats([keyed(4, 3, "common-thread", "Fire", ["wild", "camp"]), retired])).toEqual([
      '#4 puzzle 3 (common-thread) repeats the answer "Fire" from retired 2026-12-16T00-04-00Z.json',
    ]);
  });
});
