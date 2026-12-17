/** Pure rules for Fat Cat. No DOM here, so it is easy to test. */
import { countLabel, OUT_OF_TRIES } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export type Status = "playing" | "won" | "lost";

/** Every puzzle is this many questions, played in order and scored together. */
export const QUESTIONS = 3;
/** The top of a range can be at most this many times its bottom. */
export const MAX_RATIO = 10;
export const MAX_POINTS = 100;
export const MIN_POINTS = 10;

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
 * One list of ranges per question reached, in order. The last list is the question on screen;
 * every earlier one ends with the range that caught its answer. All ranges share one pool of tries.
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

/** Points earned on one question: the range that caught it, or 0. */
export function questionPoints(guesses: readonly Range[], answer: number): number {
  const hit = guesses.find((g) => catches(g, answer));
  return hit ? pointsFor(hit) : 0;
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
  return state.guesses.reduce((n, g, i) => n + questionPoints(g, puzzle.questions[i]!.answer), 0);
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (solvedCount(state, puzzle) === QUESTIONS) return "won";
  return triesUsed(state) >= maxTries ? "lost" : "playing";
}

/** The question on screen is caught and another is waiting: show its answer and a Next button. */
export function betweenQuestions(state: State, puzzle: Puzzle, maxTries: number): boolean {
  if (statusOf(state, puzzle, maxTries) !== "playing") return false;
  const { question, guesses } = current(state, puzzle);
  return solved(guesses, question.answer);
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

/** Move on to the next question once the one on screen is caught. */
export function nextQuestion(state: State, puzzle: Puzzle, maxTries: number): State {
  if (!betweenQuestions(state, puzzle, maxTries)) return state;
  return { guesses: [...state.guesses.map((g) => g.map((r) => [...r] as Range)), []] };
}

/** Guesses round for easy reading; `precise` keeps up to three decimals, for answers like 42.195 km. */
export function formatNumber(n: number, precise = false): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: precise ? 3 : n < 10 ? 2 : n < 1000 ? 1 : 0 });
}

/** Share card marks: a caught range worth at least this many points is a tight catch. */
export const TIGHT_POINTS = 70;

/**
 * One line per question: a paw, a dark square per crossed-out range, then the catch (purple when
 * tight, orange when loose) with the cream. A question never reached naps. No numbers, no spoilers.
 */
export function shareBody(state: State, puzzle: Puzzle): string {
  return puzzle.questions
    .map((q, i) => {
      const guesses = state.guesses[i];
      if (!guesses?.length) return `${PAW}💤`;
      const marks = guesses.map((g) =>
        !catches(g, q.answer) ? SHARE_EMOJI.miss : `${pointsFor(g) >= TIGHT_POINTS ? SHARE_EMOJI.hit : SHARE_EMOJI.near}🥛`,
      );
      return `${PAW}${marks.join("")}`;
    })
    .join("\n");
}

/**
 * Purrhaps "points" scoring: each caught question is worth 10 to 100 points by how tight the catching
 * range was, out of 300. Catching all three before the shared tries run out wins; running out is
 * Knocked off, scored on the points caught so far. Returns null while the game is still being played.
 */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Required<CompleteResult> | null {
  const status = statusOf(state, puzzle, maxTries);
  if (status === "playing") return null;
  const tries = triesUsed(state);
  const points = totalPoints(state, puzzle);
  const best = MAX_POINTS * QUESTIONS;
  const score = Math.round((points * 100) / best);
  const shareBodyText = shareBody(state, puzzle);
  if (status === "won") {
    return { outcome: "won", tries, shareBody: shareBodyText, scoreLabel: countLabel(points, best, "points"), score, perfect: points === best };
  }
  return { outcome: "lost", tries, shareBody: shareBodyText, scoreLabel: OUT_OF_TRIES, score, perfect: false };
}

const isRange = (r: unknown): r is Range =>
  Array.isArray(r) && r.length === 2 && r.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0) && !rangeProblem(r[0] as number, r[1] as number);

/**
 * Rebuild a saved state against the rules: valid ranges only, none after a question is caught, no
 * question reached before the one before it is caught, and never more than maxTries.
 * Anything else (including older one-number shapes) starts the puzzle over.
 */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const raw = (saved as { guesses?: unknown } | null)?.guesses;
  const out: Range[][] = [];
  let used = 0;
  if (Array.isArray(raw)) {
    for (const round of raw.slice(0, QUESTIONS)) {
      if (!Array.isArray(round)) break;
      const { answer } = puzzle.questions[out.length]!;
      const kept: Range[] = [];
      for (const r of round) {
        if (used >= maxTries) break;
        if (!isRange(r)) continue;
        kept.push([r[0], r[1]]);
        used++;
        if (catches(r, answer)) break;
      }
      out.push(kept);
      if (!solved(kept, answer)) break;
    }
  }
  if (out.length === 0) out.push([]);
  return { guesses: out };
}
