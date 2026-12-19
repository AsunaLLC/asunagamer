import { describe, expect, it } from "vitest";
import library from "../../../content/levels/quiet-paws.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  accuracy,
  bestTotal,
  boardOf,
  COLS,
  DEMO,
  extendProblem,
  isComplete,
  isValidPuzzle,
  noise,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  statusOf,
} from "./logic";
import { quietest, quietestStraight } from "./solver";
import { rng, routeWithin } from "./sim";

const MAX = 3;
const cell = (r: number, c: number) => r * COLS + c;
const demo = boardOf(DEMO.puzzle);
const clone = (p: Puzzle): Puzzle => structuredClone(p);

describe("puzzle validation", () => {
  it("accepts the demo and every level", () => {
    expect(puzzleProblem(DEMO.puzzle)).toBeNull();
    for (const l of library.levels) expect(isValidPuzzle(l.puzzle)).toBe(true);
  });

  it.each<[string, (p: Puzzle) => unknown]>([
    ["not an object", () => null],
    ["too few rows", (p) => ({ ...p, creaks: p.creaks.slice(0, 5) })],
    ["too many rows", (p) => ({ ...p, creaks: [...p.creaks, ...p.creaks] })],
    ["a short row", (p) => ({ ...p, creaks: p.creaks.map((r, i) => (i === 2 ? r.slice(1) : r)) })],
    ["a creak of 10", (p) => ({ ...p, creaks: p.creaks.map((r, i) => (i === 2 ? [10, ...r.slice(1)] : r)) })],
    ["a zero board", (p) => ({ ...p, creaks: p.creaks.map((r, i) => (i === 2 ? [0, ...r.slice(1)] : r)) })],
    ["a fraction", (p) => ({ ...p, creaks: p.creaks.map((r, i) => (i === 2 ? [1.5, ...r.slice(1)] : r)) })],
    ["the cat off the floor", (p) => ({ ...p, cat: [6, 0] })],
    ["the cat's board not 0", (p) => ({ ...p, creaks: p.creaks.map((r, i) => (i === 5 ? [3, ...r.slice(1)] : r)) })],
    ["the cat too close", (p) => ({ ...p, fridge: [4, 1], creaks: p.creaks.map((r, i) => (i === 4 ? [r[0]!, 0, ...r.slice(2)] : i === 0 ? [...r.slice(0, 5), 4] : r)) })],
  ])("rejects %s", (_, make) => {
    expect(puzzleProblem(make(clone(DEMO.puzzle)))).not.toBeNull();
    expect(() => parsePuzzle(make(clone(DEMO.puzzle)))).toThrow();
  });
});

describe("the quietest route", () => {
  it("is what Dijkstra finds, and no random route beats it", () => {
    expect(demo.par).toBe(11);
    expect(noise(demo.best, demo)).toBe(11);
    expect(isComplete(demo.best, demo)).toBe(true);
    const r = rng(4);
    for (const l of library.levels) {
      const b = boardOf(l.puzzle as Puzzle);
      for (let i = 0; i < 50; i++) {
        const route = routeWithin(b, 0, 999, r)!;
        expect(noise(route, b)).toBeGreaterThanOrEqual(b.par);
      }
    }
  });

  it("straight routes never beat it", () => {
    for (const l of library.levels) {
      const b = boardOf(l.puzzle as Puzzle);
      expect(quietestStraight(b.creak, b.rows, b.cols, b.start, b.end).total).toBeGreaterThanOrEqual(b.par);
      expect(quietest(b.creak, b.rows, b.cols, b.start, b.end).total).toBe(b.par);
    }
  });
});

describe("drawing", () => {
  const path = [demo.start];
  it("steps only to a neighbouring board, never twice, and stops at the fridge", () => {
    expect(extendProblem(path, cell(4, 0), demo)).toBeNull();
    expect(extendProblem(path, cell(3, 0), demo)).toBe("not-next");
    expect(extendProblem([demo.start, cell(4, 0), cell(4, 1)], cell(4, 0), demo)).toBe("visited");
    expect(extendProblem(demo.best, cell(0, 4), demo)).toBe("arrived");
  });
  it("a route is complete only from the cat to the fridge", () => {
    expect(isComplete(DEMO.firstTry, demo)).toBe(true);
    expect(isComplete(DEMO.firstTry.slice(0, -1), demo)).toBe(false);
    expect(isComplete(DEMO.firstTry.slice(1), demo)).toBe(false);
    expect(noise(DEMO.firstTry, demo)).toBe(34);
  });
});

