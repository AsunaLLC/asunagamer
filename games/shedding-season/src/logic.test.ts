import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  DEMO,
  fromPool,
  furBall,
  isValidPuzzle,
  misses,
  normalize,
  partScore,
  pounce,
  pounceProblem,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  shedLetter,
  solved,
  type State,
  statusOf,
} from "./logic";
import { SAMPLE } from "./sample";

const P = SAMPLE;
const MAX = 4;
const fresh = (): State => ({ pounces: [] });
const play = (moves: [number, string][], from = fresh()) => moves.reduce((s, [i, w]) => pounce(s, P, MAX, i, w), from);
const all = P.rungs.map((r, i) => [i, r.word] as [number, string]);

describe("letters", () => {
  it("finds the shed letter", () => {
    expect(shedLetter("STRANGE", "GARNET")).toBe("S");
    expect(shedLetter("GEAR", "EAR")).toBe("G");
    expect(shedLetter("GEAR", "EAT")).toBeNull();
    expect(shedLetter("GEAR", "GEAR")).toBeNull();
  });
  it("checks words against the fur ball", () => {
    expect(fromPool("GREAT", "STRANGE")).toBe(true);
    expect(fromPool("GREET", "STRANGE")).toBe(false);
  });
  it("normalizes typing", () => expect(normalize(" gar-net ")).toBe("GARNET"));
  it("jumbles the fur ball the same way every time, never as the word", () => {
    expect(furBall(P)).toBe(furBall(structuredClone(P)));
    expect(furBall(P)).not.toBe("STRANGE");
    expect([...furBall(P)].sort().join("")).toBe([..."STRANGE"].sort().join(""));
  });
});

describe("puzzle validation", () => {
  it("accepts the sample and the demo", () => {
    expect(puzzleProblem(P)).toBeNull();
    expect(puzzleProblem(DEMO)).toBeNull();
  });
  const bad = (f: (p: Puzzle) => void) => {
    const p = structuredClone(P);
    f(p);
    return p;
  };
  it.each([
    ["not an object", 7],
    ["too few rungs", { rungs: P.rungs.slice(0, 3) }],
    ["lowercase", bad((p) => (p.rungs[1]!.word = "garnet"))],
    ["a broken rung", bad((p) => (p.rungs[2]!.word = "GREAT" + "S"))],
    ["not shedding", bad((p) => (p.rungs[3]!.word = "GENT"))],
    ["no three-letter bottom", { rungs: P.rungs.slice(0, 4) }],
    ["a clue that gives it away", bad((p) => (p.rungs[4]!.clue = "You hear with it"))],
    ["an empty clue", bad((p) => (p.rungs[0]!.clue = " "))],
  ])("rejects %s", (_, p) => expect(isValidPuzzle(p)).toBe(false));
  it("parsePuzzle explains", () => expect(() => parsePuzzle({ rungs: [] })).toThrow("rungs"));
  it("content keys: the ladder is the answer, the letters the options", () => {
    expect(contentKeys(P)).toEqual({ answer: "STRANGE GARNET ANGER GEAR EAR", options: ["AEGNRST"] });
  });
});

describe("pouncing", () => {
  it("solves a rung", () => {
    const s = play([[1, "garnet"]]);
    expect(solved(s, P)).toEqual([false, true, false, false, false]);
    expect(misses(s, P)).toBe(0);
  });
  it("refuses, for free, words that can't fit", () => {
    const s = play([[1, "GARNET"]]);
    expect(pounceProblem(s, P, MAX, 2, "GRAND")).toBe("letters");
    expect(pounceProblem(s, P, MAX, 2, "GEAR")).toBe("length");
    expect(pounceProblem(s, P, MAX, 2, "STAGE")).toBe("above"); // not GARNET minus one
    expect(pounceProblem(s, P, MAX, 1, "ARGENT")).toBe("solved");
    const below = play([[3, "GEAR"]]);
    expect(pounceProblem(below, P, MAX, 2, "GRANT")).toBe("below"); // GRANT minus one can't make GEAR
    expect(pounceProblem(below, P, MAX, 2, "RANGE")).toBeNull();
  });
  it("a wrong word that fits is a slip, and can't be repeated", () => {
    const s = play([[2, "RANGE"]]);
    expect(misses(s, P)).toBe(1);
    expect(pounceProblem(s, P, MAX, 2, "range")).toBe("again");
  });
  it("wins when every rung is solved", () => {
    const s = play(all);
    expect(statusOf(s, P, MAX)).toBe("won");
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "Solved in 1/4" });
  });
  it("clears on the fourth slip if any rung is solved, scoring by rungs", () => {
    const bottom = P.rungs.length - 1;
    const s = play([[bottom, P.rungs[bottom]!.word], [3, "RATE"], [3, "TEAR"], [3, "SEAR"], [3, "NEAR"]]);
    expect(statusOf(s, P, MAX)).toBe("won");
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "won", tries: 4, score: partScore(1, P.rungs.length), perfect: false, scoreLabel: `1/${P.rungs.length} rungs` });
    expect([0, 1, 4, 5].map((n) => partScore(n, 5))).toEqual([0, 8, 31, 39]);
  });
  it("loses on the fourth slip with no rung solved", () => {
    const s = play([[2, "RANGE"], [3, "RAGE"], [4, "ERA"], [4, "ARE"], [1, "GARNET"]]);
    expect(statusOf(s, P, MAX)).toBe("lost");
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "lost", tries: 4, score: 0, perfect: false, scoreLabel: "Out of tries" });
  });
  it("scores slips", () => {
    expect([0, 1, 2, 3].map(scoreFor)).toEqual([100, 85, 70, 55]);
    const s = play([[2, "RANGE"], ...all]);
    expect(resultOf(s, P, MAX)).toMatchObject({ tries: 2, score: 85, perfect: false, scoreLabel: "Solved in 2/4" });
  });
  it("share text has no words", () => {
    const body = shareBody(play([[2, "RANGE"], ...all]), P);
    expect(body).toBe("🐾 7 letters down to 3\n🟪🟪🟧🟪🟪\n1 slip");
    for (const r of P.rungs) expect(body).not.toContain(r.word);
  });
});

describe("restore", () => {
  it.each([null, 1, { pounces: "x" }, { pounces: [[9, "X"]] }, { pounces: [["a", 1]] }])("sanitizes %#", (junk) =>
    expect(restoreState(junk, P, MAX)).toEqual(fresh()),
  );
  it("round-trips and drops illegal tails", () => {
    const s = play([[2, "RANGE"], [1, "GARNET"]]);
    expect(restoreState(JSON.parse(JSON.stringify(s)), P, MAX)).toEqual(s);
    expect(restoreState({ pounces: [...s.pounces, [3, "ZZZZ"]] }, P, MAX)).toEqual(s);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "shedding-season").map((p) => [file, p.puzzle] as const),
  );
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid ladder", (_, puzzle) => expect(puzzleProblem(puzzle)).toBeNull());
});
