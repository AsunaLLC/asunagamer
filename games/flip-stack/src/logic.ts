/**
 * Purrflip rules. DOM-free: tests, the solver and `pnpm assemble` use it.
 *
 * A stack of cat boxes, every one a different size (1 is the smallest).
 * `stack` lists them from the top down. Tapping the box at index `k` flips it
 * over together with everything on top of it: the top `k + 1` boxes come back
 * in reverse order. Sorted means smallest on top, biggest at the bottom.
 *
 * The player has `cap` (2n) scored flips. The score follows the lengths real
 * routes have (`routeLengths`: no stack twice, ending the first time it is
 * sorted): the fewest is Purrfect, the next real length Great, the one after
 * Good, longer ones Cleared down to the last scored flip. Every flip counts,
 * even one that undoes the flip before it.
 *
 * Running out of scored flips fixes the result at Knocked off, but the stack
 * stays live: the player can keep flipping, unscored, until it is sorted. The
 * result comes from the scored flips alone (`scoredState`).
 */
import { grade, routeScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import { routeLengths } from "@purrhaps/play/routes";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const MIN_BOXES = 6;
export const MAX_BOXES = 9;
/** Most flips a saved game keeps, scored or not. */
export const MAX_MOVES = 400;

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

/** The scored flips: twice the boxes, always room for the slow way (2n - 3). */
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
  /** Scored flips: 2n. */
  cap: number;
  best: number[];
  /** The flip counts real routes have, shortest first (up to three, up to `cap`): the score's rungs. */
  lengths: number[];
}

/** The flip counts real routes (no stack twice, ending when first sorted) have, shortest first, up to `max`. */
export function realLengths(stack: readonly number[], max: number): number[] {
  return routeLengths<number[]>(
    {
      start: [...stack],
      key: (s) => s.join(","),
      next: (s) => Array.from({ length: s.length - 1 }, (_, i) => flip(s, i + 1)),
      solved: isSorted,
      movesLeft: gaps,
    },
    max,
  );
}

export function boardOf(p: Puzzle): Board {
  const best = solve(p.stack);
  const cap = capOf(p);
  return { puzzle: p, par: best.length, cap, best, lengths: realLengths(p.stack, cap) };
}

/** The stack after a list of flips. */
export function stackAfter(p: Puzzle, flips: readonly number[]): number[] {
  return flips.reduce<number[]>((s, k) => flip(s, k), [...p.stack]);
}

/** Sanitize saved flips: whole numbers for boxes under the top, at most MAX_MOVES, nothing after the stack was sorted. */
export function restoreState(raw: unknown, board: Board): State {
  if (typeof raw !== "object" || raw === null) return { flips: [] };
  const flips = (raw as { flips?: unknown }).flips;
  if (!Array.isArray(flips)) return { flips: [] };
  const n = board.puzzle.stack.length;
  if (!flips.every((k) => Number.isInteger(k) && k >= 1 && k < n)) return { flips: [] };
  const kept: number[] = [];
  let stack = [...board.puzzle.stack];
  for (const k of flips as number[]) {
    if (isSorted(stack) || kept.length >= MAX_MOVES) break;
    kept.push(k);
    stack = flip(stack, k);
  }
  return { flips: kept };
}

/**
 * The flips that count: up to the one that sorted the stack or spent the last
 * scored flip. Whatever the player does after that is unscored.
 */
export function scoredState(state: State, board: Board): State {
  let stack = [...board.puzzle.stack];
  for (let i = 0; i < state.flips.length; i++) {
    stack = flip(stack, state.flips[i]!);
    if (isSorted(stack) || i + 1 >= board.cap) return { flips: state.flips.slice(0, i + 1) };
  }
  return { flips: [...state.flips] };
}

/** The scored result so far: won (sorted within the scored flips), lost (they ran out), or still playing. */
export function statusOf(state: State, board: Board): Status {
  const scored = scoredState(state, board);
  if (isSorted(stackAfter(board.puzzle, scored.flips))) return "won";
  return scored.flips.length >= board.cap ? "lost" : "playing";
}

/** The stack is sorted, scored or not: the game is done. */
export function finished(state: State, board: Board): boolean {
  return isSorted(stackAfter(board.puzzle, state.flips));
}

/** Tap box `k`. Ignored once the stack is sorted, past MAX_MOVES, or when the tap changes nothing. Past the scored flips the stack stays live. */
export function tap(state: State, board: Board, k: number): State {
  if (finished(state, board) || state.flips.length >= MAX_MOVES) return state;
  if (!canFlip(board.puzzle.stack, k)) return state;
  return { flips: [...state.flips, k] };
}

/** Real-route model: Purrfect, Great, Good on the three shortest real route lengths, then Cleared down to 40 on the last scored flip. */
export function scoreFor(used: number, board: Board): number {
  return routeScore(true, used, board.lengths, board.cap);
}

/** Spoiler-free card from the scored flips: one mark per flip, purple up to par, orange past it. */
export function shareBody(state: State, board: Board): string {
  const scored = scoredState(state, board);
  const status = statusOf(scored, board);
  const used = scored.flips.length;
  const marks = scored.flips.map((_, i) => (status === "won" ? (i < board.par ? SHARE_EMOJI.hit : SHARE_EMOJI.near) : SHARE_EMOJI.miss)).join("");
  const n = board.puzzle.stack.length;
  if (status === "won") {
    const line = used <= board.par ? `${n} boxes stacked in the fewest flips ${PAW}` : `${n} boxes stacked, ${used - board.par} over Purrfect`;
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
  /** On a loss: the stack stays live to finish, unscored. */
  continues?: boolean;
}

/** The result of the scored flips, the same whatever came after. A loss `continues`: the stack stays live. */
export function resultOf(state: State, board: Board): Result | null {
  const scored = scoredState(state, board);
  const status = statusOf(scored, board);
  if (status === "playing") return null;
  const used = scored.flips.length;
  const share = shareBody(scored, board);
  if (status === "lost") return { ...grade({ score: 0 }), tries: Math.max(1, used), scoreLabel: OUT_OF_TRIES, shareBody: share, continues: true };
  return {
    ...grade({ score: scoreFor(used, board), perfect: used <= board.par }),
    tries: Math.max(1, used),
    scoreLabel: parLabel(used, ["flip", "flips"], board.par),
    shareBody: share,
  };
}

/** The demo's stack: never a real puzzle (only five boxes). */
export const DEMO: Puzzle = { stack: [4, 5, 1, 2, 3] };
