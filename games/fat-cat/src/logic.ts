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
 * earlier one is done. A catch doesn't end a question while it has tries left: the answer stays
 * hidden and the player locks the catch in or tightens it with a narrower range inside it.
 */
export interface State {
  guesses: Range[][];
  /** The question on screen was locked in after a catch. */
  locked?: true;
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

/** The latest range that caught the answer (the tightest: each tighter range sits inside it), or null. */
export function latestCatch(guesses: readonly Range[], answer: number): Range | null {
  for (let i = guesses.length - 1; i >= 0; i--) if (catches(guesses[i]!, answer)) return guesses[i]!;
  return null;
}

/** A tightened range must sit inside the catch and be narrower than it. */
export function insideCatch([low, high]: Range, [cl, ch]: Range): boolean {
  return cl <= low && high <= ch && (low > cl || high < ch);
}

/** Each question gets its own tries: the puzzle's tries split evenly over the questions. */
export function triesPerQuestion(maxTries: number): number {
  return Math.max(1, Math.floor(maxTries / QUESTIONS));
}

/**
 * A question is done once its catch is locked in, its tries are used up, or its catch is already worth
 * full points (an exact range): with nothing to gain by tightening, it locks in by itself.
 */
export function questionDone(guesses: readonly Range[], answer: number, maxTries: number, locked = false): boolean {
  if (locked || guesses.length >= triesPerQuestion(maxTries)) return true;
  const caught = latestCatch(guesses, answer);
  return caught !== null && pointsFor(caught) === MAX_POINTS;
}

/** What a catch is worth with `misses` missed ranges on its question: the range's points less MISS_COST each. */
export function catchPoints(range: Range, misses: number): number {
  return Math.max(MIN_POINTS, pointsFor(range) - MISS_COST * misses);
}

/** Missed ranges on a question. */
export const missesOf = (guesses: readonly Range[], answer: number) => guesses.filter((g) => !catches(g, answer)).length;

/**
 * One question's score, 0 to 100: its latest (tightest) catch less MISS_COST per missed range, before
 * or after the catch, or 0 if it wasn't caught. A missed tighten keeps the catch but costs its points.
 */
export function questionScore(guesses: readonly Range[], answer: number): number {
  const best = latestCatch(guesses, answer);
  return best ? catchPoints(best, missesOf(guesses, answer)) : 0;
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
  if (index < QUESTIONS - 1 || !questionDone(guesses, question.answer, maxTries, state.locked)) return "playing";
  return grade({ score: ladderScore(state, puzzle) }).outcome;
}

/** The question on screen is done and another is waiting: show its answer and a Next button. */
export function betweenQuestions(state: State, puzzle: Puzzle, maxTries: number): boolean {
  if (statusOf(state, puzzle, maxTries) !== "playing") return false;
  const { question, guesses } = current(state, puzzle);
  return questionDone(guesses, question.answer, maxTries, state.locked);
}

/** The question on screen has a catch and tries left: lock it in, or tighten it. */
export function canTighten(state: State, puzzle: Puzzle, maxTries: number): boolean {
  if (statusOf(state, puzzle, maxTries) !== "playing" || betweenQuestions(state, puzzle, maxTries)) return false;
  const { question, guesses } = current(state, puzzle);
  return solved(guesses, question.answer);
}

/** Keep the catch on screen and end its question. */
export function lockIn(state: State, puzzle: Puzzle, maxTries: number): State {
  if (!canTighten(state, puzzle, maxTries)) return state;
  return { guesses: state.guesses.map((g) => g.map((r) => [...r] as Range)), locked: true };
}

/** The ranges on a question that missed. */
export const crossedOut = (guesses: readonly Range[], answer: number) => guesses.filter((g) => !catches(g, answer));

/** A range that sits entirely inside one already crossed out can't catch anything: refuse it for free. */
export function alreadyCrossedOut(guesses: readonly Range[], [low, high]: Range): boolean {
  return guesses.some(([l, h]) => l <= low && high <= h);
}

/** Add a range to the question on screen. Returns the same state when it isn't allowed. */
export function addGuess(state: State, puzzle: Puzzle, maxTries: number, range: Range): State {
  if (statusOf(state, puzzle, maxTries) !== "playing" || betweenQuestions(state, puzzle, maxTries)) return state;
  if (rangeProblem(range[0], range[1]) || !(range[0] > 0)) return state;
  const { guesses: mine, question } = current(state, puzzle);
  if (alreadyCrossedOut(crossedOut(mine, question.answer), range)) return state;
  // After a catch, only a narrower range inside it.
  const caught = latestCatch(mine, question.answer);
  if (caught && !insideCatch(range, caught)) return state;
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
      const best = latestCatch(guesses, q.answer);
      const misses = missesOf(guesses, q.answer);
      // A square per range: dark for a miss, purple or orange for a catch; the milk marks the one that scored.
      const marks = guesses.map((g) =>
        !catches(g, q.answer)
          ? SHARE_EMOJI.miss
          : `${catchPoints(g, misses) >= TIGHT_POINTS ? SHARE_EMOJI.hit : SHARE_EMOJI.near}${g === best ? "🥛" : ""}`,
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
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Required<Omit<CompleteResult, "continues">> | null {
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
 * Rebuild a saved state against the rules: valid ranges only (after a catch, only tighter ones inside
 * it), no more than a question's tries, and no question reached before the one before it is done.
 * A caught question followed by another was locked in (saves from before tightening stop at the catch).
 */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const raw = (saved as { guesses?: unknown } | null)?.guesses;
  const savedLock = (saved as { locked?: unknown } | null)?.locked === true;
  const perQuestion = triesPerQuestion(maxTries);
  const out: Range[][] = [];
  let locked = false;
  if (Array.isArray(raw)) {
    const rounds = raw.slice(0, QUESTIONS);
    for (const [i, round] of rounds.entries()) {
      if (!Array.isArray(round)) break;
      const { answer } = puzzle.questions[out.length]!;
      const kept: Range[] = [];
      for (const r of round) {
        if (kept.length >= perQuestion) break;
        if (!isRange(r)) continue;
        const caught = latestCatch(kept, answer);
        if (caught && !insideCatch(r, caught)) break;
        kept.push([r[0], r[1]]);
      }
      out.push(kept);
      const more = i < rounds.length - 1 && Array.isArray(rounds[i + 1]);
      locked = solved(kept, answer) && (more || savedLock);
      if (!questionDone(kept, answer, maxTries, locked)) break;
      if (!more) break;
      locked = false;
    }
  }
  if (out.length === 0) out.push([]);
  return locked ? { guesses: out, locked: true } : { guesses: out };
}
