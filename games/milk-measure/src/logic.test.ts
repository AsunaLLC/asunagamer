import { findRepeats } from "@purrhaps/core";
import { OPEN_MAX_TRIES } from "@purrhaps/play/open";
import { seeded } from "@purrhaps/play/testing";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/milk-measure.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  boardOf,
  describeMove,
  giveUp,
  levelsOf,
  MAX_LOG,
  type Move,
  movesUsed,
  play,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  scoreFor,
  type State,
  statusOf,
  tryMove,
} from "./logic";
import { playOut, typicalBot } from "./sim";
import { legalMoves, pour, solve } from "./solver";

const P: Puzzle = { bowls: [4, 7, 10], target: 5 };
const B = boardOf(P);
const fillA: Move = { from: "jug", to: 0 };
const emptyA: Move = { from: 0, to: "sink" };

const playAll = (moves: Move[], board = B, from: State = { moves: [] }) => moves.reduce<State>((s, m) => play(s, board, m), from);
/** `n` moves that get nowhere: fill A, empty A, and so on. */
const waste = (n: number): Move[] => Array.from({ length: n }, (_, i) => (i % 2 ? emptyA : fillA));

describe("pouring", () => {
  it("fills from the jug, empties into the sink, and pours until full or empty", () => {
    expect(pour([4, 7, 10], [0, 0, 0], fillA)).toEqual([4, 0, 0]);
    expect(pour([4, 7, 10], [4, 0, 0], emptyA)).toEqual([0, 0, 0]);
    // 7 into a 4 stops when the 4 is full.
    expect(pour([4, 7, 10], [0, 7, 0], { from: 1, to: 0 })).toEqual([4, 3, 0]);
    // 4 into the 10 stops when the 4 is empty.
    expect(pour([4, 7, 10], [4, 0, 3], { from: 0, to: 2 })).toEqual([0, 0, 7]);
  });

  it("refuses moves that change nothing", () => {
    expect(pour([4, 7, 10], [4, 0, 0], fillA)).toBeNull(); // already full
    expect(pour([4, 7, 10], [0, 0, 0], emptyA)).toBeNull(); // already empty
    expect(pour([4, 7, 10], [0, 7, 0], { from: 0, to: 1 })).toBeNull(); // nothing to pour
    expect(pour([4, 7, 10], [4, 7, 0], { from: 0, to: 1 })).toBeNull(); // nowhere to pour
    expect(pour([4, 7, 10], [4, 0, 0], { from: 0, to: 0 })).toBeNull();
    expect(pour([4, 7, 10], [4, 0, 0], { from: 3, to: 0 })).toBeNull();
  });

  it("lists only moves that change something", () => {
    expect(legalMoves([4, 7, 10], [0, 0, 0])).toEqual([fillA, { from: "jug", to: 1 }, { from: "jug", to: 2 }]);
  });

  it("the solver finds the shortest way", () => {
    expect(solve([3, 5, 8], 4)?.length).toBe(6);
    expect(solve([2, 4, 6], 3)).toBeNull();
    expect(B.par).toBe(6);
    expect(B.limit).toBe(18);
    expect(levelsOf({ moves: B.solution }, B)).toContain(5);
    // Real routes (no bowl levels twice, ending the first time it's measured) of 6, 7 and 8 moves.
    expect(B.lengths).toEqual([6, 7, 8]);
  });
});

describe("puzzle validation", () => {
  it("accepts a good puzzle", () => expect(puzzleProblem(P)).toBeNull());
  it.each([
    [null, "object"],
    [{ bowls: [4, 7], target: 5 }, "3 sizes"],
    [{ bowls: [4, 7, 16], target: 5 }, "2 to 15"],
    [{ bowls: [1, 7, 10], target: 5 }, "2 to 15"],
    [{ bowls: [4, 7, 7], target: 5 }, "differ"],
    [{ bowls: [4, 7, 10], target: 0 }, "at least 1"],
    [{ bowls: [4, 7, 10], target: 10 }, "smaller"],
    [{ bowls: [4, 7, 10], target: 7 }, "bowl's size"],
    [{ bowls: [2, 4, 6], target: 3 }, "can't be measured"],
    [{ bowls: [3, 5, 8], target: 2 }, "at least 6"],
    [{ bowls: [4, 7, 10], target: 5.5 }, "whole number"],
  ])("rejects %j", (raw, why) => expect(puzzleProblem(raw)).toContain(why));

  it("parsePuzzle copies the payload and throws on a bad one", () => {
    expect(parsePuzzle({ ...P, extra: 1 })).toEqual(P);
    expect(() => parsePuzzle({ bowls: [1, 2, 3], target: 1 })).toThrow();
  });

  it("contentKeys tell puzzles apart by bowls and target, in any order", () => {
    expect(contentKeys({ bowls: [10, 4, 7], target: 5 })).toEqual(contentKeys(P));
    expect(contentKeys({ bowls: [4, 7, 10], target: 6 }).answer).not.toBe(contentKeys(P).answer);
  });
});

