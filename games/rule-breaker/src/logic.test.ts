import { describe, expect, it } from "vitest";
import {
  allTiles,
  correctCount,
  isRule,
  isTestable,
  isValidPuzzle,
  matches,
  type Puzzle,
  puzzleProblem,
  restoreState,
  review,
  type Rule,
  shareBody,
  type State,
  statusOf,
  type Tile,
} from "./logic";

const t = (count: 1 | 2 | 3, color: Tile["color"], fill: Tile["fill"], shape: Tile["shape"]): Tile => ({
  count,
  color,
  fill,
  shape,
});

// Odd count, unless pink.
const rule: Rule = { all: [{ attr: "count", in: [1, 3] }, { not: { attr: "color", in: ["pink"] } }] };

const puzzle: Puzzle = {
  rule,
  explanation: "Odd number of shapes, unless they're pink.",
  follows: [t(1, "purple", "solid", "circle"), t(3, "tangerine", "hollow", "triangle")],
  breaks: [t(2, "purple", "solid", "circle"), t(1, "pink", "hollow", "square")],
  mystery: [
    t(3, "pink", "solid", "circle"),
    t(1, "tangerine", "solid", "square"),
    t(2, "pink", "solid", "triangle"),
    t(3, "purple", "hollow", "triangle"),
    t(2, "purple", "hollow", "square"),
    t(1, "tangerine", "hollow", "circle"),
  ],
};
const right = [false, true, false, true, false, true];

describe("rules", () => {
  it("evaluates all / any / not", () => {
    expect(matches(rule, t(3, "purple", "solid", "square"))).toBe(true);
    expect(matches(rule, t(3, "pink", "solid", "square"))).toBe(false);
    expect(matches(rule, t(2, "purple", "solid", "square"))).toBe(false);
    expect(matches({ any: [{ attr: "shape", in: ["circle"] }, { attr: "fill", in: ["hollow"] }] }, t(2, "pink", "hollow", "square"))).toBe(true);
  });
  it("rejects malformed rules", () => {
    expect(isRule(rule)).toBe(true);
    expect(isRule({ attr: "size", in: [1] })).toBe(false);
    expect(isRule({ attr: "count", in: [4] })).toBe(false);
    expect(isRule({ attr: "count", in: [] })).toBe(false);
    expect(isRule({ all: [] })).toBe(false);
    expect(isRule({ not: { not: { not: { not: { not: { attr: "count", in: [1] } } } } } })).toBe(false);
  });
  it("knows all 54 tiles", () => {
    expect(allTiles()).toHaveLength(54);
  });
});

describe("puzzle validation", () => {
  it("accepts a consistent puzzle", () => {
    expect(puzzleProblem(puzzle)).toBeNull();
  });
  it("rejects examples that contradict the rule", () => {
    expect(puzzleProblem({ ...puzzle, follows: [t(2, "purple", "solid", "square")] })).toMatch(/follows/);
    expect(puzzleProblem({ ...puzzle, breaks: [t(1, "purple", "solid", "square")] })).toMatch(/breaks/);
  });
  it("rejects repeated tiles and one-sided mystery sets", () => {
    expect(puzzleProblem({ ...puzzle, mystery: [puzzle.follows[0]!, ...puzzle.mystery.slice(1)] })).toMatch(/different/);
    const allBreak = puzzle.mystery.map((m) => ({ ...m, color: "pink" as const }));
    expect(puzzleProblem({ ...puzzle, mystery: allBreak })).not.toBeNull();
  });
});

describe("play", () => {
  it("refuses to test examples, mystery tiles and repeats", () => {
    const state: State = { actions: [{ kind: "test", tile: t(3, "purple", "solid", "square") }] };
    expect(isTestable(puzzle, state, puzzle.follows[0]!)).toBe("example");
    expect(isTestable(puzzle, state, puzzle.mystery[2]!)).toBe("mystery");
    expect(isTestable(puzzle, state, t(3, "purple", "solid", "square"))).toBe("tested");
    expect(isTestable(puzzle, state, t(2, "tangerine", "solid", "square"))).toBe("ok");
  });
  it("counts correct verdicts, wins on six and shares without spoilers", () => {
    expect(correctCount(puzzle, right)).toBe(6);
    const wrong = right.map((v, i) => (i < 2 ? !v : v));
    expect(correctCount(puzzle, wrong)).toBe(4);
    const state: State = {
      actions: [
        { kind: "test", tile: t(3, "purple", "solid", "square") },
        { kind: "sort", verdicts: wrong },
        { kind: "sort", verdicts: right },
      ],
    };
    expect(statusOf(state, puzzle, 8)).toBe("won");
    expect(statusOf({ actions: state.actions.slice(0, 2) }, puzzle, 2)).toBe("lost");
    expect(shareBody(state, puzzle)).toBe("🔬 1 test\n🟪🟪🟪🟪⬛⬛\n🟪🟪🟪🟪🟪🟪");
  });
  it("reviews tests, every sort and the last sort tile by tile", () => {
    const wrong = right.map((v, i) => (i < 2 ? !v : v));
    const state: State = {
      actions: [
        { kind: "test", tile: t(3, "purple", "solid", "square") },
        { kind: "sort", verdicts: right.map((v, i) => (i < 3 ? !v : v)) },
        { kind: "test", tile: t(2, "tangerine", "solid", "square") },
        { kind: "sort", verdicts: wrong },
      ],
    };
    const r = review(state, puzzle);
    expect(r.tests).toBe(2);
    expect(r.sorts).toEqual([3, 4]);
    expect(r.tiles.map((x) => x.truth)).toEqual(right);
    expect(r.tiles.map((x) => x.said)).toEqual(wrong);
    expect(review({ actions: [] }, puzzle).tiles.every((x) => x.said === null)).toBe(true);
  });
  it("restores only well-formed actions", () => {
    const saved = { actions: [{ kind: "test", tile: { shape: "hexagon" } }, { kind: "sort", verdicts: [true] }, { kind: "sort", verdicts: right }] };
    expect(restoreState(saved, 8).actions).toEqual([{ kind: "sort", verdicts: right }]);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ game: string; puzzle: unknown }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).filter(([, d]) => d.game === "rule-breaker");
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(puzzleProblem(day.puzzle)).toBeNull();
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});
