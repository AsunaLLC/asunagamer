import { describe, expect, it } from "vitest";
import { findRepeats } from "@purrhaps/core";
import levelFile from "../../../content/levels/rule-breaker.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  type Action,
  allTiles,
  correctCount,
  isRule,
  isTestable,
  isValidPuzzle,
  matches,
  MIN_WIN_SCORE,
  PAR,
  WRONG_SORT_COST,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  review,
  type Rule,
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
    expect(shareBody(state, puzzle, 8)).toBe("🔬 1 test · 🐾 3 left\n🔬⬛🟪");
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

  it("is Purrfect within par, and a wrong sort costs three tries", () => {
    expect(PAR).toBe(3);
    expect(WRONG_SORT_COST).toBe(3);
    expect(resultOf(play(0, 0), puzzle, 8)).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "1 try · par 3" });
    expect(resultOf(play(2, 0), puzzle, 8)).toMatchObject({ score: 100, perfect: true, scoreLabel: "3 tries · par 3" });
    expect(resultOf(play(3, 0), puzzle, 8)).toMatchObject({ score: 90, perfect: false, scoreLabel: "4 tries · par 3" });
    expect(resultOf(play(0, 1), puzzle, 8)).toMatchObject({ tries: 4, score: 90, perfect: false, scoreLabel: "4 tries · par 3" });
    expect(resultOf(play(1, 1), puzzle, 8)).toMatchObject({ tries: 5, score: 80, perfect: false, scoreLabel: "5 tries · par 3" });
  });

  it("knocks you off once the tries run out, wrong sorts counting three", () => {
    expect(statusOf(play(2, 1, false), puzzle, 8)).toBe("playing"); // 5 tries
    expect(statusOf(play(2, 2, false), puzzle, 8)).toBe("lost"); // 8 tries
    expect(statusOf(play(1, 2), puzzle, 8)).toBe("won"); // the last try can still crack it
  });

  it("steps down across slower clears but never below the win floor", () => {
    expect(scoreOf(play(4, 0), puzzle, 8).score).toBe(80);
    expect(scoreOf(play(6, 0), puzzle, 8).score).toBe(60);
    expect(scoreOf(play(7, 0), puzzle, 8).score).toBe(50);
    expect(scoreOf(play(0, 2), puzzle, 8).score).toBe(60);
    expect(MIN_WIN_SCORE).toBeLessThanOrEqual(50);
  });

  it("gives a loss partial credit from the best sort, always below any win", () => {
    const lost = resultOf(play(5, 1, false), puzzle, 8);
    expect(lost).toMatchObject({ outcome: "lost", tries: 8, score: 25, perfect: false, scoreLabel: "Out of tries" });
    expect(resultOf(play(8, 0, false), puzzle, 8)).toMatchObject({ score: 0, scoreLabel: "Out of tries" });
    expect(lost.shareBody).toBe("🔬 5 tests · 🐾 0 left\n🔬🔬🔬🔬🔬⬛");
  });

  it("keeps the share card and label within host limits and free of the rule", () => {
    for (const state of [play(0, 0), play(7, 0), play(0, 7), play(8, 0, false)]) {
      const r = resultOf(state, puzzle, 8);
      expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
      expect(r.scoreLabel).not.toMatch(/\n/);
      expect(r.shareBody.length).toBeLessThanOrEqual(600);
      expect(r.shareBody).not.toMatch(/pink|odd|circle|square|triangle/i);
    }
  });
});

describe("content quality gate", () => {
  // Shaped like the old daily: the examples point straight at the true sort.
  it("rejects a puzzle you can win without testing", { timeout: 30_000 }, () => {
    const problems = qualityProblems(puzzle);
    expect(problems.join(" ")).toMatch(/without testing|% likely/);
  });
});

describe("levels", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "rule-breaker").map((p) => parsePuzzle(p.puzzle)));
  const levels = levelFile.levels.map((l) => [l.name, l.puzzle] as const);

  it("has at least three levels for this game, with stable unique ids", () => {
    expect(levelFile.game).toBe("rule-breaker");
    expect(levels.length).toBeGreaterThanOrEqual(3);
    const ids = levelFile.levels.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.slice(0, 3)).toEqual(["l1", "l2", "l3"]);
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
