import { bandScore } from "@purrhaps/play/grade";
import { describe, expect, it } from "vitest";
import {
  boardOf,
  canPlace,
  checkProblem,
  cluesOf,
  CUBBIES,
  rowOf,
  DEMO_PUZZLE,
  emptyLayout,
  foundAt,
  fromMemory,
  isValidPuzzle,
  type Layout,
  lockedLayout,
  markOf,
  marksOf,
  moveThing,
  nameOf,
  parseThing,
  provenReal,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  ruledOut,
  scoreOf,
  accuracyOf,
  CHANCE_ACCURACY,
  GOOD_ACCURACY,
  shareBody,
  type State,
  statusOf,
} from "./logic";

// Top: clock . teapot catnip / Middle: . mug bowl . / Bottom: yarn . feather fish
const P: Puzzle = {
  seconds: 15,
  shelf: [
    ["clock-tangerine", null, "teapot-lilac", "catnip-pink"],
    [null, "mug-purple", "bowl-tangerine", null],
    ["yarn-pink", null, "feather-lilac", "fish-purple"],
  ],
  decoys: ["mug-pink", "bell-tangerine", "yarn-purple", "brush-lilac"],
};
const B = boardOf(P);
const MAX = 4;
const TRUTH: Layout = P.shelf.flat();

/** A layout from cubby → thing pairs. */
function lay(pairs: Record<number, string>): Layout {
  const out = emptyLayout();
  for (const [c, id] of Object.entries(pairs)) out[Number(c)] = id;
  return out;
}

/** The truth with some cubbies changed. */
function truthWith(changes: Record<number, string | null>): Layout {
  const out = [...TRUTH];
  for (const [c, id] of Object.entries(changes)) out[Number(c)] = id;
  return out;
}

const state = (checks: Layout[], draft: Layout = emptyLayout()): State => ({ looked: true, checks, draft });

describe("puzzle validation", () => {
  it("accepts a good shelf and the demo", () => {
    expect(puzzleProblem(P)).toBeNull();
    expect(puzzleProblem(DEMO_PUZZLE)).toBeNull();
  });

  const bad: [string, unknown][] = [
    ["not an object", 7],
    ["seconds too short", { ...P, seconds: 3 }],
    ["seconds not whole", { ...P, seconds: 12.5 }],
    ["two shelves", { ...P, shelf: P.shelf.slice(0, 2) }],
    ["a short shelf", { ...P, shelf: [P.shelf[0]!.slice(0, 3), P.shelf[1], P.shelf[2]] }],
    ["a number in a cubby", { ...P, shelf: [[1, null, null, null], P.shelf[1], P.shelf[2]] }],
    ["an unknown kind", { ...P, decoys: ["spaceship-pink", "mug-pink"] }],
    ["an unknown colour", { ...P, decoys: ["mug-green", "mug-pink"] }],
    ["a repeated thing", { ...P, decoys: ["mug-purple", "mug-pink"] }],
    ["too few things", { ...P, shelf: [["clock-tangerine", null, null, null], ["mug-purple", null, null, null], ["yarn-pink", null, null, null]] }],
    ["one decoy", { ...P, decoys: ["mug-pink"] }],
    ["too much on the floor", { ...P, decoys: [...P.decoys, "sock-pink"] }],
    ["an empty shelf", { ...P, shelf: [["clock-tangerine", "vase-pink", "teapot-lilac", "catnip-pink"], [null, null, null, null], ["yarn-pink", "mug-purple", "feather-lilac", "fish-purple"]] }],
    ["no colour twin", { ...P, decoys: ["bell-tangerine", "brush-lilac"] }],
    ["decoys not a list", { ...P, decoys: "mug-pink" }],
  ];
  it.each(bad)("rejects %s", (_, p) => expect(isValidPuzzle(p)).toBe(false));
});

describe("things", () => {
  it("parses ids and names them with colour and finish", () => {
    expect(parseThing("teapot-lilac")).toEqual({ kind: "teapot", color: "lilac" });
    expect(parseThing("toString-pink")).toBeNull();
    expect(parseThing("mug")).toBeNull();
    expect(nameOf("mug-pink")).toBe("pink spotted cat mug");
    expect(nameOf("yarn-purple")).toBe("purple striped ball of yarn");
  });

  it("drops everything on the floor in one fixed order", () => {
    expect(B.things).toBe(8);
    expect([...B.floor].sort()).toEqual([...TRUTH.filter((x) => x !== null), ...P.decoys].sort());
    expect(boardOf(structuredClone(P)).floor).toEqual(B.floor);
  });
});

