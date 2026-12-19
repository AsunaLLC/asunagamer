import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/ripplehop.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  apply,
  boardOf,
  catOf,
  DEMO,
  DEMO_ROUTE,
  FAR,
  isUp,
  layoutKey,
  type Move,
  moveProblem,
  MOVES,
  target,
  NEAR,
  play,
  type Puzzle,
  puzzleProblem,
  replay,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  solve,
  START,
  type State,
  statusOf,
} from "./logic";

const MAX = 3;
const board = boardOf(DEMO);
/** Two waits on the near bank: the demo pond can no longer be crossed within its budget. */
const LOST_RUN: Move[] = ["W", "W"];

/** Some route home that takes exactly `beats` beats (layered search). */
function routeOfLength(p: Puzzle, beats: number): Move[] {
  const b = boardOf(p);
  let layer = new Map<string, { cat: typeof START; route: Move[] }>([["s", { cat: START, route: [] }]]);
  for (let t = 0; t < beats - 1; t++) {
    const next = new Map<string, { cat: typeof START; route: Move[] }>();
    for (const { cat, route } of layer.values()) {
      for (const m of MOVES) {
        if (moveProblem(b, cat, m) !== null) continue;
        const n = apply(b, cat, m);
        if (n.pos === FAR) continue;
        next.set(`${n.pos}|${n.got}`, { cat: n, route: [...route, m] });
      }
    }
    layer = next;
  }
  for (const { cat, route } of layer.values()) if (moveProblem(b, cat, "U") === null && target(b, cat.pos, "U") === FAR) return [...route, "U"];
  throw new Error(`no ${beats}-beat route`);
}

function playAll(moves: readonly Move[], from: State = { runs: [], current: [] }, b = board): State {
  let s = from;
  for (const m of moves) {
    const next = play(b, s, m, MAX);
    expect(next.problem).toBeNull();
    s = next.state;
  }
  return s;
}

describe("puzzle validation", () => {
  it("accepts the demo and every level", () => {
    expect(puzzleProblem(DEMO)).toBeNull();
    for (const l of levels.levels) expect(puzzleProblem(l.puzzle)).toBeNull();
  });
  const bad: [string, unknown][] = [
    ["not an object", 3],
    ["tiny pond", { ...DEMO, w: 2 }],
    ["start off the pond", { ...DEMO, start: 9 }],
    ["pad outside", { ...DEMO, pads: [...DEMO.pads, { x: 7, y: 0, period: 2, up: [0] }] }],
    ["period too long", { ...DEMO, pads: [{ ...DEMO.pads[0]!, period: 6, up: [0] }, ...DEMO.pads.slice(1)] }],
    ["up beat out of range", { ...DEMO, pads: [{ ...DEMO.pads[0]!, period: 2, up: [2] }, ...DEMO.pads.slice(1)] }],
    ["always up but not a rock", { ...DEMO, pads: [{ ...DEMO.pads[0]!, period: 2, up: [0, 1] }, ...DEMO.pads.slice(1)] }],
    ["two pads on one spot", { ...DEMO, pads: [...DEMO.pads, DEMO.pads[0]] }],
    ["fish in the water", { ...DEMO, fish: [{ x: 3, y: 3 }] }],
    ["wrong par", { ...DEMO, par: 8 }],
    ["unreachable", { ...DEMO, pads: DEMO.pads.filter((p) => p.y !== 0) }],
  ];
  it.each(bad)("rejects %s", (_, raw) => {
    expect(puzzleProblem(raw)).not.toBeNull();
    expect(() => parsePuzzle(raw)).toThrow();
  });
});

describe("pads and moves", () => {
  it("pads follow their beat cycle", () => {
    const pad = { x: 0, y: 0, period: 3, up: [0, 1] };
    expect([0, 1, 2, 3, 4, 5].map((t) => isUp(pad, t))).toEqual([true, true, false, true, true, false]);
  });
  it("the cat can only hop up from the near bank, onto its start pad", () => {
    expect(moveProblem(board, START, "L")).toBe("off");
    expect(moveProblem(board, START, "W")).toBeNull();
    expect(moveProblem(board, START, "U")).toBeNull();
  });
  it("refuses a pad that is under water on the next beat, water, and the far bank before every fish", () => {
    const s = playAll(["U"]); // beat 1 on the rock at (1, 3)
    const cat = catOf(board, s);
    expect(moveProblem(board, cat, "U")).toBe("sinks"); // (1, 2) is up only on odd beats
    expect(moveProblem(board, cat, "R")).toBe("water");
  });
  it("the far bank needs every fish", () => {
    const s = playAll(["U", "W", "U", "U"]); // beat 4 on the rock at (1, 1)
    const cat = catOf(board, s);
    expect(moveProblem(board, cat, "U")).toBe("water");
    const top = { pos: 2, beat: 6, got: 0 }; // (2, 0) on beat 6 without the fish
    expect(moveProblem(board, top, "U")).toBe("fish-left");
    expect(moveProblem(board, { ...top, got: 1 }, "U")).toBeNull();
  });
  it("the solver finds par", () => {
    expect(solve(board)).toEqual(DEMO_ROUTE);
  });
});

