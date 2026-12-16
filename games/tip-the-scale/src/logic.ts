/** Pure rules for Tip the Scale. No DOM here, so it is easy to test. */
import type { CompleteResult } from "@purrhaps/sdk";
import { SHARE_EMOJI } from "@purrhaps/theme";

export const SHAPES = ["circle", "triangle", "square", "diamond", "star"] as const;
export type Shape = (typeof SHAPES)[number];
export const SHAPE_COUNT = SHAPES.length;
/** Weights are distinct whole numbers from 1 to MAX_WEIGHT. */
export const MAX_WEIGHT = 6;

export type Mark = "hit" | "near" | "miss";
/** Which pan goes down. */
export type Tilt = "left" | "right" | "level";

export interface Puzzle {
  /** Weight of each shape, in SHAPES order. */
  weights: number[];
}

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

/** Five distinct weights from 1 to MAX_WEIGHT. */
export function isValidAnswer(w: unknown): w is number[] {
  return Array.isArray(w) && w.length === SHAPE_COUNT && w.every(isWeight) && new Set(w).size === SHAPE_COUNT;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return typeof p === "object" && p !== null && isValidAnswer((p as Puzzle).weights);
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

/** Exact weight is a hit, off by one is near, anything else a miss. */
export function markAnswer(guess: number[], weights: number[]): Mark[] {
  return guess.map((g, i) => {
    const d = Math.abs(g - (weights[i] ?? 0));
    return d === 0 ? "hit" : d === 1 ? "near" : "miss";
  });
}

function isCorrect(action: Action, weights: number[]): boolean {
  return action.kind === "answer" && action.weights.every((w, i) => w === weights[i]);
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  if (state.actions.some((a) => isCorrect(a, puzzle.weights))) return "won";
  return state.actions.length >= maxTries ? "lost" : "playing";
}

/**
 * Every weight assignment still consistent with what the player has seen.
 * Used by tests and content checks; the game itself doesn't reveal it.
 */
export function candidates(state: State, puzzle: Puzzle): number[][] {
  const out: number[][] = [];
  const pick = (prefix: number[]) => {
    if (prefix.length === SHAPE_COUNT) {
      const ok = state.actions.every((a) =>
        a.kind === "weigh"
          ? weigh(prefix, a.left, a.right) === weigh(puzzle.weights, a.left, a.right)
          : markAnswer(a.weights, prefix).join() === markAnswer(a.weights, puzzle.weights).join(),
      );
      if (ok) out.push(prefix);
      return;
    }
    for (let w = 1; w <= MAX_WEIGHT; w++) if (!prefix.includes(w)) pick([...prefix, w]);
  };
  pick([]);
  return out;
}

/** The one number from 1 to MAX_WEIGHT that no shape weighs. */
export function spareWeight(weights: number[]): number {
  for (let w = 1; w <= MAX_WEIGHT; w++) if (!weights.includes(w)) return w;
  return 0;
}

export function moveCounts(state: State): { weighings: number; answers: number } {
  const weighings = state.actions.filter((a) => a.kind === "weigh").length;
  return { weighings, answers: state.actions.length - weighings };
}

/** The player's most recent answer, or null if they never answered. */
export function lastAnswer(state: State): number[] | null {
  for (let i = state.actions.length - 1; i >= 0; i--) {
    const a = state.actions[i];
    if (a?.kind === "answer") return a.weights;
  }
  return null;
}

/** One line per run of weighings (a scale each) or per answer (its marks), ending on a paw or a sad cat. */
export function shareBody(state: State, puzzle: Puzzle): string {
  const lines: string[] = [];
  for (const a of state.actions) {
    const prev = lines.length - 1;
    if (a.kind === "answer") lines.push(markAnswer(a.weights, puzzle.weights).map((m) => SHARE_EMOJI[m]).join(""));
    else if (lines[prev]?.startsWith("⚖️")) lines[prev] += "⚖️";
    else lines.push("⚖️");
  }
  const won = state.actions.some((a) => isCorrect(a, puzzle.weights));
  if (lines.length > 0) lines[lines.length - 1] += won ? "🐾" : "😿";
  return lines.join("\n");
}

/** Finishing in this many lives or fewer (weighings plus answers) is Purrfect. */
export const PAR = 4;
/** Score for a win on the very last life; slower wins step down evenly to it. */
const LAST_LIFE_SCORE = 40;

/** Normalized 0..100 score for a win in `tries` lives. */
export function scoreFor(tries: number, maxTries: number): number {
  if (tries <= PAR || maxTries <= PAR) return 100;
  return Math.round(100 - ((100 - LAST_LIFE_SCORE) * (tries - PAR)) / (maxTries - PAR));
}

/** Most weights the player got exactly right in any one answer. */
export function bestHits(state: State, puzzle: Puzzle): number {
  let best = 0;
  for (const a of state.actions) {
    if (a.kind === "answer") best = Math.max(best, markAnswer(a.weights, puzzle.weights).filter((m) => m === "hit").length);
  }
  return best;
}

/** The result to report once the game is over, or null while it's still being played. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): CompleteResult | null {
  const outcome = statusOf(state, puzzle, maxTries);
  if (outcome === "playing") return null;
  const tries = state.actions.length;
  const share = shareBody(state, puzzle);
  if (outcome === "lost") {
    const answered = state.actions.some((a) => a.kind === "answer");
    const scoreLabel = `X/${maxTries} paws${answered ? ` · best guess ${bestHits(state, puzzle)}/${SHAPE_COUNT}` : ""}`;
    return { outcome, tries, shareBody: share, scoreLabel, score: 0, perfect: false };
  }
  const { weighings } = moveCounts(state);
  const score = scoreFor(tries, maxTries);
  const perfect = score === 100;
  const scoreLabel = `${tries}/${maxTries} paws · ${weighings} ${weighings === 1 ? "weighing" : "weighings"}${perfect ? " · Purrfect!" : ""}`;
  return { outcome, tries, shareBody: share, scoreLabel, score, perfect };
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
  return { actions: clean.slice(0, maxTries) };
}
