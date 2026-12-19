import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/contempurraries.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import examples from "./examples.json";
import {
  answerBoard,
  check,
  checkBlocker,
  closePairs,
  type Dot,
  emptyBoard,
  isValidPuzzle,
  linesOf,
  margin,
  nameOrder,
  overlapMatrix,
  overlaps,
  pairsRight,
  place,
  puzzleProblem,
  type Puzzle,
  restoreState,
  resultOf,
  scoreBoard,
  type State,
  statusOf,
  symmetries,
  tray,
  unplace,
  wrongPairs,
} from "./logic";

const MAX = pkg.purrhaps.maxTries;
const EXAMPLES = examples.examples as Puzzle[];
const LEVELS = library.levels as { id: string; name: string; puzzle: Puzzle }[];
const P = EXAMPLES[0]!;

/** Seven made-up people on a heptagon: a chain of overlaps from A to G. */
function ring(n = 7): Dot[] {
  return Array.from({ length: n }, (_, i) => ({ x: Math.round(50 + 42 * Math.cos((2 * Math.PI * i) / n)), y: Math.round(50 + 42 * Math.sin((2 * Math.PI * i) / n)) }));
}
const chain: Puzzle = {
  people: ["a", "b", "c", "d", "e", "f", "g"].map((id, i) => ({ id, name: `Person ${id.toUpperCase()}`, born: 1500 + i * 32, died: 1500 + i * 32 + 50, wikidata: `Q${i + 1}` })),
  dots: ring(),
  answer: ["a", "b", "c", "d", "e", "f", "g"],
};
const fresh = (p: Puzzle): State => ({ board: emptyBoard(p.dots.length), checks: [] });
const withChecks = (p: Puzzle, boards: number[][]): State => boards.reduce((s, b) => check(p, { board: [...b], checks: s.checks }, MAX), fresh(p));
/** A full board that is wrong: the answer with two people swapped so the web changes. */
function wrongBoard(p: Puzzle, k = 0): number[] {
  const total = 21;
  const ans = answerBoard(p);
  let seen = 0;
  for (let a = 0; a < 7; a++)
    for (let b = a + 1; b < 7; b++) {
      const w = [...ans];
      [w[a], w[b]] = [w[b]!, w[a]!];
      if (scoreBoard(p, w) < total && seen++ === k) return w;
    }
  throw new Error("no wrong swap");
}

describe("dates and lines", () => {
  it("overlap means one was born before the other died", () => {
    expect(overlaps({ born: 1756, died: 1791 }, { born: 1770, died: 1827 })).toBe(true);
    expect(overlaps({ born: 1756, died: 1791 }, { born: 1809, died: 1882 })).toBe(false);
    expect(margin({ born: 1756, died: 1791 }, { born: 1770, died: 1827 })).toBe(21);
    expect(margin({ born: 1756, died: 1791 }, { born: 1809, died: 1882 })).toBe(-18);
  });
  it("draws the web from the dates", () => {
    const lines = linesOf(chain);
    expect(lines[0]![1]).toBe(true); // 1500-1550 and 1532-1582
    expect(lines[0]![2]).toBe(false); // 1500-1550 and 1564-1614
    expect(lines[3]![2]).toBe(true);
  });
  it("counts right pairs over every pair, lines and gaps", () => {
    const lines = linesOf(chain);
    const o = overlapMatrix(chain.people);
    expect(pairsRight(lines, o, [0, 1, 2, 3, 4, 5, 6])).toBe(21);
    // Swapping the two ends of a path keeps the web: it is a symmetry.
    expect(pairsRight(lines, o, [6, 5, 4, 3, 2, 1, 0])).toBe(21);
    expect(pairsRight(lines, o, [1, 0, 2, 3, 4, 5, 6])).toBe(19);
    expect(wrongPairs(lines, o, [1, 0, 2, 3, 4, 5, 6])).toEqual([
      [0, 2],
      [1, 2],
    ]);
  });
  it("counts the web's symmetries and close calls", () => {
    expect(symmetries(chain)).toBe(2);
    expect(closePairs(chain, 10)).toBe(0);
  });
});

