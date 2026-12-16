/** Pure rules for Fat Cat. No DOM here, so it is easy to test. */
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Mark = "hit" | "near" | "miss";
export type Status = "playing" | "won" | "lost";
/** Where the answer is relative to a guess. */
export type Direction = "higher" | "lower" | "exact";

/** Within this fraction of the answer is a win. */
export const HIT_RATIO = 0.05;
/** Within this fraction is "close". */
export const NEAR_RATIO = 0.25;

export interface Puzzle {
  question: string;
  /** A positive number. */
  answer: number;
  /** Shown after the input and the numbers, e.g. "km". May be empty. */
  unit: string;
  /** Where the answer comes from, shown when the game ends. */
  source: string;
}

export interface State {
  guesses: number[];
}

function isText(s: unknown, max: number, allowEmpty = false): s is string {
  return typeof s === "string" && s.length <= max && (allowEmpty || s.trim().length > 0);
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const q = p as Puzzle;
  return (
    isText(q.question, 200) &&
    typeof q.answer === "number" &&
    Number.isFinite(q.answer) &&
    q.answer > 0 &&
    isText(q.unit, 20, true) &&
    isText(q.source, 200)
  );
}

const SUFFIXES: Record<string, number> = { k: 1e3, m: 1e6, mn: 1e6, b: 1e9, bn: 1e9, t: 1e12 };

/** Parse "384,400", "1.2k", "3 m", "2.5e6". Returns null for anything else or non-positive. */
export function parseGuess(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/[,_\s]/g, "");
  const match = /^(\d+(?:\.\d+)?|\.\d+)(?:e(\d{1,2}))?([a-z]*)$/.exec(s);
  if (!match) return null;
  const [, digits, exp, suffix] = match;
  let n = Number(digits) * (exp ? 10 ** Number(exp) : 1);
  if (suffix) {
    const mult = SUFFIXES[suffix];
    if (!mult) return null;
    n *= mult;
  }
  return Number.isFinite(n) && n > 0 && n < 1e18 ? n : null;
}

export function judge(guess: number, answer: number): { mark: Mark; direction: Direction } {
  const off = Math.abs(guess - answer) / answer;
  const mark: Mark = off <= HIT_RATIO ? "hit" : off <= NEAR_RATIO ? "near" : "miss";
  const direction: Direction = guess === answer ? "exact" : answer > guess ? "higher" : "lower";
  return { mark, direction };
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.guesses.some((g) => judge(g, puzzle.answer).mark === "hit")) return "won";
  return state.guesses.length >= maxTries ? "lost" : "playing";
}

/** The range still possible given the arrows so far. */
export function bounds(state: State, answer: number): { above: number | null; below: number | null } {
  let above: number | null = null; // the answer is above this
  let below: number | null = null; // the answer is below this
  for (const g of state.guesses) {
    const { direction } = judge(g, answer);
    if (direction === "higher") above = above === null ? g : Math.max(above, g);
    if (direction === "lower") below = below === null ? g : Math.min(below, g);
  }
  return { above, below };
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 2 : n < 1000 ? 1 : 0 });
}

/** Rounds up, so a guess never looks closer than its colour band says (5.04% shows as 5.1%, not 5.0%). */
function roundUp(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.ceil(Number((n * f).toFixed(6))) / f;
}

/** How far a guess was from the answer, for the review once the game is over: "3.2% low", "2.6× high". */
export function offBy(guess: number, answer: number): string {
  if (guess === answer) return "Spot on";
  if (guess >= answer * 2) {
    const ratio = guess / answer;
    return `${ratio >= 100 ? "100×+" : ratio >= 10 ? `${Math.round(ratio)}×` : `${Math.round(ratio * 10) / 10}×`} high`;
  }
  const pct = (Math.abs(guess - answer) * 100) / answer;
  const low = guess < answer;
  // A positive guess is never 100% low, so cap the rounding there.
  const shown = pct < 10 ? roundUp(pct, 1).toFixed(1) : String(low ? Math.min(99, roundUp(pct, 0)) : roundUp(pct, 0));
  return `${shown}% ${low ? "low" : "high"}`;
}

/** Index of the guess closest to the answer (relative error), earliest on ties, or -1 with no guesses. */
export function closestIndex(state: State, answer: number): number {
  let best = -1;
  let bestOff = Infinity;
  state.guesses.forEach((g, i) => {
    const off = Math.abs(g - answer) / answer;
    if (off < bestOff) [best, bestOff] = [i, off];
  });
  return best;
}

const ARROWS: Record<Direction, string> = { higher: "⬆️", lower: "⬇️", exact: "🎯" };

/** One paw per try spent, the colour band and arrow, and the cream on the winning pounce. No numbers. */
export function shareBody(state: State, puzzle: Puzzle): string {
  return state.guesses
    .map((g) => {
      const { mark, direction } = judge(g, puzzle.answer);
      return `${PAW}${mark === "hit" ? `${SHARE_EMOJI.hit}🥛` : `${SHARE_EMOJI[mark]}${ARROWS[direction]}`}`;
    })
    .join("\n");
}

/** The lowest win scores this; a loss always scores below it. */
export const LAST_TRY_SCORE = 40;
/** A loss earns up to this much partial credit for how close the best guess got. */
export const LOSS_SCORE_MAX = 35;

/**
 * Purrhaps "attempts" scoring. A first-try pounce is Purrfect (100). Each extra try steps the
 * score down evenly to LAST_TRY_SCORE on the final paw. Out of paws is Knocked off, with partial
 * credit for the closest guess (33 just outside 5%, 0 at double the answer or more).
 * Returns null while the game is still being played.
 */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Required<CompleteResult> | null {
  const status = statusOf(state, puzzle, maxTries);
  if (status === "playing") return null;
  const { answer } = puzzle;
  const tries = state.guesses.length;
  const share = shareBody(state, puzzle);
  if (status === "won") {
    const perfect = tries === 1;
    const score = perfect ? 100 : Math.round(LAST_TRY_SCORE + ((100 - LAST_TRY_SCORE) * (maxTries - tries)) / (maxTries - 1));
    const scoreLabel = perfect ? `Purrfect pounce · 1/${maxTries}` : `Got the cream · ${tries}/${maxTries}`;
    return { outcome: "won", tries, shareBody: share, scoreLabel, score, perfect };
  }
  const best = state.guesses[closestIndex(state, answer)]!;
  const off = Math.abs(best - answer) / answer;
  const score = Math.round(LOSS_SCORE_MAX * Math.max(0, 1 - off));
  return { outcome: "lost", tries, shareBody: share, scoreLabel: `No cream · ${offBy(best, answer)}`, score, perfect: false };
}

export function restoreState(saved: unknown, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  return { guesses: guesses.filter((g) => typeof g === "number" && Number.isFinite(g) && g > 0).slice(0, maxTries) };
}
