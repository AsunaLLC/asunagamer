import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import {
  accuse,
  CLOSE_SCORE,
  answerOf,
  DEMO,
  holds,
  isValidPuzzle,
  knownClues,
  parOf,
  pawsFor,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  scoreFor,
  sentence,
  shareBody,
  sniff,
  sniffProblem,
  type State,
  statusOf,
  worldsFitting,
} from "./logic";
import { SAMPLE } from "./sample";

const P = SAMPLE;
const MAX = 6;
const fresh = (): State => ({ sniffs: [], accusation: null });
const right = answerOf(P);

describe("claims", () => {
  const there = (c: number) => c === 1;
  it("evaluate in a world", () => {
    expect(holds({ kind: "culprit", cat: 2, is: true }, 2, 0, there)).toBe(true);
    expect(holds({ kind: "culprit", cat: 2, is: false }, 2, 0, there)).toBe(false);
    expect(holds({ kind: "honest", cat: 1, is: false }, 0, 0b10, there)).toBe(true);
    expect(holds({ kind: "clue", clue: 1, is: true }, 0, 0, there)).toBe(true);
    expect(holds({ kind: "liars", count: 2 }, 0, 0b101, there)).toBe(true);
  });
  it("read naturally", () => {
    expect(sentence(P, 0, { kind: "culprit", cat: 0, is: false })).toBe("I didn't do it.");
    expect(sentence(P, 0, { kind: "culprit", cat: 4, is: true })).toBe("Waffles did it.");
    expect(sentence(P, 0, { kind: "honest", cat: 4, is: false })).toBe("Waffles is lying.");
    expect(sentence(P, 0, { kind: "clue", clue: 1, is: false })).toBe("I saw no fur on the curtain.");
    expect(sentence(P, 0, { kind: "liars", count: 1 })).toBe("Exactly one of us is lying.");
  });
});

describe("puzzle validation", () => {
  it("accepts the sample", () => expect(puzzleProblem(P)).toBeNull());
  it("the sample is open until sniffed, and closed after", () => {
    expect(worldsFitting(P, new Map()).length).toBeGreaterThanOrEqual(4);
    expect(worldsFitting(P, knownClues(P, [0, 1, 2, 3]))).toEqual([right]);
    expect(parOf(P)).toBe(2);
  });
  const bad = (f: (p: Puzzle) => void) => {
    const p = structuredClone(P);
    f(p);
    return p;
  };
  it.each([
    ["not an object", null],
    ["three cats", bad((p) => p.cats.splice(4))],
    ["lowercase names", bad((p) => (p.cats[0] = "mochi"))],
    ["a clue with an article", bad((p) => (p.clues[0]!.text = "a paw print"))],
    ["an odd number of statements", bad((p) => p.statements.pop())],
    ["a cat vouching for itself", bad((p) => (p.statements[0] = { kind: "honest", cat: 0, is: true }))],
    ["saying the same thing twice", bad((p) => (p.statements[1] = { ...p.statements[0]! }))],
    ["an answer that doesn't fit", bad((p) => (p.liars = [2]))],
    ["the wrong culprit", bad((p) => (p.culprit = 0))],
    ["the demo (too few answers open)", DEMO],
  ])("rejects %s", (_, p) => expect(isValidPuzzle(p)).toBe(false));
  it("parsePuzzle explains", () => expect(() => parsePuzzle({ scene: "" })).toThrow("scene"));
  it("content keys", () => {
    expect(contentKeys(P).answer).toBe("Someone knocked the mug off the counter. Waffles did it; liars: Pepper, Juniper");
    expect(contentKeys(P).options[0]).toBe("Mochi: Biscuit didn't do it.");
  });
});

describe("playing", () => {
  it("sniffing costs a paw and can't repeat; sniffs stop at par + 1, never every clue", () => {
    expect(parOf(P)).toBe(2);
    expect(pawsFor(P, MAX)).toBe(4);
    expect(pawsFor(P, 3)).toBe(3);
    let s = sniff(fresh(), P, MAX, 1);
    expect(s.sniffs).toEqual([1]);
    expect(sniffProblem(s, P, MAX, 1)).toBe("sniffed");
    s = sniff(sniff(s, P, MAX, 0), P, MAX, 2);
    expect(s.sniffs).toHaveLength(3);
    expect(sniffProblem(s, P, MAX, 3)).toBe("paws"); // par 2 + 1 spare; the last paw is the verdict
  });
  it("the right verdict wins; at par it's purrfect", () => {
    const s = accuse(sniff(sniff(fresh(), P, MAX, 2), P, MAX, 3), P, right);
    expect(statusOf(s, P)).toBe("won");
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "won", tries: 3, score: 100, perfect: true, scoreLabel: "2 sniffs (Purrfect in 2)" });
  });
  it("the right culprit with one cat misjudged is close: Cleared", () => {
    const s = accuse(fresh(), P, { culprit: right.culprit, liars: right.liars ^ 1 });
    expect(statusOf(s, P)).toBe("won");
    expect(resultOf(s, P, MAX)).toMatchObject({ outcome: "won", tries: 1, score: CLOSE_SCORE, perfect: false, scoreLabel: `${P.cats.length - 1}/${P.cats.length} cats right` });
  });
  it("two cats misjudged, or the wrong culprit, loses", () => {
    const two = accuse(fresh(), P, { culprit: right.culprit, liars: right.liars ^ 3 });
    expect(resultOf(two, P, MAX)).toMatchObject({ outcome: "lost", tries: 1, score: 0, scoreLabel: "Out of tries" });
    const culprit = accuse(fresh(), P, { culprit: (right.culprit + 1) % P.cats.length, liars: right.liars });
    expect(resultOf(culprit, P, MAX)).toMatchObject({ outcome: "lost", score: 0 });
  });
  it("no moves after the verdict", () => {
    const s = accuse(fresh(), P, right);
    expect(sniff(s, P, MAX, 0)).toBe(s);
    expect(accuse(s, P, { culprit: 0, liars: 0 })).toBe(s);
  });
  it("scores sniffs over par", () => expect([1, 2, 3, 4].map((n) => scoreFor(n, 2))).toEqual([100, 100, 65, 40]));
  it("share text names nobody", () => {
    const s = accuse(sniff(sniff(sniff(fresh(), P, MAX, 0), P, MAX, 2), P, MAX, 3), P, right);
    const body = shareBody(s, P);
    expect(body).toBe("🐾 5 suspects, Purrfect in 2 sniffs\n🟧🟧🟧🟪");
    for (const c of P.cats) expect(body).not.toContain(c);
  });
});

describe("restore", () => {
  it.each([null, 2, { sniffs: "x" }, { sniffs: [9] }])("sanitizes %#", (junk) => expect(restoreState(junk, P, MAX)).toEqual(fresh()));
  it("round-trips", () => {
    const s = accuse(sniff(fresh(), P, MAX, 1), P, right);
    expect(restoreState(JSON.parse(JSON.stringify(s)), P, MAX)).toEqual(s);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  });
  const mine = Object.entries(days).flatMap(([file, d]) =>
    d.puzzles.filter((p) => p.game === "purrjury").map((p) => [file, p.puzzle] as const),
  );
  it("is scheduled", () => expect(mine.length).toBeGreaterThan(0));
  it.each(mine)("%s is a valid case", (_, puzzle) => expect(puzzleProblem(puzzle)).toBeNull());
});
