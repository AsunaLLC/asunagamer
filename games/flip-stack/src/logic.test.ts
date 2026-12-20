import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { generate, rng, shuffled } from "./generate";
import {
  boardOf,
  canFlip,
  capOf,
  DEMO,
  finished,
  flip,
  gaps,
  isSorted,
  MAX_MOVES,
  naiveFlips,
  type Puzzle,
  realLengths,
  restoreState,
  resultOf,
  scoredState,
  scoreFor,
  shareBody,
  solve,
  stackAfter,
  type State,
  statusOf,
  tap,
} from "./logic";

/** Shortest flips by plain breadth-first search, to check the solver. */
function bfs(stack: number[]): number {
  const key = (s: number[]) => s.join(",");
  const seen = new Set([key(stack)]);
  let layer = [stack];
  for (let d = 0; ; d++) {
    if (layer.some(isSorted)) return d;
    const next: number[][] = [];
    for (const s of layer)
      for (let k = 1; k < s.length; k++) {
        const t = flip(s, k);
        if (!seen.has(key(t))) {
          seen.add(key(t));
          next.push(t);
        }
      }
    layer = next;
  }
}

/** Every length up to `max` some route has that never repeats a stack and stops when first sorted, by brute force. */
function bruteLengths(stack: number[], max: number): number[] {
  const found = new Set<number>();
  const seen = new Set([stack.join(",")]);
  const walk = (s: number[], depth: number) => {
    if (isSorted(s)) return void found.add(depth);
    if (depth === max) return;
    for (let k = 1; k < s.length; k++) {
      const t = flip(s, k);
      if (seen.has(t.join(","))) continue;
      seen.add(t.join(","));
      walk(t, depth + 1);
      seen.delete(t.join(","));
    }
  };
  walk(stack, 0);
  return [...found].sort((a, b) => a - b);
}

const P: Puzzle = { stack: [5, 2, 3, 6, 1, 4] };

describe("flipping", () => {
  it("turns over the tapped box and everything on it", () => {
    expect(flip([3, 1, 2, 4], 2)).toEqual([2, 1, 3, 4]);
    expect(flip([3, 1, 2, 4], 3)).toEqual([4, 2, 1, 3]);
  });
  it("the top box alone changes nothing, so it can't be flipped", () => {
    expect(canFlip([1, 2, 3], 0)).toBe(false);
    expect(canFlip([1, 2, 3], 3)).toBe(false);
    expect(canFlip([1, 2, 3], 2)).toBe(true);
  });
  it("counts gaps against the floor", () => {
    expect(gaps([1, 2, 3])).toBe(0);
    expect(gaps([3, 2, 1])).toBe(1);
  });
});

describe("solver", () => {
  it("matches breadth-first search on random stacks", () => {
    const r = rng(7);
    for (let i = 0; i < 40; i++) {
      const s = shuffled(6 + (i % 2), r);
      const best = solve(s);
      expect(isSorted(stackAfter({ stack: s }, best))).toBe(true);
      expect(best.length).toBe(bfs(s));
    }
  });
  it("biggest-down always sorts within 2n - 3 flips, under the cap", () => {
    const r = rng(3);
    for (let i = 0; i < 50; i++) {
      const s = shuffled(9, r);
      const f = naiveFlips(s);
      expect(isSorted(stackAfter({ stack: s }, f))).toBe(true);
      expect(f.length).toBeLessThanOrEqual(2 * 9 - 3);
      expect(f.length).toBeLessThan(capOf({ stack: s }));
    }
  });
});

describe("content", () => {
  it("parses good stacks and rejects bad ones", () => {
    expect(parsePuzzle({ stack: [2, 1, 3, 4, 5, 6] }).stack).toEqual([2, 1, 3, 4, 5, 6]);
    for (const bad of [null, {}, { stack: [2, 1, 3, 4, 5] }, { stack: [1, 2, 3, 4, 5, 6] }, { stack: [2, 2, 3, 4, 5, 6] }, { stack: [2, 1, 3, 4, 5, 7] }, { stack: [2, 1, 3, 4, 5, 6.5] }, { stack: Array.from({ length: 10 }, (_, i) => 10 - i) }])
      expect(() => parsePuzzle(bad)).toThrow();
  });
  it("keys on the starting stack", () => {
    expect(contentKeys(P)).toEqual({ answer: "5 2 3 6 1 4", options: ["5 2 3 6 1 4"] });
  });
  it("quality: par 5+ and biggest-down at least 3 over par", () => {
    expect(qualityProblems(P)).toEqual([]);
    expect(qualityProblems({ stack: [2, 1, 3, 4, 5, 6] }).length).toBeGreaterThan(0);
    for (const p of generate(5, 8)) expect(qualityProblems(p)).toEqual([]);
  });
  it("the demo is never a real puzzle", () => {
    expect(DEMO.stack.length).toBeLessThan(6);
  });
});

