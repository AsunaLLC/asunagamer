/** Pure rules for Fat Cat. No DOM here, so it is easy to test. */
import { OUT_OF_TRIES, triesLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Mark = "hit" | "near" | "miss";
export type Status = "playing" | "won" | "lost";
/** Where the answer is relative to a guess. */
export type Direction = "higher" | "lower" | "exact";

/** Within this fraction of the answer solves a question. */
export const HIT_RATIO = 0.05;
/** Within this fraction is "close". */
export const NEAR_RATIO = 0.25;
/** Every puzzle is this many questions, played in order and scored together. */
export const QUESTIONS = 3;

export interface Question {
  question: string;
  /** A positive number. */
  answer: number;
  /** Shown after the input and the numbers, e.g. "km". May be empty. */
  unit: string;
  /** Where the answer comes from, shown once the question is solved or the game ends. */
  source: string;
}

export interface Puzzle {
  questions: Question[];
}

/**
 * One list of guesses per question reached, in order. The last list is the question on screen;
 * every earlier one ends with the guess that solved it. All guesses share one pool of tries.
 */
export interface State {
  guesses: number[][];
}

function isText(s: unknown, max: number, allowEmpty = false): s is string {
  return typeof s === "string" && s.length <= max && (allowEmpty || s.trim().length > 0);
}

export function isValidQuestion(q: unknown): q is Question {
  if (typeof q !== "object" || q === null) return false;
  const x = q as Question;
  return (
    isText(x.question, 200) &&
    typeof x.answer === "number" &&
    Number.isFinite(x.answer) &&
    x.answer > 0 &&
    isText(x.unit, 20, true) &&
    isText(x.source, 200)
  );
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const { questions } = p as Puzzle;
  if (!Array.isArray(questions) || questions.length !== QUESTIONS || !questions.every(isValidQuestion)) return false;
  return new Set(questions.map((q) => q.question.trim().toLowerCase())).size === QUESTIONS;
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

/** True once a guess on this question landed within 5%. */
export function solved(guesses: readonly number[], answer: number): boolean {
  return guesses.some((g) => judge(g, answer).mark === "hit");
}

export function triesUsed(state: State): number {
  return state.guesses.reduce((n, g) => n + g.length, 0);
}

/** The question on screen: its index, payload and guesses so far. */
export function current(state: State, puzzle: Puzzle): { index: number; question: Question; guesses: number[] } {
  const index = state.guesses.length - 1;
  return { index, question: puzzle.questions[index]!, guesses: state.guesses[index]! };
}

/** How many questions are solved. */
export function solvedCount(state: State, puzzle: Puzzle): number {
  return state.guesses.filter((g, i) => solved(g, puzzle.questions[i]!.answer)).length;
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (solvedCount(state, puzzle) === QUESTIONS) return "won";
  return triesUsed(state) >= maxTries ? "lost" : "playing";
}

/** The question on screen is solved and another is waiting: show its answer and a Next button. */
export function betweenQuestions(state: State, puzzle: Puzzle, maxTries: number): boolean {
  if (statusOf(state, puzzle, maxTries) !== "playing") return false;
  const { question, guesses } = current(state, puzzle);
  return solved(guesses, question.answer);
}

/** Add a guess to the question on screen. Returns the same state when no guess is allowed. */
export function addGuess(state: State, puzzle: Puzzle, maxTries: number, guess: number): State {
  if (statusOf(state, puzzle, maxTries) !== "playing" || betweenQuestions(state, puzzle, maxTries)) return state;
  const guesses = state.guesses.map((g) => [...g]);
  guesses[guesses.length - 1]!.push(guess);
  return { guesses };
}

/** Move on to the next question once the one on screen is solved. */
export function nextQuestion(state: State, puzzle: Puzzle, maxTries: number): State {
  if (!betweenQuestions(state, puzzle, maxTries)) return state;
  return { guesses: [...state.guesses.map((g) => [...g]), []] };
}

/** The range still possible for one question, given the arrows so far. */
export function bounds(guesses: readonly number[], answer: number): { above: number | null; below: number | null } {
  let above: number | null = null; // the answer is above this
  let below: number | null = null; // the answer is below this
  for (const g of guesses) {
    const { direction } = judge(g, answer);
    if (direction === "higher") above = above === null ? g : Math.max(above, g);
    if (direction === "lower") below = below === null ? g : Math.min(below, g);
  }
  return { above, below };
}

/** Guesses round for easy reading; `precise` keeps up to three decimals, for answers like 42.195 km. */
export function formatNumber(n: number, precise = false): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: precise ? 3 : n < 10 ? 2 : n < 1000 ? 1 : 0 });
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
export function closestIndex(guesses: readonly number[], answer: number): number {
  let best = -1;
  let bestOff = Infinity;
  guesses.forEach((g, i) => {
    const off = Math.abs(g - answer) / answer;
    if (off < bestOff) [best, bestOff] = [i, off];
  });
  return best;
}

