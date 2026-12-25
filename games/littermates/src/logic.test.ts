import { dayFileName, FIRST_PUZZLES } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import { DEMO_ROUND } from "./demo-round";
import {
  candidates,
  isPick,
  isRevealing,
  isValidPuzzle,
  kinOf,
  markOf,
  type Pick,
  guessProblem,
  chancePoints,
  progressOf,
  type Puzzle,
  restoreState,
  resultOf,
  type Round,
  shareBody,
  type State,
  statusOf,
  toggleSelection,
  toPick,
  TRIES_PER_ROUND,
} from "./logic";
import pkg from "../package.json";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "littermates").map((p) => [file, p] as const));
/** The game's launch puzzle (FIRST_PUZZLES), still queued or retired: the one these tests were written against. */
const LAUNCH = Object.entries(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/{daily,retired}/*.json", { eager: true, import: "default" }),
).find(([file]) => file.endsWith(`/${dayFileName(FIRST_PUZZLES["littermates"]!)}`))?.[1].puzzles.find((p) => p.game === "littermates")?.puzzle;
const PUZZLE = LAUNCH as Puzzle;
const ROUNDS = PUZZLE?.rounds ?? [];

const ALL_PAIRS: Pick[] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
const wrongPairs = (r: Round) => ALL_PAIRS.filter((p) => markOf(r, p) !== "hit");

/** Guesses that miss `misses[i]` times in round i, then find the pair (3 misses: out of tries). */
function playOut(misses: number[], puzzle: Puzzle = PUZZLE): State {
  const picks: Pick[] = [];
  misses.forEach((m, i) => {
    const round = puzzle.rounds[i]!;
    picks.push(...wrongPairs(round).slice(0, m));
    if (m < TRIES_PER_ROUND) picks.push(kinOf(round));
  });
  return { picks, advanced: 0 };
}

const EMOJI = /\p{Extended_Pictographic}/u;

describe("scheduled content", () => {
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => expect(isValidPuzzle(day.puzzle)).toBe(true));

  it("has six rounds and the demo shares no species with them", () => {
    expect(ROUNDS).toHaveLength(6);
    const names = ROUNDS.flatMap((r) => r.species.map((s) => s.name));
    for (const s of DEMO_ROUND.species) expect(names).not.toContain(s.name);
  });

  it("doesn't park the answer in the same two slots every round", () => {
    expect(new Set(ROUNDS.map((r) => kinOf(r).join())).size).toBeGreaterThan(2);
  });

  it("keeps every on-screen string free of emoji", () => {
    const strings = [PUZZLE.source, ...ROUNDS.flatMap((r) => [r.level, r.clade, r.why, ...r.species.flatMap((s) => [s.name, s.latin])])];
    for (const t of strings) expect(t).not.toMatch(EMOJI);
  });
});

describe("puzzle validation", () => {
  const round = ROUNDS[0]!;
  const withRound = (patch: Partial<Round>): unknown => ({ ...PUZZLE, rounds: [{ ...round, ...patch }, ...ROUNDS.slice(1)] });
  it("accepts the demo-shaped round", () => expect(isValidPuzzle({ ...PUZZLE, rounds: [DEMO_ROUND, ...ROUNDS.slice(1)] })).toBe(true));
  it.each([
    ["null", null],
    ["a string", "littermates"],
    ["no source", { rounds: ROUNDS }],
    ["too few rounds", { ...PUZZLE, rounds: ROUNDS.slice(0, 2) }],
    ["more rounds than the tries allow", { ...PUZZLE, rounds: [...ROUNDS, DEMO_ROUND] }],
    ["three species", withRound({ species: round.species.slice(0, 3) })],
    ["a repeated tree index", withRound({ tree: [0, 0, 1, 2] })],
    ["a tree index out of range", withRound({ tree: [0, 1, 2, 4] })],
    ["an empty why", withRound({ why: " " })],
    ["a multi-line clade", withRound({ clade: "Hominini\nApes" })],
    ["a species repeated across rounds", { ...PUZZLE, rounds: [ROUNDS[0], ROUNDS[0], ...ROUNDS.slice(2)] }],
  ])("rejects %s", (_, bad) => expect(isValidPuzzle(bad)).toBe(false));
});

describe("marks", () => {
  const r = ROUNDS[0]!; // Human + Chimpanzee are 1 and 3; gorilla 0, orangutan 2
  it("is a hit only for the exact pair", () => expect(markOf(r, [1, 3])).toBe("hit"));
  it("gives the same miss for one or neither littermate", () => {
    expect(markOf(r, [0, 1])).toBe("miss");
    expect(markOf(r, [2, 3])).toBe("miss");
    expect(markOf(r, [0, 2])).toBe("miss");
  });

  it("only rules out the pairs already tried", () => {
    expect(candidates(r, [], [])).toHaveLength(6);
    expect(candidates(r, [[0, 1]], ["miss"])).toEqual(ALL_PAIRS.filter((p) => p.join() !== "0,1"));
    expect(candidates(r, [[0, 2]], ["miss"])).toHaveLength(5);
    expect(candidates(r, [[0, 1], [0, 3]], ["miss", "miss"])).toHaveLength(4);
  });
});

