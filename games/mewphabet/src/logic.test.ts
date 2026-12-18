import { describe, expect, it } from "vitest";
import pkg from "../package.json";
import { contentKeys, parsePuzzle } from "./content";
import { DEMO_LETTERS, DEMO_PAGE, DEMO_WORD } from "./demo";
import {
  answerOf,
  compareIn,
  compareRows,
  directPairs,
  emptyState,
  fileWord,
  firstDiff,
  isTrueClue,
  isValidPuzzle,
  marks,
  NEW_WORDS,
  type Puzzle,
  puzzleProblem,
  relation,
  restoreState,
  resultOf,
  type State,
  statusOf,
  submit,
  submitBlocker,
  trayOrder,
  trueGap,
} from "./logic";

// Level 1's puzzle: the alphabet N T A M S I L P E.
const P: Puzzle = {
  letters: "ntamsilpe",
  dictionary: ["taste", "ten", "means", "still", "sense", "sets", "items", "line", "pants", "panel"],
  newWords: ["illness", "sell", "meal", "tells", "palm"],
};

/** File every word in `gaps`, then submit. */
function play(gaps: number[]): State {
  let s = emptyState();
  gaps.forEach((g, i) => (s = fileWord(s, P, i, g)));
  return submit(s);
}

/** Gaps with exactly `right` words right (the rest one gap off, still distinct where possible). */
function withRight(right: number): number[] {
  const answer = answerOf(P);
  return answer.map((g, i) => (i < right ? g : g === 0 ? 1 : g - 1));
}

describe("letter order", () => {
  it("finds the first difference", () => {
    expect(firstDiff("taste", "ten")).toBe(1);
    expect(firstDiff("sell", "sells")).toBe(-1);
    expect(firstDiff("abc", "xbc")).toBe(0);
  });

  it("compares in the secret alphabet", () => {
    expect(compareIn("ntamsilpe", "taste", "ten")).toBeLessThan(0); // a before e
    expect(compareIn("ntamsilpe", "ten", "taste")).toBeGreaterThan(0);
    expect(compareIn("abc", "ab", "abc")).toBeLessThan(0); // shorter first
  });

  it("reads pairs off neighbouring rows and chains them", () => {
    const pairs = directPairs(P.dictionary);
    expect(pairs).toContain("ae"); // taste / ten
    expect(pairs).toContain("tm"); // ten / means
    // t before m (direct), m before s (means/still): t before s is a chain of two.
    expect(relation(pairs, "tells", "sets").rel).toBe("before");
  });

  it("files the words in five different gaps", () => {
    const answer = answerOf(P);
    expect(new Set(answer).size).toBe(NEW_WORDS);
    P.newWords.forEach((w, i) => expect(trueGap(P.letters, P.dictionary, w)).toBe(answer[i]));
  });
});

