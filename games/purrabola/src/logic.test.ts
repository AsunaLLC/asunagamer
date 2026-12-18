import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import { generate, generateDaily, rng } from "./generate";
import {
  canonicalRotation,
  completions,
  dealCount,
  greedyOdds,
  isFull,
  juggle,
  MAX_TRIES,
  patternOf,
  place,
  type Puzzle,
  puzzleProblem,
  qualityProblems,
  restoreState,
  resultOf,
  run,
  runBlocker,
  scoreFor,
  solutionOf,
  type State,
  statusOf,
  trayOf,
  unplace,
} from "./logic";

/** Example daily payloads (not scheduled): each passes parsePuzzle and the quality gate. */
const EXAMPLES: Puzzle[] = [
  { beats: 8, fixed: [4, null, null, null, null, null, 4, null], hand: [2, 2, 1, 4, 1, 3, 2, 8], balls: 3 },
  { beats: 8, fixed: [2, null, null, null, 4, null, null, 2], hand: [7, 2, 3, 9, 6, 2, 7], balls: 5 },
  { beats: 9, fixed: [6, null, 9, null, null, null, null, null, 9], hand: [2, 3, 4, 5, 6, 5, 2, 6], balls: 5 },
];

const L1: Puzzle = { beats: 7, fixed: [6, null, null, null, null, 6, null], hand: [4, 3, 5, 4, 2, 3], balls: 4 };

/** Deal `heights` onto the blanks of `p` in order, using the first unused card of each height. */
function deal(p: Puzzle, heights: number[]): State {
  let s: State = { slots: p.fixed.map(() => null), runs: [] };
  const used = new Set<number>();
  let k = 0;
  p.fixed.forEach((h, beat) => {
    if (h !== null) return;
    const card = p.hand.findIndex((x, i) => x === heights[k] && !used.has(i));
    used.add(card);
    k++;
    s = place(p, s, card, beat);
  });
  return s;
}

describe("juggle", () => {
  it("accepts real siteswaps", () => {
    for (const pattern of [[3], [4, 4, 1], [5, 3, 1], [5, 2, 5, 1, 2], [7, 4, 4, 1], [5, 6, 4, 1, 4], [9, 7, 5, 3, 1]]) {
      expect(juggle(pattern).ok, pattern.join("")).toBe(true);
    }
  });
  it("marks every crash and every empty beat", () => {
    // 4 4 2: beat 0 -> 1, beat 1 -> 2, beat 2 -> 1 (crash with beat 0); beat 0 catches nothing.
    const r = juggle([4, 4, 2]);
    expect(r.ok).toBe(false);
    expect(r.landings).toEqual([1, 2, 1]);
    expect(r.crashes).toEqual([{ throwBeat: 2, landBeat: 1, firstBeat: 0 }]);
    expect(r.empty).toEqual([0]);
  });
  it("wraps past the end of the loop", () => {
    expect(juggle([7, 4, 4, 1]).landings).toEqual([3, 1, 2, 0]);
  });
});

describe("puzzle validation", () => {
  it("accepts the examples and levels", () => {
    for (const p of [...EXAMPLES, L1]) expect(puzzleProblem(p)).toBeNull();
  });
  it.each([
    ["not an object", 3],
    ["too few beats", { ...L1, beats: 4, fixed: [6, null, null, null] }],
    ["too many beats", { ...L1, beats: 10 }],
    ["fixed length", { ...L1, fixed: [6, null, null] }],
    ["height 0", { ...L1, fixed: [0, null, null, null, null, 6, null] }],
    ["height 10", { ...L1, hand: [4, 3, 5, 4, 2, 10] }],
    ["fraction", { ...L1, hand: [4, 3, 5, 4, 2, 2.5] }],
    ["too few cards", { ...L1, hand: [4, 3, 5, 4] }],
    ["too many decoys", { ...L1, hand: [4, 3, 5, 4, 2, 3, 1, 1] }],
    ["no completion", { ...L1, hand: [1, 1, 1, 1, 1, 1] }],
    ["two completions", { beats: 5, fixed: [5, 5, null, null, null], hand: [5, 5, 5, 4, 1], balls: 5 }],
    ["wrong balls", { ...L1, balls: 3 }],
    ["too few blanks", { beats: 5, fixed: [5, 2, 5, null, null], hand: [1, 2], balls: 3 }],
  ])("rejects %s", (_, raw) => {
    expect(puzzleProblem(raw)).not.toBeNull();
    expect(() => parsePuzzle(raw)).toThrow();
  });
  it("finds the one completion", () => {
    expect(completions(L1)).toEqual([[6, 2, 3, 4, 4, 6, 3]]);
    expect(solutionOf(L1)).toEqual([6, 2, 3, 4, 4, 6, 3]);
  });
});

