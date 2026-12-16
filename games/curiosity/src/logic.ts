/** Pure rules for Curiosity. No DOM here, so it is easy to test. */
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { normalize } from "./match";

export interface Field {
  label: string;
  value: string;
}

export interface Puzzle {
  /** Display name of the person in the file. */
  answer: string;
  /** Every name that counts as naming them (normalized when compared). */
  accept: string[];
  /** One-line description revealed with the answer. */
  description: string;
  fields: Field[];
  source: { item: string; revision?: number; retrieved?: string };
}

export type Move = { kind: "peek"; field: number } | { kind: "pounce"; name: string };

export interface State {
  moves: Move[];
}

export type Status = "playing" | "won" | "lost";

export const MIN_FIELDS = 4;
export const MAX_FIELDS = 12;
const MAX_TEXT = 200;
const MAX_NAME = 80;

const isText = (s: unknown, max = MAX_TEXT): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= max;

export function isValidPuzzle(p: unknown): p is Puzzle {
  if (typeof p !== "object" || p === null) return false;
  const x = p as Record<string, unknown>;
  const source = x.source as Record<string, unknown> | null | undefined;
  return (
    isText(x.answer, MAX_NAME) &&
    Array.isArray(x.accept) &&
    x.accept.every((a) => isText(a, MAX_NAME)) &&
    x.accept.some((a) => normalize(a as string) === normalize(x.answer as string)) &&
    typeof x.description === "string" &&
    x.description.length <= MAX_TEXT &&
    Array.isArray(x.fields) &&
    x.fields.length >= MIN_FIELDS &&
    x.fields.length <= MAX_FIELDS &&
    x.fields.every((f: unknown) => {
      const r = f as Record<string, unknown> | null;
      return typeof r === "object" && r !== null && isText(r.label, 40) && isText(r.value);
    }) &&
    typeof source === "object" &&
    source !== null &&
    typeof source.item === "string" &&
    /^Q[1-9][0-9]*$/.test(source.item)
  );
}

export function isCorrect(puzzle: Puzzle, name: string): boolean {
  const n = normalize(name);
  return puzzle.accept.some((a) => normalize(a) === n);
}


/** Field indexes in the order they were peeked. */
export function peeked(state: State): number[] {
  return state.moves.flatMap((m) => (m.kind === "peek" ? [m.field] : []));
}

/** Wrong pounces, in order. */
export function misses(state: State, puzzle: Puzzle): string[] {
  return state.moves.flatMap((m) => (m.kind === "pounce" && !isCorrect(puzzle, m.name) ? [m.name] : []));
}

/** Lives not yet spent: every peek and every wrong pounce costs one, the winning pounce doesn't. */
export function livesLeft(state: State, puzzle: Puzzle, maxTries: number): number {
  return maxTries - peeked(state).length - misses(state, puzzle).length;
}

export function statusOf(state: State, puzzle: Puzzle, maxTries: number): Status {
  const last = state.moves[state.moves.length - 1];
  if (last?.kind === "pounce" && isCorrect(puzzle, last.name)) return "won";
  return state.moves.length >= maxTries ? "lost" : "playing";
}

/** Why a move isn't allowed right now, or null if it is. */
export function refusal(state: State, puzzle: Puzzle, maxTries: number, move: Move): string | null {
  if (statusOf(state, puzzle, maxTries) !== "playing") return "over";
  if (move.kind === "peek") {
    if (!Number.isInteger(move.field) || move.field < 0 || move.field >= puzzle.fields.length) return "invalid";
    if (peeked(state).includes(move.field)) return "peeked";
    // Peeking with your last life would leave no life to pounce with.
    if (livesLeft(state, puzzle, maxTries) <= 1) return "last-life";
    return null;
  }
  if (!isText(move.name, MAX_NAME)) return "invalid";
  const n = normalize(move.name);
  if (state.moves.some((m) => m.kind === "pounce" && normalize(m.name) === n)) return "repeat";
  return null;
}