describe("playing", () => {
  it("wins as soon as a bowl holds the target", () => {
    const s = playAll(B.solution.slice(0, -1));
    expect(statusOf(s, B)).toBe("playing");
    expect(statusOf(playAll(B.solution), B)).toBe("won");
  });

  it("ignores moves that change nothing, and moves after the end", () => {
    const s = playAll([fillA]);
    expect(play(s, B, fillA)).toBe(s);
    const won = playAll(B.solution);
    expect(play(won, B, emptyA)).toBe(won);
  });

  it("folds a very long log without losing the bowls or the count, and restores it", () => {
    const r = seeded(5);
    let state: State = { moves: [] };
    let levels = [0, 0, 0];
    let used = 0;
    while (used < MAX_LOG * 2) {
      const options = legalMoves(B.sizes, levels).filter((m) => !pour(B.sizes, levels, m)!.includes(B.target));
      const m = options[Math.floor(r() * options.length)]!;
      state = play(state, B, m);
      levels = pour(B.sizes, levels, m)!;
      used++;
    }
    expect(state.moves.length).toBeLessThanOrEqual(MAX_LOG);
    expect(levelsOf(state, B)).toEqual(levels);
    expect(movesUsed(state)).toBe(used);
    expect(restoreState(JSON.parse(JSON.stringify(state)), B)).toEqual(state);
  });

  it("giving up is the only loss: it scores 0, ends the puzzle and survives a reload", () => {
    const state = giveUp({ moves: [fillA, emptyA] }, B);
    expect(resultOf(state, B)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Gave up", tries: 2 });
    expect(resultOf(giveUp({ moves: [] }, B), B)).toMatchObject({ outcome: "lost", tries: 1 });
    expect(tryMove(state, B, fillA)).toBeNull();
    expect(play(state, B, fillA)).toBe(state);
    expect(restoreState(JSON.parse(JSON.stringify(state)), B)).toEqual(state);
    const won = playAll(B.solution);
    expect(giveUp(won, B)).toBe(won);
  });

  it("does not mutate the state it is given", () => {
    const s: State = { moves: [] };
    play(s, B, fillA);
    expect(s.moves).toEqual([]);
  });

  it("describes moves in plain words", () => {
    expect(describeMove(fillA, B.sizes)).toBe("Fill the 4 bowl");
    expect(describeMove(emptyA, B.sizes)).toBe("Empty the 4 bowl");
    expect(describeMove({ from: 1, to: 2 }, B.sizes)).toBe("Pour the 7 bowl into the 10 bowl");
  });
});

describe("scoring", () => {
  /** `n` wasted moves (an even number), then Mewtex's solution. */
  const withWaste = (n: number) => playAll([...waste(n), ...B.solution]);

  it("par is Purrfect", () => {
    const r = resultOf(playAll(B.solution), B)!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: 6, scoreLabel: "6 moves (Purrfect in 6)" });
  });

  it("scores by real route lengths, and every solve scores however long it took", () => {
    expect([6, 7, 8].map((n) => scoreFor(n, B))).toEqual([100, 95, 85]);
    expect(scoreFor(2 * B.par, B)).toBeGreaterThanOrEqual(60);
    expect(scoreFor(50 * B.par, B)).toBeGreaterThanOrEqual(50);
    // Every move counts: a bowl filled and emptied again is two more.
    expect(resultOf(withWaste(2), B)).toMatchObject({ outcome: "won", perfect: false, score: 85, tries: 8, scoreLabel: "8 moves (Purrfect in 6)" });
  });

  it("measuring it far past the old limit is a win with the real count", () => {
    let state: State = { moves: [] };
    for (const m of waste(150)) {
      state = play(state, B, m);
      expect(resultOf(state, B)).toBeNull();
    }
    const r = resultOf(playAll(B.solution, B, state), B)!;
    expect(r).toMatchObject({ outcome: "won", perfect: false, tries: OPEN_MAX_TRIES, scoreLabel: "156 moves (Purrfect in 6)" });
    expect(r.score).toBeGreaterThanOrEqual(50);
    expect(r.score).toBeLessThan(60);
  });

  it("the share card is spoiler-free, one square per move, and short however long it took", () => {
    const won = resultOf(withWaste(2), B)!;
    expect(won.shareBody).toContain("🟪".repeat(6));
    expect(won.shareBody).toContain("🟧🟧");
    expect(won.shareBody).not.toMatch(/\b(4|7|10)\b.*bowl|target|Fill|Pour/);
    const lost = resultOf(giveUp({ moves: waste(3) }, B), B)!;
    expect(lost.shareBody).toContain("⬛⬛⬛");
    expect(lost.shareBody).not.toContain("🟪");
    for (const s of [withWaste(1000), giveUp(playAll(waste(1000)), B)]) expect(resultOf(s, B)!.shareBody.length).toBeLessThanOrEqual(600);
  });

  it("package.json's maxTries is the most a result reports", () => {
    expect(pkg.purrhaps.maxTries).toBe(OPEN_MAX_TRIES);
  });
});

