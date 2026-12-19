/**
 * Pure rules for Purrquet (game id quiet-paws). No DOM here, so it is easy to test.
 *
 * The whole game, as the intro says it:
 *   Every floorboard shows how loud it creaks.
 *   Draw the cat's route to the fridge, one board at a time, up, down, left or right.
 *   Find the quietest route within three tries.
 *
 * A route's noise is the sum of the boards it steps on. Mewtex knows the
 * quietest total (Dijkstra, solver.ts); the player draws routes, and the best
 * of their tries is scored by how close it comes. Everything is on screen:
 * the difficulty is the search, never a hidden rule.
 */
import { bandScore, grade } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";
import { quietest } from "./solver";

/** The floor is always six boards wide and six or seven long: 44px boards, and the whole floor and its buttons fit a 320×560 phone. */
export const COLS = 6;
export const MIN_ROWS = 6;
export const MAX_ROWS = 7;
export const MIN_CREAK = 1;
export const MAX_CREAK = 9;
/** The cat and the fridge are at least this many steps apart. */
export const MIN_DISTANCE = 5;

/**
 * Scoring: accuracy = quietest total / your best total, as a percent.
 * Random routes land far below CHANCE_ACCURACY (difficulty.test.ts measures it);
 * GOOD_ACCURACY is where a sensible but imperfect route sits.
 */
export const CHANCE_ACCURACY = 50;
export const GOOD_ACCURACY = 80;

export type Status = "playing" | "done";

/** The payload. `creaks[row][col]` is 1-9, and 0 on the cat's and the fridge's boards. */
export interface Puzzle {
  creaks: number[][];
  cat: [number, number];
  fridge: [number, number];
}

/** The puzzle in cell indexes (row * COLS + col), as the game uses it. */
export interface Board {
  rows: number;
  cols: number;
  creak: number[];
  start: number;
  end: number;
  /** The quietest total and one route that makes it. */
  par: number;
  best: number[];
}

export interface State {
  /** Each try: the drawn route as cell indexes, cat first, fridge last. */
  tries: number[][];
}

export const rowOf = (c: number, cols = COLS) => Math.floor(c / cols);
export const colOf = (c: number, cols = COLS) => c % cols;

export function adjacent(a: number, b: number, cols = COLS): boolean {
  return Math.abs(rowOf(a, cols) - rowOf(b, cols)) + Math.abs(colOf(a, cols) - colOf(b, cols)) === 1;
}

/** Orthogonal neighbours of a cell, on the floor. */
export function neighbours(c: number, rows: number, cols = COLS): number[] {
  const r = rowOf(c, cols);
  const k = colOf(c, cols);
  const out: number[] = [];
  if (r > 0) out.push(c - cols);
  if (r < rows - 1) out.push(c + cols);
  if (k > 0) out.push(c - 1);
  if (k < cols - 1) out.push(c + 1);
  return out;
}

const isCell = (x: unknown, rows: number): x is [number, number] =>
  Array.isArray(x) && x.length === 2 && Number.isInteger(x[0]) && Number.isInteger(x[1]) && x[0] >= 0 && x[0] < rows && x[1] >= 0 && x[1] < COLS;

/** Why a payload is unusable, or null if it's fine. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const { creaks, cat, fridge } = p as Partial<Puzzle>;
  if (!Array.isArray(creaks) || creaks.length < MIN_ROWS || creaks.length > MAX_ROWS) {
    return `creaks must be ${MIN_ROWS}-${MAX_ROWS} rows`;
  }
  const rows = creaks.length;
  if (!creaks.every((row) => Array.isArray(row) && row.length === COLS)) return `every row must have ${COLS} boards`;
  if (!isCell(cat, rows)) return "cat must be a [row, col] on the floor";
  if (!isCell(fridge, rows)) return "fridge must be a [row, col] on the floor";
  const distance = Math.abs(cat[0] - fridge[0]) + Math.abs(cat[1] - fridge[1]);
  if (distance < MIN_DISTANCE) return `the cat and the fridge must be at least ${MIN_DISTANCE} steps apart`;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = (creaks[r] as unknown[])[c];
      const special = (r === cat[0] && c === cat[1]) || (r === fridge[0] && c === fridge[1]);
      if (special) {
        if (v !== 0) return "the cat's and the fridge's boards must be 0";
      } else if (!Number.isInteger(v) || (v as number) < MIN_CREAK || (v as number) > MAX_CREAK) {
        return `every other board must creak ${MIN_CREAK}-${MAX_CREAK}`;
      }
    }
  }
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export function boardOf(puzzle: Puzzle): Board {
  const rows = puzzle.creaks.length;
  const creak = puzzle.creaks.flat();
  const start = puzzle.cat[0] * COLS + puzzle.cat[1];
  const end = puzzle.fridge[0] * COLS + puzzle.fridge[1];
  const { total, route } = quietest(creak, rows, COLS, start, end);
  return { rows, cols: COLS, creak, start, end, par: total, best: route };
}

/** How loud a route (or a route in progress) is: the sum of its boards. */
export function noise(route: readonly number[], board: Board): number {
  return route.reduce((n, c) => n + (board.creak[c] ?? 0), 0);
}