describe("marks", () => {
  it("marks right cubby, right shelf and wrong (decoys are always wrong)", () => {
    expect(markOf("clock-tangerine", 0, B)).toBe("right");
    expect(markOf("clock-tangerine", 1, B)).toBe("shelf");
    expect(markOf("clock-tangerine", 4, B)).toBe("wrong");
    expect(markOf("mug-pink", 5, B)).toBe("wrong");
    expect(marksOf(lay({ 0: "clock-tangerine", 1: "catnip-pink", 9: "teapot-lilac" }), B)).toEqual([
      "right", "shelf", null, null, null, null, null, null, null, "wrong", null, null,
    ]);
  });

  it("rules out the whole shelf on a wrong mark, and everything but that shelf on a shelf mark", () => {
    const checks = [lay({ 1: "catnip-pink", 4: "mug-pink" })];
    expect([...ruledOut("mug-pink", checks, B)].sort((a, b) => a - b)).toEqual([4, 5, 6, 7]);
    expect([...ruledOut("catnip-pink", checks, B)].sort((a, b) => a - b)).toEqual([1, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(provenReal(checks, B)).toEqual(new Set(["catnip-pink"]));
    expect(cluesOf("catnip-pink", checks, B)).toEqual({ row: 0, out: [1, 2] });
    expect(cluesOf("mug-pink", checks, B)).toEqual({ row: null, out: [1] });
    expect(cluesOf("bell-tangerine", checks, B)).toEqual({ row: null, out: [] });
    const everyShelf = [lay({ 0: "brush-lilac" }), lay({ 4: "brush-lilac" }), lay({ 8: "brush-lilac" })];
    expect(cluesOf("brush-lilac", everyShelf, B).out).toEqual([0, 1, 2]);
  });

  it("locks things found in their cubby and records the check they were found on", () => {
    const first = truthWith({ 5: "mug-pink", 6: "bell-tangerine" });
    const found = foundAt([first, TRUTH], B);
    expect(found.get("teapot-lilac")).toBe(0);
    expect(found.get("mug-purple")).toBe(1);
    expect(found.size).toBe(8);
  });
});

describe("moving things", () => {
  const checks = [truthWith({ 0: "catnip-pink", 3: "clock-tangerine", 5: "mug-pink" })];

  it("refuses locked things, locked cubbies and ruled-out cubbies", () => {
    expect(canPlace("teapot-lilac", 1, checks, B)).toBe(false); // locked thing
    expect(canPlace("bell-tangerine", 2, checks, B)).toBe(false); // teapot's cubby is locked
    expect(canPlace("mug-pink", 4, checks, B)).toBe(false); // wrong on the middle shelf
    expect(canPlace("catnip-pink", 0, checks, B)).toBe(false); // tried there already
    expect(canPlace("catnip-pink", 1, checks, B)).toBe(true);
    expect(canPlace("catnip-pink", 4, checks, B)).toBe(false); // it's a top-shelf thing
  });

  it("moves from the floor, swaps between cubbies and drops back to the floor", () => {
    const draft = lay({ 2: "teapot-lilac", 6: "bowl-tangerine", 8: "yarn-pink", 10: "feather-lilac" });
    const a = moveThing(draft, "mug-pink", 1, checks, B);
    expect(a[1]).toBe("mug-pink");
    const b = moveThing(lay({ 1: "catnip-pink", 0: "clock-tangerine" }), "catnip-pink", 0, [], B);
    expect(b.slice(0, 2)).toEqual(["catnip-pink", "clock-tangerine"]);
    const c = moveThing(a, "mug-pink", null, checks, B);
    expect(c[1]).toBeNull();
    expect(draft[1]).toBeNull(); // inputs are never mutated
  });

  it("sends a swapped thing to the floor when it can't go to the mover's cubby", () => {
    // plant-pink can't go back to cubby 0, so moving clock-tangerine from 0 onto plant-pink's cubby 1 drops the plant.
    const draft = lay({ 0: "clock-tangerine", 1: "catnip-pink" });
    const next = moveThing(draft, "clock-tangerine", 1, checks, B);
    expect(next[1]).toBe("clock-tangerine");
    expect(next[0]).toBeNull();
  });

  it("refuses a check without exactly the shelf's number of things, or a repeat", () => {
    expect(checkProblem(state([], lay({ 0: "clock-tangerine" })), B)).toBe("count");
    expect(checkProblem(state([], TRUTH), B)).toBeNull();
    expect(checkProblem(state([checks[0]!], checks[0]!), B)).toBe("same");
  });
});

describe("status and scoring", () => {
  const wrongFirst = truthWith({ 0: "catnip-pink", 3: "clock-tangerine" }); // 6 of 8 right, 2 on the right shelf
  it("plays until the shelf is restored or the checks run out", () => {
    expect(statusOf(state([wrongFirst]), B, MAX)).toBe("playing");
    expect(statusOf(state([wrongFirst, TRUTH]), B, MAX)).toBe("won");
    const miss = truthWith({ 0: "mug-pink", 3: "bell-tangerine" });
    expect(statusOf(state([miss, miss, miss]), B, MAX)).toBe("playing");
    expect(statusOf(state([miss, miss, miss, miss]), B, MAX)).toBe("lost");
  });

  it("is Purrfect for the whole shelf on the first check", () => {
    const r = resultOf(state([TRUTH]), B, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "100% accuracy" });
  });

  it("scores each thing by the check it landed on", () => {
    const r = resultOf(state([wrongFirst, TRUTH]), B, MAX)!;
    expect(fromMemory(state([wrongFirst, TRUTH]).checks, B)).toBe(6);
    expect(r).toMatchObject({ outcome: "won", tries: 2, score: 86, perfect: false, scoreLabel: "88% accuracy" });
  });

  it("tiers: Great, Good and Cleared wins", () => {
    const real = TRUTH.flatMap((id, c) => (id === null ? [] : [c]));
    /** Eight things on the shelf: the `right` cubbies true, the rest filled with things that don't belong there. */
    const shelfWith = (right: number[]): Layout => {
      const out = TRUTH.map((id, c) => (right.includes(c) ? id : null));
      const spare = B.floor.filter((id) => !out.includes(id));
      for (let c = 0; c < CUBBIES && out.filter((x) => x !== null).length < B.things; c++) {
        if (out[c] !== null) continue;
        const id = spare.find((x) => B.home.get(x) !== c)!;
        spare.splice(spare.indexOf(id), 1);
        out[c] = id;
      }
      return out;
    };
    /** Found in groups, one group per check; the last check restores the rest. */
    const run = (...groups: number[][]) => {
      const right: number[] = [];
      const checks = groups.map((g) => {
        right.push(...g);
        return shelfWith(right);
      });
      checks.push(TRUTH);
      return resultOf(state(checks), B, MAX)!;
    };
    expect(run(real.slice(0, 7))).toMatchObject({ score: 93, scoreLabel: "94% accuracy" }); // (7 + 0.5) / 8
    expect(run(real.slice(0, 4), real.slice(4, 7))).toMatchObject({ score: 68, scoreLabel: "72% accuracy" }); // (4 + 1.5 + 0.25) / 8
    const cleared = run(real.slice(0, 2), real.slice(2, 4), real.slice(4, 6)); // (2 + 1 + 0.5 + 0.2) / 8
    expect(cleared).toMatchObject({ outcome: "won", tries: 4, score: 24, scoreLabel: "46% accuracy" });
  });

  it("clears an unfinished shelf over 33% accuracy, scoring from the accuracy", () => {
    // Book on the top shelf, the wrong mug and a decoy: five of eight right.
    const checks = [truthWith({ 0: "bowl-tangerine", 5: "mug-pink", 6: "bell-tangerine" })];
    expect(statusOf(state(checks), B, 1)).toBe("lost");
    const r = resultOf(state(checks), B, 1)!;
    expect(accuracyOf(checks, B)).toBe(63);
    expect(r).toMatchObject({ outcome: "won", score: scoreOf(checks, B), perfect: false, scoreLabel: "63% accuracy" });
    expect(r.score).toBe(scoreOf(checks, B));
    expect(r.shareBody).toBe("🟪🟪🟪🟪🟪⬛⬛⬛\n😿");
  });

  it("is Knocked off at 33% accuracy or under", () => {
    expect([0, 33, 34, 65, 100].map((a) => bandScore(a, CHANCE_ACCURACY, GOOD_ACCURACY))).toEqual([0, 0, 2, 60, 100]);
    // Nothing ever in its own cubby: decoys and misplaced things only.
    const allWrong = TRUTH.map((): string | null => null);
    const spare = [...B.floor];
    for (let c = 0; c < CUBBIES && allWrong.filter((x) => x !== null).length < B.things; c++) {
      const id = spare.find((x) => B.home.get(x) !== c && B.home.get(x) !== undefined && rowOf(B.home.get(x)!) !== rowOf(c)) ?? spare.find((x) => B.home.get(x) === undefined);
      if (!id) continue;
      spare.splice(spare.indexOf(id), 1);
      allWrong[c] = id;
    }
    const r = resultOf(state([allWrong, allWrong, allWrong, allWrong]), B, MAX)!;
    expect(accuracyOf(state([allWrong]).checks, B)).toBe(0);
    expect(r).toMatchObject({ outcome: "lost", score: 0, perfect: false });
  });

  it("keeps labels single-line and emoji-free and the share card spoiler-free", () => {
    const s = state([wrongFirst, TRUTH]);
    const r = resultOf(s, B, MAX)!;
    for (const label of [r.scoreLabel!, resultOf(state([TRUTH]), B, MAX)!.scoreLabel!]) {
      expect(label.length).toBeLessThanOrEqual(80);
      expect(label).not.toMatch(/[\r\n]|\p{Extended_Pictographic}/u);
    }
    const share = shareBody(s, B, MAX);
    expect(share).toBe("🟪🟪🟪🟪🟪🟪🟧🟧\n🟪🟪🟪🟪🟪🟪🟪🟪\n🐾🐾🐾");
    expect(share.length).toBeLessThanOrEqual(600);
    // Emoji only, the format the host's share allowlist keeps.
    expect(share).toMatch(/^[\p{Extended_Pictographic}\uFE0F \n]+$/u);
    for (const id of B.floor) {
      expect(share).not.toContain(id);
      expect(share).not.toContain(nameOf(id));
    }
    expect(share).not.toMatch(/mug|clock|teapot|yarn|shelf/i);
  });
});

describe("restoring saved state", () => {
  // Six right; the wrong mug and a decoy on the middle shelf.
  const first = truthWith({ 5: "mug-pink", 6: "bell-tangerine" });

  it.each([null, 7, "x", [], { checks: "no" }, { checks: [[1, 2, 3]] }, { draft: { 0: "mug-pink" } }])("sanitizes junk %#", (saved) => {
    const s = restoreState(saved, B, MAX);
    expect(s.checks).toEqual([]);
    expect(s.draft).toHaveLength(CUBBIES);
  });

  it("keeps the look flag so the shelf is never shown twice", () => {
    expect(restoreState({ looked: true }, B, MAX).looked).toBe(true);
    expect(restoreState({}, B, MAX).looked).toBe(false);
    expect(restoreState({ checks: [first] }, B, MAX).looked).toBe(true);
  });

  it("keeps legal checks and stops at the first impossible one", () => {
    // A second check that puts mug-pink back on the middle shelf, which the first check ruled out.
    const impossible = truthWith({ 4: "mug-pink", 5: "mug-purple", 6: "bowl-tangerine" });
    const s = restoreState({ looked: true, checks: [first, impossible, TRUTH], draft: emptyLayout() }, B, MAX);
    expect(s.checks).toEqual([first]);
  });

  it("caps checks at maxTries and stops after a win", () => {
    const s = restoreState({ checks: [first, TRUTH, TRUTH] }, B, MAX);
    expect(s.checks).toHaveLength(2);
    expect(statusOf(s, B, MAX)).toBe("won");
  });

  it("forces locked things home and drops ruled-out or unknown things from the draft", () => {
    const draft = lay({ 1: "teapot-lilac", 4: "mug-pink", 7: "mug-purple", 9: "spaceship-pink" });
    const s = restoreState({ looked: true, checks: [first], draft }, B, MAX);
    expect(s.draft[2]).toBe("teapot-lilac"); // locked at home
    expect(s.draft[1]).toBeNull();
    expect(s.draft[4]).toBeNull(); // mug-pink was wrong on the middle shelf
    expect(s.draft[7]).toBe("mug-purple");
    expect(s.draft[9]).toBeNull();
  });

  it("defaults the draft to the locked things after a check", () => {
    const s = restoreState({ checks: [first] }, B, MAX);
    expect(s.draft).toEqual(lockedLayout([first], B));
    expect(s.draft.filter((x) => x !== null).sort()).toEqual([...foundAt([first], B).keys()].sort());
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "shelf-esteem").map((p) => [file, p] as const));
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid puzzle", (_, day) => expect(puzzleProblem(day.puzzle)).toBeNull());
});
