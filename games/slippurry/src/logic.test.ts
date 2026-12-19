import { describe, expect, it } from "vitest";
import day from "../../../content/daily/2026-12-17T01-54-11Z.json";
import levels from "../../../content/levels/slippurry.json";
import { contentKeys, parsePuzzle } from "./content";
import {
  activeRun,
  boardOf,
  canCushion,
  canStartRun,
  cellOf,
  dash,
  dashProblem,
  DEMO,
  type Dir,
  DIRS,
  finished,
  isValidPuzzle,
  MAX_RUNS,
  type Puzzle,
  puzzleProblem,
  quit,
  replay,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  shortest,
  slide,
  slidePath,
  SLACK,
  type State,
  statusOf,
} from "./logic";
import { generate } from "./generate";

const MAX = 3;
const P = generate(1, 42)[0]!;
const B = boardOf(P);
const fresh = (): State => ({ runs: [], draft: [] });

/** Play a whole run from `state` with these cushions and dashes. */
function run(state: State, cushions: number[], dashes: readonly Dir[]): State {
  let s: State = { ...state, draft: cushions };
  for (const d of dashes) s = dash(s, B, d);
  return s;
}

/** A dash list that wastes the whole budget without winning. */
function wasted(cushions: number[]): Dir[] {
  const out: Dir[] = [];
  let s: State = { runs: [], draft: cushions };
  while (out.length < B.budget) {
    const d = (["up", "down", "left", "right"] as Dir[]).find((x) => {
      if (dashProblem(s, B, x)) return false;
      const n = dash(s, B, x);
      return statusOf(n, B, MAX) !== "won";
    })!;
    out.push(d);
    s = dash(s, B, d);
  }
  return out;
}

describe("sliding", () => {
  const none = () => false;
  it("runs to the wall", () => {
    expect(slide(cellOf(3, 3), "up", none)).toBe(cellOf(0, 3));
    expect(slide(cellOf(3, 3), "right", none)).toBe(cellOf(3, 6));
  });
  it("stops before a blocker", () => {
    expect(slide(cellOf(3, 0), "right", (c) => c === cellOf(3, 4))).toBe(cellOf(3, 3));
  });
  it("does not move into an adjacent blocker", () => {
    expect(slide(cellOf(3, 3), "down", (c) => c === cellOf(4, 3))).toBe(cellOf(3, 3));
  });
  it("lists the tiles passed", () => expect(slidePath(cellOf(0, 0), cellOf(0, 3))).toEqual([1, 2, 3]));
});

describe("puzzle validation", () => {
  it("accepts generated rooms", () => expect(puzzleProblem(P)).toBeNull());
  it.each([
    ["not an object", null],
    ["cat outside", { ...P, cat: [7, 0] }],
    ["one bowl", { ...P, bowls: [P.bowls[0]] }],
    ["no cushions", { ...P, cushions: 0 }],
    ["overlap", { ...P, furniture: [...P.furniture, P.cat] }],
    ["solvable without cushions", { cat: [0, 0], bowls: [[0, 6], [6, 6]], furniture: [], cushions: 1 }],
  ])("rejects %s", (_, p) => expect(isValidPuzzle(p)).toBe(false));
  it("parsePuzzle throws with the reason", () => expect(() => parsePuzzle({ ...P, cushions: 9 })).toThrow("cushions"));
  it("content keys describe the room, not the order of the lists", () => {
    const shuffled = { ...P, bowls: [...P.bowls].reverse(), furniture: [...P.furniture].reverse() };
    expect(contentKeys(shuffled)).toEqual(contentKeys(P));
  });
});

