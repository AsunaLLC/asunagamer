import { describe, expect, it } from "vitest";
import {
  adjacent,
  boardOf,
  cell,
  DEMO,
  extendProblem,
  hitsOf,
  isCompleteGuess,
  isValidPuzzle,
  knowledge,
  marks,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  sameWalk,
  scoreFor,
  shareBody,
  type State,
  statusOf,
  turns,
} from "./logic";
import { routesMatching } from "./solver";

// A 15-tile walk from the flap at (2,0) to the bowl at (1,5).
const P: Puzzle = {
  route: [
    [2, 0], [3, 0], [4, 0], [4, 1], [3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 4], [2, 4], [1, 4], [1, 5],
  ],
};
const B = boardOf(P);
const MAX = 5;
const truth = B.route;

/** Another legal walk of the same length, for wrong guesses. */
const other = routesMatching({ start: B.start, end: B.end, length: B.length }, 50).find((r) => r.some((c) => !B.onRoute.has(c)))!;

describe("puzzle validation", () => {
  it("accepts a good route", () => expect(puzzleProblem(P)).toBeNull());

  it.each([
    ["not an object", 7],
    ["no route", {}],
    ["bad pair", { route: [[0, 0, 1]] }],
    ["outside the garden", { route: P.route.map(([r, c]) => [r, c + 1]) }],
    ["too short", { route: P.route.slice(0, 13) }],
    ["a gap", { route: [...P.route.slice(0, 5), ...P.route.slice(6)] }],
    ["revisits a tile", { route: [...P.route.slice(0, 3), P.route[1], ...P.route.slice(3)] }],
    ["starts off the left edge", { route: P.route.slice(1) }],
  ])("rejects %s", (_, bad) => expect(isValidPuzzle(bad)).toBe(false));

  it("rejects a route that doesn't end on the right edge", () => {
    const route = P.route.slice(0, -1);
    expect(puzzleProblem({ route: [...route, [0, 4]] })).not.toBeNull();
  });

  it("rejects a route with too few turns", () => {
    // Down the left edge, along the bottom, up the right edge: 15 tiles, 2 turns.
    const route: [number, number][] = [];
    for (let r = 0; r < 6; r++) route.push([r, 0]);
    for (let c = 1; c < 6; c++) route.push([5, c]);
    for (let r = 4; r > 0; r--) route.push([r, 5]);
    expect(route).toHaveLength(15);
    expect(puzzleProblem({ route })).toMatch(/turns/);
  });
});

describe("drawing", () => {
  it("counts turns", () => expect(turns([cell(0, 0), cell(0, 1), cell(1, 1), cell(1, 2)])).toBe(2));
  it("knows neighbours", () => {
    expect(adjacent(cell(0, 0), cell(0, 1))).toBe(true);
    expect(adjacent(cell(0, 5), cell(1, 0))).toBe(false);
  });
  it("only extends to an unvisited neighbour", () => {
    const path = [B.start];
    expect(extendProblem(path, cell(3, 0), B)).toBeNull();
    expect(extendProblem(path, cell(4, 0), B)).toBe("not-next");
    expect(extendProblem([B.start, cell(3, 0)], B.start, B)).toBe("visited");
  });
  it("stops at the route length", () => {
    expect(extendProblem(truth.slice(0, -1), truth.at(-1)!, B)).toBeNull();
    expect(extendProblem(truth, cell(0, 5), B)).toBe("too-long");
  });
  it("makes the bowl the last step", () => {
    expect(extendProblem(truth.slice(0, -1), cell(0, 4), B)).toBe("bowl-last");
  });
  it("won't step onto the bowl early", () => {
    expect(extendProblem([cell(1, 4)], B.end, { ...B, start: cell(1, 4) })).toBe("bowl-early");
  });
  it("recognises a complete guess", () => {
    expect(isCompleteGuess(truth, B)).toBe(true);
    expect(isCompleteGuess(other, B)).toBe(true);
    expect(isCompleteGuess(truth.slice(0, -1), B)).toBe(false);
    expect(isCompleteGuess([...truth].reverse(), B)).toBe(false);
  });
});

describe("feedback and status", () => {
  it("lights tiles on the route and darkens the rest", () => {
    const m = marks(other, B);
    other.forEach((c, i) => expect(m[i]).toBe(B.onRoute.has(c)));
    expect(m[0]).toBe(true);
    expect(m.at(-1)).toBe(true);
  });
  it("remembers every clue", () => {
    const known = knowledge({ guesses: [other] }, B);
    expect(known.size).toBe(other.length);
    expect([...known].filter(([, on]) => !on).length).toBeGreaterThan(0);
  });
  it("wins on the route, loses after the last try", () => {
    expect(statusOf({ guesses: [] }, B, MAX)).toBe("playing");
    expect(statusOf({ guesses: [other, truth] }, B, MAX)).toBe("won");
    expect(statusOf({ guesses: Array(MAX - 1).fill(other) }, B, MAX)).toBe("playing");
    expect(statusOf({ guesses: Array(MAX).fill(other) }, B, MAX)).toBe("lost");
  });
});