describe("puzzle validation", () => {
  it("accepts the examples and the levels", () => {
    for (const p of [...EXAMPLES, ...LEVELS.map((l) => l.puzzle)]) expect(puzzleProblem(p)).toBeNull();
  });
  const bad: [string, (p: Puzzle) => unknown][] = [
    ["not an object", () => null],
    ["six people", (p) => ({ ...p, people: p.people.slice(0, 6), dots: p.dots.slice(0, 6), answer: p.answer.slice(0, 6) })],
    ["a repeated person id", (p) => ({ ...p, people: p.people.map((x, i) => (i === 1 ? { ...x, id: p.people[0]!.id } : x)) })],
    ["a repeated wikidata id", (p) => ({ ...p, people: p.people.map((x, i) => (i === 1 ? { ...x, wikidata: p.people[0]!.wikidata } : x)) })],
    ["a bad wikidata id", (p) => ({ ...p, people: p.people.map((x, i) => (i === 1 ? { ...x, wikidata: "254" } : x)) })],
    ["a long name", (p) => ({ ...p, people: p.people.map((x, i) => (i === 1 ? { ...x, name: "Wolfgang Amadeus Mozart" } : x)) })],
    ["died before born", (p) => ({ ...p, people: p.people.map((x, i) => (i === 1 ? { ...x, died: x.born - 3 } : x)) })],
    ["a fractional year", (p) => ({ ...p, people: p.people.map((x, i) => (i === 1 ? { ...x, born: x.born + 0.5 } : x)) })],
    ["a dot off the board", (p) => ({ ...p, dots: p.dots.map((d, i) => (i === 0 ? { x: 120, y: d.y } : d)) })],
    ["two dots on top of each other", (p) => ({ ...p, dots: p.dots.map((d, i) => (i === 1 ? { ...p.dots[0]! } : d)) })],
    ["an answer with a stranger", (p) => ({ ...p, answer: [...p.answer.slice(0, 6), "nobody"] })],
    ["an answer with a repeat", (p) => ({ ...p, answer: [...p.answer.slice(0, 6), p.answer[0]] })],
  ];
  it.each(bad)("rejects %s", (_, make) => {
    expect(isValidPuzzle(make(structuredClone(P)))).toBe(false);
    expect(() => parsePuzzle(make(structuredClone(P)))).toThrow();
  });
  it("rejects a pair that overlaps or misses by under 2 years", () => {
    const p = structuredClone(chain);
    p.people[1]!.born = 1549; // A died 1550: a one-year overlap is too fragile to grade
    expect(puzzleProblem(p)).toMatch(/too close to call/);
  });
  it("rejects a web with no gaps, and one in pieces", () => {
    const all = structuredClone(chain);
    all.people.forEach((x) => ((x.born = 1500 + Number(x.wikidata.slice(1))), (x.died = 1600)));
    expect(puzzleProblem(all)).toMatch(/lines and some gaps/);
    const split = structuredClone(chain);
    split.people[6]! = { ...split.people[6]!, born: 1800, died: 1850 };
    expect(puzzleProblem(split)).toMatch(/connected/);
  });
  it("rejects a line that runs through a dot it doesn't join", () => {
    const p = structuredClone(chain);
    // a and b are joined; put c on the segment between them.
    p.dots[0] = { x: 10, y: 50 };
    p.dots[1] = { x: 90, y: 50 };
    p.dots[2] = { x: 50, y: 52 };
    p.dots[3] = { x: 50, y: 10 };
    p.dots[4] = { x: 50, y: 90 };
    p.dots[5] = { x: 15, y: 90 };
    p.dots[6] = { x: 85, y: 10 };
    expect(puzzleProblem(p)).toMatch(/passes too close/);
  });
});

describe("quality gate", () => {
  it("passes the examples and the levels", () => {
    for (const p of [...EXAMPLES, ...LEVELS.map((l) => l.puzzle)]) expect(qualityProblems(p)).toEqual([]);
  }, 240_000); // runs bot sims per puzzle; CI runners are several times slower than a laptop
  it("rejects a web without close calls", () => {
    expect(qualityProblems(chain).join(" ")).toMatch(/close calls/);
  });
  it("rejects a web that sorting by era solves", () => {
    const p = structuredClone(chain);
    // Close calls, but still a plain chain of eras.
    p.people.forEach((x, i) => ((x.born = 1500 + i * 25), (x.died = 1500 + i * 25 + 45)));
    expect(qualityProblems(p, { sims: false })).toEqual([]);
    expect(qualityProblems(p).join(" ")).toMatch(/sorting by era/);
  }, 240_000); // runs bot sims per puzzle; CI runners are several times slower than a laptop
});

describe("content keys", () => {
  it("keys on the cast, in any order", () => {
    const shuffled = { ...P, people: [...P.people].reverse() };
    expect(contentKeys(shuffled)).toEqual(contentKeys(P));
    expect(contentKeys(P).options).toHaveLength(7);
  });
  it("levels and examples repeat nothing", () => {
    const keyed: KeyedPuzzle[] = [...LEVELS.map((l) => l.puzzle), ...EXAMPLES].map((p, i) => ({ puzzleNumber: i + 1, slot: 1, game: "contempurraries", keys: contentKeys(p) }));
    expect(findRepeats(keyed)).toEqual([]);
  });
  it("levels have stable ids l1-l3 and names", () => {
    expect(library.game).toBe("contempurraries");
    expect(LEVELS.map((l) => l.id).slice(0, 3)).toEqual(["l1", "l2", "l3"]);
    expect(new Set(LEVELS.map((l) => l.name)).size).toBe(LEVELS.length);
  });
});

