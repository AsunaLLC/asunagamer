/**
 * Purrflip rules. DOM-free: tests, the solver and `pnpm assemble` use it.
 *
 * A stack of cat boxes, every one a different size (1 is the smallest).
 * `stack` lists them from the top down. Tapping the box at index `k` flips it
 * over together with everything on top of it: the top `k + 1` boxes come back
 * in reverse order. Sorted means smallest on top, biggest at the bottom.
 */
import { grade, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const MIN_BOXES = 6;
export const MAX_BOXES = 9;
/** Flips over par before the score bottoms out at SLOWEST_SOLVE (40). */
export const SLACK = 4;

export interface Puzzle {
  /** Box sizes 1..n from the top of the stack down. */
  stack: number[];
}

export interface State {
  /** The index tapped for each flip, in order. */
  flips: number[];
}

export type Status = "playing" | "won" | "lost";

/** Why a payload is not a playable stack, or null. */
export function puzzleProblem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return "Purrflip puzzle must be an object";
  const stack = (raw as { stack?: unknown }).stack;
  if (!Array.isArray(stack)) return "Purrflip puzzle needs a stack array";
  const n = stack.length;
  if (n < MIN_BOXES || n > MAX_BOXES) return `Purrflip stack must hold ${MIN_BOXES} to ${MAX_BOXES} boxes`;
  const seen = new Set<number>();
  for (const s of stack) {
    if (!Number.isInteger(s) || (s as number) < 1 || (s as number) > n) return `Purrflip box sizes must be whole numbers 1 to ${n}`;
    seen.add(s as number);
  }
  if (seen.size !== n) return "Purrflip box sizes must all differ";
  if (isSorted(stack as number[])) return "Purrflip stack is already sorted";
  return null;
}

export function isValidPuzzle(raw: unknown): raw is Puzzle {
  return puzzleProblem(raw) === null;
}

export function isSorted(stack: readonly number[]): boolean {
  return stack.every((s, i) => s === i + 1);
}

/** Flip the box at `k` and everything above it. */
export function flip(stack: readonly number[], k: number): number[] {
  const top = stack.slice(0, k + 1).reverse();
  return [...top, ...stack.slice(k + 1)];
}

/** A flip that changes something: any box but the top one. */
export function canFlip(stack: readonly number[], k: number): boolean {
  return Number.isInteger(k) && k >= 1 && k < stack.length;
}

/** The most flips a run may use: twice the boxes, always room for the slow way (2n - 3). */
export function capOf(p: Puzzle): number {
  return 2 * p.stack.length;
}

/**
 * Lower bound on the flips left: neighbours that are not next-size neighbours
 * (the bottom box counts as touching a size n + 1 floor). A flip mends at most one.
 */
export function gaps(stack: readonly number[]): number {
  let g = 0;
  for (let i = 0; i < stack.length; i++) {
    const below = i + 1 < stack.length ? stack[i + 1]! : stack.length + 1;
    if (Math.abs(stack[i]! - below) !== 1) g++;
  }
  return g;
}

/** The fewest flips that sort `stack` (IDA* with the gap bound), as tapped indices. */
export function solve(stack: readonly number[]): number[] {
  const path: number[] = [];
  const search = (s: number[], depth: number, bound: number, last: number): number => {
    const h = gaps(s);
    if (h === 0) return isSorted(s) ? -1 : depth + 1;
    if (depth + h > bound) return depth + h;
    let next = Infinity;
    for (let k = 1; k < s.length; k++) {
      if (k === last) continue;
      path.push(k);
      const t = search(flip(s, k), depth + 1, bound, k);
      if (t === -1) return -1;
      if (t < next) next = t;
      path.pop();
    }
    return next;
  };
  let bound = gaps(stack);
  for (;;) {
    path.length = 0;
    const t = search([...stack], 0, bound, -1);
    if (t === -1) return [...path];
    bound = t;
  }
}

export function parOf(p: Puzzle): number {
  return solve(p.stack).length;
}

/** The obvious way: bring the biggest unsorted box to the top, then flip it down into place. */
export function naiveFlips(stack: readonly number[]): number[] {
  let s = [...stack];
  const flips: number[] = [];
  for (let size = s.length; size >= 2; size--) {
    if (s[size - 1] === size) continue;
    const at = s.indexOf(size);
    if (at > 0) {
      flips.push(at);
      s = flip(s, at);
    }
    flips.push(size - 1);
    s = flip(s, size - 1);
  }
  return flips;
}