const ARROWS: Record<Direction, string> = { higher: "⬆️", lower: "⬇️", exact: "🎯" };

/**
 * One line per question: a paw, then each guess's colour band and arrow, and the cream on the guess
 * that solved it. A question never reached naps. No numbers, so nothing is spoiled.
 */
export function shareBody(state: State, puzzle: Puzzle): string {
  return puzzle.questions
    .map((q, i) => {
      const guesses = state.guesses[i];
      if (!guesses?.length) return `${PAW}💤`;
      const marks = guesses.map((g) => {
        const { mark, direction } = judge(g, q.answer);
        return mark === "hit" ? `${SHARE_EMOJI.hit}🥛` : `${SHARE_EMOJI[mark]}${ARROWS[direction]}`;
      });
      return `${PAW}${marks.join("")}`;
    })
    .join("\n");
}

/** The slowest win scores this; a loss always scores below it. */
export const LAST_TRY_SCORE = 40;
/** A loss earns up to this much partial credit for the questions solved and how close the last one got. */
export const LOSS_SCORE_MAX = 35;

/**
 * Purrhaps "attempts" scoring over one shared pool of tries. Solving all three questions on the
 * first guess (three tries) is Purrfect (100). Each extra try steps the score down evenly to
 * LAST_TRY_SCORE when the pool is spent exactly. Running out first is Knocked off, with partial
 * credit: LOSS_SCORE_MAX split over the three questions, a solved one counting in full and the
 * unsolved one by how close its best guess got. Returns null while the game is still being played.
 */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Required<CompleteResult> | null {
  const status = statusOf(state, puzzle, maxTries);
  if (status === "playing") return null;
  const tries = triesUsed(state);
  const share = shareBody(state, puzzle);
  if (status === "won") {
    const perfect = tries === QUESTIONS;
    const spare = Math.max(1, maxTries - QUESTIONS);
    const score = perfect ? 100 : Math.round(LAST_TRY_SCORE + ((100 - LAST_TRY_SCORE) * (maxTries - tries)) / spare);
    return { outcome: "won", tries, shareBody: share, scoreLabel: triesLabel(tries, maxTries), score, perfect };
  }
  const { question, guesses } = current(state, puzzle);
  let closeness = 0;
  if (!solved(guesses, question.answer) && guesses.length) {
    const best = guesses[closestIndex(guesses, question.answer)]!;
    closeness = Math.max(0, 1 - Math.abs(best - question.answer) / question.answer);
  }
  const score = Math.round((LOSS_SCORE_MAX * (solvedCount(state, puzzle) + closeness)) / QUESTIONS);
  return { outcome: "lost", tries, shareBody: share, scoreLabel: OUT_OF_TRIES, score, perfect: false };
}

/**
 * Rebuild a saved state against the rules: whole numbers above zero, no guesses after a question
 * is solved, no question reached before the one before it is solved, and never more than maxTries.
 * Anything else (including the old one-question shape) starts the puzzle over.
 */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const raw = (saved as { guesses?: unknown } | null)?.guesses;
  const out: number[][] = [];
  let used = 0;
  if (Array.isArray(raw)) {
    for (const round of raw.slice(0, QUESTIONS)) {
      if (!Array.isArray(round)) break;
      const { answer } = puzzle.questions[out.length]!;
      const kept: number[] = [];
      for (const g of round) {
        if (used >= maxTries) break;
        if (typeof g !== "number" || !Number.isFinite(g) || g <= 0) continue;
        kept.push(g);
        used++;
        if (judge(g, answer).mark === "hit") break;
      }
      out.push(kept);
      if (!solved(kept, answer)) break;
    }
  }
  if (out.length === 0) out.push([]);
  return { guesses: out };
}
