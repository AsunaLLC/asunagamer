import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  DEMO,
  errors,
  isRight,
  isValidPuzzle,
  pounce,
  pounceProblem,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  scoreFor,
  shareBody,
  type State,
  statusOf,
  truthOf,
} from "./logic";
import { SAMPLE } from "./sample";

const P = SAMPLE;
const MAX = 4;
const truth = P.items.map(truthOf);
const fresh = (): State => ({ pounces: [] });
const play = (placements: number[][]) => placements.reduce((s, x) => pounce(s, P, MAX, x), fresh());
const nudge = (_: number, i: number, bit: number) => truth.map((t, k) => (k === i ? t ^ bit : t));

describe("puzzle validation", () => {
  it("accepts the sample and the demo", () => {
    expect(puzzleProblem(P)).toBeNull();
    expect(puzzleProblem(DEMO)).toBeNull();
  });
  const bad = (f: (p: Puzzle) => void) => {
    const p = structuredClone(P);
    f(p);
    return p;
  };
  it.each([
    ["not an object", null],
    ["two rings", bad((p) => (p.rings as string[]).pop())],
    ["seven items", bad((p) => p.items.pop())],
    ["a long label", bad((p) => (p.items[0]!.label = "A".repeat(19)))],
    ["duplicate labels", bad((p) => (p.items[1]!.label = "uganda"))],
    ["a loop with everything", bad((p) => p.items.forEach((i) => (i.in[0] = true)))],
    ["too few regions", bad((p) => p.items.forEach((i, k) => (i.in = k % 2 ? [true, false, false] : [false, true, true])))],
    ["no source", bad((p) => (p.source = ""))],
  ])("rejects %s", (_, p) => expect(isValidPuzzle(p)).toBe(false));
  it("parsePuzzle explains", () => expect(() => parsePuzzle({})).toThrow("rings"));
  it("content keys", () => {
    expect(contentKeys(P).answer).toBe("Crossed by the Equator / Head of state is a monarch / Landlocked");
    expect(contentKeys(P).options).toHaveLength(8);
  });
});

describe("pouncing", () => {
  it("counts wrong sides per loop", () => {
    expect(errors(truth, P)).toEqual([0, 0, 0]);
    const off = nudge(0, 0, 1); // Uganda taken out of Landlocked
    expect(errors(off, P)).toEqual([1, 0, 0]);
    expect(errors(Array(8).fill(0), P)).toEqual([4, 3, 3]);
  });
  it("refuses unsorted or repeated placements for free", () => {
    expect(pounceProblem(fresh(), P, MAX, [-1, ...truth.slice(1)])).toBe("unplaced");
    const s = play([Array(8).fill(0)]);
    expect(pounceProblem(s, P, MAX, Array(8).fill(0))).toBe("again");
  });
  it("wins on the right placement", () => {
    const s = play([truth]);
    expect(isRight(truth, P)).toBe(true);
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "Sorted in 1 pounce · Purrfect!" });
  });
  it("scores later pounces lower", () => {
    expect([1, 2, 3, 4].map(scoreFor)).toEqual([100, 85, 70, 55]);
    const s = play([nudge(0, 2, 2), truth]);
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "won", tries: 2, score: 85, perfect: false, scoreLabel: "Sorted in 2 pounces" });
  });
  it("loses after four wrong pounces", () => {
    const s = play([0, 1, 2, 3].map((i) => nudge(0, i, 4)));
    expect(statusOf(s, P, MAX)).toBe("lost");
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "lost", tries: 4, score: 0, scoreLabel: "Out of pounces · 1 off at best" });
  });
  it("share text shows counts, never things", () => {
    const body = shareBody(play([nudge(0, 2, 2), truth]), P);
    expect(body).toBe("🐾 3 loops, 8 things\n🟪1️⃣🟪\n🟪🟪🟪 🐾");
    for (const i of P.items) expect(body).not.toContain(i.label);
  });
});

describe("restore", () => {
  it.each([null, 1, { pounces: "x" }, { pounces: [[9]] }])("sanitizes %#", (junk) => expect(restoreState(junk, P, MAX)).toEqual(fresh()));
  it("round-trips pounces and the draft", () => {
    const s: State = { ...play([Array(8).fill(0)]), draft: [...truth.slice(0, 7), -1] };
    expect(restoreState(JSON.parse(JSON.stringify(s)), P, MAX)).toEqual(s);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "purrlap").map((p) => [file, p.puzzle] as const),
  );
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, puzzle) => expect(puzzleProblem(puzzle)).toBeNull());
});
