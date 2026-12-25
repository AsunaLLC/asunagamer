/**
 * Purrflip rules. DOM-free: tests, the solver and `pnpm assemble` use it.
 *
 * A stack of cat boxes, every one a different size (1 is the smallest).
 * `stack` lists them from the top down. Tapping the box at index `k` flips it
 * over together with everything on top of it: the top `k + 1` boxes come back
 * in reverse order. Sorted means smallest on top, biggest at the bottom.
 *
 * There is no limit on flips: the player goes on until the stack is sorted, and
 * every solve earns points (`openSolveScore`). The score follows the lengths
 * real routes have (`routeLengths`: no stack twice, ending the first time it is
 * sorted): the fewest is Purrfect, the next two real lengths Great, and it eases
 * down from there. Every flip counts, even one that undoes the flip before it.
 *
 * A stuck player can ask for the answer (`giveUp`): the only way to lose. Until
 * then an unsorted stack is simply unfinished, however long it is left.
 */
import { grade, openSolveScore } from "@purrhaps/play/grade";
import { GAVE_UP, parLabel } from "@purrhaps/play/labels";
import { openTries, shareMarks } from "@purrhaps/play/open";
import { routeLengths } from "@purrhaps/play/routes";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const MIN_BOXES = 6;
export const MAX_BOXES = 9;
/** Most flips the saved log lists. Past it the oldest half fold into `State.from`, so play never stops. */
export const MAX_LOG = 400;

export interface Puzzle {
  /** Box sizes 1..n from the top of the stack down. */
  stack: number[];
}

export interface State {
  /** The index tapped for each flip, in order. */
  flips: number[];
  /** Where the log starts once older flips are folded away: the stack then, and the flips it took. */
  from?: { stack: number[]; used: number };
  /** The player asked to see the answer. */
  gaveUp?: true;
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

/** How far the route search looks, and the bots' patience: twice the boxes, always room for the slow way (2n - 3). Never a limit on the player. */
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
  /** How far the route search looks: 2n. Not a limit on flips. */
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

/** Where the log starts: the puzzle's stack, or the one older flips led to. */
export function firstStack(state: State, board: Board): number[] {
  return [...(state.from?.stack ?? board.puzzle.stack)];
}

/** The stack as it is now. */
export function stackOf(state: State, board: Board): number[] {
  return stackAfter({ stack: firstStack(state, board) }, state.flips);
}

/** Every flip made, folded ones included. */
export function flipsUsed(state: State): number {
  return (state.from?.used ?? 0) + state.flips.length;
}

function restoreFrom(raw: unknown, n: number): State["from"] {
  const { stack, used } = (raw ?? {}) as { stack?: unknown; used?: unknown };
  if (!Number.isInteger(used) || (used as number) < 1) return undefined;
  if (!Array.isArray(stack) || stack.length !== n || puzzleProblem({ stack }) !== null) return undefined;
  return { stack: [...(stack as number[])], used: used as number };
}

/** Sanitize saved flips: whole numbers for boxes under the top, nothing after the stack was sorted. */
export function restoreState(raw: unknown, board: Board): State {
  if (typeof raw !== "object" || raw === null) return { flips: [] };
  const { flips, from, gaveUp } = raw as { flips?: unknown; from?: unknown; gaveUp?: unknown };
  if (!Array.isArray(flips)) return { flips: [] };
  const n = board.puzzle.stack.length;
  if (!flips.every((k) => Number.isInteger(k) && k >= 1 && k < n)) return { flips: [] };
  const base = restoreFrom(from, n);
  let state: State = { flips: [], ...(base ? { from: base } : {}) };
  for (const k of flips as number[]) state = tap(state, board, k);
  return gaveUp === true ? giveUp(state, board) : state;
}

/** Won once the stack is sorted, lost only if the player gave up, else still playing. */
export function statusOf(state: State, board: Board): Status {
  if (state.gaveUp) return "lost";
  return isSorted(stackOf(state, board)) ? "won" : "playing";
}

/** Tap box `k`. Ignored once the puzzle is over, or when the tap changes nothing. */
export function tap(state: State, board: Board, k: number): State {
  if (statusOf(state, board) !== "playing" || !canFlip(board.puzzle.stack, k)) return state;
  const flips = [...state.flips, k];
  if (flips.length <= MAX_LOG) return { ...state, flips };
  const old = flips.slice(0, MAX_LOG / 2);
  return {
    flips: flips.slice(old.length),
    from: { stack: stackAfter({ stack: firstStack(state, board) }, old), used: (state.from?.used ?? 0) + old.length },
  };
}

/** Ask for the answer: the puzzle ends unsolved. */
export function giveUp(state: State, board: Board): State {
  return statusOf(state, board) === "playing" ? { ...state, gaveUp: true } : state;
}

/** The shared open-ended curve on this stack's real route lengths. */
export function scoreFor(used: number, board: Board): number {
  return openSolveScore(true, used, board.lengths);
}

/** Spoiler-free card: one mark per flip, purple up to par, orange past it. */
export function shareBody(state: State, board: Board): string {
  const used = flipsUsed(state);
  const won = statusOf(state, board) === "won";
  const marks = shareMarks(Array.from({ length: used }, (_, i) => (won ? (i < board.par ? SHARE_EMOJI.hit : SHARE_EMOJI.near) : SHARE_EMOJI.miss)));
  const n = board.puzzle.stack.length;
  if (won) {
    const line = used <= board.par ? `${n} boxes stacked in the fewest flips ${PAW}` : `${n} boxes stacked, ${used - board.par} over Purrfect`;
    return `${line}\n${marks}`;
  }
  return `The tower of ${n} boxes is still wobbling\n${marks}`.trimEnd();
}

export interface Result {
  outcome: "won" | "lost";
  score: number;
  perfect: boolean;
  tries: number;
  scoreLabel: string;
  shareBody: string;
}

/** The result once the stack is sorted or the player gave up; null while they play. */
export function resultOf(state: State, board: Board): Result | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const used = flipsUsed(state);
  return {
    ...grade({ score: status === "won" ? scoreFor(used, board) : 0 }),
    tries: openTries(used),
    scoreLabel: status === "won" ? parLabel(used, ["flip", "flips"], board.par) : GAVE_UP,
    shareBody: shareBody(state, board),
  };
}

/** The demo's stack: never a real puzzle (only five boxes). */
export const DEMO: Puzzle = { stack: [4, 5, 1, 2, 3] };
