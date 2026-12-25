/**
 * Pure rules for Catwalk. No DOM here, so it is easy to test.
 *
 * Mewtex hid the exact route a cat walked across a 6×6 garden, from the cat
 * flap (left edge) to the food bowl (right edge). The edges of the garden say
 * how many tiles the walk uses in each row and each column, and a few paw
 * prints mark tiles it certainly used. Exactly one walk fits every clue
 * (content.ts checks it), so the puzzle is solved by reasoning, not guessing.
 * A wrong walk shows which row and column counts it broke, which a player
 * could count for themselves, so it gives nothing away.
 *
 * There is no limit on tries: the player goes on until they find the walk, and
 * finding it always earns points (`openSolveScore`). Drawing is free; only a
 * submitted walk counts. A stuck player can ask for the answer (`giveUp`): the
 * only way to lose.
 *
 * Reworked in 0.6.0 from "draw a walk, see which tiles light up": that loop
 * played as guess and try again.
 */
import { grade, openSolveScore } from "@purrhaps/play/grade";
import { GAVE_UP, parLabel } from "@purrhaps/play/labels";
import { openTries } from "@purrhaps/play/open";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const SIZE = 6;
export const CELLS = SIZE * SIZE;
/** Route lengths, in tiles including the flap and bowl tiles (tuned by difficulty.test.ts). */
export const MIN_LENGTH = 15;
export const MAX_LENGTH = 21;
export const MIN_TURNS = 4;

export type Status = "playing" | "won" | "lost";

/** The payload: the hidden route as [row, col] pairs, cat flap first, and the paw-print tiles shown from the start. */
export interface Puzzle {
  route: [number, number][];
  /** Route tiles (not the flap or bowl) shown as paw prints, so that only one walk fits. */
  given?: [number, number][];
}

/** At most this many paw prints. */
export const MAX_GIVEN = 4;

/** Most submitted walks a saved game lists. Older ones are only counted (`State.before`), so play never stops. */
export const MAX_KEPT = 50;
/** Most tries the share card draws. */
export const SHARE_ROWS = 6;

/** The puzzle in cell indexes (row * SIZE + col), as the game uses it. */
export interface Board {
  start: number;
  end: number;
  length: number;
  route: number[];
  onRoute: ReadonlySet<number>;
  /** How many route tiles each row and column holds: the edge clues. */
  rowCounts: number[];
  colCounts: number[];
  /** Paw-print tiles: on the route, shown from the start. */
  given: number[];
}

export interface State {
  /** The latest tries, oldest first: each the drawn route as cell indexes, cat flap first. */
  guesses: number[][];
  /** Tries made before those in `guesses`. */
  before?: number;
  /** The walk being drawn, when it isn't the last one submitted. */
  path?: number[];
  /** The player asked to see the answer. */
  gaveUp?: true;
}

export const cell = (row: number, col: number) => row * SIZE + col;
export const rowOf = (c: number) => Math.floor(c / SIZE);
export const colOf = (c: number) => c % SIZE;

export function adjacent(a: number, b: number): boolean {
  return Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b)) === 1;
}

/** Orthogonal neighbours of a cell, inside the garden. */
export function neighbours(c: number): number[] {
  const r = rowOf(c);
  const k = colOf(c);
  const out: number[] = [];
  if (r > 0) out.push(c - SIZE);
  if (r < SIZE - 1) out.push(c + SIZE);
  if (k > 0) out.push(c - 1);
  if (k < SIZE - 1) out.push(c + 1);
  return out;
}

export function turns(route: readonly number[]): number {
  let t = 0;
  for (let i = 2; i < route.length; i++) {
    if (route[i]! - route[i - 1]! !== route[i - 1]! - route[i - 2]!) t++;
  }
  return t;
}

/** Contiguous, self-avoiding, inside the garden. */
function isWalk(cells: readonly number[]): boolean {
  if (cells.some((c) => !Number.isInteger(c) || c < 0 || c >= CELLS)) return false;
  if (new Set(cells).size !== cells.length) return false;
  return cells.every((c, i) => i === 0 || adjacent(cells[i - 1]!, c));
}

