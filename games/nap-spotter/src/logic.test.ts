import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/nap-spotter.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import {
  apply,
  boardOf,
  CATS,
  cellAt,
  checkProblem,
  type Board,
  isValidPuzzle,
  lookProblem,
  type Puzzle,
  puzzleProblem,
  remaining,
  restoreState,
  resultOf,
  scoreFor,
  seenFrom,
  shareBody,
  type State,
  statusOf,
  triesFor,
} from "./logic";
import { canSee, CELLS, sightTable, touches } from "./sight";

const MAX = 9;
const library = levels.levels.map((l) => l.puzzle as Puzzle);
const puzzle = library[0]!;
const board = boardOf(puzzle);

const blank = () => Array<boolean>(CELLS).fill(false);
const run = (b: Board, moves: State["moves"]) => moves.reduce<State>((s, m) => apply(s, b, MAX, m), { moves: [] });
const wrongPair = (b: Board) => b.hidings.find((h) => h.join() !== b.cats.join())!;
/** Floor tiles a lookout can use, other than `skip`. */
const lookTiles = (b: Board, n: number) => b.floor.slice(0, n);

describe("line of sight", () => {
  it("sees along open rows, columns and odd angles", () => {
    const free = blank();
    expect(canSee(free, cellAt(0, 0), cellAt(0, 5))).toBe(true);
    expect(canSee(free, cellAt(0, 0), cellAt(5, 5))).toBe(true);
    expect(canSee(free, cellAt(0, 0), cellAt(2, 5))).toBe(true);
  });

  it("is blocked by furniture in the way", () => {
    const b = blank();
    b[cellAt(0, 2)] = true;
    expect(canSee(b, cellAt(0, 0), cellAt(0, 5))).toBe(false);
    expect(canSee(b, cellAt(0, 0), cellAt(1, 5))).toBe(false); // clips the corner of c1
    expect(canSee(b, cellAt(0, 0), cellAt(2, 5))).toBe(true);
  });

  it("is blocked by a corner the line only grazes", () => {
    const b = blank();
    b[cellAt(0, 1)] = true; // its bottom-left corner sits on the diagonal from a1 to c3
    expect(touches(cellAt(0, 0), cellAt(2, 2), cellAt(0, 1))).toBe(true);
    expect(canSee(b, cellAt(0, 0), cellAt(2, 2))).toBe(false);
    expect(canSee(b, cellAt(1, 0), cellAt(2, 0))).toBe(true);
  });

  it("is symmetric, and furniture sees nothing", () => {
    const t = sightTable(board.blocked);
    for (let a = 0; a < CELLS; a++) for (let c = 0; c < CELLS; c++) expect(t[a]![c]).toBe(t[c]![a]);
    const f = board.blocked.indexOf(true);
    expect(t[f]!.some(Boolean)).toBe(false);
  });
});

describe("puzzle validation", () => {
  it.each(levels.levels.map((l) => [l.id, l.puzzle] as const))("level %s is valid and passes the quality gate", (_, p) => {
    expect(puzzleProblem(p)).toBeNull();
    expect(qualityProblems(parsePuzzle(p))).toEqual([]);
  });

  it("levels never share a room or an answer", () => {
    const keys = library.map(contentKeys);
    expect(new Set(keys.map((k) => k.answer)).size).toBe(keys.length);
    expect(new Set(keys.map((k) => k.options.join())).size).toBe(keys.length);
  });

  const bad: [string, unknown][] = [
    ["not an object", 3],
    ["no furniture", { ...puzzle, furniture: [] }],
    ["unknown kind", { ...puzzle, furniture: [{ kind: "piano", cells: [[0, 0]] }, ...puzzle.furniture.slice(1)] }],
    ["piece off the grid", { ...puzzle, furniture: [{ kind: "box", cells: [[6, 0]] }, ...puzzle.furniture.slice(1)] }],
    ["piece not joined up", { ...puzzle, furniture: [{ kind: "sofa", cells: [[5, 5], [3, 5]] }, ...puzzle.furniture] }],
    ["overlapping furniture", { ...puzzle, furniture: [...puzzle.furniture, puzzle.furniture[0]] }],
    ["too few cushions", { ...puzzle, cushions: puzzle.cushions.slice(0, 5) }],
    ["cushion on furniture", { ...puzzle, cushions: [puzzle.furniture[0]!.cells[0], ...puzzle.cushions.slice(1)] }],
    ["one cat", { ...puzzle, cats: [puzzle.cats[0]] }],
    ["cats on one cushion", { ...puzzle, cats: [puzzle.cats[0], puzzle.cats[0]] }],
    ["cat off the cushions", { ...puzzle, cats: [puzzle.cats[0], [0, 0]] }],
  ];
  it.each(bad)("rejects %s", (_, p) => {
    expect(isValidPuzzle(p)).toBe(false);
    expect(() => parsePuzzle(p)).toThrow();
  });
});