/**
 * The chance that tidying up reaches par: every flip joins as many next-size
 * neighbours as it can (the fewest gaps after it), ties picked at random.
 */
export function tidyParChance(stack: readonly number[], flipsLeft: number): number {
  if (isSorted(stack)) return 1;
  if (flipsLeft === 0) return 0;
  let best = Infinity;
  let picks: number[] = [];
  for (let k = 1; k < stack.length; k++) {
    const g = gaps(flip(stack, k));
    if (g < best) [best, picks] = [g, [k]];
    else if (g === best) picks.push(k);
  }
  return picks.reduce((sum, k) => sum + tidyParChance(flip(stack, k), flipsLeft - 1), 0) / picks.length;
}

export interface Board {
  puzzle: Puzzle;
  par: number;
  cap: number;
  best: number[];
}

export function boardOf(p: Puzzle): Board {
  const best = solve(p.stack);
  return { puzzle: p, par: best.length, cap: capOf(p), best };
}

/** The stack after a list of flips. */
export function stackAfter(p: Puzzle, flips: readonly number[]): number[] {
  return flips.reduce<number[]>((s, k) => flip(s, k), [...p.stack]);
}

export function restoreState(raw: unknown, board: Board): State {
  if (typeof raw !== "object" || raw === null) return { flips: [] };
  const flips = (raw as { flips?: unknown }).flips;
  if (!Array.isArray(flips) || flips.length > board.cap) return { flips: [] };
  const n = board.puzzle.stack.length;
  if (!flips.every((k) => Number.isInteger(k) && k >= 1 && k < n)) return { flips: [] };
  // Nothing after the stack was sorted.
  for (let i = 0; i < flips.length; i++) {
    if (isSorted(stackAfter(board.puzzle, flips.slice(0, i)))) return { flips: flips.slice(0, i) as number[] };
  }
  return { flips: [...(flips as number[])] };
}

export function statusOf(state: State, board: Board): Status {
  if (isSorted(stackAfter(board.puzzle, state.flips))) return "won";
  return state.flips.length >= board.cap ? "lost" : "playing";
}

/** Tap box `k`. Ignored when the game is over or the tap changes nothing. */
export function tap(state: State, board: Board, k: number): State {
  if (statusOf(state, board) !== "playing") return state;
  if (!canFlip(board.puzzle.stack, k)) return state;
  return { flips: [...state.flips, k] };
}

export function scoreFor(used: number, par: number): number {
  return solveScore(true, used, par, par + SLACK);
}

/** Spoiler-free card: one mark per flip, purple up to par, orange past it. */
export function shareBody(state: State, board: Board): string {
  const status = statusOf(state, board);
  const marks = state.flips.map((_, i) => (status === "won" ? (i < board.par ? SHARE_EMOJI.hit : SHARE_EMOJI.near) : SHARE_EMOJI.miss)).join("");
  const n = board.puzzle.stack.length;
  if (status === "won") {
    const line = state.flips.length <= board.par ? `${n} boxes stacked in the fewest flips ${PAW}` : `${n} boxes stacked, ${state.flips.length - board.par} over Purrfect`;
    return `${line}\n${marks}`;
  }
  return `The tower of ${n} boxes is still wobbling\n${marks}`;
}

export interface Result {
  outcome: "won" | "lost";
  score: number;
  perfect: boolean;
  tries: number;
  scoreLabel: string;
  shareBody: string;
}

export function resultOf(state: State, board: Board): Result | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const used = state.flips.length;
  const share = shareBody(state, board);
  if (status === "lost") return { ...grade({ score: 0 }), tries: Math.max(1, used), scoreLabel: OUT_OF_TRIES, shareBody: share };
  return {
    ...grade({ score: scoreFor(used, board.par), perfect: used <= board.par }),
    tries: Math.max(1, used),
    scoreLabel: parLabel(used, ["flip", "flips"], board.par),
    shareBody: share,
  };
}

/** The demo's stack: never a real puzzle (only five boxes). */
export const DEMO: Puzzle = { stack: [4, 5, 1, 2, 3] };
