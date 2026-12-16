/** Pure rules for Pecking Order. No DOM here, so it is easy to test. */
import { SHARE_EMOJI } from "@purrhaps/theme";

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

/** Swap two positions in an order, returning a new array. */
export function swap(order: number[], a: number, b: number): number[] {
  const next = [...order];
  [next[a], next[b]] = [next[b]!, next[a]!];
  return next;
}

export function shareBody(state: State, puzzle: Puzzle): string {
  return state.guesses.map((g) => markOrder(g, puzzle).map((m) => SHARE_EMOJI[m]).join("")).join("\n");
}

export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return { guesses: guesses.filter((g) => isOrder(g, puzzle.items.length)).slice(0, maxTries) };
}