describe("runs, status and scoring", () => {
  it("par wins on the first run and is Purrfect", () => {
    const s = playAll(DEMO_ROUTE);
    expect(s.runs).toHaveLength(1);
    expect(statusOf(board, s, MAX)).toBe("won");
    const r = resultOf(board, s, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "7 beats · par 7" });
  });
  it("a run ends as soon as the bank is out of reach in the budget", () => {
    // Waiting on the bank for 2 beats: no route home within the budget (10) is left.
    const s = playAll(LOST_RUN);
    expect(s.runs).toHaveLength(1);
    expect(replay(board, s.runs[0]!).end).toBe("late");
    expect(statusOf(board, s, MAX)).toBe("playing");
  });
  it("three lost runs lose", () => {
    const s = playAll([...LOST_RUN, ...LOST_RUN, ...LOST_RUN]);
    expect(s.runs).toHaveLength(3);
    expect(play(board, s, "U", MAX).problem).toBe("done");
    expect(statusOf(board, s, MAX)).toBe("lost");
    const r = resultOf(board, s, MAX)!;
    expect(r).toMatchObject({ outcome: "lost", tries: 3, score: 0, perfect: false, scoreLabel: "Out of tries" });
  });
  it("a later run scores by its beats", () => {
    const level = parsePuzzle(levels.levels[0]!.puzzle);
    const lb = boardOf(level);
    const slow = routeOfLength(level, level.par + 2);
    const s = playAll(slow, { runs: [], current: [] }, lb);
    const r = resultOf(lb, s, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: 1, score: 60, perfect: false, scoreLabel: `${level.par + 2} beats · par ${level.par}` });
  });
  it("scores par 100, then 80, 60 and 40 (Cleared) at the budget", () => {
    expect([12, 13, 14, 15].map((b) => scoreFor(b, 12))).toEqual([100, 80, 60, 40]);
  });
  it("share text is short, one line per run, and spoiler-free", () => {
    const s = playAll([...LOST_RUN, ...DEMO_ROUTE]);
    const text = shareBody(board, s);
    expect(text.length).toBeLessThanOrEqual(600);
    expect(text.split("\n")).toHaveLength(3);
    expect(text).not.toMatch(/[UDLR]{3}/);
  });
});

describe("restore", () => {
  it("sanitizes junk", () => {
    for (const junk of [null, 3, "x", { runs: "x" }, { runs: [["Q"]] }, { current: [1, 2] }]) {
      expect(restoreState(junk, board, MAX)).toEqual({ runs: [], current: [] });
    }
  });
  it("keeps a run in progress and finished runs", () => {
    const s = playAll([...LOST_RUN, "U", "W"]);
    expect(restoreState(JSON.parse(JSON.stringify(s)), board, MAX)).toEqual(s);
  });
  it("drops illegal moves and caps the runs", () => {
    expect(restoreState({ runs: [], current: ["U", "U"] }, board, MAX).current).toEqual([]);
    const lost = Array.from({ length: 5 }, () => LOST_RUN);
    expect(restoreState({ runs: lost, current: [] }, board, MAX).runs).toHaveLength(3);
  });
});

describe("content", () => {
  it("the pond and its mirror image share keys", () => {
    const mirror: Puzzle = {
      ...DEMO,
      start: DEMO.w - 1 - DEMO.start,
      pads: DEMO.pads.map((p) => ({ ...p, x: DEMO.w - 1 - p.x })),
      fish: DEMO.fish.map((f) => ({ ...f, x: DEMO.w - 1 - f.x })),
    };
    expect(layoutKey(mirror)).toBe(layoutKey(DEMO));
    expect(contentKeys(mirror)).toEqual(contentKeys(DEMO));
  });
  it("levels are distinct, pass the quality gate, and use the stable ids", () => {
    expect(levels.game).toBe("ripplehop");
    expect(levels.levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    const keys = levels.levels.map((l) => contentKeys(parsePuzzle(l.puzzle)).answer);
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of levels.levels) expect(qualityProblems(parsePuzzle(l.puzzle))).toEqual([]);
  });
  it("the quality gate rejects the demo pond (too short, greedy play works)", () => {
    expect(qualityProblems(DEMO).length).toBeGreaterThan(0);
  });
  it("positions are cells or banks", () => {
    expect(NEAR).not.toBe(FAR);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "ripplehop").map((p) => [file, p] as const));
  it("every scheduled puzzle is valid", () => {
    for (const [file, day] of mine) expect(puzzleProblem(day.puzzle), file).toBeNull();
  });
});
