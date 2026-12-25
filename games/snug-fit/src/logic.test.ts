import { describe, expect, it } from "vitest";
import library from "../../../content/levels/snug-fit.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { DEMO } from "./demo-data";
import {
  boardOf,
  canonicalKey,
  cellsOf,
  fits,
  giveUp,
  keptMoves,
  lift,
  MAX_LOG,
  movesUsed,
  newState,
  place,
  type Puzzle,
  puzzleProblem,
  restoreState,
  resultOf,
  type State,
  statusOf,
  turn,
  turned,
} from "./logic";
import { laidOut, solve } from "./solver";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "snug-fit")
  .map((p) => p.puzzle);
const levels = library.levels.map((l) => l.puzzle as Puzzle);
const P = levels[0]!;
const B = boardOf(P);
const answer = solve(B, 1)[0]!;
const first = answer[0]!;

/** Every piece in the tray, already turned the right way: a fresh board (turning is free). */
const ready = (): State => ({ ...laidOut(B, answer), spots: B.pieces.map(() => null) });
/** Put the first piece down and take it back off, `times` times: a move each. */
const waste = (s: State, times: number): State => {
  for (let i = 0; i < times; i++) s = lift(B, place(B, s, first.piece, first.spot)!, first.piece)!;
  return s;
};
const fill = (s: State): State => answer.reduce((now, p) => place(B, now, p.piece, p.spot) ?? now, s);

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
    const r = resultOf(B, fill(ready()))!;
    expect(r).toMatchObject({ outcome: "won", score: 100, perfect: true, tries: B.par, scoreLabel: `${B.par} moves (Purrfect in ${B.par})` });
    expect(r.shareBody).not.toMatch(/#/);
    expect([1, 2].map((x) => resultOf(B, fill(waste(ready(), x)))!.score)).toEqual([95, 85]);
  });
  it("filling the bed after ten times the fewest moves is a win with the real count", () => {
    const left = waste(ready(), 9 * B.par);
    expect(resultOf(B, left)).toBeNull();
    const r = resultOf(B, fill(left))!;
    expect(r).toMatchObject({ outcome: "won", perfect: false, scoreLabel: `${10 * B.par} moves (Purrfect in ${B.par})` });
    expect(r.score).toBeGreaterThanOrEqual(50);
    expect(r.shareBody).toContain(`${9 * B.par} extra moves`);
  });
  it("folds a very long log without losing the count or the moves of pieces still on the bed", () => {
    const second = answer[1]!;
    // One piece goes in early and stays while another goes on and off for ever.
    let s = waste(place(B, ready(), second.piece, second.spot)!, 3 * MAX_LOG);
    expect(s.log.length).toBeLessThanOrEqual(MAX_LOG);
    expect(movesUsed(s)).toBe(3 * MAX_LOG + 1);
    expect(s.log.filter((_, i) => keptMoves(s)[i])).toEqual([second.piece]);
    expect(restoreState(JSON.parse(JSON.stringify(s)), B)).toEqual(s);
    s = fill(s);
    const used = 3 * MAX_LOG + B.par;
    const r = resultOf(B, s)!;
    expect(r).toMatchObject({ outcome: "won", tries: 100, scoreLabel: `${used} moves (Purrfect in ${B.par})` });
    expect(keptMoves(s).filter(Boolean)).toHaveLength(B.par);
    expect(r.shareBody).toContain(`${3 * MAX_LOG} extra moves`);
    expect(r.shareBody.length).toBeLessThanOrEqual(600);
  });
  it("giving up is the only loss: it scores 0, ends the board, keeps the player's own pieces and survives a reload", () => {
    const left = place(B, ready(), first.piece, first.spot)!;
    const s = giveUp(B, left);
    expect(s).toEqual({ ...left, gaveUp: true });
    expect(resultOf(B, s)).toMatchObject({ outcome: "lost", score: 0, perfect: false, scoreLabel: "Gave up", tries: 1 });
    expect(resultOf(B, giveUp(B, newState(B)))).toMatchObject({ outcome: "lost", score: 0, tries: 1 });
    expect(lift(B, s, first.piece)).toBeNull();
    expect(turn(B, s, answer[1]!.piece)).toBeNull();
    expect(restoreState(JSON.parse(JSON.stringify(s)), B)).toEqual(s);
    const won = fill(ready());
    expect(giveUp(B, won)).toBe(won);
  });
  it("marks which put-downs stayed", () => {
    expect(keptMoves({ turns: [], spots: [{ r: 0, c: 0 }, null], log: [0, 1, 0] })).toEqual([false, false, true]);
  });
});

describe("restoreState", () => {
  it("keeps a valid board and drops anything broken", () => {
    let s = newState(B);
    const p = answer[0]!;
    while (s.turns[p.piece] !== p.turn) s = turn(B, s, p.piece)!;
    s = place(B, s, p.piece, p.spot)!;
    expect(restoreState(JSON.parse(JSON.stringify(s)), B)).toEqual(s);
    expect(restoreState(null, B)).toEqual(newState(B));
    expect(restoreState({ ...s, turns: [9] }, B)).toEqual(newState(B));
    expect(restoreState({ ...s, before: -3 }, B)).toEqual(s);
    // Two pieces on the same squares.
    const clash = { ...s, spots: s.spots.map(() => p.spot), turns: s.turns };
    expect(restoreState(clash, B)).toEqual(newState(B));
  });
  it("a board saved past the old limit, however long its log, carries on and still scores", () => {
    for (const moves of [4 * B.par + 1, 5000]) {
      const old = { turns: ready().turns, spots: ready().spots, log: Array(moves).fill(first.piece) };
      const s = restoreState(old, B);
      expect(resultOf(B, s)).toBeNull();
      expect(resultOf(B, fill(s))).toMatchObject({ outcome: "won", scoreLabel: `${moves + B.par} moves (Purrfect in ${B.par})` });
    }
  });
});