describe("placing and checking", () => {
  it("shows names alphabetically in the tray", () => {
    const names = nameOrder(P).map((i) => P.people[i]!.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    expect(tray(P, fresh(P))).toHaveLength(7);
  });
  it("places, swaps and unplaces without mutating", () => {
    const s0 = fresh(P);
    const s1 = place(P, s0, MAX, 2, 0);
    expect(s0.board[0]).toBeNull();
    expect(s1.board[0]).toBe(2);
    const s2 = place(P, s1, MAX, 3, 0); // 3 takes dot 0; 2 goes back to the tray
    expect(s2.board[0]).toBe(3);
    expect(s2.board.includes(2)).toBe(false);
    const s3 = place(P, place(P, s2, MAX, 2, 1), MAX, 3, 1); // swap dot to dot
    expect(s3.board[0]).toBe(2);
    expect(s3.board[1]).toBe(3);
    expect(unplace(P, s3, MAX, 3).board[1]).toBeNull();
  });
  it("only a full, new board can be checked; placing is free", () => {
    let s = fresh(P);
    expect(checkBlocker(P, s, MAX)).toBe("incomplete");
    for (let i = 0; i < 7; i++) s = place(P, s, MAX, i, i);
    expect(s.checks).toHaveLength(0);
    expect(checkBlocker(P, s, MAX)).toBeNull();
    s = check(P, s, MAX);
    expect(checkBlocker(P, s, MAX)).toBe(scoreBoard(P, s.checks[0]!) === 21 ? "over" : "repeat");
  });
  it("wins on a board that draws the web, even a symmetric one", () => {
    const s = withChecks(chain, [[6, 5, 4, 3, 2, 1, 0]]);
    expect(statusOf(chain, s, MAX)).toBe("won");
  });
  it("loses exactly at the last check", () => {
    const boards = [0, 1, 2, 3].map((k) => wrongBoard(P, k));
    expect(statusOf(P, withChecks(P, boards.slice(0, 3)), MAX)).toBe("playing");
    expect(statusOf(P, withChecks(P, boards), MAX)).toBe("lost");
    expect(place(P, withChecks(P, boards), MAX, 0, 0)).toEqual(withChecks(P, boards));
  });
});

describe("scoring", () => {
  const ans = answerBoard(P);
  it.each([
    [1, 100, true],
    [2, 80, false],
    [3, 60, false],
    [4, 40, false],
  ])("a win on check %i scores %i", (n, score, perfect) => {
    const boards = [...Array.from({ length: n - 1 }, (_, k) => wrongBoard(P, k)), ans];
    const r = resultOf(P, withChecks(P, boards), MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: n, score, perfect, scoreLabel: `Solved in ${n}/${MAX}` });
  });
  it("a loss is out of tries and scores 0", () => {
    const r = resultOf(P, withChecks(P, [0, 1, 2, 3].map((k) => wrongBoard(P, k))), MAX)!;
    expect(r).toMatchObject({ outcome: "lost", tries: 4, score: 0, perfect: false, scoreLabel: "Out of tries" });
  });
  it("is null while playing", () => expect(resultOf(P, withChecks(P, [wrongBoard(P)]), MAX)).toBeNull());
  it("shares counts only, never names or years", () => {
    for (const boards of [[wrongBoard(P, 0), ans], [0, 1, 2, 3].map((k) => wrongBoard(P, k))]) {
      const body = resultOf(P, withChecks(P, boards), MAX)!.shareBody;
      expect(body.length).toBeLessThanOrEqual(600);
      expect(body).toMatch(/\/21/);
      for (const person of P.people) {
        expect(body).not.toContain(person.name);
        expect(body).not.toContain(String(person.born));
      }
    }
  });
});

describe("restore", () => {
  it.each([null, undefined, 7, "x", [], { board: "nope" }, { checks: [[1, 2]] }, { board: [0, 0, 0, 0, 0, 0, 0] }])("sanitizes %j", (saved) => {
    const s = restoreState(P, saved, MAX);
    expect(s.board).toHaveLength(7);
    expect(s.checks).toEqual([]);
  });
  it("keeps valid checks and the board in progress, and drops repeats and extras", () => {
    const w = [0, 1, 2, 3, 4].map((k) => wrongBoard(P, k));
    const s = restoreState(P, { board: [0, null, null, null, null, null, null], checks: [w[0], w[0], w[1]] }, MAX);
    expect(s.checks).toEqual([w[0], w[1]]);
    expect(s.board[0]).toBe(0);
    const over = restoreState(P, { board: [], checks: w }, MAX);
    expect(over.checks).toHaveLength(4);
    expect(statusOf(P, over, MAX)).toBe("lost");
  });
});
