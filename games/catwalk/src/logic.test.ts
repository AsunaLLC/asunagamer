import { describe, expect, it } from "vitest";
import {
  adjacent,
  boardOf,
  cell,
  DEMO,
  brokenClues,
  cluesKept,
  drawnWalk,
  extendProblem,
  giveUp,
  isCompleteGuess,
  isValidPuzzle,
  knowledge,
  MAX_KEPT,
  missedGiven,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  sameWalk,
  scoreFor,
  shareBody,
  type State,
  statusOf,
  submitWalk,
  triesUsed,
  turns,
} from "./logic";
import { contentProblem } from "./content";
import { routesMatching } from "./solver";

// A 15-tile walk from the flap at (2,0) to the bowl at (1,5).
const P: Puzzle = {
  route: [
    [2, 0], [3, 0], [4, 0], [4, 1], [3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 4], [2, 4], [1, 4], [1, 5],
  ],
};
const B = boardOf(P);
const truth = B.route;

/** Another legal walk of the same length, for wrong guesses. */
const other = routesMatching({ start: B.start, end: B.end, length: B.length }, 50).find((r) => r.some((c) => !B.onRoute.has(c)))!;

/** `n` wrong walks submitted. */
const missed = (n: number, from: State = { guesses: [] }): State => Array.from({ length: n }).reduce<State>((s) => submitWalk(s, B, other), from);
const solvedAfter = (misses: number) => submitWalk(missed(misses), B, truth);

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

describe("clues and status", () => {
  it("counts the route's tiles per row and column", () => {
    expect(B.rowCounts).toEqual([0, 5, 4, 4, 2, 0]);
    expect(B.colCounts).toEqual([3, 4, 1, 3, 3, 1]);
    expect(B.rowCounts.reduce((a, b) => a + b)).toBe(B.length);
  });
  it("names the clues a walk breaks", () => {
    expect(brokenClues(truth, B)).toEqual({ rows: [], cols: [] });
    expect(cluesKept(truth, B)).toBe(12);
    const b = brokenClues(other, B);
    expect(b.rows.length + b.cols.length).toBeGreaterThan(0);
  });
  it("shows only the paw prints", () => {
    const board = boardOf({ ...P, given: [[1, 2]] });
    expect([...knowledge(board)]).toEqual([[cell(1, 2), true]]);
    expect(missedGiven(truth, board)).toEqual([]);
    expect(missedGiven(other, board).length).toBe(other.includes(cell(1, 2)) ? 0 : 1);
  });
  it("wins on the route, plays on after any number of wrong walks, and is lost only by giving up", () => {
    expect(statusOf({ guesses: [] }, B)).toBe("playing");
    expect(statusOf(missed(30), B)).toBe("playing");
    expect(statusOf(solvedAfter(1), B)).toBe("won");
    expect(statusOf(giveUp(missed(1), B), B)).toBe("lost");
  });
  it("ignores walks and giving up once the puzzle is over", () => {
    const won = solvedAfter(0);
    expect(submitWalk(won, B, other)).toBe(won);
    expect(giveUp(won, B)).toBe(won);
    const quit = giveUp(missed(1), B);
    expect(submitWalk(quit, B, truth)).toBe(quit);
  });
});

describe("scoring", () => {
  it("scores every solve, fewer tries more", () => {
    expect([1, 2, 3, 4, 5, 6].map(scoreFor)).toEqual([100, 77, 69, 65, 62, 60]);
    expect(scoreFor(5000)).toBe(50);
  });
  it("reports a Purrfect win on the first try", () => {
    expect(resultOf(solvedAfter(0), B)).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "1 try (Purrfect in 1)" });
  });
  it("the right walk on try 12 is a win with the real count", () => {
    const r = resultOf(solvedAfter(11), B)!;
    expect(r).toMatchObject({ outcome: "won", tries: 12, perfect: false, scoreLabel: "12 tries (Purrfect in 1)" });
    expect(r.score).toBeGreaterThanOrEqual(50);
  });
  it("keeps the latest walks and counts the rest, past what the host stores", () => {
    const state = solvedAfter(149);
    expect(state.guesses).toHaveLength(MAX_KEPT);
    expect(triesUsed(state)).toBe(150);
    expect(resultOf(state, B)).toMatchObject({ outcome: "won", tries: 100, scoreLabel: "150 tries (Purrfect in 1)" });
    expect(restoreState(JSON.parse(JSON.stringify(state)), B)).toEqual(state);
  });
  it("giving up scores 0 and survives a reload", () => {
    const state = giveUp(missed(2), B);
    expect(resultOf(state, B)).toMatchObject({ outcome: "lost", score: 0, perfect: false, tries: 2, scoreLabel: "Gave up" });
    expect(restoreState(JSON.parse(JSON.stringify(state)), B)).toEqual(state);
    expect(resultOf(giveUp({ guesses: [] }, B), B)).toMatchObject({ outcome: "lost", score: 0, tries: 1 });
  });
  it("shares kept and broken clues, never positions", () => {
    const lines = shareBody(solvedAfter(1), B).split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("15-tile walk");
    expect(lines[1]).toContain("⬛");
    expect(lines[2]).toBe(`${"🟪".repeat(6)} ${"🟪".repeat(6)}`);
  });
  it("the share card shows the last tries and stays short however many there were", () => {
    expect(shareBody(solvedAfter(6), B)).toMatch(/\nand 1 earlier try$/);
    const long = shareBody({ ...solvedAfter(60), before: 1_000_000 }, B);
    expect(long).toMatch(/\nand \d+ earlier tries$/);
    expect(long.length).toBeLessThanOrEqual(600);
  });
});

