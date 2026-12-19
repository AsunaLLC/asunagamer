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
  regionName,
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
    expect(resultOf(s, P, 1)).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "24/24 placements" });
  });
  it("one pounce is graded by placements right above the chance line", () => {
    expect([24, 23, 22, 21, 20, 17, 16, 10].map((r) => scoreFor(r))).toEqual([100, 88, 75, 63, 50, 13, 0, 0]);
    // Three things one loop off each: 21/24, Good.
    const three = truth.map((t, k) => (k < 3 ? t ^ 1 : t));
    expect(resultOf(play([three]), P, 1)).toMatchObject({ outcome: "won", tries: 1, score: 63, perfect: false, scoreLabel: "21/24 placements" });
    const four = truth.map((t, k) => (k < 4 ? t ^ 1 : t));
    expect(resultOf(play([four]), P, 1)).toMatchObject({ outcome: "won", score: 50, scoreLabel: "20/24 placements" });
    // Seven things one loop off: 17/24, just above chance, Cleared; all eight (16/24) is chance.
    const seven = truth.map((t, k) => (k < 7 ? t ^ 1 : t));
    expect(resultOf(play([seven]), P, 1)).toMatchObject({ outcome: "won", score: 13, scoreLabel: "17/24 placements" });
    const eight = truth.map((t) => t ^ 1);
    expect(resultOf(play([eight]), P, 1)).toMatchObject({ outcome: "lost", score: 0, scoreLabel: "16/24 placements" });
  });
  it("extra pounces, where a day allows them, cost 15 each", () => {
    const s = play([nudge(0, 2, 2), truth]);
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "won", tries: 2, score: 85, perfect: false, scoreLabel: "24/24 placements" });
    expect(statusOf(play([0, 1, 2].map((i) => nudge(0, i, 4))), P, MAX)).toBe("playing");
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

describe("regionName", () => {
  it("names a region in the words of the A/B/C/None buttons", () => {
    expect(regionName(0)).toBe("None");
    expect(regionName(0b001)).toBe("A");
    expect(regionName(0b101)).toBe("A + C");
    expect(regionName(0b111)).toBe("A + B + C");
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
