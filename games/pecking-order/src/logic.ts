/** Pure rules for Pecking Order. No DOM here, so it is easy to test. */
import { OUT_OF_PAWS, triesLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Mark = "hit" | "near" | "miss";
export type Status = "playing" | "won" | "lost";

export interface Item {
  label: string;
  /** The hidden measure. Items sort ascending by value, top to bottom. */
  value: number;
  /** How the value is shown once the game is over, e.g. "1889". */
  display: string;
}

export interface Puzzle {
  /** What to sort by, e.g. "Sort these landmarks by the year they opened." */
  prompt: string;
  /** Label for the top of the list, e.g. "Earliest". */
  top: string;
  /** Label for the bottom of the list, e.g. "Latest". */
  bottom: string;
  /** Items in their starting (shuffled) order. */
  items: Item[];
}

export interface State {
  /** Each submission: item indexes, top to bottom. */
  guesses: number[][];
}

export const MIN_ITEMS = 4;
export const MAX_ITEMS = 8;

function isText(s: unknown, max: number): s is string {
  return typeof s === "string" && s.trim().length > 0 && s.length <= max;
}

function isItem(x: unknown): x is Item {
  if (typeof x !== "object" || x === null) return false;
  const i = x as Item;
  return isText(i.label, 60) && Number.isFinite(i.value) && isText(i.display, 30);
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const q = p as Puzzle;
  if (!isText(q.prompt, 160) || !isText(q.top, 30) || !isText(q.bottom, 30)) return false;
  if (!Array.isArray(q.items) || q.items.length < MIN_ITEMS || q.items.length > MAX_ITEMS) return false;
  if (!q.items.every(isItem)) return false;
  // Ties would make the order ambiguous.
  return new Set(q.items.map((i) => i.value)).size === q.items.length;
}

/** Item indexes in the correct order, top to bottom. */
export function solution(puzzle: Puzzle): number[] {
  return puzzle.items.map((_, i) => i).sort((a, b) => puzzle.items[a]!.value - puzzle.items[b]!.value);
}

/** A permutation of 0..n-1. */
export function isOrder(order: unknown, n: number): order is number[] {
  return (
    Array.isArray(order) &&
    order.length === n &&
    order.every((i) => Number.isInteger(i) && i >= 0 && i < n) &&
    new Set(order).size === n
  );
}

/** Mark each slot: right item, item one place away, or further off. */
export function markOrder(order: number[], puzzle: Puzzle): Mark[] {
  const rank = new Map(solution(puzzle).map((item, pos) => [item, pos]));
  return order.map((item, pos) => {
    const d = Math.abs((rank.get(item) ?? -99) - pos);
    return d === 0 ? "hit" : d === 1 ? "near" : "miss";
  });
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.guesses.some((g) => markOrder(g, puzzle).every((m) => m === "hit"))) return "won";
  return state.guesses.length >= maxTries ? "lost" : "playing";
}

/** Lift the item at `from` and drop it at `to`; the others close up. Returns a new array. */
export function move(order: number[], from: number, to: number): number[] {
  const next = [...order];
  const [item] = next.splice(from, 1);
  if (item === undefined) return next;
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

/**
 * The slot a dragged item lands in. `mids` are the slots' resting centre
 * lines (top to bottom), `y` is the dragged item's centre line now. An item
 * takes a neighbour's slot once its centre passes the neighbour's centre.
 */
export function dropSlot(mids: number[], from: number, y: number): number {
  let to = from;
  mids.forEach((mid, i) => {
    if (i > from && y > mid) to = Math.max(to, i);
    if (i < from && y < mid) to = Math.min(to, i);
  });
  return to;
}

/**
 * Where the dragged item's centre line is, `dy` px from rest, kept within the
 * list. Slots can differ in height (labels wrap), so it may overhang a little:
 * enough to pass the first and last slots' centres and reach either end.
 */
export function dragCentre(tops: number[], heights: number[], from: number, dy: number): number {
  const last = tops.length - 1;
  const h = heights[from]!;
  const mid = (i: number) => tops[i]! + heights[i]! / 2;
  const lo = Math.min(tops[0]! + h / 2, mid(0) - 1);
  const hi = Math.max(tops[last]! + heights[last]! - h / 2, mid(last) + 1);
  return Math.max(lo, Math.min(hi, tops[from]! + h / 2 + dy));
}

export interface RevealRow {
  /** Item index, in the correct order. */
  item: number;
  /** Where the player had it in their last submission (0-based). */
  yours: number;
  mark: Mark;
}

/** The real order, each item showing where the player's last submission put it. */
export function reveal(state: State, puzzle: Puzzle): RevealRow[] {
  const last = state.guesses.at(-1) ?? puzzle.items.map((_, i) => i);
  return solution(puzzle).map((item, pos) => {
    const yours = last.indexOf(item);
    const d = Math.abs(yours - pos);
    return { item, yours, mark: d === 0 ? "hit" : d === 1 ? "near" : "miss" };
  });
}

/**
 * Cat-themed and spoiler-free: one row of squares per submission (which slots
 * were right, never which items), then the paws left over, or a sad cat.
 */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const rows = state.guesses.map((g) => markOrder(g, puzzle).map((m) => SHARE_EMOJI[m]).join(""));
  const status = statusOf(state, puzzle, maxTries);
  const left = maxTries - state.guesses.length;
  if (status === "lost") rows.push("😿");
  else if (status === "won" && left > 0) rows.push(PAW.repeat(left));
  return rows.join("\n");
}

export interface Score {
  /** 0..100. See `scoreOf`. */
  score: number;
  /** The whole order right on the first submission. */
  perfect: boolean;
  /** Single line, cat-themed and spoiler-free, e.g. "Sorted in 3/5". */
  scoreLabel: string;
}

/** A loss never outscores the slowest clear, which is worth 40. */
const LOSS_CEILING = 39;

/**
 * Attempts model from the Purrhaps Game Standard. Any full sort within the
 * paws is a pass: every submission marks every slot, so five is plenty for a
 * careful player. A first-try sort is 100, stepping down to 40 on the last
 * paw; running out still earns a little for the cards left in place.
 */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): Score {
  const n = puzzle.items.length;
  const at = state.guesses.findIndex((g) => markOrder(g, puzzle).every((m) => m === "hit"));
  if (at === -1) {
    const last = state.guesses.at(-1);
    const hits = last ? markOrder(last, puzzle).filter((m) => m === "hit").length : 0;
    return { score: Math.round((LOSS_CEILING * hits) / n), perfect: false, scoreLabel: OUT_OF_PAWS };
  }
  const score = maxTries <= 1 ? 100 : Math.round(40 + (60 * (maxTries - 1 - at)) / (maxTries - 1));
  return { score, perfect: at === 0, scoreLabel: triesLabel(at + 1, maxTries) };
}

/** Everything the host needs once the game is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  return {
    outcome: statusOf(state, puzzle, maxTries) === "won" ? "won" : "lost",
    tries: state.guesses.length,
    shareBody: shareBody(state, puzzle, maxTries),
    ...scoreOf(state, puzzle, maxTries),
  };
}

export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return { guesses: guesses.filter((g) => isOrder(g, puzzle.items.length)).slice(0, maxTries) };
}
