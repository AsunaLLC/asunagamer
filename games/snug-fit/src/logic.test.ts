import { describe, expect, it } from "vitest";
import library from "../../../content/levels/snug-fit.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { DEMO } from "./demo-data";
import {
  boardOf,
  canonicalKey,
  cellsOf,
  fits,
  keptMoves,
  lift,
  newState,
  place,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  statusOf,
  turn,
  turned,
} from "./logic";
import { solve } from "./solver";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "snug-fit")
  .map((p) => p.puzzle);
const levels = library.levels.map((l) => l.puzzle as Puzzle);
const P = levels[0]!;
const B = boardOf(P);

describe("shapes", () => {
  it("turns a quarter turn clockwise", () => {
    expect(turned(cellsOf(["###", "#.."]), 1)).toEqual(cellsOf(["##", ".#", ".#"]));
    expect(turned(cellsOf(["###", "#.."]), 4)).toEqual(cellsOf(["###", "#.."]));
  });
  it("never mirrors: an L and its mirror image are different shapes", () => {
    expect(canonicalKey(cellsOf(["###", "#.."]))).not.toBe(canonicalKey(cellsOf(["###", "..#"])));
    expect(canonicalKey(cellsOf(["###", "#.."]))).toBe(canonicalKey(cellsOf(["##", ".#", ".#"])));
  });
});

describe("puzzle checks", () => {
  it("accepts every level, the demo and every scheduled day", () => {
    for (const p of [...levels, DEMO, ...dailies]) expect(() => parsePuzzle(p)).not.toThrow();
  });
  it("rejects malformed payloads", () => {
    expect(puzzleProblem(null)).toBeTruthy();
    expect(puzzleProblem({ ...P, bed: ["##", "#"] })).toMatch(/same length/);
    expect(puzzleProblem({ ...P, bed: ["##..", "..##"] })).toMatch(/connected/);
    expect(puzzleProblem({ ...P, pieces: P.pieces.slice(1) })).toMatch(/pieces cover|pieces/);
    expect(puzzleProblem({ ...P, pieces: [["##"], ...P.pieces.slice(1)] })).toMatch(/squares/);
    expect(puzzleProblem({ ...P, pieces: [["#.#", "#.#"], ...P.pieces.slice(1)] })).toMatch(/connected|squares/);
    expect(puzzleProblem({ ...P, bed: [...P.bed, "......."] })).toBeTruthy();
  });
  it("rejects pieces that cover the right area but can't fill the bed", () => {
    const bad = { bed: ["####", "####", "####", "###."], pieces: [["####"], ["####"], ["#.", "##", ".#"], ["###"]] };
    expect(puzzleProblem(bad)).toBeNull();
    expect(() => parsePuzzle(bad)).toThrow(/fill/);
  });
  it("levels fill exactly one way and beat the greedy filler", () => {
    for (const p of levels) expect(qualityProblems(p)).toEqual([]);
  });
  it("keys on the bed shape", () => {
    const keys = contentKeys(P);
    expect(keys.answer).toBe(P.bed.join("/"));
    expect(contentKeys({ ...P, pieces: [...P.pieces].reverse() }).options).toEqual(keys.options);
  });
});

describe("moves", () => {
  const answer = solve(B, 1)[0]!;
  it("puts a piece down for a move; taking it off and turning are free", () => {
    let s = newState(B);
    const p = answer[0]!;
    while (s.turns[p.piece] !== p.turn) s = turn(B, s, p.piece)!;
    expect(s.log).toEqual([]);
    s = place(B, s, p.piece, p.spot)!;
    expect(s.log).toEqual([p.piece]);
    expect(place(B, s, p.piece, p.spot)).toBeNull(); // same spot: no move
    expect(turn(B, s, p.piece)).toBeNull(); // on the bed: no turning
    s = lift(B, s, p.piece)!;
    expect(s.spots[p.piece]).toBeNull();
    expect(s.log.length).toBe(1);
  });
  it("refuses spots off the bed or on another piece", () => {
    const s = newState(B);
    expect(fits(B, s, 0, { r: -3, c: 0 })).toBe(false);
    const a = answer[0]!;
    let t = s;
    while (t.turns[a.piece] !== a.turn) t = turn(B, t, a.piece)!;
    t = place(B, t, a.piece, a.spot)!;
    const b = answer[1]!;
    expect(fits(B, t, b.piece, a.spot, b.turn)).toBe(false);
  });
  it("finishes when every piece is in, and scores the move count", () => {
    let s = newState(B);
    for (const p of answer) {
      while (s.turns[p.piece] !== p.turn) s = turn(B, s, p.piece)!;
      s = place(B, s, p.piece, p.spot)!;
    }
    expect(statusOf(B, s)).toBe("won");
    const r = resultOf(B, s)!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: B.par, scoreLabel: `${B.par} moves (Purrfect in ${B.par})` });
    expect(r.shareBody).not.toMatch(/#/);

    // No move limit: shuffle a piece on and off for a long time, the game goes on.
    const p = answer[0]!;
    const wasting = (extra: number) => {
      let l = newState(B);
      for (const q of answer) while (l.turns[q.piece] !== q.turn) l = turn(B, l, q.piece)!;
      for (let i = 0; i < extra; i++) l = lift(B, place(B, l, p.piece, p.spot)!, p.piece)!;
      expect(statusOf(B, l)).toBe("playing");
      for (const q of answer) l = place(B, l, q.piece, q.spot)!;
      return resultOf(B, l)!;
    };
    expect(wasting(1)).toMatchObject({ outcome: "won", perfect: false, tries: B.par + 1, scoreLabel: `${B.par + 1} moves (Purrfect in ${B.par})` });
    expect(wasting(B.par)).toMatchObject({ outcome: "won", score: 40 });
    expect(wasting(B.knock - B.par - 1).score).toBeGreaterThanOrEqual(1);
    expect(wasting(B.knock - B.par)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: `${B.knock} moves (Purrfect in ${B.par})` });
    const scores = [0, 1, 2, B.par, B.knock - B.par - 1, B.knock - B.par].map((x) => wasting(x).score ?? 0);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });
  it("marks which put-downs stayed", () => {
    expect(keptMoves({ turns: [], spots: [{ r: 0, c: 0 }, null], log: [0, 1, 0] })).toEqual([false, false, true]);
  });
});

describe("restoreState", () => {
  it("keeps a valid board and drops anything broken", () => {
    const answer = solve(B, 1)[0]!;
    let s = newState(B);
    const p = answer[0]!;
    while (s.turns[p.piece] !== p.turn) s = turn(B, s, p.piece)!;
    s = place(B, s, p.piece, p.spot)!;
    expect(restoreState(JSON.parse(JSON.stringify(s)), B)).toEqual(s);
    expect(restoreState(null, B)).toEqual(newState(B));
    expect(restoreState({ ...s, turns: [9] }, B)).toEqual(newState(B));
    // No move limit: a long history is kept.
    expect(restoreState({ ...s, log: Array(99).fill(0) }, B).log).toHaveLength(99);
    // Two pieces on the same squares.
    const clash = { ...s, spots: s.spots.map(() => p.spot), turns: s.turns };
    expect(restoreState(clash, B)).toEqual(newState(B));
  });
});