describe("board", () => {
  it("par is the solver's best, and the budget adds slack", () => {
    expect(B.solution.dashes.length).toBe(B.par);
    expect(B.budget).toBe(B.par + SLACK);
    expect(shortest(B, B.solution.cushions)!.length).toBe(B.par);
    expect(B.lengths).toEqual([B.par, B.par + 1, B.par + 2]);
  });
  // Real runs (one run, any cushions, never the same tile with the same bowls eaten twice).
  it.each([
    ...levels.levels.map((l) => [l.id, l.puzzle] as const),
    ["daily 2026-12-17", day.puzzles.find((p) => p.game === "slippurry")!.puzzle] as const,
  ])("%s has real runs of par, par + 1 and par + 2 dashes", (id, puzzle) => {
    const board = boardOf(puzzle as Puzzle);
    const want: Record<string, number[]> = { l1: [6, 7, 8], l2: [9, 10, 11], l3: [8, 9, 10], "daily 2026-12-17": [7, 8, 9] };
    expect(board.lengths).toEqual(want[id]);
    expect(board.lengths[0]).toBe(board.par);
  });
  it("cushions go on free floor only", () => {
    expect(canCushion(B, B.cat)).toBe(false);
    expect(canCushion(B, B.bowls[0]!)).toBe(false);
    expect(canCushion(B, [...B.furniture][0]!)).toBe(false);
    expect(canCushion(B, -1)).toBe(false);
  });
});

describe("runs", () => {
  it("the first dash starts a run with the draft cushions", () => {
    const d = B.solution.dashes[0]!;
    const s = dash({ runs: [], draft: B.solution.cushions }, B, d);
    expect(s.runs).toEqual([{ cushions: B.solution.cushions, dashes: [d] }]);
    expect(activeRun(s, B)).not.toBeNull();
  });
  it("a bump into a wall is refused and costs nothing", () => {
    const s = run(fresh(), B.solution.cushions, B.solution.dashes.slice(0, 1));
    const back = B.solution.dashes[0]!;
    // Dashing the same way again goes nowhere.
    expect(dashProblem(s, B, back)).toBe("bump");
    expect(dash(s, B, back)).toBe(s);
  });
  it("the solution wins in one run, purrfectly", () => {
    const s = run(fresh(), B.solution.cushions, B.solution.dashes);
    expect(statusOf(s, B, MAX)).toBe("won");
    const r = resultOf(s, B, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true });
    expect(r.scoreLabel).toBe(`${B.par} dashes (Purrfect in ${B.par})`);
  });
  it("a run ends when the budget is spent; three spent runs lose", () => {
    let s = fresh();
    for (let i = 0; i < MAX; i++) {
      s = run(s, [], wasted([]));
      expect(activeRun(s, B)).toBeNull();
    }
    expect(statusOf(s, B, MAX)).toBe("lost");
    const r = resultOf(s, B, MAX)!;
    expect(r).toMatchObject({ outcome: "lost", tries: 3, score: 0, perfect: false, continues: true });
    expect(r.scoreLabel).toBe("Out of tries");
  });
  it("past the scored runs the room stays live, unscored; the result stays the loss it was", () => {
    let s = fresh();
    for (let i = 0; i < MAX; i++) s = run(s, [], wasted([]));
    const lost = resultOf(s, B, MAX)!;
    expect(canStartRun(s, B)).toBe(true);
    // A fourth run, called back, then a fifth on Mewtex's route.
    s = quit(run(s, [], B.solution.dashes.slice(0, 1)), B);
    expect(s.runs).toHaveLength(4);
    expect(statusOf(s, B, MAX)).toBe("lost");
    expect(resultOf(s, B, MAX)).toEqual(lost);
    const done = run(s, B.solution.cushions, B.solution.dashes);
    expect(done.runs).toHaveLength(5);
    expect(finished(done, B)).toBe(true);
    expect(statusOf(done, B, MAX)).toBe("lost");
    expect(resultOf(done, B, MAX)).toEqual(lost);
    // Every bowl eaten: the room is done.
    expect(canStartRun(done, B)).toBe(false);
    expect(DIRS.map((d) => dashProblem(done, B, d))).toEqual(DIRS.map(() => "over"));
    // A reload keeps the unscored runs.
    expect(restoreState(JSON.parse(JSON.stringify(done)), B)).toEqual(done);
  });
  it("no run follows a scored win", () => {
    const s = run(fresh(), B.solution.cushions, B.solution.dashes);
    expect(finished(s, B)).toBe(true);
    expect(canStartRun(s, B)).toBe(false);
    expect(DIRS.map((d) => dash(s, B, d))).toEqual(DIRS.map(() => s));
  });
  it("calling the cat back ends the run", () => {
    let s = run(fresh(), [], B.solution.dashes.slice(0, 1));
    s = quit(s, B);
    expect(activeRun(s, B)).toBeNull();
    expect(s.runs).toHaveLength(1);
    s = run(s, B.solution.cushions, B.solution.dashes);
    const r = resultOf(s, B, MAX)!;
    // The called-back run's dash counts too.
    expect(r).toMatchObject({ outcome: "won", tries: 2, score: 90, perfect: false, scoreLabel: `${B.par + 1} dashes (Purrfect in ${B.par})` });
  });
  it("replay eats a bowl only when the cat stops on it", () => {
    const { eaten, ate } = replay(B, B.solution.cushions, B.solution.dashes);
    expect(eaten.size).toBe(B.bowls.length);
    expect(ate.filter(Boolean)).toHaveLength(B.bowls.length);
  });
});