describe("moves", () => {
  it("a look reports how many cats it sees and narrows the hidings", () => {
    const at = board.floor.find((t) => seenFrom(board, t) === 1)!;
    const s = run(board, [{ look: at }]);
    expect(s.moves).toHaveLength(1);
    const left = remaining(board, s);
    expect(left.length).toBeLessThan(board.hidings.length);
    expect(left).toContain(board.truth);
  });

  it("refuses a second look from the same tile, a look from furniture, and a look on the last try", () => {
    const [a] = lookTiles(board, 1);
    const s = run(board, [{ look: a! }]);
    expect(lookProblem(s, board, MAX, a!)).toBe("again");
    expect(lookProblem(s, board, MAX, board.blocked.indexOf(true))).toBe("furniture");
    const tries = triesFor(board, MAX);
    const full = run(board, lookTiles(board, tries - 1).map((t) => ({ look: t })));
    expect(full.moves).toHaveLength(tries - 1);
    expect(lookProblem(full, board, MAX, board.floor[tries]!)).toBe("last");
  });

  it("refuses a check off the cushions", () => {
    expect(checkProblem({ moves: [] }, board, MAX, [board.floor.find((t) => !board.cushions.includes(t))!, board.cats[0]!])).toBe("cushions");
    expect(checkProblem({ moves: [] }, board, MAX, [board.cats[0]!])).toBe("cushions");
  });

  it("a right check wins, a wrong one loses at once", () => {
    expect(statusOf(run(board, [{ check: [...board.cats].reverse() }]), board, MAX)).toBe("won");
    expect(statusOf(run(board, [{ check: wrongPair(board) }]), board, MAX)).toBe("lost");
  });

  it("tries are par plus one, capped at maxTries", () => {
    expect(triesFor(board, MAX)).toBe(board.par + 1);
    expect(triesFor(board, 3)).toBe(3);
  });

  it("doesn't let later edits rewrite earlier moves", () => {
    const pair = [...board.cats];
    const s = apply({ moves: [] }, board, MAX, { check: pair });
    pair[0] = 99;
    expect((s.moves[0] as { check: number[] }).check).toEqual(board.cats);
  });
});

describe("scoring", () => {
  const winAfter = (n: number) => run(board, [...lookTiles(board, n).map((t) => ({ look: t })), { check: board.cats }]);

  it("within par is Purrfect", () => {
    expect(scoreFor(board.par, board.par)).toBe(100);
    const r = resultOf(winAfter(board.par - 1), board, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: board.par, score: 100, perfect: true, scoreLabel: `${board.par} tries · par ${board.par}` });
    expect(resultOf(winAfter(0), board, MAX)).toMatchObject({ tries: 1, score: 100, scoreLabel: `1 try · par ${board.par}` });
  });

  it("the spare try is the slowest solve: Cleared", () => {
    const r = resultOf(winAfter(board.par), board, MAX)!;
    expect(r).toMatchObject({ outcome: "won", tries: board.par + 1, score: 40, perfect: false });
  });

  it("a loss scores 0 and is out of tries", () => {
    const r = resultOf(run(board, [{ look: board.floor[0]! }, { check: wrongPair(board) }]), board, MAX)!;
    expect(r).toMatchObject({ outcome: "lost", tries: 2, score: 0, perfect: false, scoreLabel: "Out of tries" });
  });

  it("is still playing before the end", () => expect(resultOf(run(board, [{ look: board.floor[0]! }]), board, MAX)).toBeNull());

  it("the share card is short and names no tiles", () => {
    for (const s of [winAfter(3), run(board, [{ look: board.floor[0]! }, { check: wrongPair(board) }])]) {
      const body = shareBody(s, board);
      expect(body.length).toBeLessThanOrEqual(600);
      expect(body).not.toMatch(/row|column|[a-f][1-6]/);
      expect(body.split("\n")[1]!.length).toBeGreaterThan(0);
    }
  });
});

describe("restore", () => {
  it.each([null, 5, "x", { moves: "no" }, { moves: [{ look: "a" }] }, { moves: [{ fly: 1 }] }])("sanitizes %j", (saved) => {
    expect(restoreState(saved, board, MAX)).toEqual({ moves: [] });
  });

  it("replays valid moves and stops at the first bad one", () => {
    const [a, b] = lookTiles(board, 2);
    const s = restoreState({ moves: [{ look: a }, { look: a }, { look: b }] }, board, MAX);
    expect(s.moves).toEqual([{ look: a }]);
  });

  it("keeps the lookout, the cats and the marks only where they may be", () => {
    const furniture = board.blocked.indexOf(true);
    const cushion = board.cushions[0]!;
    const s = restoreState({ moves: [], lookout: furniture, placed: [cushion, furniture], marks: [cushion, furniture, "x"] }, board, MAX);
    expect(s.lookout).toBeUndefined();
    expect(s.placed).toEqual([cushion, null]);
    expect(s.marks).toEqual([cushion]);
    expect(restoreState({ moves: [], placed: [cushion, cushion] }, board, MAX).placed).toBeUndefined();
  });

  it("stops after the game ends", () => {
    const s = restoreState({ moves: [{ check: board.cats }, { look: board.floor[0] }] }, board, MAX);
    expect(s.moves).toHaveLength(1);
    expect(statusOf(s, board, MAX)).toBe("won");
  });

  it("has CATS cats", () => expect(board.cats).toHaveLength(CATS));
});
