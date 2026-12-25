import { describe, expect, it } from "vitest";
import { dayFileName, FIRST_PUZZLES } from "@purrhaps/core";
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
  giveUp,
  isValidPuzzle,
  MAX_DASHES,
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
  totalDashes,
} from "./logic";
import { generate, rng } from "./generate";

/** The launch puzzle (FIRST_PUZZLES), still queued or retired. */
const LAUNCH = Object.entries(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/{daily,retired}/*.json", { eager: true, import: "default" }),
).find(([file]) => file.endsWith(`/${dayFileName(FIRST_PUZZLES.slippurry!)}`))![1];

const P = generate(1, 42)[0]!;
const B = boardOf(P);
const fresh = (): State => ({ runs: [], draft: [] });

/** Play a whole run from `state` with these cushions and dashes. */
function run(state: State, cushions: number[], dashes: readonly Dir[]): State {
  let s: State = { ...state, draft: cushions };
  for (const d of dashes) s = dash(s, B, d);
  return s;
}

/** `n` dashes of one run, starting with `first`, that never eat every bowl. */
function wander(cushions: number[], n: number, first: readonly Dir[] = []): Dir[] {
  const out = [...first];
  let s = run(fresh(), cushions, first);
  while (out.length < n) {
    // Another way each time, so a long wander doesn't just go back and forth.
    const d = [0, 1, 2, 3].map((k) => DIRS[(out.length + k) % 4]!).find((x) => !dashProblem(s, B, x) && statusOf(dash(s, B, x), B) !== "won")!;
    out.push(d);
    s = dash(s, B, d);
  }
  return out;
}

const saved = (s: State): unknown => JSON.parse(JSON.stringify(s));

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
  it("par is the solver's best, and the route search looks a little past it", () => {
    expect(B.solution.dashes.length).toBe(B.par);
    expect(B.budget).toBe(B.par + SLACK);
    expect(shortest(B, B.solution.cushions)!.length).toBe(B.par);
    expect(B.lengths).toEqual([B.par, B.par + 1, B.par + 2]);
  });
  // Real runs (one run, any cushions, never the same tile with the same bowls eaten twice).
  it.each([
    ...levels.levels.map((l) => [l.id, l.puzzle] as const),
    ["launch daily", LAUNCH.puzzles.find((p) => p.game === "slippurry")!.puzzle] as const,
  ])("%s has real runs of par, par + 1 and par + 2 dashes", (id, puzzle) => {
    const board = boardOf(puzzle as Puzzle);
    const want: Record<string, number[]> = { l1: [6, 7, 8], l2: [9, 10, 11], l3: [8, 9, 10], "launch daily": [7, 8, 9] };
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
    expect(statusOf(s, B)).toBe("won");
    const r = resultOf(s, B)!;
    expect(r).toMatchObject({ outcome: "won", tries: B.par, score: 100, perfect: true });
    expect(r.scoreLabel).toBe(`${B.par} dashes (Purrfect in ${B.par})`);
  });
  it("one run has no dash limit: stumbling on far past the old one can still win", () => {
    const r = rng(3);
    let s: State = { runs: [], draft: B.solution.cushions };
    let total = 0;
    while (statusOf(s, B) === "playing") {
      const next = dash(s, B, DIRS[Math.floor(r() * 4)]!);
      if (next !== s) total++;
      s = next;
    }
    expect(s.runs).toHaveLength(1);
    expect(total).toBeGreaterThan(B.budget);
    expect(resultOf(s, B)).toMatchObject({ outcome: "won", scoreLabel: `${total} dashes (Purrfect in ${B.par})` });
  });
  it("solving on the tenth run, far past the old limits, is a win with every dash counted", () => {
    let s = fresh();
    const lost = wander([], 2 * B.budget);
    for (let i = 0; i < 9; i++) {
      s = quit(run(s, [], lost), B);
      expect(resultOf(s, B)).toBeNull();
      expect(canStartRun(s, B)).toBe(true);
    }
    s = run(s, B.solution.cushions, B.solution.dashes);
    const total = 18 * B.budget + B.par;
    const r = resultOf(s, B)!;
    expect(r).toMatchObject({ outcome: "won", tries: 100, perfect: false, scoreLabel: `${total} dashes (Purrfect in ${B.par})` });
    expect(r.score).toBeGreaterThanOrEqual(50);
    expect(r.score).toBeLessThan(60);
  });
  it("giving up is the only loss: it scores 0, ends the room and survives a reload", () => {
    const s = giveUp(run(fresh(), [], wander([], 3)), B);
    expect(resultOf(s, B)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Gave up", tries: 3 });
    expect(resultOf(giveUp(fresh(), B), B)).toMatchObject({ outcome: "lost", tries: 1 });
    expect(DIRS.map((d) => dash(s, B, d))).toEqual(DIRS.map(() => s));
    expect(canStartRun(s, B)).toBe(false);
    expect(restoreState(saved(s), B)).toEqual(s);
  });
  it("nothing follows a win", () => {
    const s = run(fresh(), B.solution.cushions, B.solution.dashes);
    expect(canStartRun(s, B)).toBe(false);
    expect(DIRS.map((d) => dashProblem(s, B, d))).toEqual(DIRS.map(() => "over"));
    expect(giveUp(s, B)).toBe(s);
  });
  it("calling the cat back ends the run", () => {
    let s = run(fresh(), [], B.solution.dashes.slice(0, 1));
    s = quit(s, B);
    expect(activeRun(s, B)).toBeNull();
    expect(s.runs).toHaveLength(1);
    s = run(s, B.solution.cushions, B.solution.dashes);
    const r = resultOf(s, B)!;
    // The called-back run's dash counts too.
    expect(r).toMatchObject({ outcome: "won", tries: B.par + 1, score: 95, perfect: false, scoreLabel: `${B.par + 1} dashes (Purrfect in ${B.par})` });
  });
  it("replay eats a bowl only when the cat stops on it", () => {
    const { eaten, ate } = replay(B, B.solution.cushions, B.solution.dashes);
    expect(eaten.size).toBe(B.bowls.length);
    expect(ate.filter(Boolean)).toHaveLength(B.bowls.length);
  });
});