describe("content", () => {
  it("keys the answer by its largest rotation", () => {
    expect(canonicalRotation([1, 7, 4, 4])).toBe("7441");
    const rotated: Puzzle = { beats: 7, fixed: [null, 6, null, null, null, null, 6], hand: [4, 3, 5, 4, 2, 3], balls: 4 };
    expect(puzzleProblem(rotated)).toBeNull();
    expect(contentKeys(rotated).answer).toBe(contentKeys(L1).answer);
    expect(contentKeys(rotated).options).not.toEqual(contentKeys(L1).options);
  });
  it("parsePuzzle copies the payload", () => {
    const p = parsePuzzle(L1);
    expect(p).toEqual(L1);
    expect(p.hand).not.toBe(L1.hand);
  });
  it("the examples pass the quality gate", () => {
    for (const p of EXAMPLES) expect(qualityProblems(p)).toEqual([]);
  });
  it("the quality gate refuses easy boards", () => {
    const noDecoy: Puzzle = { beats: 7, fixed: [6, null, null, null, null, 6, null], hand: [4, 3, 4, 2, 3], balls: 4 };
    expect(qualityProblems(noDecoy).join()).toMatch(/decoy/);
    const short = generate(rng(3), { beats: [5, 5], blanks: [3, 3], decoys: [1, 1], balls: [3, 4] });
    expect(puzzleProblem(short)).toBeNull();
    expect(qualityProblems(short).join()).toMatch(/6 beats|4 gaps/);
  });
  it("counts deals and plodding odds", () => {
    expect(dealCount(L1)).toBe(180);
    expect(greedyOdds(L1)).toBeGreaterThan(0);
    expect(greedyOdds(L1)).toBeLessThanOrEqual(0.1);
    // One gap, one card: plodding can't miss.
    expect(greedyOdds({ beats: 3, fixed: [4, 4, null], hand: [1], balls: 3 })).toBe(1);
  });
  it("generates uniquely solvable puzzles", () => {
    const r = rng(5);
    for (let i = 0; i < 20; i++) {
      expect(puzzleProblem(generate(r))).toBeNull();
      const d = generateDaily(r);
      expect(puzzleProblem(d)).toBeNull();
      expect(qualityProblems(d)).toEqual([]);
    }
  });
});

describe("placing cards", () => {
  it("places, swaps and returns cards without mutating", () => {
    const s0: State = { slots: L1.fixed.map(() => null), runs: [] };
    const s1 = place(L1, s0, 0, 1);
    expect(s0.slots[1]).toBeNull();
    expect(s1.slots[1]).toBe(0);
    const s2 = place(L1, s1, 1, 1); // card 1 onto beat 1: card 0 goes back to the hand
    expect(s2.slots[1]).toBe(1);
    expect(trayOf(L1, s2)).toContain(0);
    const s3 = place(L1, place(L1, s2, 0, 2), 0, 1); // card 0 from beat 2 onto beat 1: they swap
    expect(s3.slots[1]).toBe(0);
    expect(s3.slots[2]).toBe(1);
    expect(unplace(s3, 0).slots[1]).toBeNull();
  });
  it("never places on a fixed beat", () => {
    const s0: State = { slots: L1.fixed.map(() => null), runs: [] };
    expect(place(L1, s0, 0, 0)).toBe(s0);
  });
});

describe("runs and status", () => {
  const win = deal(L1, [2, 3, 4, 4, 3]);
  const wrong = deal(L1, [3, 2, 4, 4, 3]);

  it("needs every gap filled", () => {
    const partial = place(L1, { slots: L1.fixed.map(() => null), runs: [] }, 0, 1);
    expect(isFull(L1, partial)).toBe(false);
    expect(runBlocker(L1, partial, MAX_TRIES)).toBe("incomplete");
    expect(run(L1, partial, MAX_TRIES)).toBe(partial);
  });
  it("wins on a working pattern", () => {
    expect(patternOf(L1, win)).toEqual([6, 2, 3, 4, 4, 6, 3]);
    const s = run(L1, win, MAX_TRIES);
    expect(statusOf(s, MAX_TRIES)).toBe("won");
    expect(runBlocker(L1, s, MAX_TRIES)).toBe("over");
  });
  it("refuses to juggle the same pattern twice", () => {
    const s = run(L1, wrong, MAX_TRIES);
    expect(statusOf(s, MAX_TRIES)).toBe("playing");
    expect(runBlocker(L1, s, MAX_TRIES)).toBe("repeat");
  });
  it("loses after the last run", () => {
    let s = run(L1, wrong, MAX_TRIES);
    s = run(L1, { ...deal(L1, [3, 2, 4, 3, 4]), runs: s.runs }, MAX_TRIES);
    expect(statusOf(s, MAX_TRIES)).toBe("lost");
  });
});

