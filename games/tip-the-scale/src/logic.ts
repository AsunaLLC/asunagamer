/** Pure rules for Tip the Scale. No DOM here, so it is easy to test. */
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { SHARE_EMOJI } from "@purrhaps/theme";

export const SHAPES = ["circle", "triangle", "square", "diamond", "star"] as const;
export type Shape = (typeof SHAPES)[number];
export const SHAPE_COUNT = SHAPES.length;
/** The shapes weigh 1 to MAX_WEIGHT, one each: as many weights as shapes. */
export const MAX_WEIGHT = SHAPE_COUNT;

/** Per shape, after the game: right or wrong. */
export type Mark = "hit" | "miss";
/** Which pan goes down. */
export type Tilt = "left" | "right" | "level";

export interface Weighing {
  left: number[];
  right: number[];
}

export interface Puzzle {
  /** Weight of each shape, in SHAPES order. */
  weights: number[];
  /** Weighings Mewtex shows for free before the first move (easier levels). */
  clues?: Weighing[];
  /** Fewer tries than the game's usual number (harder levels). */
  tries?: number;
}

/** At most this many free clues, so a level can't give the puzzle away. */
export const MAX_CLUES = 2;

export type Action =
  | { kind: "weigh"; left: number[]; right: number[] }
  | { kind: "answer"; weights: number[] };

export interface State {
  actions: Action[];
}

export type Status = "playing" | "won" | "lost";

function isWeight(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_WEIGHT;
}

/** Every weight from 1 to MAX_WEIGHT, once each. */
export function isValidAnswer(w: unknown): w is number[] {
  return Array.isArray(w) && w.length === SHAPE_COUNT && w.every(isWeight) && new Set(w).size === SHAPE_COUNT;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const { weights, clues, tries } = p as Record<string, unknown>;
  if (!isValidAnswer(weights)) return false;
  if (clues !== undefined) {
    if (!Array.isArray(clues) || clues.length === 0 || clues.length > MAX_CLUES) return false;
    if (!clues.every((c) => typeof c === "object" && c !== null && isValidWeighing((c as Weighing).left, (c as Weighing).right))) return false;
  }
  return tries === undefined || (Number.isInteger(tries) && (tries as number) >= 1);
}

/** Tries this puzzle allows: the game's number, or fewer if the puzzle says so. */
export function triesFor(puzzle: Puzzle, maxTries: number): number {
  return Math.min(maxTries, puzzle.tries ?? maxTries);
}

function isShapeList(list: unknown): list is number[] {
  return (
    Array.isArray(list) &&
    list.every((i) => Number.isInteger(i) && i >= 0 && i < SHAPE_COUNT) &&
    new Set(list).size === list.length
  );
}

/** Both pans hold at least one shape, and no shape is on both. */
export function isValidWeighing(left: unknown, right: unknown): boolean {
  if (!isShapeList(left) || !isShapeList(right) || left.length === 0 || right.length === 0) return false;
  return left.every((i) => !right.includes(i));
}

function total(weights: number[], shapes: number[]): number {
  return shapes.reduce((sum, i) => sum + (weights[i] ?? 0), 0);
}

export function weigh(weights: number[], left: number[], right: number[]): Tilt {
  const l = total(weights, left);
  const r = total(weights, right);
  return l > r ? "left" : r > l ? "right" : "level";
}

/** Which shapes an answer got right. Only shown once the game is over. */
export function markAnswer(guess: number[], weights: number[]): Mark[] {
  return guess.map((g, i) => (g === weights[i] ? "hit" : "miss"));
}

export function isCorrect(guess: number[], weights: number[]): boolean {
  return guess.every((w, i) => w === weights[i]);
}

/** A weighing or a right answer uses one try; a wrong answer uses this many. */
export const WRONG_ANSWER_COST = 3;

export function costOf(action: Action, weights: number[]): number {
  return action.kind === "answer" && !isCorrect(action.weights, weights) ? WRONG_ANSWER_COST : 1;
}

export interface Progress {
  status: Status;
  /** Tries used, at most maxTries. */
  used: number;
  /** How many of the actions count: anything after the game ended is ignored. */
  played: number;
  weighings: number;
  wrongAnswers: number;
}

/** Replay the actions: the game ends on a right answer or when the tries run out. */
export function progress(state: State, puzzle: Puzzle, maxTries: number): Progress {
  const limit = triesFor(puzzle, maxTries);
  let used = 0;
  let weighings = 0;
  let wrongAnswers = 0;
  let played = 0;
  let status: Status = "playing";
  for (const a of state.actions) {
    if (status !== "playing") break;
    played++;
    used = Math.min(limit, used + costOf(a, puzzle.weights));
    if (a.kind === "weigh") weighings++;
    else if (isCorrect(a.weights, puzzle.weights)) status = "won";
    else wrongAnswers++;
    if (status === "playing" && used >= limit) status = "lost";
  }
  return { status, used, played, weighings, wrongAnswers };
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  return progress(state, puzzle, maxTries).status;
}

