import { seeded } from "@purrhaps/play/shuffle";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/leap-tiles.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  boardOf,
  canUndo,
  distancesTo,
  giveUp,
  landings,
  legalJumps,
  MAX_LOG,
  type Puzzle,
  puzzleProblem,
  replay,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  shortestRoute,
  type State,
  statusOf,
  step,
  UNDO,
} from "./logic";
import { DEMO } from "./demo-board";
import { pick } from "./sim";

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
  const away = landings(B.numbers, B.size, B.start)[0]!;
  /** `n` jumps out from the start, each undone. */
  const wander = (n: number) => Array.from({ length: n }, () => [away, UNDO]).flat();
  const walk = (state: State, moves: readonly number[]) => moves.reduce((s, m) => step(s, B, m), state);

  it("only legal landings, undo takes the cat back but the jump still counts", () => {
    const first = legalJumps({ moves: [] }, B);
    expect(first).toEqual(landings(B.numbers, B.size, B.start));
    expect(canUndo({ moves: [] }, B)).toBe(false);
    const s = { moves: [first[0]!, UNDO] };
    expect(replay(s, B)).toEqual({ route: [B.start], used: 1 });
    expect(statusOf(s, B)).toBe("playing");
  });

  it("wins on the fish, and the floor is done", () => {
    const won = { moves: shortestRoute(B).slice(1) };
    expect(statusOf(won, B)).toBe("won");
    expect(legalJumps(won, B)).toEqual([]);
    expect(canUndo(won, B)).toBe(false);
    expect(giveUp(won, B)).toBe(won);
  });

  it("scores by real route lengths, and every solve scores however long it took", () => {
    // Level 1 has real routes (no tile twice) of 7, 8 and 9 jumps.
    expect(B.lengths).toEqual([B.par, B.par + 1, B.par + 2]);
    expect([0, 1, 2].map((x) => scoreFor(B.par + x, B))).toEqual([100, 95, 85]);
    expect(scoreFor(2 * B.par, B)).toBeGreaterThanOrEqual(60);
    expect(scoreFor(50 * B.par, B)).toBeGreaterThanOrEqual(50);
  });

  it("a count no real route has lands on the next real length's rung", () => {
    // Real routes of 7, 10 and 11 jumps: 8 or 9 (a wasted jump or two) scores like 10.
    const board = { ...B, par: 7, cap: 12, lengths: [7, 10, 11] };
    expect([7, 8, 9, 10, 11].map((u) => scoreFor(u, board))).toEqual([100, 95, 95, 95, 85]);
  });

  it("result fields: real count, spoiler-free share", () => {
    const win = resultOf({ moves: shortestRoute(B).slice(1) }, B)!;
    expect(win).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: B.par, scoreLabel: `${B.par} jumps (Purrfect in ${B.par})` });
    expect(win.shareBody).not.toMatch(/\d/);
  });

  it("a board saved far past the old limit carries on, and reaching the fish is a win with the real count", () => {
    const old: State = { moves: wander(150) };
    const state = restoreState(old, B);
    expect(state).toEqual(old);
    expect(resultOf(state, B)).toBeNull();
    const r = resultOf(walk(state, shortestRoute(B).slice(1)), B)!;
    expect(r).toMatchObject({ outcome: "won", perfect: false, tries: 100, scoreLabel: `${150 + B.par} jumps (Purrfect in ${B.par})` });
    expect(r.score).toBeGreaterThanOrEqual(50);
    expect(r.score).toBeLessThan(60);
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
  });

  it("giving up is the only loss: it scores 0, ends the board and survives a reload", () => {
    const state = giveUp({ moves: wander(2) }, B);
    expect(resultOf(state, B)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Gave up", tries: 2 });
    expect(resultOf(giveUp({ moves: [] }, B), B)).toMatchObject({ outcome: "lost", tries: 1 });
    expect(legalJumps(state, B)).toEqual([]);
    expect(step(state, B, away)).toBe(state);
    expect(restoreState(state, B)).toEqual(state);
  });

  it("folds a very long log without losing the cat, the count or Undo, and restores it", () => {
    const r = seeded(5);
    let state: State = { moves: [] };
    const route = [B.start];
    let used = 0;
    while (used < MAX_LOG * 3) {
      const options = landings(B.numbers, B.size, route.at(-1)!).filter((c) => c !== B.fish);
      const move = options.length ? pick(options, r) : UNDO;
      state = step(state, B, move);
      if (move === UNDO) route.pop();
      else {
        route.push(move);
        used++;
      }
      expect(replay(state, B).route.at(-1)).toBe(route.at(-1));
    }
    expect(state.moves.length).toBeLessThanOrEqual(MAX_LOG);
    expect(replay(state, B).used).toBe(used);
    expect(restoreState(JSON.parse(JSON.stringify(state)), B)).toEqual(state);

    // A long run of undos, across a fold, takes back the real route, then all the way to the start.
    for (let i = 0; i < MAX_LOG / 2; i++) {
      state = step(state, B, UNDO);
      route.pop();
      expect(replay(state, B).route.at(-1)).toBe(route.at(-1));
    }
    while (canUndo(state, B)) state = step(state, B, UNDO);
    expect(replay(state, B)).toEqual({ route: [B.start], used });
  });

  it("restoreState keeps only legal moves, stops at the end and refuses a made-up fold", () => {
    const route = shortestRoute(B);
    const moves = route.slice(1);
    expect(restoreState({ moves: [...moves, moves[0]] }, B).moves).toEqual(moves);
    expect(restoreState({ moves: [99, "x", UNDO] }, B).moves).toEqual([]);
    expect(restoreState(null, B).moves).toEqual([]);
    const from = { route: route.slice(0, 3), used: 9 };
    expect(restoreState({ moves: [moves[2]], from }, B)).toEqual({ moves: [moves[2]], from });
    const bad = [{ ...from, used: 1 }, { ...from, used: 9.5 }, { ...from, route: [] }, { ...from, route: route.slice(1, 3) }, { ...from, route: [B.start, B.start] }, { route, used: 9 }, null];
    for (const f of bad) expect(restoreState({ moves: [moves[2]], from: f }, B)).toEqual({ moves: [] });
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
