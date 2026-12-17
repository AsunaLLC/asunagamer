import { describe, expect, it } from "vitest";
import { findRepeats } from "@purrhaps/core";
import playtest from "../../../content/playtest/rule-breaker.json";
import { contentKeys, parsePuzzle } from "./content";
import {
  type Action,
  allTiles,
  correctCount,
  isRule,
  isTestable,
  isValidPuzzle,
  matches,
  PASS_AT,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  review,
  type Rule,
  scoreFor,
  scoreOf,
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
  it("stops testing after three, so the fourth paw is the sort", () => {
    const three: State = { actions: [t(3, "purple", "solid", "square"), t(2, "tangerine", "solid", "square"), t(1, "purple", "hollow", "square")].map((tile) => ({ kind: "test", tile })) };
    expect(isTestable(puzzle, three, t(2, "pink", "hollow", "circle"), 4)).toBe("paws");
    expect(isTestable(puzzle, three, t(2, "pink", "hollow", "circle"))).toBe("ok");
  });
  it("one sort ends the game: six or five right wins, and shares without spoilers", () => {
    expect(correctCount(puzzle, right)).toBe(6);
    const oneOff = right.map((v, i) => (i === 0 ? !v : v));
    const twoOff = right.map((v, i) => (i < 2 ? !v : v));
    const test: Action = { kind: "test", tile: t(3, "purple", "solid", "square") };
    expect(statusOf({ actions: [test] }, puzzle, 4)).toBe("playing");
    expect(statusOf({ actions: [test, { kind: "sort", verdicts: right }] }, puzzle, 4)).toBe("won");
    expect(statusOf({ actions: [test, { kind: "sort", verdicts: oneOff }] }, puzzle, 4)).toBe("won");
    expect(statusOf({ actions: [test, { kind: "sort", verdicts: twoOff }] }, puzzle, 4)).toBe("lost");
    expect(PASS_AT).toBe(5);
    expect(shareBody({ actions: [test, { kind: "sort", verdicts: oneOff }] }, puzzle, 4)).toBe("🔬 1/3 tests\n🟪🟪🟪🟪🟪⬛");
  });
  it("reviews the tests and the sort tile by tile", () => {
    const wrong = right.map((v, i) => (i < 2 ? !v : v));
    const state: State = {
      actions: [
        { kind: "test", tile: t(3, "purple", "solid", "square") },
        { kind: "test", tile: t(2, "tangerine", "solid", "square") },
        { kind: "sort", verdicts: wrong },
      ],
    };
    const r = review(state, puzzle);
    expect(r.tests).toBe(2);
    expect(r.sorts).toEqual([4]);
    expect(r.tiles.map((x) => x.truth)).toEqual(right);
    expect(r.tiles.map((x) => x.said)).toEqual(wrong);
    expect(review({ actions: [] }, puzzle).tiles.every((x) => x.said === null)).toBe(true);
  });
  it("restores only well-formed actions", () => {
    const saved = { actions: [{ kind: "test", tile: { shape: "hexagon" } }, { kind: "sort", verdicts: [true] }, { kind: "sort", verdicts: right }] };
    expect(restoreState(saved, 4).actions).toEqual([{ kind: "sort", verdicts: right }]);
    const extra = { actions: [1, 2, 3, 4, 5].map((n) => ({ kind: "test", tile: t(((n % 3) + 1) as 1, "purple", n > 2 ? "hollow" : "solid", "square") })) };
    expect(restoreState(extra, 4).actions).toHaveLength(3);
    expect(restoreState({ actions: [{ kind: "sort", verdicts: right }, { kind: "sort", verdicts: right }] }, 4).actions).toHaveLength(1);
  });
});

describe("scoring", () => {
  const tests = allTiles()
    .filter((tile) => isTestable(puzzle, { actions: [] }, tile) === "ok")
    .map((tile): Action => ({ kind: "test", tile }));
  const wrong = right.map((v, i) => (i === 0 ? !v : v));
  const play = (testCount: number, wrongSorts: number, won = true): State => ({
    actions: [
      ...tests.slice(0, testCount),
      ...Array.from({ length: wrongSorts }, (): Action => ({ kind: "sort", verdicts: wrong })),
      ...(won ? [{ kind: "sort", verdicts: right } as Action] : []),
    ],
  });

  it("scores the sort by tiles right: 6 Purrfect, 5 Good, less a small consolation", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(scoreFor)).toEqual([0, 5, 10, 15, 20, 75, 100]);
    expect(resultOf(play(3, 0), puzzle, 4)).toMatchObject({ outcome: "won", tries: 4, score: 100, perfect: true, scoreLabel: "6/6 tiles" });
    expect(resultOf(play(0, 0), puzzle, 4)).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true });
    expect(resultOf(play(1, 1, false), puzzle, 4)).toMatchObject({ outcome: "won", score: 75, perfect: false, scoreLabel: "5/6 tiles" });
    const twoOff: State = { actions: [{ kind: "sort", verdicts: right.map((v, i) => (i < 2 ? !v : v)) }] };
    expect(resultOf(twoOff, puzzle, 4)).toMatchObject({ outcome: "lost", score: 20, perfect: false, scoreLabel: "4/6 tiles" });
  });

  it("keeps the share card and label within host limits and free of the rule", () => {
    for (const state of [play(0, 0), play(3, 0), play(1, 1, false)]) {
      const r = resultOf(state, puzzle, 4);
      expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
      expect(r.scoreLabel).not.toMatch(/\n/);
      expect(r.shareBody.length).toBeLessThanOrEqual(600);
      expect(r.shareBody).not.toMatch(/pink|odd|circle|square|triangle/i);
    }
  });
});

describe("playtest levels", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "rule-breaker").map((p) => parsePuzzle(p.puzzle)));
  const levels = playtest.levels.map((l) => [l.name, l.puzzle] as const);

  it("has three levels for this game", () => {
    expect(playtest.game).toBe("rule-breaker");
    expect(levels).toHaveLength(3);
  });
  it.each(levels)("%s passes the daily puzzle validation", (_, puzzle) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });
  it("uses only answers and content the queue hasn't used, so any level could become a day", () => {
    const keyed = [...queued, ...levels.map(([, p]) => parsePuzzle(p))].map((p, i) => ({ puzzleNumber: i + 1, slot: 1, game: "rule-breaker", keys: contentKeys(p) }));
    expect(findRepeats(keyed)).toEqual([]);
  });
  it.each(levels)("%s has a name that doesn't give the rule away", (name, puzzle) => {
    const words = parsePuzzle(puzzle).explanation.toLowerCase().match(/[a-z]{4,}/g) ?? [];
    for (const w of words) expect(name.toLowerCase()).not.toContain(w);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "rule-breaker").map((p) => [file, p] as const));
  it("is scheduled at least once", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => {
    expect(puzzleProblem(day.puzzle)).toBeNull();
    expect(isValidPuzzle(day.puzzle)).toBe(true);
  });
});
