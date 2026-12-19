/** Pure rules for Purrecedence. No DOM here, so it is easy to test. */
import { grade } from "@purrhaps/play/grade";
import { countLabel, OUT_OF_TRIES, triesLabel } from "@purrhaps/play/labels";
import { OUT_OF_PLACE_PASS } from "@purrhaps/play/pairs";
import type { CompleteResult } from "@purrhaps/sdk";
import { formatQuantity, METRIC, type UnitPrefs } from "@purrhaps/sdk/units";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Mark = "hit" | "near" | "miss";
export type Status = "playing" | "won" | "lost";

export interface Item {
  label: string;
  /** The hidden measure. Items sort ascending by value, top to bottom. */
  value: number;
  /**
   * How the value is shown once the game is over, e.g. "1889". Optional when the puzzle has a
   * `unit`: the value is then shown in the player's units instead.
   */
  display?: string;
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
  /**
   * Canonical metric unit of every value ("m", "km", "kg", "°C": see `METRIC_UNIT_CODES` in
   * `@purrhaps/sdk/units`). Values are then shown in the player's units, so write them in this unit.
   */
  unit?: string;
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

function isItem(x: unknown, measured: boolean): x is Item {
  if (typeof x !== "object" || x === null) return false;
  const i = x as Item;
  return isText(i.label, 60) && Number.isFinite(i.value) && (isText(i.display, 30) || (measured && i.display === undefined));
}

/** How an item's value is shown in the review: in the player's units when the puzzle has a unit. */
export function displayOf(item: Item, puzzle: Puzzle, units: UnitPrefs = METRIC): string {
  return puzzle.unit ? formatQuantity(item.value, puzzle.unit, units) : (item.display ?? "");
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const q = p as Puzzle;
  if (!isText(q.prompt, 160) || !isText(q.top, 30) || !isText(q.bottom, 30)) return false;
  if (!Array.isArray(q.items) || q.items.length < MIN_ITEMS || q.items.length > MAX_ITEMS) return false;
  if (q.unit !== undefined && !isText(q.unit, 16)) return false;
  if (!q.items.every((i) => isItem(i, q.unit !== undefined))) return false;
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

/**
 * Mark each slot after a submission: right place or not. (Until 0.6 an orange
 * "one place off" mark sat in between; it told a careful player too much.)
 * The finished review (`reveal`) still shows how far off each item was.
 */
export function markOrder(order: number[], puzzle: Puzzle): Mark[] {
  const rank = new Map(solution(puzzle).map((item, pos) => [item, pos]));
  return order.map((item, pos) => (rank.get(item) === pos ? "hit" : "miss"));
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.guesses.some((g) => markOrder(g, puzzle).every((m) => m === "hit"))) return "won";
  return state.guesses.length >= maxTries ? "lost" : "playing";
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

/**
 * Out of lives with the last submission nearly sorted (no more than
 * OUT_OF_PLACE_PASS slots wrong) clears it, on lists of NEAR_MIN_ITEMS or more.
 * A random order of six is that close 2% of the time; of five, 9%, too often.
 */
export const NEAR_SCORE = 20;
export const NEAR_MIN_ITEMS = 6;

/**
 * Attempts model from the Purrhaps Game Standard. Any full sort within the
 * lives is a pass: every submission marks every slot, so five is plenty for a
 * careful player. A first-try sort is 100, stepping down to 40 on the last
 * life; running out nearly sorted is Cleared, and otherwise 0.
 */
export function scoreOf(state: State, puzzle: Puzzle, maxTries: number): Score {
  const n = puzzle.items.length;
  const at = state.guesses.findIndex((g) => markOrder(g, puzzle).every((m) => m === "hit"));
  if (at === -1) {
    const last = state.guesses.at(-1);
    const hits = last ? markOrder(last, puzzle).filter((m) => m === "hit").length : 0;
    if (n < NEAR_MIN_ITEMS || n - hits > OUT_OF_PLACE_PASS) return { score: 0, perfect: false, scoreLabel: OUT_OF_TRIES };
    return { score: NEAR_SCORE, perfect: false, scoreLabel: countLabel(hits, n, "in place") };
  }
  const score = maxTries <= 1 ? 100 : Math.round(40 + (60 * (maxTries - 1 - at)) / (maxTries - 1));
  return { score, perfect: at === 0, scoreLabel: triesLabel(at + 1, maxTries) };
}

/** Everything the host needs once the game is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult {
  const { score, perfect, scoreLabel } = scoreOf(state, puzzle, maxTries);
  return { ...grade({ score, perfect }), tries: state.guesses.length, shareBody: shareBody(state, puzzle, maxTries), scoreLabel };
}

export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return { guesses: guesses.filter((g) => isOrder(g, puzzle.items.length)).slice(0, maxTries) };
}