describe("scoring", () => {
  it("Purrfect, Great and Good on the real dash counts, then Cleared down to 40 at the scored runs' last dash", () => {
    const board = { lengths: [7, 8, 9], budget: 10 };
    expect([7, 8, 9, 10, 20, 30].map((n) => scoreFor(n, board, MAX))).toEqual([100, 90, 70, 55, 48, 40]);
  });
  it("a count no real run has lands on the next real count's rung", () => {
    const board = { lengths: [7, 9, 10], budget: 10 };
    expect([7, 8, 9, 10, 11].map((n) => scoreFor(n, board, MAX))).toEqual([100, 90, 90, 70, 55]);
  });
  it("dashes over par in a single run: Great, Good, then Cleared", () => {
    expect([1, 2, 3].map((k) => scoreFor(B.par + k, B, MAX))).toEqual([90, 70, 55]);
  });
  it("share text shows the shape of each run, never the room", () => {
    const s = run(quit(run(fresh(), [], B.solution.dashes.slice(0, 1)), B), B.solution.cushions, B.solution.dashes);
    const body = shareBody(s, B);
    expect(body.split("\n")).toHaveLength(3);
    expect(body).toMatch(/^Purrfect in \d+\n/);
    expect(body.length).toBeLessThanOrEqual(600);
    expect(body).not.toMatch(/up|down|left|right|\d\.\d/);
  });
});

describe("restore", () => {
  it.each([null, 5, "x", { runs: "x" }, { runs: [{ cushions: [-4], dashes: ["up"] }] }, { draft: [P.cat] }])(
    "sanitizes junk %#",
    (junk) => expect(restoreState(junk, B)).toEqual(fresh()),
  );
  it("round-trips a real game", () => {
    let s = run(fresh(), [], B.solution.dashes.slice(0, 1));
    s = quit(s, B);
    s = run(s, B.solution.cushions, B.solution.dashes.slice(0, 2));
    expect(restoreState(JSON.parse(JSON.stringify(s)), B)).toEqual(s);
  });
  it("keeps unscored runs, up to MAX_RUNS", () => {
    const five = { runs: Array(5).fill({ cushions: [], dashes: wasted([]) }), draft: [] };
    expect(restoreState(five, B).runs).toHaveLength(5);
    const tooMany = { runs: Array(MAX_RUNS + 5).fill({ cushions: [], dashes: wasted([]) }), draft: [] };
    const s = restoreState(tooMany, B);
    expect(s.runs).toHaveLength(MAX_RUNS);
    expect(canStartRun(s, B)).toBe(false);
  });
});

describe("demo room", () => {
  it("is solvable with its one cushion, and not without", () => {
    const d = boardOf(DEMO);
    expect(shortest(d, [])).toBeNull();
    expect(d.par).toBeGreaterThan(0);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "slippurry").map((p) => [file, p.puzzle] as const),
  );
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid room", (_, puzzle) => expect(puzzleProblem(puzzle)).toBeNull());
});

export type { Puzzle };