/** Contiguous, never the same board twice, on the floor. */
export function isWalk(cells: readonly number[], board: Board): boolean {
  const total = board.rows * board.cols;
  if (cells.some((c) => !Number.isInteger(c) || c < 0 || c >= total)) return false;
  if (new Set(cells).size !== cells.length) return false;
  return cells.every((c, i) => i === 0 || adjacent(cells[i - 1]!, c, board.cols));
}

/** A finished route: cat to fridge, a proper walk. */
export function isComplete(cells: readonly number[], board: Board): boolean {
  return cells[0] === board.start && cells.at(-1) === board.end && isWalk(cells, board);
}

export type ExtendProblem = "not-next" | "visited" | "arrived" | null;

/** Can the drawn route step onto `next`? */
export function extendProblem(path: readonly number[], next: number, board: Board): ExtendProblem {
  const head = path.at(-1);
  if (head === undefined || !adjacent(head, next, board.cols)) return "not-next";
  if (head === board.end) return "arrived";
  if (path.includes(next)) return "visited";
  return null;
}

export function sameRoute(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((c, i) => c === b[i]);
}

/** The quietest of the player's tries so far, or null before the first. */
export function bestTotal(state: State, board: Board): number | null {
  return state.tries.length ? Math.min(...state.tries.map((t) => noise(t, board))) : null;
}

export function statusOf(state: State, board: Board, maxTries: number): Status {
  if (state.tries.length >= maxTries) return "done";
  return bestTotal(state, board) === board.par ? "done" : "playing";
}

/** Quietest total / your total, as a percent (100 is the quietest route). */
export function accuracy(total: number, par: number): number {
  return total <= par ? 100 : (100 * par) / total;
}

/** Accuracy model: 0 at or below the chance line, 60 at GOOD_ACCURACY, 100 for the quietest route. */
export function scoreFor(total: number, par: number): number {
  return bandScore(accuracy(total, par), CHANCE_ACCURACY, GOOD_ACCURACY);
}

/** One bar per try, filled by how quiet it was: progress, never the route. */
export function shareBody(state: State, board: Board): string {
  const rows = state.tries.map((t) => {
    const acc = accuracy(noise(t, board), board.par);
    // Floor, so only the quietest route shows a full bar.
    const filled = acc >= 100 ? 8 : Math.min(7, Math.floor(acc / 12.5));
    return `${SHARE_EMOJI.hit.repeat(filled)}${SHARE_EMOJI.miss.repeat(8 - filled)}`;
  });
  return [`${PAW} Tiptoeing to the fridge`, ...rows].join("\n");
}

export function resultOf(state: State, board: Board, maxTries: number): CompleteResult | null {
  if (statusOf(state, board, maxTries) === "playing") return null;
  const best = bestTotal(state, board)!;
  const graded = grade({ score: scoreFor(best, board.par) });
  const scoreLabel = graded.outcome === "won" ? parLabel(best, ["creak", "creaks"], board.par) : OUT_OF_TRIES;
  return { ...graded, tries: state.tries.length, shareBody: shareBody(state, board), scoreLabel };
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const tries = (saved as State | null)?.tries;
  if (!Array.isArray(tries)) return { tries: [] };
  const clean = (tries as unknown[]).filter(
    (t): t is number[] => Array.isArray(t) && t.every((c) => typeof c === "number") && isComplete(t, board),
  );
  const out: number[][] = [];
  for (const t of clean.slice(0, maxTries)) {
    out.push([...t]);
    if (noise(t, board) === board.par) break; // the quietest route ends the game
  }
  return { tries: out };
}

/** The how-to-play demo (not a real puzzle): a 6×6 floor, a loud first try and the quiet way round. */
export const DEMO = {
  puzzle: {
    creaks: [
      [5, 6, 4, 2, 1, 0],
      [7, 8, 9, 1, 7, 6],
      [2, 1, 1, 1, 8, 9],
      [1, 8, 9, 9, 9, 7],
      [1, 7, 6, 5, 8, 9],
      [0, 4, 5, 6, 3, 4],
    ],
    cat: [5, 0],
    fridge: [0, 5],
  } as Puzzle,
  firstTry: [[5, 0], [4, 0], [4, 1], [3, 1], [2, 1], [2, 2], [1, 2], [0, 2], [0, 3], [0, 4], [0, 5]].map(([r, c]) => r! * COLS + c!),
};