describe("restore", () => {
  it.each([null, 3, "x", {}, { guesses: "no" }, { guesses: [[1, 2, 3]] }, { guesses: [[...truth, 99]] }, { guesses: [], before: -2 }])(
    "sanitizes %j to a fresh game",
    (saved) => expect(restoreState(saved, B)).toEqual({ guesses: [] }),
  );
  it("an old board with three wrong walks, once a loss, plays on and can be won", () => {
    const state = restoreState({ guesses: [other, other, other] }, B);
    expect(resultOf(state, B)).toBeNull();
    expect(drawnWalk(state, B)).toEqual(other);
    expect(resultOf(submitWalk(state, B, truth), B)).toMatchObject({ outcome: "won", tries: 4 });
  });
  it("keeps the walk being drawn, with or without tries", () => {
    for (const guesses of [[], [other]]) {
      for (const path of [truth.slice(0, 4), truth, [B.start]]) {
        const state = restoreState({ guesses, path }, B);
        expect(state).toEqual({ guesses, path });
        expect(drawnWalk(state, B)).toEqual(path);
      }
    }
    expect(submitWalk({ guesses: [], path: truth }, B, other)).toEqual({ guesses: [other] });
  });
  it.each([
    ["not a list", "x"],
    ["empty", []],
    ["off the flap", truth.slice(1, 4)],
    ["a gap", [truth[0], truth[2]]],
    ["a repeat", [truth[0], truth[1], truth[0]]],
    ["outside the garden", [B.start, B.start - 1]],
    ["not whole tiles", [B.start, "13"]],
    ["too long", [...truth, cell(0, 5)]],
    ["a finished length off the bowl", [...truth.slice(0, -1), cell(0, 4)]],
  ])("drops a bad walk: %s", (_, path) => {
    expect(restoreState({ guesses: [other], path }, B)).toEqual({ guesses: [other] });
  });
});

describe("solver", () => {
  it("finds exactly the hidden route from every clue", () => {
    expect(routesMatching(B)).toEqual([truth]);
  });
  it("finds more walks from half the clues", () => {
    expect(routesMatching({ start: B.start, end: B.end, length: B.length, rowCounts: B.rowCounts }).length).toBeGreaterThan(1);
  });
  it("can leave a clue out with Infinity", () => {
    const rowCounts = B.rowCounts.map((n, i) => (i === 1 ? Infinity : n));
    const fits = routesMatching({ ...B, rowCounts });
    expect(fits).toContainEqual(truth);
  });
  it("rejects a payload more than one walk fits", () => {
    const open = { route: P.route };
    // Rows only would allow several walks; with both counts this route is unique, so content accepts it.
    expect(contentProblem(open)).toBeNull();
    expect(contentProblem({ route: P.route, given: [[0, 0]] })).toMatch(/given/);
  });
});

describe("demo", () => {
  it("is a valid, unique puzzle that isn't today's", () => {
    expect(contentProblem(DEMO.puzzle)).toBeNull();
    expect(DEMO.puzzle.route).not.toEqual(scheduledRoute());
  });
  it("has a first try that passes the paw prints and breaks four clues", () => {
    const b = boardOf(DEMO.puzzle);
    expect(isCompleteGuess(DEMO.firstTry, b)).toBe(true);
    expect(missedGiven(DEMO.firstTry, b)).toEqual([]);
    expect(statusOf({ guesses: [DEMO.firstTry] }, b)).toBe("playing");
    // The demo caption names rows 3 and 4 and columns 3 and 4.
    expect(brokenClues(DEMO.firstTry, b)).toEqual({ rows: [2, 3], cols: [2, 3] });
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
  it.each(mine)("%s is a valid puzzle with one walk that fits", (_, day) => expect(contentProblem(day.puzzle)).toBeNull());
});
