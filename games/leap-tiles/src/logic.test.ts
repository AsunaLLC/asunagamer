import { describe, expect, it } from "vitest";
import library from "../../../content/levels/leap-tiles.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  boardOf,
  canUndo,
  distancesTo,
  finished,
  landings,
  legalJumps,
  MAX_JUMPS,
  type Puzzle,
  puzzleProblem,
  replay,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  shortestRoute,
  SLACK,
  type State,
  statusOf,
  UNDO,
} from "./logic";
import { DEMO } from "./demo-board";

const level = library.levels[0]!.puzzle as Puzzle;
const B = boardOf(level);
const clone = (p: Puzzle): Puzzle => JSON.parse(JSON.stringify(p)) as Puzzle;

describe("jumps", () => {
  it("land exactly the tile's number away, up, down, left or right, inside the board", () => {
    // 5x5, a 2 in the middle reaches all four sides; a 4 in a corner reaches two tiles.
    const numbers = Array<number>(25).fill(1);
    numbers[12] = 2;
    numbers[0] = 4;
    expect(landings(numbers, 5, 12).sort((a, b) => a - b)).toEqual([2, 10, 14, 22]);
    expect(landings(numbers, 5, 0).sort((a, b) => a - b)).toEqual([4, 20]);
  });

  it("a 4 in the middle of a 5x5 is a dead end", () => {
    const numbers = Array<number>(25).fill(4);
    expect(landings(numbers, 5, 12)).toEqual([]);
  });

  it("par is the breadth-first distance and the shortest route walks it", () => {
    const route = shortestRoute(B);
    expect(route.length - 1).toBe(B.par);
    for (let i = 1; i < route.length; i++) expect(landings(B.numbers, B.size, route[i - 1]!)).toContain(route[i]);
    expect(route.at(-1)).toBe(B.fish);
    expect(distancesTo(B.numbers, B.size, B.fish)[B.start]).toBe(B.par);
  });
});

