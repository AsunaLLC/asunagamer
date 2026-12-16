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
  pounceProblem,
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
} from "./logic";

const MAX_PAWS = 13; // keep in step with package.json purrhaps.maxTries

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "littermates").map((p) => [file, p] as const));
const PUZZLE = mine[0]?.[1].puzzle as Puzzle;
const ROUNDS = PUZZLE?.rounds ?? [];

const ALL_PAIRS: Pick[] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
const wrongPairs = (r: Round) => ALL_PAIRS.filter((p) => markOf(r, p) !== "hit");

/** Pounces that miss `misses[i]` times in round i, then find the pair. */
function playOut(misses: number[], puzzle: Puzzle = PUZZLE): State {
  const picks: Pick[] = [];
  misses.forEach((m, i) => {
    const round = puzzle.rounds[i]!;
    picks.push(...wrongPairs(round).slice(0, m));
    picks.push(kinOf(round));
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

describe("rounds and paws", () => {
  it("stays on a round until its pair is found", () => {
    const s = playOut([2]);
    const prog = progressOf(s, PUZZLE, MAX_PAWS);
    expect(prog.rounds[0]!.marks.at(-1)).toBe("hit");
    expect(prog.rounds[0]!.picks).toHaveLength(3);
    expect(prog.current).toBe(1);
    expect(prog.left).toBe(MAX_PAWS - 3);
  });

  it("won on the last pair, still playing before it", () => {
    const all = playOut([0, 0, 0, 0, 0, 0]);
    expect(statusOf(all, PUZZLE, MAX_PAWS)).toBe("won");
    expect(statusOf({ picks: all.picks.slice(0, 5), advanced: 0 }, PUZZLE, MAX_PAWS)).toBe("playing");
  });

  it("is lost exactly when the paws run out", () => {
    // Four misses in each of rounds 1 and 2 take ten pounces; round 3 gets three.
    const picks = playOut([4, 4]).picks.concat(wrongPairs(ROUNDS[2]!).slice(0, 3));
    expect(picks).toHaveLength(MAX_PAWS);
    expect(statusOf({ picks: picks.slice(0, MAX_PAWS - 1), advanced: 0 }, PUZZLE, MAX_PAWS)).toBe("playing");
    const prog = progressOf({ picks, advanced: 0 }, PUZZLE, MAX_PAWS);
    expect(prog.status).toBe("lost");
    expect(prog.found).toBe(2);
    expect(prog.resolved).toBe(3);
  });

  it("refuses the same pair twice in a round, but not in the next one", () => {
    const s: State = { picks: [[0, 1]], advanced: 0 };
    expect(pounceProblem(s, PUZZLE, MAX_PAWS, [0, 1])).toMatch(/already/);
    expect(pounceProblem(s, PUZZLE, MAX_PAWS, [0, 2])).toBeNull();
    const next = playOut([0]);
    next.advanced = 1;
    expect(pounceProblem(next, PUZZLE, MAX_PAWS, kinOf(ROUNDS[0]!))).toBeNull();
  });

  it("holds the reveal until the player moves on", () => {
    const s = playOut([1]);
    expect(isRevealing(s, progressOf(s, PUZZLE, MAX_PAWS))).toBe(true);
    expect(pounceProblem(s, PUZZLE, MAX_PAWS, [0, 2])).toMatch(/over/);
    s.advanced = 1;
    expect(isRevealing(s, progressOf(s, PUZZLE, MAX_PAWS))).toBe(false);
  });
});

describe("scoring", () => {
  const result = (misses: number[]) => resultOf(playOut(misses), PUZZLE, MAX_PAWS);

  it("is Purrfect only with six clean pounces", () => {
    expect(result([0, 0, 0, 0, 0, 0])).toMatchObject({
      outcome: "won",
      tries: 6,
      score: 100,
      perfect: true,
      scoreLabel: "6 pairs in 6 pounces · Purrfect pedigree",
    });
  });

  it.each([
    [[1, 0, 0, 0, 0, 0], 7, 90],
    [[0, 0, 1, 1, 0, 0], 8, 80],
    [[0, 1, 0, 1, 1, 0], 9, 70],
    [[0, 0, 0, 2, 1, 1], 10, 60],
    [[0, 0, 0, 2, 2, 1], 11, 50],
    [[0, 0, 0, 2, 2, 2], 12, 40],
    [[0, 0, 1, 2, 2, 2], 13, 40],
  ])("steps down 10 per extra pounce: %j", (misses, tries, score) => {
    expect(result(misses)).toMatchObject({ outcome: "won", tries, score, perfect: false, scoreLabel: `6 pairs in ${tries} pounces` });
  });

  it("reports partial progress on a loss", () => {
    const picks = playOut([4, 4]).picks.concat(wrongPairs(ROUNDS[2]!).slice(0, 3));
    expect(resultOf({ picks, advanced: 3 }, PUZZLE, MAX_PAWS)).toMatchObject({
      outcome: "lost",
      tries: 13,
      score: 10,
      perfect: false,
      scoreLabel: "2/6 pairs · out of paws",
    });
  });

  it("keeps labels single-line, short and emoji-free", () => {
    for (const misses of [[0, 0, 0, 0, 0, 0], [0, 0, 0, 2, 2, 2]]) {
      const { scoreLabel } = result(misses);
      expect(scoreLabel.length).toBeLessThanOrEqual(80);
      expect(scoreLabel).not.toMatch(/[\r\n]/);
      expect(scoreLabel).not.toMatch(EMOJI);
    }
  });

  it("shares one row of marks per round, without any answers", () => {
    const body = shareBody(playOut([0, 1, 0, 2, 0, 1]), PUZZLE, MAX_PAWS);
    expect(body.split("\n")).toHaveLength(7);
    expect(body).toMatch(/^🟪\n⬛🟪\n🟪\n⬛{2}🟪\n🟪\n⬛🟪\n😺 🐾🐾🐾$/u);
    // Emoji, spaces and newlines only, so the host's share filter keeps it.
    expect(body).toMatch(/^[\p{Extended_Pictographic}\uFE0F \n]+$/u);
    expect(body.length).toBeLessThanOrEqual(600);
    for (const s of ROUNDS.flatMap((r) => r.species)) expect(body).not.toContain(s.name);
    expect(shareBody(playOut([0, 0, 0, 0, 0, 0]), PUZZLE, MAX_PAWS).endsWith(`😻 ${"🐾".repeat(MAX_PAWS - 6)}`)).toBe(true);
    expect(shareBody(playOut([0, 0, 1, 2, 2, 2]), PUZZLE, MAX_PAWS).endsWith("\n😺")).toBe(true);
  });

  it("shares the rounds reached when out of paws", () => {
    const picks = playOut([4, 4]).picks.concat(wrongPairs(ROUNDS[2]!).slice(0, 3));
    const body = shareBody({ picks, advanced: 3 }, PUZZLE, MAX_PAWS);
    expect(body.split("\n")).toHaveLength(4);
    expect(body.endsWith("\n🙀")).toBe(true);
  });
});

describe("restoring state", () => {
  it("starts fresh from junk", () => {
    expect(restoreState(null, PUZZLE, MAX_PAWS)).toEqual({ picks: [], advanced: 0 });
    expect(restoreState("nope", PUZZLE, MAX_PAWS)).toEqual({ picks: [], advanced: 0 });
    expect(restoreState({ picks: "nope", advanced: 3 }, PUZZLE, MAX_PAWS)).toEqual({ picks: [], advanced: 0 });
  });

  it("keeps valid pounces and stops at the first bad one", () => {
    expect(restoreState({ picks: [[0, 1], [9, 9], [0, 2]], advanced: 0 }, PUZZLE, MAX_PAWS).picks).toEqual([[0, 1]]);
    expect(restoreState({ picks: [[0, 1], [0, 1]], advanced: 0 }, PUZZLE, MAX_PAWS).picks).toEqual([[0, 1]]);
    expect(restoreState({ picks: [[1, 0]], advanced: 0 }, PUZZLE, MAX_PAWS).picks).toEqual([]);
  });

  it("drops pounces past the end of the game", () => {
    const won = playOut([0, 0, 0, 0, 0, 0]);
    const extra = { picks: [...won.picks, [0, 1]], advanced: 6 };
    expect(restoreState(extra, PUZZLE, MAX_PAWS).picks).toHaveLength(6);
    const tooMany = Array.from({ length: 30 }, (_, k) => ALL_PAIRS[k % 6]);
    expect(restoreState({ picks: tooMany, advanced: 0 }, PUZZLE, MAX_PAWS).picks.length).toBeLessThanOrEqual(MAX_PAWS);
  });

  it("keeps the reveal at most one round behind, never ahead", () => {
    const s = playOut([0, 1, 0]);
    expect(restoreState({ ...s, advanced: 0 }, PUZZLE, MAX_PAWS).advanced).toBe(2);
    expect(restoreState({ ...s, advanced: 3 }, PUZZLE, MAX_PAWS).advanced).toBe(3);
    expect(restoreState({ ...s, advanced: 9 }, PUZZLE, MAX_PAWS).advanced).toBe(3);
  });

  it("copies restored picks so later edits can't rewrite them", () => {
    const saved = { picks: [[0, 1]], advanced: 0 };
    const s = restoreState(saved, PUZZLE, MAX_PAWS);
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