describe("puzzle validation", () => {
  it("accepts the level puzzle", () => {
    expect(puzzleProblem(P)).toBeNull();
    expect(parsePuzzle(P)).toBe(P);
  });

  const bad: [string, unknown][] = [
    ["not an object", null],
    ["short alphabet", { ...P, letters: "ntams" }],
    ["repeated letter", { ...P, letters: "ntamsilpn" }],
    ["uppercase", { ...P, letters: "NTAMSILPE" }],
    ["few dictionary words", { ...P, dictionary: P.dictionary.slice(0, 5) }],
    ["out of order", { ...P, dictionary: [...P.dictionary].reverse() }],
    ["foreign letter", { ...P, dictionary: [...P.dictionary.slice(0, 9), "pancake"] }],
    ["four new words", { ...P, newWords: P.newWords.slice(0, 4) }],
    ["repeated word", { ...P, newWords: ["taste", "sell", "meal", "tells", "palm"] }],
    ["a word starts another", { ...P, newWords: ["illness", "sell", "meal", "tells", "pants"].map((w) => (w === "pants" ? "pan" : w)) }],
    ["two in one gap", { ...P, newWords: ["illness", "sell", "meal", "tells", "lent"] }],
  ];
  it.each(bad)("rejects %s", (_, p) => {
    expect(isValidPuzzle(p)).toBe(false);
    expect(() => parsePuzzle(p)).toThrow();
  });

  it("rejects a word the page can't place", () => {
    // Only two rows: almost nothing is decided.
    const p = { letters: "abcdefgh", dictionary: ["ab", "ac", "ad", "ae", "af", "ag", "ah", "ba"], newWords: ["ca", "da", "ea", "fa", "ga"] };
    expect(puzzleProblem(p)).toMatch(/doesn't decide|same gap/);
  });

  it("keys a puzzle by its alphabet and its five words", () => {
    expect(contentKeys(P)).toEqual({ answer: "ntamsilpe", options: P.newWords });
  });
});

describe("moves", () => {
  it("files and unfiles words for free, without mutating", () => {
    const s0 = emptyState();
    const s1 = fileWord(s0, P, 2, 4);
    expect(s0.slots[2]).toBeNull();
    expect(s1.slots[2]).toBe(4);
    expect(fileWord(s1, P, 2, null).slots[2]).toBeNull();
    expect(fileWord(s1, P, 2, 99)).toBe(s1);
    expect(fileWord(s1, P, 7, 1)).toBe(s1);
  });

  it("notes a clue when two rows are compared, once", () => {
    const a = compareRows(emptyState(), P, 0, 1); // taste / ten
    expect(a.clue).toBe("ae");
    expect(a.at).toBe(1);
    expect(a.state.clues).toEqual(["ae"]);
    const b = compareRows(a.state, P, 1, 0);
    expect(b.state).toBe(a.state);
    expect(compareRows(emptyState(), P, 3, 3).clue).toBeNull();
  });

  it("only submits a full filing, once", () => {
    const partial = fileWord(emptyState(), P, 0, 1);
    expect(submitBlocker(partial)).toBe("incomplete");
    expect(submit(partial)).toBe(partial);
    const done = play(answerOf(P));
    expect(submitBlocker(done)).toBe("over");
    expect(fileWord(done, P, 0, 0)).toBe(done);
  });
});

describe("scoring", () => {
  it.each([
    [5, "won", 100, true],
    [4, "won", 75, false],
    [3, "won", 50, false],
    [2, "won", 25, false],
    [1, "lost", 0, false],
    [0, "lost", 0, false],
  ] as const)("%i right is %s, score %i", (right, outcome, score, perfect) => {
    const s = play(withRight(right));
    expect(marks(s, P)!.filter(Boolean).length).toBe(right);
    expect(statusOf(s, P)).toBe(outcome);
    const r = resultOf(s, P)!;
    expect(r).toMatchObject({ outcome, score, perfect, tries: 1, scoreLabel: `${right}/5 filed` });
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
    for (const w of [...P.dictionary, ...P.newWords]) expect(r.shareBody.toLowerCase()).not.toContain(w);
    expect(r.shareBody.toLowerCase()).not.toContain(P.letters);
  });

  it("has no result before submitting", () => {
    expect(resultOf(emptyState(), P)).toBeNull();
    expect(statusOf(emptyState(), P)).toBe("playing");
  });

  it("shows the tray in A to Z order", () => {
    expect(trayOrder(P).map((i) => P.newWords[i])).toEqual(["illness", "meal", "palm", "sell", "tells"]);
  });
});

describe("restore", () => {
  it.each([null, undefined, 3, "x", [], { slots: "no" }, { slots: [1, 2] }, { clues: [1, 2] }])("sanitizes %j", (raw) => {
    expect(restoreState(raw, P)).toEqual(emptyState());
  });

  it("keeps valid slots, drops false clues and bad gaps", () => {
    const s = restoreState({ slots: [0, 99, null, 3, "x"], clues: ["ae", "ea", "zz", "ae"] }, P);
    expect(s.slots).toEqual([0, null, null, 3, null]);
    expect(s.clues).toEqual(["ae"]);
    expect(s.submitted).toBeNull();
  });

  it("round-trips a finished game", () => {
    const done = play(answerOf(P));
    const back = restoreState(JSON.parse(JSON.stringify(done)), P);
    expect(back.submitted).toEqual(answerOf(P));
    expect(statusOf(back, P)).toBe("won");
  });

  it("checks clues against the secret order", () => {
    expect(isTrueClue(P, "nt")).toBe(true);
    expect(isTrueClue(P, "tn")).toBe(false);
    expect(isTrueClue(P, "nz")).toBe(false);
  });
});

describe("demo", () => {
  it("is consistent with the rules", () => {
    for (let i = 1; i < DEMO_PAGE.length; i++) expect(compareIn(DEMO_LETTERS, DEMO_PAGE[i - 1]!, DEMO_PAGE[i]!)).toBeLessThan(0);
    expect(trueGap(DEMO_LETTERS, DEMO_PAGE, DEMO_WORD)).toBe(3); // between TAR and SAT
    expect(directPairs(DEMO_PAGE).sort()).toEqual(["ea", "oe", "sa", "ts"]);
  });
});

describe("package", () => {
  it("allows one submission", () => {
    expect(pkg.purrhaps.maxTries).toBe(1);
    expect(pkg.purrhaps.tagline.length).toBeLessThanOrEqual(140);
  });
});