describe("toggleSelection", () => {
  it("adds, drops, and replaces the older of two picks", () => {
    expect(toggleSelection([], 2)).toEqual([2]);
    expect(toggleSelection([2], 0)).toEqual([2, 0]);
    expect(toggleSelection([2, 0], 2)).toEqual([0]);
    expect(toggleSelection([2, 0], 3)).toEqual([0, 3]);
  });
});

describe("rounds and tries", () => {
  it("gives every round its own three tries, within the game's total", () => {
    expect(TRIES_PER_ROUND).toBe(3);
    expect(pkg.purrhaps.maxTries).toBeGreaterThanOrEqual(ROUNDS.length * TRIES_PER_ROUND);
  });

  it("stays on a round until its pair is found", () => {
    const s = playOut([2]);
    const prog = progressOf(s, PUZZLE);
    expect(prog.rounds[0]).toMatchObject({ found: true, over: true, points: 1 });
    expect(prog.rounds[0]!.picks).toHaveLength(3);
    expect(prog.current).toBe(1);
    expect(prog.left).toBe(3);
  });

  it("counts tries per round", () => {
    const prog = progressOf({ picks: playOut([0]).picks.concat(wrongPairs(ROUNDS[1]!).slice(0, 2)), advanced: 1 }, PUZZLE);
    expect(prog.current).toBe(1);
    expect(prog.left).toBe(1);
  });

  it("running out of tries ends only that round: the next one starts with fresh tries", () => {
    const prog = progressOf(playOut([3]), PUZZLE);
    expect(prog.rounds[0]).toMatchObject({ found: false, over: true, points: 0 });
    expect(prog.resolved).toBe(1);
    expect(prog.current).toBe(1);
    expect(prog.left).toBe(3);
    expect(prog.status).toBe("playing");
  });

  it("always plays every round, even after running out on each", () => {
    const all = playOut([3, 3, 3, 3, 3, 3]);
    expect(statusOf({ picks: all.picks.slice(0, -1), advanced: 0 }, PUZZLE)).toBe("playing");
    const prog = progressOf(all, PUZZLE);
    expect(prog.rounds.every((r) => r.over && r.picks.length === 3)).toBe(true);
    expect(prog.finished).toBe(true);
  });

  it("is finished after the last round, won or lost", () => {
    const all = playOut([0, 0, 0, 0, 0, 0]);
    expect(statusOf(all, PUZZLE)).toBe("won");
    expect(statusOf({ picks: all.picks.slice(0, 5), advanced: 0 }, PUZZLE)).toBe("playing");
  });

  it("refuses the same pair twice in a round, but not in the next one", () => {
    const s: State = { picks: [[0, 1]], advanced: 0 };
    expect(guessProblem(s, PUZZLE, [0, 1])).toMatch(/already/);
    expect(guessProblem(s, PUZZLE, [0, 2])).toBeNull();
    const next = playOut([0]);
    next.advanced = 1;
    expect(guessProblem(next, PUZZLE, kinOf(ROUNDS[0]!))).toBeNull();
  });

  it("holds the reveal until the player moves on, found or not", () => {
    for (const misses of [1, 3]) {
      const s = playOut([misses]);
      expect(isRevealing(s, progressOf(s, PUZZLE))).toBe(true);
      expect(guessProblem(s, PUZZLE, [0, 2])).toMatch(/over/);
      s.advanced = 1;
      expect(isRevealing(s, progressOf(s, PUZZLE))).toBe(false);
    }
  });
});

