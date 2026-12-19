/** Pure rules for Fat Cat. No DOM here, so it is easy to test. */
import { grade } from "@purrhaps/play/grade";
import { countLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Status = "playing" | "won" | "lost";

/** Every puzzle is this many questions, played in order and scored together. */
export const QUESTIONS = 3;
/** The top of a range can be at most this many times its bottom. */
export const MAX_RATIO = 10;
export const MAX_POINTS = 100;
export const MIN_POINTS = 10;
/** Each miss on a question takes this many points off its catch (never below MIN_POINTS). */
export const MISS_COST = 20;
/**
 * Catches needed to clear the puzzle: the chance line. A blind player throwing random ranges catches
 * one answer in about 4 runs of 10 (and sometimes a lucky narrow one), but two in fewer than 1 in 10.
 */
export const CATCHES_TO_CLEAR = 2;

export interface Question {
  question: string;
  /** A positive number. */
  answer: number;
  /** Shown after the inputs and the numbers, e.g. "km". May be empty. */
  unit: string;
  /** Where the answer comes from, shown once the question is caught or the game ends. */
  source: string;
}

export interface Puzzle {
  questions: Question[];
}

/** A range the player typed: from `low` to `high`, both included. */
export type Range = [low: number, high: number];

/**
 * One list of ranges per question reached, in order. The last list is the question on screen; every
 * earlier one is done: it ends with the range that caught its answer, or it used all its tries.
 */
export interface State {
  guesses: Range[][];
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

/** Why a typed range can't be checked yet, or null when it can. */
export function rangeProblem(low: number, high: number): "order" | "wide" | null {
  if (!(high >= low)) return "order";
  if (high > low * MAX_RATIO) return "wide";
  return null;
}

/** The answer is inside the range (ends included). */
export function catches([low, high]: Range, answer: number): boolean {
  return low <= answer && answer <= high;
}

/**
 * What a range is worth if it catches the answer: 100 minus 100 for every power of ten between its bottom
 * and top (about 70 when the top is twice the bottom), never below MIN_POINTS. A range within about
 * 1% of exact is worth the full 100.
 */
export function pointsFor([low, high]: Range): number {
  const points = Math.round(MAX_POINTS * (1 - Math.log10(high / low) / Math.log10(MAX_RATIO)));
  return Math.max(MIN_POINTS, Math.min(MAX_POINTS, points));
}

/** True once a range on this question caught the answer. */
export function solved(guesses: readonly Range[], answer: number): boolean {
  return guesses.some((g) => catches(g, answer));
}

/** Each question gets its own tries: the puzzle's tries split evenly over the questions. */
export function triesPerQuestion(maxTries: number): number {
  return Math.max(1, Math.floor(maxTries / QUESTIONS));
}

/** A question is done once it's caught or its tries are used up. */
export function questionDone(guesses: readonly Range[], answer: number, maxTries: number): boolean {
  return solved(guesses, answer) || guesses.length >= triesPerQuestion(maxTries);
}

/** What a catch on try `misses + 1` is worth: the range's points less MISS_COST per earlier miss. */
export function catchPoints(range: Range, misses: number): number {
  return Math.max(MIN_POINTS, pointsFor(range) - MISS_COST * misses);
}

/** One question's score, 0 to 100: the catch less its misses, or 0 if it wasn't caught. */
export function questionScore(guesses: readonly Range[], answer: number): number {
  const at = guesses.findIndex((g) => catches(g, answer));
  return at < 0 ? 0 : catchPoints(guesses[at]!, at);
}

export function triesUsed(state: State): number {
  return state.guesses.reduce((n, g) => n + g.length, 0);
}

/** The question on screen: its index, payload and ranges so far. */
export function current(state: State, puzzle: Puzzle): { index: number; question: Question; guesses: Range[] } {
  const index = state.guesses.length - 1;
  return { index, question: puzzle.questions[index]!, guesses: state.guesses[index]! };
}

/** How many questions are caught. */
export function solvedCount(state: State, puzzle: Puzzle): number {
  return state.guesses.filter((g, i) => solved(g, puzzle.questions[i]!.answer)).length;
}

export function totalPoints(state: State, puzzle: Puzzle): number {
  return state.guesses.reduce((n, g, i) => n + questionScore(g, puzzle.questions[i]!.answer), 0);
}

/** The average of the three question scores, 0 to 100. */
export function averageScore(state: State, puzzle: Puzzle): number {
  return Math.round(totalPoints(state, puzzle) / QUESTIONS);
}

/** The game's 0..100 score: the average of the three questions, or 0 (Knocked off) under CATCHES_TO_CLEAR catches. */
export function ladderScore(state: State, puzzle: Puzzle): number {
  return solvedCount(state, puzzle) < CATCHES_TO_CLEAR ? 0 : Math.max(1, averageScore(state, puzzle));
}

/** Every question reached and done: the game is over, cleared with CATCHES_TO_CLEAR catches or Knocked off. */
export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  const { index, question, guesses } = current(state, puzzle);
  if (index < QUESTIONS - 1 || !questionDone(guesses, question.answer, maxTries)) return "playing";
  return grade({ score: ladderScore(state, puzzle) }).outcome;
}

/** The question on screen is done and another is waiting: show its answer and a Next button. */
export function betweenQuestions(state: State, puzzle: Puzzle, maxTries: number): boolean {
  if (statusOf(state, puzzle, maxTries) !== "playing") return false;
  const { question, guesses } = current(state, puzzle);
  return questionDone(guesses, question.answer, maxTries);
}

/** A range that sits entirely inside one already crossed out can't catch anything: refuse it for free. */
export function alreadyCrossedOut(guesses: readonly Range[], [low, high]: Range): boolean {
  return guesses.some(([l, h]) => l <= low && high <= h);
}

/** Add a range to the question on screen. Returns the same state when it isn't allowed. */
export function addGuess(state: State, puzzle: Puzzle, maxTries: number, range: Range): State {
  if (statusOf(state, puzzle, maxTries) !== "playing" || betweenQuestions(state, puzzle, maxTries)) return state;
  if (rangeProblem(range[0], range[1]) || !(range[0] > 0)) return state;
  const { guesses: mine } = current(state, puzzle);
  if (alreadyCrossedOut(mine, range)) return state;
  const guesses = state.guesses.map((g) => g.map((r) => [...r] as Range));
  guesses[guesses.length - 1]!.push([range[0], range[1]]);
  return { guesses };
}

/** Move on to the next question once the one on screen is done. */
export function nextQuestion(state: State, puzzle: Puzzle, maxTries: number): State {
  if (!betweenQuestions(state, puzzle, maxTries)) return state;
  return { guesses: [...state.guesses.map((g) => g.map((r) => [...r] as Range)), []] };
}

/** Guesses round for easy reading; `precise` keeps up to three decimals, for answers like 42.195 km. */
export function formatNumber(n: number, precise = false): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: precise ? 3 : n < 10 ? 2 : n < 1000 ? 1 : 0 });
}