describe("scoring", () => {
  const first = run(L1, deal(L1, [2, 3, 4, 4, 3]), MAX_TRIES);
  const second = run(L1, { ...deal(L1, [2, 3, 4, 4, 3]), runs: run(L1, deal(L1, [3, 2, 4, 4, 3]), MAX_TRIES).runs }, MAX_TRIES);
  const lost = run(L1, { ...deal(L1, [3, 2, 4, 3, 4]), runs: run(L1, deal(L1, [3, 2, 4, 4, 3]), MAX_TRIES).runs }, MAX_TRIES);

  it("is null while playing", () => {
    expect(resultOf({ slots: [], runs: [] }, L1, MAX_TRIES)).toBeNull();
  });
  it("first run is Purrfect", () => {
    expect(resultOf(first, L1, MAX_TRIES)).toMatchObject({ outcome: "won", tries: 1, score: 100, perfect: true, scoreLabel: "Solved in 1/2" });
  });
  it("second run is Cleared", () => {
    expect(resultOf(second, L1, MAX_TRIES)).toMatchObject({ outcome: "won", tries: 2, score: 40, perfect: false, scoreLabel: "Solved in 2/2" });
  });
  it("a loss is Out of tries", () => {
    expect(resultOf(lost, L1, MAX_TRIES)).toMatchObject({ outcome: "lost", tries: 2, score: 0, perfect: false, scoreLabel: "Out of tries" });
  });
  it("score steps", () => {
    expect([1, 2].map((t) => scoreFor(t))).toEqual([100, 40]);
  });
  it("share text is short and spoiler-free", () => {
    for (const s of [first, second, lost]) {
      const r = resultOf(s, L1, MAX_TRIES)!;
      expect(r.shareBody.length).toBeLessThanOrEqual(600);
      expect(r.scoreLabel!.length).toBeLessThanOrEqual(80);
      expect(r.shareBody).not.toMatch(/[0-9]{3,}/);
      expect(r.shareBody).not.toContain("6234463");
    }
  });
});

describe("restoreState", () => {
  it.each([null, 3, "x", {}, { slots: "no" }, { slots: [1, 2], runs: 5 }])("sanitizes junk %#", (raw) => {
    const s = restoreState(raw, L1, MAX_TRIES);
    expect(s.slots).toHaveLength(7);
    expect(s.runs).toEqual([]);
  });
  it("keeps valid placements and drops bad ones", () => {
    const s = restoreState({ slots: [3, 0, 0, 99, -1, null, 2.5], runs: [] }, L1, MAX_TRIES);
    expect(s.slots).toEqual([null, 0, null, null, null, null, null]);
  });
  it("keeps valid runs, caps at maxTries, drops runs that break the fixed beats", () => {
    const wrong = [6, 3, 2, 4, 4, 6, 3];
    const other = [6, 3, 2, 4, 3, 6, 4];
    expect(restoreState({ slots: [], runs: [wrong, other, wrong] }, L1, MAX_TRIES).runs).toEqual([wrong, other]);
    expect(restoreState({ slots: [], runs: [[1, 3, 2, 4, 4, 6, 3]] }, L1, MAX_TRIES).runs).toEqual([]);
  });
  it("stops at a winning run", () => {
    const win = [6, 2, 3, 4, 4, 6, 3];
    const s = restoreState({ slots: [], runs: [win, [6, 3, 2, 4, 4, 6, 3]] }, L1, MAX_TRIES);
    expect(s.runs).toEqual([win]);
  });
});

describe("scheduled content", () => {
  const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
  const mine = Object.entries(days).flatMap(([file, d]) => d.puzzles.filter((p) => p.game === "purrabola").map((p) => [file, p.puzzle] as const));
  it.each(mine.length ? mine : [["(none scheduled yet)", null] as const])("%s is a valid puzzle", (_, puzzle) => {
    if (puzzle === null) return;
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(qualityProblems(parsePuzzle(puzzle))).toEqual([]);
  });
});

describe("levels", () => {
  const files = import.meta.glob<{ game: string; levels: { id: string; name: string; puzzle: unknown }[] }>("../../../content/levels/purrabola.json", {
    eager: true,
    import: "default",
  });
  const file = Object.values(files)[0]!;
  it("has three or more distinct levels with stable ids", () => {
    expect(file.game).toBe("purrabola");
    expect(file.levels.length).toBeGreaterThanOrEqual(3);
    expect(file.levels.slice(0, 3).map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    const answers = file.levels.map((l) => contentKeys(parsePuzzle(l.puzzle)).answer);
    expect(new Set(answers).size).toBe(answers.length);
  });
  it.each(file.levels.map((l) => [l.id, l.puzzle] as const))("%s passes the validator and quality gate", (_, puzzle) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(qualityProblems(parsePuzzle(puzzle))).toEqual([]);
  });
  it("level 1 is the board these tests use", () => expect(file.levels[0]!.puzzle).toEqual(L1));
});
