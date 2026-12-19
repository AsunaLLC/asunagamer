import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  pawsFor,
  apply,
  boardOf,
  buildProblem,
  CELLS,
  DEMO,
  fortsFitting,
  isValidPuzzle,
  lineCells,
  type Move,
  parOf,
  pawsSpent,
  peekProblem,
  type Puzzle,
  puzzleProblem,
  remaining,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  type State,
  statusOf,
  views,
} from "./logic";

// A real daily-sized fort: 66 forts fit its views, par 3.
const P: Puzzle = {
  fort: [
    [0, 2, 4, 0],
    [0, 0, 2, 3],
    [2, 0, 3, 4],
    [1, 0, 4, 4],
  ],
};
const B = boardOf(P);
const MAX = 5;
const fresh = (): State => ({ moves: [] });
const play = (moves: Move[], from = fresh()) => moves.reduce((s, m) => apply(s, B, MAX, m), from);
const other = B.candidates.find((f) => f.some((h, i) => h !== B.heights[i]))!;

describe("views", () => {
  it("are the column and row maxima, the footprint and the total", () => {
    expect(B.front).toEqual([2, 2, 4, 4]);
    expect(B.side).toEqual([4, 3, 4, 4]);
    expect(B.footprint.filter(Boolean)).toHaveLength(10);
    expect(B.total).toBe(29);
  });
  it("every fitting fort really fits, and the true one is among them", () => {
    for (const f of B.candidates) {
      const v = views(f);
      expect([v.front, v.side, v.footprint, v.total]).toEqual([B.front, B.side, B.footprint, B.total]);
    }
    expect(B.candidates.some((f) => f.every((h, i) => h === B.heights[i]))).toBe(true);
    expect(B.candidates).toHaveLength(66);
  });
  it("gives up when too many forts fit", () => {
    const empty = Array(CELLS).fill(true);
    expect(fortsFitting([4, 4, 4, 4], [4, 4, 4, 4], empty, 40, 100)).toBeNull();
  });
  it("lines are rows then columns", () => {
    expect(lineCells(0)).toEqual([0, 1, 2, 3]);
    expect(lineCells(5)).toEqual([1, 5, 9, 13]);
  });
});

describe("puzzle validation", () => {
  it("accepts the sample", () => expect(puzzleProblem(P)).toBeNull());
  it.each([
    ["not an object", "fort"],
    ["three rows", { fort: P.fort.slice(0, 3) }],
    ["a tall stack", { fort: [[5, 0, 0, 0], ...P.fort.slice(1)] }],
    ["too few forts fit (the demo)", DEMO],
  ])("rejects %s", (_, p) => expect(isValidPuzzle(p)).toBe(false));
  it("parsePuzzle explains", () => expect(() => parsePuzzle({ fort: [] })).toThrow("rows"));
  it("content keys: the fort and its views", () => {
    expect(contentKeys(P)).toEqual({ answer: "0240 0023 2034 1044", options: ["front 2244 side 4344 top 0110001110111011 total 29"] });
  });
});

describe("par", () => {
  it("is the minimax number of paws", () => {
    expect(B.par).toBe(3);
    expect(parOf([B.heights])).toBe(0);
    expect(parOf(B.candidates.slice(0, 2))).toBe(1); // guess one; if wrong, build the other
  });
});

describe("moves", () => {
  it("a lamp shows a line and costs a paw", () => {
    const s = play([{ peek: 0 }]);
    expect(pawsSpent(s, B)).toBe(1);
    expect(remaining(B.candidates, s.moves, B.heights).every((f) => lineCells(0).every((c) => f[c] === B.heights[c]))).toBe(true);
  });
  it("refuses lamps that show nothing new, for free", () => {
    const s = play([{ peek: 0 }]);
    expect(peekProblem(s, B, MAX, 0)).toBe("lit");
    expect(peekProblem(s, B, MAX, 9)).toBe("line");
    expect(apply(s, B, MAX, { peek: 0 })).toBe(s);
  });
  it("refuses builds that don't fit the views, for free", () => {
    const tall = [...B.heights];
    tall[1] = 3; // column 2's shadow is only 2
    expect(buildProblem(fresh(), B, MAX, tall)).toBe("front");
    const off = [...B.heights];
    off[0] = 1;
    expect(buildProblem(fresh(), B, MAX, off)).toBe("footprint");
    const short = [...B.heights];
    short[10] = 2; // row 3 and column 3 keep a 4 elsewhere: only the total changes
    expect(buildProblem(fresh(), B, MAX, short)).toBe("total");
    const line = [...Array(8).keys()].find((l) => B.candidates.some((f) => lineCells(l).some((c) => f[c] !== B.heights[c])))!;
    const seen = play([{ peek: line }]);
    const wrongRow = B.candidates.find((f) => lineCells(line).some((c) => f[c] !== B.heights[c]))!;
    expect(buildProblem(seen, B, MAX, wrongRow)).toBe("peek");
  });
  it("a wrong build costs a paw and can't be repeated", () => {
    const s = play([{ build: other }]);
    expect(pawsSpent(s, B)).toBe(1);
    expect(buildProblem(s, B, MAX, other)).toBe("again");
  });
  it("the right build wins for free", () => {
    const s = play([{ peek: 0 }, { build: B.heights }]);
    expect(statusOf(s, B, MAX)).toBe("won");
    expect(resultOf(s, B, MAX)).toMatchObject({ outcome: "won", tries: 2, score: 100, perfect: true, scoreLabel: "1 paw · par 3" });
  });
  it("spending two paws past par loses", () => {
    expect(pawsFor(B, MAX)).toBe(5);
    expect(pawsFor(B, 3)).toBe(3);
    const wrong = B.candidates.filter((f) => f.some((h, i) => h !== B.heights[i])).slice(0, 6);
    const s = play(wrong.map((build) => ({ build })));
    expect(s.moves).toHaveLength(5);
    expect(statusOf(s, B, MAX)).toBe("lost");
    const r = resultOf(s, B, MAX)!;
    expect(r).toMatchObject({ outcome: "lost", tries: 5, score: 0, perfect: false });
    expect(r.scoreLabel).toBe("Out of tries");
  });
});

describe("scoring", () => {
  it("is Purrfect within par and Cleared on the spare paw", () => {
    expect([2, 3, 4].map((n) => scoreFor(n, 3))).toEqual([100, 100, 40]);
  });
  it("share text is lamps and builds only", () => {
    const s = play([{ build: other }, { peek: 2 }, { build: B.heights }]);
    expect(shareBody(s, B)).toBe("🐾 29 boxes, par 3\n⬛🟧🟪");
  });
});

describe("restore", () => {
  it.each([null, 3, { moves: "x" }, { moves: [{ peek: 99 }] }, { moves: [{ build: [1] }] }])("sanitizes %#", (junk) =>
    expect(restoreState(junk, B, MAX)).toEqual(fresh()),
  );
  it("round-trips moves and the draft", () => {
    const s: State = { ...play([{ peek: 1 }, { build: other }]), draft: B.heights.map((h) => (h ? 1 : 0)) };
    expect(restoreState(JSON.parse(JSON.stringify(s)), B, MAX)).toEqual(s);
  });
  it("drops a draft with boxes off the footprint", () => {
    expect(restoreState({ moves: [], draft: Array(CELLS).fill(1) }, B, MAX)).toEqual(fresh());
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "purrojection").map((p) => [file, p.puzzle] as const),
  );
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid fort", (_, puzzle) => expect(puzzleProblem(puzzle)).toBeNull());
});