/** Why a payload is unusable, or null if it's fine. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const route = (p as Puzzle).route;
  if (!Array.isArray(route)) return "route must be a list of [row, col] pairs";
  const pairs = route as unknown[];
  if (!pairs.every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < SIZE))) {
    return `route must be [row, col] pairs inside a ${SIZE}×${SIZE} garden`;
  }
  const cells = (pairs as [number, number][]).map(([r, c]) => cell(r, c));
  if (cells.length < MIN_LENGTH || cells.length > MAX_LENGTH) return `route must be ${MIN_LENGTH}–${MAX_LENGTH} steps`;
  if (!isWalk(cells)) return "route must be a connected walk that never revisits a tile";
  if (colOf(cells[0]!) !== 0) return "route must start on the left edge (the cat flap)";
  if (colOf(cells.at(-1)!) !== SIZE - 1) return "route must end on the right edge (the bowl)";
  if (turns(cells) < MIN_TURNS) return `route needs at least ${MIN_TURNS} turns`;
  const given = (p as Puzzle).given ?? [];
  if (!Array.isArray(given) || given.length > MAX_GIVEN) return `given must be a list of at most ${MAX_GIVEN} [row, col] pairs`;
  if (!(given as unknown[]).every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < SIZE))) {
    return "given must be [row, col] pairs inside the garden";
  }
  const shown = given.map(([r, c]) => cell(r, c));
  if (new Set(shown).size !== shown.length) return "given tiles must be distinct";
  for (const c of shown) {
    if (!cells.includes(c) || c === cells[0] || c === cells.at(-1)) return "given tiles must be on the route, not the flap or bowl";
  }
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export function boardOf(puzzle: Puzzle): Board {
  const route = puzzle.route.map(([r, c]) => cell(r, c));
  const rowCounts = Array<number>(SIZE).fill(0);
  const colCounts = Array<number>(SIZE).fill(0);
  for (const c of route) {
    rowCounts[rowOf(c)]!++;
    colCounts[colOf(c)]!++;
  }
  const given = (puzzle.given ?? []).map(([r, c]) => cell(r, c));
  return { start: route[0]!, end: route.at(-1)!, length: route.length, route, onRoute: new Set(route), rowCounts, colCounts, given };
}

/** The rows and columns whose counts a walk breaks. */
export function brokenClues(walk: readonly number[], board: Board): { rows: number[]; cols: number[] } {
  const rows = Array<number>(SIZE).fill(0);
  const cols = Array<number>(SIZE).fill(0);
  for (const c of walk) {
    rows[rowOf(c)]!++;
    cols[colOf(c)]!++;
  }
  const off = (have: number[], want: number[]) => have.flatMap((n, i) => (n === want[i] ? [] : [i]));
  return { rows: off(rows, board.rowCounts), cols: off(cols, board.colCounts) };
}

/** How many of the twelve edge clues a walk keeps. */
export function cluesKept(walk: readonly number[], board: Board): number {
  const { rows, cols } = brokenClues(walk, board);
  return SIZE * 2 - rows.length - cols.length;
}

/** Paw-print tiles a walk misses. */
export function missedGiven(walk: readonly number[], board: Board): number[] {
  return board.given.filter((c) => !walk.includes(c));
}

/** A finished guess: flap to bowl, exactly the right length, a proper walk. */
export function isCompleteGuess(cells: readonly number[], board: Board): boolean {
  return (
    cells.length === board.length && cells[0] === board.start && cells.at(-1) === board.end && isWalk(cells) && canEnd(cells, board)
  );
}

/** The bowl ends the walk: it can only be the last step. */
function canEnd(cells: readonly number[], board: Board): boolean {
  return cells.indexOf(board.end) === cells.length - 1 || !cells.includes(board.end);
}

export type ExtendProblem = "not-next" | "visited" | "too-long" | "bowl-early" | "bowl-last" | null;

/** Can the drawn path step onto `next`? */
export function extendProblem(path: readonly number[], next: number, board: Board): ExtendProblem {
  const head = path.at(-1);
  if (head === undefined || !adjacent(head, next)) return "not-next";
  if (path.includes(next)) return "visited";
  if (path.length >= board.length) return "too-long";
  if (next === board.end && path.length + 1 !== board.length) return "bowl-early";
  if (next !== board.end && path.length + 1 === board.length) return "bowl-last";
  return null;
}

export function sameWalk(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((c, i) => c === b[i]);
}

/** What the garden shows from the start: the paw-print tiles (on the route). */
export function knowledge(board: Board): Map<number, boolean> {
  return new Map(board.given.map((c) => [c, true]));
}

function solves(guess: readonly number[], board: Board): boolean {
  return guess.length === board.length && guess.every((c) => board.onRoute.has(c));
}