describe("scoring", () => {
  const result = (misses: number[]) => resultOf(playOut(misses), PUZZLE);

  it("scores each round 3, 2, 1 or 0 by the try that found it", () => {
    const prog = progressOf(playOut([0, 1, 2, 3, 0, 0]), PUZZLE);
    expect(prog.rounds.map((r) => r.points)).toEqual([3, 2, 1, 0, 3, 3]);
    expect(prog.points).toBe(12);
  });

  it("is Purrfect only with every pair on the first try", () => {
    expect(result([0, 0, 0, 0, 0, 0])).toMatchObject({
      outcome: "won",
      tries: 6,
      score: 100,
      perfect: true,
      scoreLabel: "18/18 points",
    });
    expect(result([1, 0, 0, 0, 0, 0])).toMatchObject({ outcome: "won", score: 88, perfect: false, scoreLabel: "17/18 points" });
  });

  it("is Knocked off at the chance line and rescales the points above it", () => {
    expect([3, 4, 5, 6].map(chancePoints)).toEqual([6, 7, 8, 10]);
    // 3 + 3 + 3 + 1 + 1 + 0 = 11 points, one over the chance line of 10: Cleared.
    expect(result([0, 0, 0, 2, 2, 3])).toMatchObject({ outcome: "won", score: 13, tries: 12, scoreLabel: "11/18 points" });
    // 10 points is what random guessing gets: Knocked off, labelled the same way.
    expect(result([0, 0, 0, 3, 2, 3])).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "10/18 points" });
    expect(result([0, 0, 0, 0, 2, 3])).toMatchObject({ outcome: "won", score: 38, scoreLabel: "13/18 points" });
    expect(result([3, 3, 3, 3, 3, 3])).toMatchObject({ outcome: "lost", score: 0, tries: 18, scoreLabel: "0/18 points" });
  });

  it("keeps labels single-line, short and emoji-free", () => {
    for (const misses of [[0, 0, 0, 0, 0, 0], [3, 3, 3, 3, 3, 3]]) {
      const { scoreLabel } = result(misses);
      expect(scoreLabel.length).toBeLessThanOrEqual(80);
      expect(scoreLabel).not.toMatch(/[\r\n]/);
      expect(scoreLabel).not.toMatch(EMOJI);
    }
  });

  it("shares one row of marks per round, without any answers", () => {
    const body = shareBody(playOut([0, 1, 0, 2, 0, 3]), PUZZLE);
    expect(body).toBe("🟪\n⬛🟪\n🟪\n⬛⬛🟪\n🟪\n⬛⬛⬛\n😺");
    expect(body.length).toBeLessThanOrEqual(600);
    for (const s of ROUNDS.flatMap((r) => r.species)) expect(body).not.toContain(s.name);
    expect(shareBody(playOut([0, 0, 0, 0, 0, 0]), PUZZLE).endsWith("\n😻")).toBe(true);
    expect(shareBody(playOut([3, 3, 3, 0, 0, 0]), PUZZLE).split("\n")).toEqual(["⬛⬛⬛", "⬛⬛⬛", "⬛⬛⬛", "🟪", "🟪", "🟪", "🙀"]);
  });
});

describe("restoring state", () => {
  it("starts fresh from junk", () => {
    expect(restoreState(null, PUZZLE)).toEqual({ picks: [], advanced: 0 });
    expect(restoreState("nope", PUZZLE)).toEqual({ picks: [], advanced: 0 });
    expect(restoreState({ picks: "nope", advanced: 3 }, PUZZLE)).toEqual({ picks: [], advanced: 0 });
  });

  it("keeps valid guesses and stops at the first bad one", () => {
    expect(restoreState({ picks: [[0, 1], [9, 9], [0, 2]], advanced: 0 }, PUZZLE).picks).toEqual([[0, 1]]);
    expect(restoreState({ picks: [[0, 1], [0, 1]], advanced: 0 }, PUZZLE).picks).toEqual([[0, 1]]);
    expect(restoreState({ picks: [[1, 0]], advanced: 0 }, PUZZLE).picks).toEqual([]);
  });

  it("drops guesses past the end of the game", () => {
    const won = playOut([0, 0, 0, 0, 0, 0]);
    const extra = { picks: [...won.picks, [0, 1]], advanced: 6 };
    expect(restoreState(extra, PUZZLE).picks).toHaveLength(6);
    const tooMany = Array.from({ length: 30 }, (_, k) => ALL_PAIRS[k % 6]);
    expect(restoreState({ picks: tooMany, advanced: 0 }, PUZZLE).picks.length).toBeLessThanOrEqual(ROUNDS.length * TRIES_PER_ROUND);
  });

  it("keeps the reveal at most one round behind, never ahead", () => {
    const s = playOut([0, 1, 0]);
    expect(restoreState({ ...s, advanced: 0 }, PUZZLE).advanced).toBe(2);
    expect(restoreState({ ...s, advanced: 3 }, PUZZLE).advanced).toBe(3);
    expect(restoreState({ ...s, advanced: 9 }, PUZZLE).advanced).toBe(3);
  });

  it("copies restored picks so later edits can't rewrite them", () => {
    const saved = { picks: [[0, 1]], advanced: 0 };
    const s = restoreState(saved, PUZZLE);
    saved.picks[0]![0] = 2;
    expect(s.picks[0]).toEqual([0, 1]);
  });

  it("validates picks", () => {
    expect(isPick([0, 3])).toBe(true);
    expect(isPick([3, 0])).toBe(false);
    expect(isPick([1, 1])).toBe(false);
    expect(isPick([0, 4])).toBe(false);
    expect(isPick([0])).toBe(false);
    expect(toPick(3, 1)).toEqual([1, 3]);
  });
});