describe("restoreState", () => {
  it.each([null, undefined, 3, "x", {}, { moves: "no" }])("starts fresh from %j", (raw) => expect(restoreState(raw, B)).toEqual({ moves: [] }));

  it("keeps valid moves, drops junk and no-ops, and stops at the end", () => {
    const raw = { moves: [fillA, fillA, { from: "cat", to: 0 }, null, { from: 0, to: 9 }, emptyA] };
    expect(restoreState(raw, B).moves).toEqual([fillA, emptyA]);
    const done = restoreState({ moves: [...B.solution, emptyA, fillA] }, B);
    expect(done.moves).toEqual(B.solution);
  });

  it("a board saved past the old limit is still playing, and can still win", () => {
    const old = { moves: waste(B.limit + 2) };
    const state = restoreState(old, B);
    expect(state).toEqual(old);
    expect(resultOf(state, B)).toBeNull();
    expect(resultOf(playAll(B.solution, B, state), B)).toMatchObject({ outcome: "won", scoreLabel: "26 moves (Purrfect in 6)" });
  });

  it.each([
    { levels: [4, 0], used: 9 },
    { levels: [5, 0, 0], used: 9 },
    { levels: [-1, 0, 0], used: 9 },
    { levels: [1.5, 0, 0], used: 9 },
    { levels: [0, B.target, 0], used: 9 },
    { levels: [4, 0, 0], used: 0 },
    { levels: [4, 0, 0], used: "9" },
    "x",
  ])("drops a bad start position: %j", (from) => expect(restoreState({ moves: [fillA], from }, B)).toEqual({ moves: [fillA] }));
});

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "milk-measure").map((p) => [file, p.puzzle] as const));

describe("scheduled content", () => {
  it("every scheduled puzzle is valid and passes the quality gate", () => {
    for (const [file, raw] of dailies) {
      expect(puzzleProblem(raw), file).toBeNull();
      expect(qualityProblems(raw as Puzzle), file).toEqual([]);
    }
  });
});

describe("levels", () => {
  const levels = library.levels.map((l) => ({ ...l, puzzle: l.puzzle as Puzzle }));

  it("has three or more, with stable ids", () => {
    expect(library.game).toBe("milk-measure");
    expect(levels.length).toBeGreaterThanOrEqual(3);
    expect(levels.slice(0, 3).map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
  });

  it.each(levels)("$id is valid and passes the quality gate", ({ puzzle }) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(qualityProblems(puzzle)).toEqual([]);
  });

  it("every level has real routes one and two moves over the fewest (both Great)", () => {
    expect(levels.map(({ puzzle }) => boardOf(puzzle).lengths)).toEqual([
      [6, 7, 8],
      [7, 8, 9],
      [9, 10, 11],
    ]);
  });

  it("no level repeats another or a daily puzzle", () => {
    const keyed = [...dailies.map(([, p]) => p as Puzzle), ...levels.map((l) => l.puzzle)].map((p, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "milk-measure",
      keys: contentKeys(p),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });

  it("gets harder in order: a longer par and fewer typical players making Good", () => {
    const good = levels.map(({ puzzle }) => {
      const board = boardOf(puzzle);
      let n = 0;
      for (let i = 0; i < 200; i++) if ((playOut(board, typicalBot(5), seeded(i + 1)).result.score ?? 0) >= 60) n++;
      return n / 200;
    });
    console.log("typical Good or better by level:", good.map((g) => `${(g * 100).toFixed(0)}%`).join(" / "));
    const pars = levels.map((l) => boardOf(l.puzzle).par);
    for (let i = 1; i < levels.length; i++) {
      expect(pars[i]).toBeGreaterThan(pars[i - 1]!);
      expect(good[i]).toBeLessThan(good[i - 1]!);
    }
  });
});