/** Won once the cat's walk is submitted, lost only if the player gave up, else still playing. */
export function statusOf(state: State, board: Board): Status {
  if (state.gaveUp) return "lost";
  return state.guesses.some((g) => solves(g, board)) ? "won" : "playing";
}

/** Every walk submitted, including those no longer listed. */
export function triesUsed(state: State): number {
  return (state.before ?? 0) + state.guesses.length;
}

/** The walk on the board: the one being drawn, else the last one submitted, else just the flap. */
export function drawnWalk(state: State, board: Board): number[] {
  return [...(state.path ?? state.guesses.at(-1) ?? [board.start])];
}

/** Submit a finished walk as the next try. Ignored once the puzzle is over. */
export function submitWalk(state: State, board: Board, walk: readonly number[]): State {
  if (statusOf(state, board) !== "playing") return state;
  const guesses = [...state.guesses, [...walk]];
  const before = (state.before ?? 0) + Math.max(0, guesses.length - MAX_KEPT);
  return { guesses: guesses.slice(-MAX_KEPT), ...(before > 0 ? { before } : {}) };
}

/** Ask for the answer: the puzzle ends unsolved. */
export function giveUp(state: State, board: Board): State {
  return statusOf(state, board) === "playing" ? { ...state, gaveUp: true } : state;
}

/** The shared open-ended curve, counted in tries: the first is Purrfect (the clues are enough). */
export function scoreFor(tries: number): number {
  return openSolveScore(true, tries, [1], 3);
}

/** One row per try, the last SHARE_ROWS of them: a square per edge clue (six rows, then six columns), kept or broken. Never positions. */
export function shareBody(state: State, board: Board): string {
  const rows = state.guesses.slice(-SHARE_ROWS).map((g) => {
    const { rows: br, cols: bc } = brokenClues(g, board);
    const mark = (broken: number[]) => Array.from({ length: SIZE }, (_, i) => SHARE_EMOJI[broken.includes(i) ? "miss" : "hit"]).join("");
    return `${mark(br)} ${mark(bc)}`;
  });
  const earlier = triesUsed(state) - rows.length;
  if (earlier > 0) rows.push(`and ${earlier} earlier ${earlier === 1 ? "try" : "tries"}`);
  return [`${PAW} ${board.length}-tile walk`, ...rows].join("\n");
}

/** The result once the walk is found or the player gave up; null while they play. */
export function resultOf(state: State, board: Board): CompleteResult | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const tries = triesUsed(state);
  return {
    ...grade({ score: status === "won" ? scoreFor(tries) : 0 }),
    tries: openTries(tries),
    shareBody: shareBody(state, board),
    scoreLabel: status === "won" ? parLabel(tries, ["try", "tries"], 1) : GAVE_UP,
  };
}

/** A walk the player could have drawn: from the flap, one legal step at a time. */
function isDrawable(path: unknown, board: Board): path is number[] {
  if (!Array.isArray(path) || path[0] !== board.start || !isWalk(path as number[])) return false;
  return path.every((c: number, i) => i === 0 || extendProblem(path.slice(0, i), c, board) === null);
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, board: Board): State {
  const { guesses, before, path, gaveUp } = (saved ?? {}) as Record<keyof State, unknown>;
  if (!Array.isArray(guesses)) return { guesses: [] };
  let state: State = { guesses: [], ...(Number.isSafeInteger(before) && (before as number) > 0 ? { before: before as number } : {}) };
  for (const g of guesses as unknown[]) {
    if (Array.isArray(g) && isCompleteGuess(g as number[], board)) state = submitWalk(state, board, g as number[]);
  }
  if (statusOf(state, board) === "playing" && isDrawable(path, board)) state = { ...state, path: [...path] };
  return gaveUp === true ? giveUp(state, board) : state;
}

/** The how-to-play demo (not today's puzzle): a 15-tile walk, and a first try that breaks two clues. */
export const DEMO = {
  puzzle: {
    route: [[2, 0], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 2], [4, 2], [5, 2], [5, 3], [5, 4], [4, 4], [3, 4], [3, 5]],
    given: [[1, 2], [5, 3]],
  } as Puzzle,
  firstTry: [[2, 0], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [2, 2], [3, 2], [4, 2], [5, 2], [5, 3], [5, 4], [4, 4], [3, 4], [3, 5]].map(
    ([r, c]) => cell(r!, c!),
  ),
};