describe("parsePuzzle", () => {
  it("accepts the levels", () => {
    for (const l of library.levels) expect(() => parsePuzzle(l.puzzle)).not.toThrow();
  });

  it("rejects bad boards", () => {
    expect(puzzleProblem(null)).toMatch(/object/);
    expect(puzzleProblem({ grid: [[1]], start: [0, 0], fish: [0, 0] })).toMatch(/5x5/);
    const notSquare = clone(level);
    notSquare.grid[0] = notSquare.grid[0]!.slice(1);
    expect(puzzleProblem(notSquare)).toMatch(/square/);
    const big = clone(level);
    big.grid[1]![1] = B.size;
    expect(puzzleProblem(big)).toMatch(/whole numbers/);
    const twoFish = clone(level);
    twoFish.grid[5]![5] = 0;
    expect(puzzleProblem(twoFish)).toMatch(/fish tile/);
    const same = clone(level);
    same.start = [...same.fish];
    expect(puzzleProblem(same)).toMatch(/differ/);
    const off = clone(level);
    off.start = [9, 0];
    expect(puzzleProblem(off)).toMatch(/start/);
  });

  it("rejects an unreachable fish and a par out of range", () => {
    const walled = clone(level);
    // Every tile a 5 on a 6x6: only edge-to-edge jumps, the fish (not on such a line) is cut off.
    walled.grid = walled.grid.map((row) => row.map((n) => (n === 0 ? 0 : 5)));
    walled.fish = [2, 2];
    walled.grid = walled.grid.map((row, r) => row.map((_, c) => (r === 2 && c === 2 ? 0 : 5)));
    expect(puzzleProblem(walled)).toMatch(/reached/);
    const easy = clone(level);
    easy.start = shortestRoute(B).map((c) => [Math.floor(c / B.size), c % B.size] as [number, number]).at(-2)!;
    expect(puzzleProblem(easy)).toMatch(/par must be/);
  });

  it("content keys tell boards apart", () => {
    const keys = library.levels.map((l) => contentKeys(l.puzzle as Puzzle).answer);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("the levels pass the quality gate", () => {
    for (const l of library.levels) expect(qualityProblems(l.puzzle as Puzzle)).toEqual([]);
  });
});

describe("play", () => {
  it("only legal landings, undo takes the cat back but the jump still counts", () => {
    const first = legalJumps({ moves: [] }, B);
    expect(first).toEqual(landings(B.numbers, B.size, B.start));
    expect(canUndo({ moves: [] }, B)).toBe(false);
    const s = { moves: [first[0]!, UNDO] };
    expect(replay(s, B)).toEqual({ route: [B.start], used: 1 });
    expect(statusOf(s, B)).toBe("playing");
  });

  it("wins on the fish, loses when the jumps run out", () => {
    const route = shortestRoute(B).slice(1);
    expect(statusOf({ moves: route }, B)).toBe("won");
    const away = landings(B.numbers, B.size, B.start)[0]!;
    const wasted = Array.from({ length: B.cap }, (_, i) => (i % 2 === 0 ? away : UNDO));
    // cap/2 jumps spent so far; keep going until cap jumps are spent.
    const moves: number[] = [];
    while (replay({ moves }, B).used < B.cap) moves.push(away, UNDO);
    expect(statusOf({ moves: moves.slice(0, -1) }, B)).toBe("lost");
    expect(wasted.length).toBe(B.cap);
    expect(legalJumps({ moves: route }, B)).toEqual([]);
  });

  it("scores by real route lengths: Purrfect, Great, Good, then Cleared down to 40 on the last scored jump", () => {
    // Level 1 has real routes (no tile twice) of 7, 8 and 9 jumps.
    expect(B.lengths).toEqual([B.par, B.par + 1, B.par + 2]);
    expect(scoreFor(B.par, B)).toBe(100);
    expect(scoreFor(B.par + 1, B)).toBe(90);
    expect(scoreFor(B.par + 2, B)).toBe(70);
    expect(scoreFor(B.par + 3, B)).toBe(55);
    expect(scoreFor(B.par + SLACK, B)).toBe(40);
    expect(B.cap).toBe(B.par + SLACK);
    expect(B.cap).toBeLessThanOrEqual(MAX_JUMPS);
  });

  it("a count no real route has lands on the next real length's rung", () => {
    // Real routes of 7, 10 and 11 jumps: 8 or 9 (a wasted jump or two) is still Great.
    const board = { ...B, par: 7, cap: 12, lengths: [7, 10, 11] };
    expect([7, 8, 9, 10, 11, 12].map((u) => scoreFor(u, board))).toEqual([100, 90, 90, 90, 70, 55]);
  });

  it("past the scored jumps the floor stays live; the result stays the loss it was", () => {
    const away = landings(B.numbers, B.size, B.start)[0]!;
    const moves: number[] = [];
    while (replay({ moves }, B).used < B.cap) moves.push(away, UNDO);
    moves.pop();
    const out: State = { moves };
    expect(statusOf(out, B)).toBe("lost");
    const lost = resultOf(out, B)!;
    expect(lost).toMatchObject({ outcome: "lost", score: 0, continues: true, scoreLabel: "Out of tries" });
    // Keep jumping: back to the start, then the shortest route to the fish.
    const done: State = { moves: [...moves, UNDO, ...shortestRoute(B).slice(1)] };
    expect(legalJumps(out, B).length).toBeGreaterThan(0);
    expect(canUndo(out, B)).toBe(true);
    expect(finished(done, B)).toBe(true);
    expect(legalJumps(done, B)).toEqual([]);
    expect(resultOf(done, B)).toEqual(lost);
    // A reload keeps the unscored jumps too.
    expect(restoreState(done, B).moves).toEqual(done.moves);
  });

  it("result fields: par label, spoiler-free share, loss scores 0", () => {
    const win = resultOf({ moves: shortestRoute(B).slice(1) }, B)!;
    expect(win).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: B.par, scoreLabel: `${B.par} jumps (Purrfect in ${B.par})` });
    expect(win.shareBody).not.toMatch(/\d/);
    const away = landings(B.numbers, B.size, B.start)[0]!;
    const moves: number[] = [];
    while (replay({ moves }, B).used < B.cap) moves.push(away, UNDO);
    const loss = resultOf({ moves }, B)!;
    expect(loss).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Out of tries" });
    expect(shareBody(B.par + 2, B, true).length).toBeLessThan(600);
  });

  it("restoreState keeps only legal moves and stops at the end", () => {
    const route = shortestRoute(B).slice(1);
    expect(restoreState({ moves: [...route, route[0]] }, B).moves).toEqual(route);
    expect(restoreState({ moves: [99, "x", UNDO] }, B).moves).toEqual([]);
    expect(restoreState(null, B).moves).toEqual([]);
  });

  it("the demo board is not a level", () => {
    const keys = new Set(library.levels.map((l) => contentKeys(l.puzzle as Puzzle).options[0]));
    expect(keys.has(contentKeys(DEMO).options[0])).toBe(false);
  });
});

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
describe("scheduled days", () => {
  const ours = Object.values(days)
    .flatMap((d) => d.puzzles)
    .filter((p) => p.game === "leap-tiles");
  it.each(ours.length ? ours.map((p, i) => [i, p.puzzle] as const) : [[0, level] as const])("puzzle %i is valid and passes the gate", (_, p) => {
    expect(() => parsePuzzle(p)).not.toThrow();
    expect(qualityProblems(p as Puzzle)).toEqual([]);
  });
});
