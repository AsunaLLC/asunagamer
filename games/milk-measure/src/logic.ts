/**
 * Pure rules for Milk Measure. No DOM here, so it is easy to test.
 *
 * Three bowls of different sizes and a jug that never runs dry. A move fills
 * a bowl from the jug, empties a bowl into the sink, or pours one bowl into
 * another until the first is empty or the second is full. Get exactly the
 * target amount into one bowl.
 *
 * Scoring (attempts model with a par): Mewtex's par is the fewest moves the
 * solver needs. Matching it is Purrfect; the score falls evenly to 40
 * (Cleared) at twice par and stays there up to the move limit, three times
 * par. Running out of moves is Knocked off: random pouring almost never
 * lands the target in time (see difficulty.test.ts and ladder.test.ts).
 * A limit of twice par knocked off a quarter of the typical bot's runs.
 */
import { grade, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { hasTarget, type Levels, type Move, pour, solve } from "./solver";

export type { Dest, Levels, Move, Source } from "./solver";

export const BOWLS = 3;
export const MIN_SIZE = 2;
export const MAX_SIZE = 15;
/** Shortest solutions under this are too quick for a daily puzzle. */
export const MIN_PAR = 6;
/** The move limit is three times par, and must fit `maxTries` in package.json (42). */
export const MAX_PAR = 14;
export const LIMIT_FACTOR = 3;
export const MAX_TRIES = LIMIT_FACTOR * MAX_PAR;

/** The payload: three bowl sizes (shown in this order) and the amount to measure. */
export interface Puzzle {
  bowls: number[];
  target: number;
}

export interface Board {
  sizes: number[];
  target: number;
  /** Fewest moves that measure the target. */
  par: number;
  /** Moves allowed: three times par. */
  limit: number;
  /** One shortest solution (for the review). */
  solution: Move[];
}

export interface State {
  moves: Move[];
}

export type Status = "playing" | "won" | "lost";

/** Why a payload is unusable, or null if it's fine. */
export function puzzleProblem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return "puzzle must be an object";
  const { bowls, target } = raw as Partial<Puzzle>;
  if (!Array.isArray(bowls) || bowls.length !== BOWLS) return `bowls must list ${BOWLS} sizes`;
  if (!bowls.every((b) => Number.isInteger(b) && b >= MIN_SIZE && b <= MAX_SIZE)) {
    return `bowl sizes must be whole numbers from ${MIN_SIZE} to ${MAX_SIZE}`;
  }
  if (new Set(bowls).size !== BOWLS) return "bowl sizes must all differ";
  if (!Number.isInteger(target) || (target as number) < 1) return "target must be a whole number of at least 1";
  const t = target as number;
  if (t >= Math.max(...bowls)) return "target must be smaller than the biggest bowl";
  if (bowls.includes(t)) return "target can't be a bowl's size (one fill would do it)";
  const path = solve(bowls, t);
  if (!path) return "target can't be measured with these bowls";
  if (path.length < MIN_PAR) return `par is ${path.length}; it must be at least ${MIN_PAR} moves`;
  if (path.length > MAX_PAR) return `par is ${path.length}; it must be at most ${MAX_PAR} moves`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export function boardOf(p: Puzzle): Board {
  const solution = solve(p.bowls, p.target) ?? [];
  return { sizes: [...p.bowls], target: p.target, par: solution.length, limit: LIMIT_FACTOR * solution.length, solution };
}

export const empty = (board: Board): number[] => board.sizes.map(() => 0);

/** Bowl levels after every move so far (illegal moves are skipped; restoreState removes them). */
export function levelsOf(state: State, board: Board): number[] {
  let levels = empty(board);
  for (const m of state.moves) levels = pour(board.sizes, levels, m) ?? levels;
  return levels;
}

export function statusOf(state: State, board: Board): Status {
  if (hasTarget(levelsOf(state, board), board.target)) return "won";
  return state.moves.length >= board.limit ? "lost" : "playing";
}

/** The levels after `move`, or null when it can't be made now (no change, or the game is over). */
export function tryMove(state: State, board: Board, move: Move): number[] | null {
  if (statusOf(state, board) !== "playing") return null;
  return pour(board.sizes, levelsOf(state, board), move);
}

/** A new state with `move` made, or the same state when it can't be. */
export function play(state: State, board: Board, move: Move): State {
  if (!tryMove(state, board, move)) return state;
  return { moves: [...state.moves, { from: move.from, to: move.to }] };
}

/** 100 at par, falling evenly to 40 at twice par, and 40 from there to the move limit. */
export function scoreFor(moves: number, board: Board): number {
  return solveScore(true, moves, board.par, 2 * board.par);
}

/** One square per move, purple up to par and orange past it: how long, never which pours. */
export function shareBody(state: State, board: Board, won: boolean): string {
  const n = state.moves.length;
  const squares = Array.from({ length: n }, (_, i) => (!won ? SHARE_EMOJI.miss : i < board.par ? SHARE_EMOJI.hit : SHARE_EMOJI.near));
  const rows: string[] = [];
  for (let i = 0; i < squares.length; i += 10) rows.push(squares.slice(i, i + 10).join(""));
  const head = won
    ? n === board.par
      ? `${PAW} Measured to the drop in ${n} moves. Mewtex's par, matched.`
      : `${PAW} Measured in ${n} moves. Mewtex did it in ${board.par}.`
    : `${PAW} Milk everywhere, and still not the right amount.`;
  return [head, ...rows].join("\n");
}

export function resultOf(state: State, board: Board): CompleteResult | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const moves = state.moves.length;
  const won = status === "won";
  const graded = grade({ score: won ? scoreFor(moves, board) : 0 });
  const scoreLabel = graded.outcome === "won" ? parLabel(moves, ["move", "moves"], board.par) : OUT_OF_TRIES;
  return { ...graded, tries: Math.max(1, Math.min(MAX_TRIES, moves)), scoreLabel, shareBody: shareBody(state, board, won) };
}

function isMove(x: unknown, n: number): x is Move {
  if (typeof x !== "object" || x === null) return false;
  const { from, to } = x as Partial<Move>;
  const bowl = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < n;
  return (from === "jug" || bowl(from)) && (to === "sink" || bowl(to));
}

/** Sanitize state restored from the host: replay it, keeping only moves that work, and stop at the end. */
export function restoreState(saved: unknown, board: Board): State {
  const raw = (saved as Partial<State> | null)?.moves;
  let state: State = { moves: [] };
  if (!Array.isArray(raw)) return state;
  for (const m of raw as unknown[]) {
    if (statusOf(state, board) !== "playing") break;
    if (isMove(m, board.sizes.length)) state = play(state, board, m);
  }
  return state;
}

/** Plain words for a move, for the log and screen readers. */
export function describeMove(move: Move, sizes: Levels): string {
  const name = (i: number) => `the ${sizes[i]} bowl`;
  if (move.from === "jug") return `Fill ${name(move.to as number)}`;
  if (move.to === "sink") return `Empty ${name(move.from)}`;
  return `Pour ${name(move.from)} into ${name(move.to)}`;
}