describe("play and scoring", () => {
  const board = boardOf(P);
  it("par solve is Purrfect", () => {
    const state = { flips: [...board.best] };
    expect(statusOf(state, board)).toBe("won");
    const r = resultOf(state, board)!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, scoreLabel: `${board.par} flips (Purrfect in ${board.par})` });
  });
  it("scores by real route lengths: Purrfect, Great, Good, then Cleared down to 40 on the last scored flip", () => {
    expect(board.lengths).toEqual([board.par, board.par + 1, board.par + 2]);
    expect([0, 1, 2, 3].map((x) => scoreFor(board.par + x, board))).toEqual([100, 90, 70, 55]);
    expect(scoreFor(board.cap, board)).toBe(40);
    expect(scoreFor(board.cap + 1, board)).toBe(0);
  });
  it("a count no real route has lands on the next real length's rung", () => {
    const gappy = { ...board, lengths: [board.par, board.par + 2, board.par + 3] };
    expect([0, 1, 2, 3, 4].map((x) => scoreFor(board.par + x, gappy))).toEqual([100, 90, 90, 70, 55]);
  });
  it("wasted flips count: one flipped back is two more", () => {
    const bottom = P.stack.length - 1;
    const r = resultOf({ flips: [bottom, bottom, ...board.best] }, board)!;
    expect(r).toMatchObject({ outcome: "won", score: 70, perfect: false, tries: board.par + 2 });
  });
  it("running out of scored flips is a loss scoring 0 that continues", () => {
    let state: State = { flips: [] };
    while (statusOf(state, board) === "playing") state = tap(state, board, state.flips.length % 2 ? 1 : 2);
    expect(state.flips.length).toBe(board.cap);
    expect(resultOf(state, board)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Out of tries", tries: board.cap, continues: true });
  });
  it("past the scored flips the stack stays live; the result stays the loss it was", () => {
    const bottom = P.stack.length - 1;
    const out: State = { flips: Array.from({ length: board.cap }, () => bottom) };
    expect(stackAfter(P, out.flips)).toEqual(P.stack);
    expect(statusOf(out, board)).toBe("lost");
    expect(finished(out, board)).toBe(false);
    const lost = resultOf(out, board)!;
    expect(lost).toMatchObject({ outcome: "lost", score: 0, continues: true, scoreLabel: "Out of tries" });
    // Keep flipping, unscored: a wasted pair, then the fewest flips sort it.
    let state = out;
    for (const k of [1, 1, ...board.best]) {
      const next = tap(state, board, k);
      expect(next).not.toBe(state);
      state = next;
      expect(resultOf(state, board)).toEqual(lost);
    }
    expect(finished(state, board)).toBe(true);
    expect(statusOf(state, board)).toBe("lost");
    expect(scoredState(state, board)).toEqual(out);
    expect(tap(state, board, 2)).toBe(state);
    expect(resultOf(state, board)).toEqual(lost);
    expect(shareBody(state, board)).toBe(lost.shareBody);
  });
  it("ignores taps on the top box, after the stack is sorted, and past the most flips a game keeps", () => {
    const s0 = { flips: [] };
    expect(tap(s0, board, 0)).toBe(s0);
    const won = { flips: [...board.best] };
    expect(tap(won, board, 2)).toBe(won);
    const bottom = P.stack.length - 1;
    const full = { flips: Array.from({ length: MAX_MOVES }, () => bottom) };
    expect(tap(full, board, 2)).toBe(full);
  });
  it("restores saved flips and drops garbage", () => {
    expect(restoreState({ flips: [2, 3] }, board)).toEqual({ flips: [2, 3] });
    expect(restoreState({ flips: [0] }, board)).toEqual({ flips: [] });
    expect(restoreState("x", board)).toEqual({ flips: [] });
    expect(restoreState({ flips: [...board.best, 2] }, board)).toEqual({ flips: board.best });
  });
  it("restores unscored flips past the cap, up to the sort, and at most MAX_MOVES", () => {
    const bottom = P.stack.length - 1;
    const done = [...Array.from({ length: board.cap + 2 }, () => bottom), ...board.best];
    expect(restoreState({ flips: [...done, 1, 2] }, board)).toEqual({ flips: done });
    expect(resultOf(restoreState({ flips: done }, board), board)).toMatchObject({ outcome: "lost", score: 0, continues: true });
    const long = Array.from({ length: MAX_MOVES + 3 }, () => bottom);
    expect(restoreState({ flips: long }, board).flips).toHaveLength(MAX_MOVES);
  });
  it("share card never shows the stack", () => {
    const bottom = P.stack.length - 1;
    const text = shareBody({ flips: [bottom, bottom, ...board.best] }, board);
    expect(text).toContain("2 over Purrfect");
    expect(text).not.toMatch(/[0-9] [0-9] [0-9]/);
    expect(text.length).toBeLessThanOrEqual(600);
  });
});

describe("levels and scheduled days", () => {
  const levels = Object.values(
    import.meta.glob<{ game: string; levels: { id: string; puzzle: unknown }[] }>("../../../content/levels/flip-stack.json", { eager: true, import: "default" }),
  ).flatMap((f) => f.levels);
  const days = Object.values(
    import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
  )
    .flatMap((d) => d.puzzles)
    .filter((p) => p.game === "flip-stack");
  it("real routes (no stack twice, ending when sorted) have the fewest flips, one more and two more", () => {
    expect(levels.map((l) => boardOf(parsePuzzle(l.puzzle)).lengths)).toEqual([
      [5, 6, 7],
      [6, 7, 8],
      [8, 9, 10],
      [8, 9, 10],
    ]);
    for (const l of [...levels, ...days]) {
      const b = boardOf(parsePuzzle(l.puzzle));
      expect(b.lengths[0]).toBe(b.par);
      expect(b.lengths.length).toBe(3);
      expect(b.lengths.at(-1)!).toBeLessThan(b.cap);
    }
    // The six-box level by brute force: every route length up to two over the fewest.
    const l1 = parsePuzzle(levels[0]!.puzzle);
    expect(bruteLengths(l1.stack, 7)).toEqual(realLengths(l1.stack, 7));
  });
  it("has at least three levels, all good and all different", () => {
    expect(levels.length).toBeGreaterThanOrEqual(3);
    const keys = new Set<string>();
    for (const l of [...levels, ...days]) {
      const p = parsePuzzle(l.puzzle);
      expect(qualityProblems(p)).toEqual([]);
      expect(capOf(p)).toBeLessThanOrEqual(18);
      keys.add(contentKeys(p).answer);
    }
    expect(keys.size).toBe(levels.length + days.length);
  });
});