/** Share card marks: a catch worth at least this many points is a tight catch. */
export const TIGHT_POINTS = 70;

/**
 * One line per question: a paw, a dark square per crossed-out range, then the catch (purple when
 * tight, orange when loose) with the cream. No numbers, no spoilers.
 */
export function shareBody(state: State, puzzle: Puzzle): string {
  return puzzle.questions
    .map((q, i) => {
      const guesses = state.guesses[i] ?? [];
      const marks = guesses.map((g, at) =>
        !catches(g, q.answer) ? SHARE_EMOJI.miss : `${catchPoints(g, at) >= TIGHT_POINTS ? SHARE_EMOJI.hit : SHARE_EMOJI.near}🥛`,
      );
      return `${PAW}${marks.join("")}`;
    })
    .join("\n");
}

/**
 * Purrhaps "points" scoring: each question scores 0 to 100 (its catch's tightness less MISS_COST per
 * miss, or 0 if not caught), out of 300 in all, and the score is their average. Fewer than
 * CATCHES_TO_CLEAR catches is Knocked off (score 0). Returns null while the game is still being played.
 */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Required<CompleteResult> | null {
  const status = statusOf(state, puzzle, maxTries);
  if (status === "playing") return null;
  const points = totalPoints(state, puzzle);
  const best = MAX_POINTS * QUESTIONS;
  return {
    ...grade({ score: ladderScore(state, puzzle), perfect: points === best }),
    tries: triesUsed(state),
    shareBody: shareBody(state, puzzle),
    scoreLabel: countLabel(points, best, "points"),
  };
}

const isRange = (r: unknown): r is Range =>
  Array.isArray(r) && r.length === 2 && r.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0) && !rangeProblem(r[0] as number, r[1] as number);

/**
 * Rebuild a saved state against the rules: valid ranges only, none after a question is caught or out
 * of tries, and no question reached before the one before it is done. Anything else (including older
 * shapes) starts the puzzle over.
 */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const raw = (saved as { guesses?: unknown } | null)?.guesses;
  const perQuestion = triesPerQuestion(maxTries);
  const out: Range[][] = [];
  if (Array.isArray(raw)) {
    for (const round of raw.slice(0, QUESTIONS)) {
      if (!Array.isArray(round)) break;
      const { answer } = puzzle.questions[out.length]!;
      const kept: Range[] = [];
      for (const r of round) {
        if (kept.length >= perQuestion) break;
        if (!isRange(r)) continue;
        kept.push([r[0], r[1]]);
        if (catches(r, answer)) break;
      }
      out.push(kept);
      if (!questionDone(kept, answer, maxTries)) break;
    }
  }
  if (out.length === 0) out.push([]);
  return { guesses: out };
}