describe("scoring", () => {
  it("maps tries to the Purrhaps tiers", () => {
    expect([1, 2, 3, 4, 5].map((t) => scoreFor(t, 5))).toEqual([100, 100, 80, 60, 40]);
    expect([1, 2, 3, 4].map((t) => scoreFor(t, 4))).toEqual([100, 100, 70, 40]);
  });
  it("reports a Purrfect win", () => {
    const r = resultOf({ guesses: [other, truth] }, B, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: 2, score: 100, perfect: true, scoreLabel: "Solved in 2/5" });
  });
  it("reports a plain win", () => {
    const r = resultOf({ guesses: [other, other, other, truth] }, B, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: 4, score: 60, perfect: false, scoreLabel: "Solved in 4/5" });
  });
  it("reports a loss with the best try", () => {
    const r = resultOf({ guesses: Array(MAX).fill(other) }, B, MAX)!;
    expect(r.outcome).toBe("lost");
    expect(r.score).toBe(0);
    expect(r.scoreLabel).toBe("Out of tries");
  });
  it("is still playing mid-game", () => expect(resultOf({ guesses: [other] }, B, MAX)).toBeNull());
  it("shares counts, never positions", () => {
    const state: State = { guesses: [other, truth] };
    const body = shareBody(state, B);
    const lines = body.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe(`${"🟪".repeat(10)} 15/15`);
    // A proportional bar, so the row doesn't map onto the garden.
    const hits = hitsOf(other, B);
    expect(lines[1]).toBe(`${"🟪".repeat(Math.floor((hits / 15) * 10))}${"⬛".repeat(10 - Math.floor((hits / 15) * 10))} ${hits}/15`);
    expect(body.length).toBeLessThan(600);
    const r = resultOf(state, B, MAX)!;
    expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
  });
});

describe("restore", () => {
  it.each([null, 3, "x", {}, { guesses: "no" }, { guesses: [[1, 2, 3]] }, { guesses: [[...truth, 99]] }])(
    "sanitizes %j to a fresh game",
    (saved) => expect(restoreState(saved, B, MAX)).toEqual({ guesses: [] }),
  );
  it("keeps good guesses and copies them", () => {
    const saved = { guesses: [other] };
    const state = restoreState(saved, B, MAX);
    expect(state.guesses).toEqual([other]);
    expect(state.guesses[0]).not.toBe(other);
  });
  it("caps at maxTries", () => {
    expect(restoreState({ guesses: Array(9).fill(other) }, B, MAX).guesses).toHaveLength(MAX);
  });
});

describe("solver", () => {
  it("finds the hidden route among the routes that fit every clue", () => {
    const known = knowledge({ guesses: [other] }, B);
    const fits = routesMatching({ start: B.start, end: B.end, length: B.length, known });
    expect(fits.some((r) => r.every((c) => B.onRoute.has(c)))).toBe(true);
    expect(fits.every((r) => r.every((c) => known.get(c) !== false))).toBe(true);
  });
});

describe("demo", () => {
  it("is a valid puzzle that isn't today's", () => {
    expect(puzzleProblem(DEMO.puzzle)).toBeNull();
    expect(DEMO.puzzle.route).not.toEqual(scheduledRoute());
  });
  it("has a first try that is a legal wrong walk", () => {
    const b = boardOf(DEMO.puzzle);
    expect(isCompleteGuess(DEMO.firstTry, b)).toBe(true);
    expect(statusOf({ guesses: [DEMO.firstTry] }, b, MAX)).toBe("playing");
    expect(sameWalk(DEMO.firstTry, b.route)).toBe(false);
    expect(hitsOf(DEMO.firstTry, b)).toBe(8); // the demo caption says "8 of 15 lit"
  });
});

function scheduledRoute() {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  return Object.values(days).flatMap((d) => d.puzzles).find((p) => p.game === "catwalk")!.puzzle.route;
}

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "catwalk").map((p) => [file, p] as const));
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => expect(puzzleProblem(day.puzzle)).toBeNull());
  it.each(mine)("%s has plenty of routes that look like it", (_, day) => {
    // Fairness: before any clue, the hidden walk is one of thousands.
    const b = boardOf(day.puzzle as Puzzle);
    expect(routesMatching(b, 2000).length).toBe(2000);
  });
});