describe("status and scoring", () => {
  it("plays until three tries or the quietest route", () => {
    expect(statusOf({ tries: [] }, demo, MAX)).toBe("playing");
    expect(statusOf({ tries: [DEMO.firstTry] }, demo, MAX)).toBe("playing");
    expect(statusOf({ tries: [DEMO.firstTry, demo.best] }, demo, MAX)).toBe("done");
    expect(statusOf({ tries: [DEMO.firstTry, DEMO.firstTry, DEMO.firstTry] }, demo, MAX)).toBe("done");
  });

  it("scores the best try by accuracy: chance line 50%, Good at 80%, Purrfect at the quietest", () => {
    expect(accuracy(11, 11)).toBe(100);
    expect(scoreFor(11, 11)).toBe(100);
    expect(scoreFor(22, 11)).toBe(0); // exactly 50%
    expect(scoreFor(21, 11)).toBeGreaterThanOrEqual(1); // 52%
    expect(scoreFor(21, 11)).toBeLessThan(60);
    expect(scoreFor(10, 8)).toBe(60); // 80%
    expect(scoreFor(12, 11)).toBeGreaterThanOrEqual(80);
    expect(scoreFor(12, 11)).toBeLessThan(100);
  });

  it("a quietest route is a Purrfect par result", () => {
    const res = resultOf({ tries: [DEMO.firstTry, demo.best] }, demo, MAX)!;
    expect(res).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: 2, scoreLabel: "11 creaks · par 11" });
  });

  it("three loud routes are a loss with no credit", () => {
    const res = resultOf({ tries: [DEMO.firstTry, DEMO.firstTry, DEMO.firstTry] }, demo, MAX)!;
    expect(res).toMatchObject({ outcome: "lost", score: 0, perfect: false, tries: 3, scoreLabel: "Out of tries" });
  });

  it("the best try counts, not the last", () => {
    const b = boardOf(library.levels[1]!.puzzle as Puzzle);
    const near = routeWithin(b, b.par + 1, b.par + 3, rng(2))!;
    const loud = routeWithin(b, 3 * b.par, 4 * b.par, rng(3))!;
    const state = { tries: [loud, near, routeWithin(b, 2 * b.par + 1, 3 * b.par, rng(5))!] };
    expect(bestTotal(state, b)).toBe(noise(near, b));
    const r = resultOf(state, b, MAX)!;
    expect(r.score).toBe(scoreFor(noise(near, b), b.par));
    expect(r.scoreLabel).toBe(`${noise(near, b)} creaks · par ${b.par}`);
    expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
  });

  it("shares bars, never the route or the numbers", () => {
    const body = shareBody({ tries: [DEMO.firstTry, demo.best] }, demo);
    expect(body.length).toBeLessThanOrEqual(600);
    expect(body).not.toMatch(/\d/);
    expect(body.split("\n")).toHaveLength(3);
  });
});

describe("restore", () => {
  it.each([null, 7, {}, { tries: "x" }, { tries: [[1, 2, 3]] }, { tries: [["a"]] }])("sanitizes %j", (saved) => {
    expect(restoreState(saved, demo, MAX)).toEqual({ tries: [] });
  });
  it("keeps good tries, caps at three and stops at the quietest", () => {
    const t = DEMO.firstTry;
    expect(restoreState({ tries: [t, t, t, t] }, demo, MAX).tries).toHaveLength(3);
    expect(restoreState({ tries: [demo.best, t] }, demo, MAX).tries).toHaveLength(1);
  });
});

describe("content", () => {
  it("keys are the floor", () => {
    const k = contentKeys(DEMO.puzzle);
    expect(k.answer).toContain("564210");
    expect(k.options).toEqual([k.answer]);
  });
  it("the quality gate rejects a floor where heading straight is quietest", () => {
    const flat: Puzzle = { creaks: Array.from({ length: 6 }, () => Array<number>(6).fill(1)), cat: [5, 0], fridge: [0, 5] };
    flat.creaks[5]![0] = 0;
    flat.creaks[0]![5] = 0;
    expect(qualityProblems(flat).length).toBeGreaterThan(0);
    for (const l of library.levels) expect(qualityProblems(l.puzzle as Puzzle)).toEqual([]);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "quiet-paws").map((p) => [file, p] as const));
  // Until Mewtex schedules a day for it, there is nothing here; every scheduled payload must pass.
  it("every scheduled payload is valid and passes the quality gate", () => {
    for (const [, day] of mine) {
      expect(isValidPuzzle(day.puzzle)).toBe(true);
      expect(qualityProblems(parsePuzzle(day.puzzle))).toEqual([]);
    }
  });
});
