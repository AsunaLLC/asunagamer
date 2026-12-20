import { findRepeats } from "@purrhaps/core";
import { seeded } from "@purrhaps/play/testing";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/milk-measure.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  boardOf,
  describeMove,
  finished,
  levelsOf,
  MAX_MOVES,
  MAX_TRIES,
  type Move,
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
/** Fill and empty A until the scored moves run out (ending empty). */
const outOfMoves = () => playAll(Array.from({ length: B.limit }, (_, i) => (i % 2 ? emptyA : fillA)));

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

  it("loses when the scored moves run out", () => {
    const moves = Array.from({ length: B.limit }, (_, i) => (i % 2 ? emptyA : fillA));
    expect(statusOf(playAll(moves.slice(0, -1)), B)).toBe("playing");
    expect(statusOf(playAll(moves), B)).toBe("lost");
  });

  it("past the scored moves the bowls stay live until the target is measured; the result stays the loss it was", () => {
    const out = outOfMoves();
    const lost = resultOf(out, B)!;
    expect(lost).toMatchObject({ outcome: "lost", score: 0, continues: true, scoreLabel: "Out of tries", tries: B.limit });
    expect(finished(out, B)).toBe(false);
    expect(tryMove(out, B, fillA)).toEqual([4, 0, 0]);
    // Keep pouring, unscored: Mewtex's solution measures it.
    const done = playAll(B.solution, B, out);
    expect(done.moves).toHaveLength(B.limit + B.par);
    expect(finished(done, B)).toBe(true);
    expect(statusOf(done, B)).toBe("lost");
    expect(resultOf(done, B)).toEqual(lost);
    // Measured: nothing more to do.
    expect(play(done, B, emptyA)).toBe(done);
  });

  it("a saved game stops taking moves at MAX_MOVES", () => {
    const long = playAll(Array.from({ length: MAX_MOVES + 10 }, (_, i) => (i % 2 ? emptyA : fillA)));
    expect(long.moves).toHaveLength(MAX_MOVES);
    expect(tryMove(long, B, B.solution[0]!)).toBeNull();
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
  const withWaste = (n: number) => playAll([...Array.from({ length: n }, (_, i) => (i % 2 ? emptyA : fillA)), ...(n % 2 ? [emptyA] : []), ...B.solution]);

  it("par is Purrfect", () => {
    const r = resultOf(playAll(B.solution), B)!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: 6, scoreLabel: "6 moves (Purrfect in 6)" });
    expect(r.continues).toBeUndefined();
  });

  it("scores by real route lengths: Purrfect, Great, Good, then Cleared down to 40 on the last scored move", () => {
    expect([6, 7, 8, 9, 18].map((n) => scoreFor(n, B))).toEqual([100, 90, 70, 55, 40]);
    const scores = [2, 4, 6, 8, 10, 12].map((w) => resultOf(withWaste(w), B)!.score);
    expect(scores).toEqual([70, 53, 50, 47, 43, 40]);
    expect(resultOf(withWaste(1), B)).toMatchObject({ outcome: "won", perfect: false, scoreLabel: "8 moves (Purrfect in 6)" });
    expect(resultOf(withWaste(12), B)!.tries).toBe(18);
  });

  it("running out of scored moves scores 0", () => {
    const r = resultOf(outOfMoves(), B)!;
    expect(r).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Out of tries", tries: 18, continues: true });
  });

  it("the share card is short, spoiler-free and one square per move", () => {
    const won = resultOf(withWaste(2), B)!;
    expect(won.shareBody.length).toBeLessThanOrEqual(600);
    expect(won.shareBody).toContain("🟪".repeat(6));
    expect(won.shareBody).toContain("🟧🟧");
    expect(won.shareBody).not.toMatch(/\b(4|7|10)\b.*bowl|target|Fill|Pour/);
    const lost = resultOf(outOfMoves(), B)!;
    expect(lost.shareBody).toContain("⬛");
    expect(lost.shareBody).not.toContain("🟪");
    // Unscored moves never reach the share card: one square per scored move.
    expect(resultOf(playAll(B.solution, B, outOfMoves()), B)!.shareBody).toBe(lost.shareBody);
  });

  it("results never exceed maxTries in package.json", () => {
    expect(pkg.purrhaps.maxTries).toBe(MAX_TRIES);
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

  it("keeps unscored moves past the limit, up to the measure", () => {
    const done = playAll(B.solution, B, outOfMoves());
    expect(restoreState({ moves: [...done.moves, emptyA, fillA] }, B)).toEqual(done);
    const live = restoreState({ moves: outOfMoves().moves.concat([fillA]) }, B);
    expect(live.moves).toHaveLength(B.limit + 1);
    expect(statusOf(live, B)).toBe("lost");
  });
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

  it("every level has real routes one and two moves over the fewest (so one over is Great, two over Good)", () => {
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