/** The state after `move`, or null if the move isn't allowed. Never mutates `state`. */
export function play(state: State, puzzle: Puzzle, maxTries: number, move: Move): State | null {
  if (refusal(state, puzzle, maxTries, move) !== null) return null;
  return { moves: [...state.moves, move.kind === "peek" ? { kind: "peek", field: move.field } : { kind: "pounce", name: move.name }] };
}

/** Naming them after at most one peek (or one wrong pounce) is Purrfect. */
const PERFECT_SPENT = 1;
/** Score for a win on the very last life. */
const LAST_LIFE_SCORE = 40;

/** 100 for a Purrfect win, then even steps down to 40 for a win on the last life. */
export function scoreFor(spent: number, maxTries: number): number {
  if (spent <= PERFECT_SPENT) return 100;
  const steps = Math.max(1, maxTries - 1 - PERFECT_SPENT);
  return Math.max(LAST_LIFE_SCORE, Math.round(100 - ((spent - PERFECT_SPENT) * (100 - LAST_LIFE_SCORE)) / steps));
}

export interface Result {
  outcome: "won" | "lost";
  tries: number;
  scoreLabel: string;
  score: number;
  perfect: boolean;
  shareBody: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Spoiler-free share card, emoji only (the host forwards plain emoji grids):
 * one mark per move (peek, wrong pounce, right pounce), then a smug cat and a
 * paw per life to spare, or a sad cat.
 */
export function shareBody(state: State, puzzle: Puzzle, maxTries: number): string {
  const trail = state.moves
    .map((m) => (m.kind === "peek" ? "👀" : isCorrect(puzzle, m.name) ? SHARE_EMOJI.hit : SHARE_EMOJI.miss))
    .join("");
  if (statusOf(state, puzzle, maxTries) !== "won") return `${trail}\n😿`;
  return `${trail}\n😼${PAW.repeat(livesLeft(state, puzzle, maxTries))}`;
}

/** The result to report once the game is over. */
export function resultOf(state: State, puzzle: Puzzle, maxTries: number): Result {
  const status = statusOf(state, puzzle, maxTries);
  const tries = Math.max(1, Math.min(maxTries, state.moves.length));
  const peeks = peeked(state).length;
  const missed = misses(state, puzzle).length;
  if (status !== "won") {
    return {
      outcome: "lost",
      tries,
      scoreLabel: "Curiosity killed the cat",
      score: 0,
      perfect: false,
      shareBody: shareBody(state, puzzle, maxTries),
    };
  }
  const spent = peeks + missed;
  const perfect = spent <= PERFECT_SPENT;
  const score = scoreFor(spent, maxTries);
  let scoreLabel = peeks === 0 ? "Pounced blind" : `Pounced after ${plural(peeks, "peek", "peeks")}`;
  if (missed > 0) scoreLabel += `, ${plural(missed, "miss", "misses")}`;
  if (perfect) scoreLabel += " · Purrfect!";
  return { outcome: "won", tries, scoreLabel, score, perfect, shareBody: shareBody(state, puzzle, maxTries) };
}

/** Sanitize state restored from the host (it round-trips through storage) by replaying it. */
export function restoreState(saved: unknown, puzzle: Puzzle, maxTries: number): State {
  const moves = (saved as State | null)?.moves;
  let state: State = { moves: [] };
  if (!Array.isArray(moves)) return state;
  for (const m of moves as unknown[]) {
    if (typeof m !== "object" || m === null) continue;
    const x = m as Record<string, unknown>;
    const move: Move | null =
      x.kind === "peek" && typeof x.field === "number"
        ? { kind: "peek", field: x.field }
        : x.kind === "pounce" && typeof x.name === "string"
          ? { kind: "pounce", name: x.name }
          : null;
    if (move) state = play(state, puzzle, maxTries, move) ?? state;
  }
  return state;
}