/** What a move told the player: which pan dropped, or whether an answer was right. */
export function outcomeOf(action: Action, weights: number[]): string {
  return action.kind === "weigh" ? weigh(weights, action.left, action.right) : String(isCorrect(action.weights, weights));
}

/** Every weight assignment from 1 to MAX_WEIGHT, once each. */
export function allAssignments(): number[][] {
  const out: number[][] = [];
  const pick = (prefix: number[]) => {
    if (prefix.length === SHAPE_COUNT) return void out.push(prefix);
    for (let w = 1; w <= MAX_WEIGHT; w++) if (!prefix.includes(w)) pick([...prefix, w]);
  };
  pick([]);
  return out;
}

/**
 * Every weight assignment still consistent with what the player has seen.
 * Used by tests and content checks; the game itself doesn't reveal it.
 */
export function candidates(state: State, puzzle: Puzzle): number[][] {
  const seen: Action[] = [...(puzzle.clues ?? []).map((c): Action => ({ kind: "weigh", ...c })), ...state.actions];
  return allAssignments().filter((c) => seen.every((a) => outcomeOf(a, c) === outcomeOf(a, puzzle.weights)));
}

/** The player's most recent answer, or null if they never answered. */
export function lastAnswer(state: State): number[] | null {
  for (let i = state.actions.length - 1; i >= 0; i--) {
    const a = state.actions[i];
    if (a?.kind === "answer") return a.weights;
  }
  return null;
}

/**
 * One symbol per try used: a scale per weighing, three misses per wrong answer
 * and a hit for the right one. A line per run of weighings or per answer,
 * ending on a paw or a sad cat. Says nothing about the weights.
 */
export function shareBody(state: State, puzzle: Puzzle): string {
  const lines: string[] = [];
  for (const a of state.actions) {
    const prev = lines.length - 1;
    if (a.kind === "answer") {
      lines.push(isCorrect(a.weights, puzzle.weights) ? SHARE_EMOJI.hit : SHARE_EMOJI.miss.repeat(WRONG_ANSWER_COST));
    } else if (lines[prev]?.startsWith("⚖️")) lines[prev] += "⚖️";
    else lines.push("⚖️");
  }
  const won = state.actions.some((a) => a.kind === "answer" && isCorrect(a.weights, puzzle.weights));
  if (lines.length > 0) lines[lines.length - 1] += won ? "🐾" : "😿";
  return lines.join("\n");
}

/** Finishing in this many tries or fewer (weighings plus answers) is Purrfect. */
export const PAR = 6;
/** Score for a win on the very last try; slower wins step down evenly to it. */
const LAST_TRY_SCORE = 40;

/** Normalized 0..100 score for a win in `tries` tries. */
export function scoreFor(tries: number, maxTries: number): number {
  if (tries <= PAR || maxTries <= PAR) return 100;
  return Math.round(100 - ((100 - LAST_TRY_SCORE) * (tries - PAR)) / (maxTries - PAR));
}

/** The result to report once the game is over, or null while it's still being played. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult | null {
  const { status: outcome, used: tries, played } = progress(state, puzzle, maxTries);
  if (outcome === "playing") return null;
  const share = shareBody({ actions: state.actions.slice(0, played) }, puzzle);
  if (outcome === "lost") {
    return { outcome, tries, shareBody: share, scoreLabel: OUT_OF_TRIES, score: 0, perfect: false };
  }
  const score = scoreFor(tries, triesFor(puzzle, maxTries));
  const scoreLabel = parLabel(tries, ["try", "tries"], PAR);
  return { outcome, tries, shareBody: share, scoreLabel, score, perfect: score === 100 };
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, maxTries: number): State {
  const actions = (saved as State | null)?.actions;
  if (!Array.isArray(actions)) return { actions: [] };
  const clean: Action[] = [];
  for (const a of actions as unknown[]) {
    if (typeof a !== "object" || a === null) continue;
    const x = a as Record<string, unknown>;
    if (x.kind === "weigh" && isValidWeighing(x.left, x.right)) {
      clean.push({ kind: "weigh", left: x.left as number[], right: x.right as number[] });
    } else if (x.kind === "answer" && isValidAnswer(x.weights)) {
      clean.push({ kind: "answer", weights: x.weights });
    }
  }
  // Every action uses at least one try.
  return { actions: clean.slice(0, maxTries) };
}