describe("scoring", () => {
  it("scores by real dash counts, and every solve scores however long it took", () => {
    const board = { lengths: [7, 9, 10] };
    // 8 is no real run's count: it lands on the next real one's rung.
    expect([7, 8, 9, 10].map((n) => scoreFor(n, board))).toEqual([100, 95, 95, 85]);
    expect(scoreFor(14, board)).toBeGreaterThanOrEqual(60);
    expect(scoreFor(5000, board)).toBe(50);
  });
  it("share text shows the shape of each run, never the room", () => {
    const s = run(quit(run(fresh(), [], B.solution.dashes.slice(0, 1)), B), B.solution.cushions, B.solution.dashes);
    const body = shareBody(s, B);
    expect(body.split("\n")).toHaveLength(3);
    expect(body).toMatch(/^Purrfect in \d+\n/);
    expect(body.length).toBeLessThanOrEqual(600);
    expect(body).not.toMatch(/up|down|left|right|\d\.\d/);
  });
  it("the share card fits however many runs and dashes there were", () => {
    let s = fresh();
    const lost = wander([], 60);
    for (let i = 0; i < MAX_RUNS + 20; i++) s = quit(run(s, [], lost), B);
    for (const end of [giveUp(s, B), run(s, B.solution.cushions, B.solution.dashes)]) {
      const body = resultOf(end, B)!.shareBody!;
      expect(body.length).toBeLessThanOrEqual(600);
      expect(body).toMatch(/\d+ earlier runs/);
    }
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
  it("a board from the three-run days carries on: spent runs were called back, the last one goes on", () => {
    const spent = { cushions: [], dashes: wander([], B.budget) };
    const s = restoreState({ runs: Array(5).fill(spent), draft: B.solution.cushions }, B);
    expect(s.runs.map((r) => !!r.quit)).toEqual([true, true, true, true, false]);
    expect(resultOf(s, B)).toBeNull();
    expect(activeRun(s, B)!.dashes).toHaveLength(B.budget);
    const done = run(quit(s, B), B.solution.cushions, B.solution.dashes);
    expect(resultOf(done, B)).toMatchObject({ outcome: "won", scoreLabel: `${5 * B.budget + B.par} dashes (Purrfect in ${B.par})` });
  });
});

describe("a very long game", () => {
  it("folds a long run without losing the cat's place, the bowls or the count", () => {
    const { ate } = replay(B, B.solution.cushions, B.solution.dashes);
    const dashes = wander(B.solution.cushions, 5 * MAX_DASHES, B.solution.dashes.slice(0, ate.indexOf(true) + 1));
    const s = run(fresh(), B.solution.cushions, dashes);
    expect(s.runs[0]!.dashes.length).toBeLessThanOrEqual(MAX_DASHES);
    expect(totalDashes(s)).toBe(dashes.length);
    const now = replay(B, B.solution.cushions, s.runs[0]!.dashes);
    const real = replay(B, B.solution.cushions, dashes);
    expect([now.pos, now.eaten]).toEqual([real.pos, real.eaten]);
    expect(real.eaten.size).toBeGreaterThan(0);
    expect(restoreState(saved(s), B)).toEqual(s);
  });
  it("drops the oldest runs, keeps every dash and run counted, and stays small to save", () => {
    let s = fresh();
    const lost = wander([], MAX_DASHES);
    for (let i = 0; i < 2 * MAX_RUNS; i++) s = quit(run(s, [], lost), B);
    expect(s.runs).toHaveLength(MAX_RUNS);
    expect(s.dropped).toBe(MAX_RUNS);
    expect(totalDashes(s)).toBe(2 * MAX_RUNS * MAX_DASHES);
    expect(JSON.stringify(s).length).toBeLessThan(45_000);
    expect(restoreState(saved(s), B)).toEqual(s);
  });
});

describe("a solve after older runs are dropped", () => {
  it("scores and shows every dash, across a reload, whatever the runs' lengths", () => {
    let s = fresh();
    let made = 0;
    for (let i = 0; i < MAX_RUNS + 15; i++) {
      const lost = wander([], 1 + (i % 7));
      s = quit(run(s, [], lost), B);
      made += lost.length;
      if (i === MAX_RUNS + 5) s = restoreState(saved(s), B);
    }
    expect(s.dropped).toBe(15);
    expect(totalDashes(s)).toBe(made);
    const done = run(s, B.solution.cushions, B.solution.dashes);
    const total = made + B.par;
    expect(resultOf(done, B)).toMatchObject({
      outcome: "won",
      score: scoreFor(total, B),
      scoreLabel: `${total} dashes (Purrfect in ${B.par})`,
    });
    expect(resultOf(restoreState(saved(done), B), B)).toEqual(resultOf(done, B));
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
