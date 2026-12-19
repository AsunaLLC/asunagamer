/**
 * Pure rules for Milk Measure. No DOM here, so it is easy to test.
 *
 * Three bowls of different sizes and a jug that never runs dry. A move fills
 * a bowl from the jug, empties a bowl into the sink, or pours one bowl into
 * another until the first is empty or the second is full. Get exactly the
 * target amount into one bowl.
 *
 * Scoring (attempts model with real routes): Mewtex's par is the fewest moves
 * the solver needs. The player has three times par in scored moves, and the
 * score follows the lengths real routes have (`routeLengths`: no bowl levels
 * twice, stopping the first time a bowl holds the target): the shortest is
 * Purrfect, the next real length Great, the one after Good, longer ones
 * Cleared, down to 40 on the last scored move. Random pouring almost never
 * lands the target in time (see difficulty.test.ts and ladder.test.ts).
 * A limit of twice par knocked off a quarter of the typical bot's runs.
 *
 * Running out of scored moves fixes the result at Knocked off, but the bowls
 * stay live: the player can keep pouring, unscored, until a bowl holds the
 * target. The result comes from the scored moves alone (`scoredState`).
 */
import { grade, routeScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import { movesLeftTable, routeLengths } from "@purrhaps/play/routes";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { hasTarget, legalMoves, type Levels, type Move, pour, solve } from "./solver";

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
/** Most moves a saved game keeps (scored or not). */
export const MAX_MOVES = 400;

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
  /** Scored moves: three times par. */
  limit: number;
  /** The move counts real routes have, shortest first (up to three, up to `limit`): the score's rungs. */
  lengths: number[];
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
  const sizes = [...p.bowls];
  const solution = solve(sizes, p.target) ?? [];
  const limit = LIMIT_FACTOR * solution.length;
  const graph = {
    start: sizes.map(() => 0),
    key: (levels: number[]) => levels.join(","),
    next: (levels: number[]) => legalMoves(sizes, levels).map((m) => pour(sizes, levels, m)!),
    solved: (levels: number[]) => hasTarget(levels, p.target),
  };
  const lengths = routeLengths({ ...graph, movesLeft: movesLeftTable(graph) }, limit);
  return { sizes, target: p.target, par: solution.length, limit, lengths, solution };
}

export const empty = (board: Board): number[] => board.sizes.map(() => 0);

/** Bowl levels after every move so far (illegal moves are skipped; restoreState removes them). */
export function levelsOf(state: State, board: Board): number[] {
  let levels = empty(board);
  for (const m of state.moves) levels = pour(board.sizes, levels, m) ?? levels;
  return levels;
}

/**
 * The moves that count: up to the one that measured the target or spent the
 * last scored move. Whatever the player does after that is unscored.
 */
export function scoredState(state: State, board: Board): State {
  let levels = empty(board);
  for (let i = 0; i < state.moves.length; i++) {
    levels = pour(board.sizes, levels, state.moves[i]!) ?? levels;
    if (hasTarget(levels, board.target) || i + 1 >= board.limit) return { moves: state.moves.slice(0, i + 1) };
  }
  return { moves: [...state.moves] };
}

/** The scored result so far: won (measured within the scored moves), lost (they ran out), or still playing. */
export function statusOf(state: State, board: Board): Status {
  const scored = scoredState(state, board);
  if (hasTarget(levelsOf(scored, board), board.target)) return "won";
  return scored.moves.length >= board.limit ? "lost" : "playing";
}

/** A bowl holds the target, scored or not: the bowls are done. */
export function finished(state: State, board: Board): boolean {
  return hasTarget(levelsOf(state, board), board.target);
}

/** The levels after `move`, or null when it can't be made now (no change, or the target is measured). Past the scored moves the bowls stay live. */
export function tryMove(state: State, board: Board, move: Move): number[] | null {
  if (finished(state, board) || state.moves.length >= MAX_MOVES) return null;
  return pour(board.sizes, levelsOf(state, board), move);
}

/** A new state with `move` made, or the same state when it can't be. */
export function play(state: State, board: Board, move: Move): State {
  if (!tryMove(state, board, move)) return state;
  return { moves: [...state.moves, { from: move.from, to: move.to }] };
}

/** Real-route model: Purrfect, Great, Good on the three shortest real route lengths, then Cleared down to 40 on the last scored move. */
export function scoreFor(moves: number, board: Board): number {
  return routeScore(true, moves, board.lengths, board.limit);
}

/** One square per move, purple up to par and orange past it: how long, never which pours. */
export function shareBody(state: State, board: Board, won: boolean): string {
  const n = state.moves.length;
  const squares = Array.from({ length: n }, (_, i) => (!won ? SHARE_EMOJI.miss : i < board.par ? SHARE_EMOJI.hit : SHARE_EMOJI.near));
  const rows: string[] = [];
  for (let i = 0; i < squares.length; i += 10) rows.push(squares.slice(i, i + 10).join(""));
  const head = won
    ? n === board.par
      ? `${PAW} Measured to the drop in ${n} moves, the fewest there are.`
      : `${PAW} Measured in ${n} moves. Mewtex did it in ${board.par}.`
    : `${PAW} Milk everywhere, and still not the right amount.`;
  return [head, ...rows].join("\n");
}

/** The result of the scored moves, the same whatever came after. A loss `continues`: the bowls stay live. */
export function resultOf(state: State, board: Board): CompleteResult | null {
  const scored = scoredState(state, board);
  const status = statusOf(scored, board);
  if (status === "playing") return null;
  const moves = scored.moves.length;
  const graded = grade({ score: status === "won" ? scoreFor(moves, board) : 0 });
  const won = graded.outcome === "won";
  const scoreLabel = won ? parLabel(moves, ["move", "moves"], board.par) : OUT_OF_TRIES;
  return {
    ...graded,
    tries: Math.max(1, Math.min(MAX_TRIES, moves)),
    scoreLabel,
    shareBody: shareBody(scored, board, won),
    ...(won ? {} : { continues: true }),
  };
}

function isMove(x: unknown, n: number): x is Move {
  if (typeof x !== "object" || x === null) return false;
  const { from, to } = x as Partial<Move>;
  const bowl = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < n;
  return (from === "jug" || bowl(from)) && (to === "sink" || bowl(to));
}

/** Sanitize state restored from the host: replay it, keeping only moves that work (unscored ones too), and stop once measured. */
export function restoreState(saved: unknown, board: Board): State {
  const raw = (saved as Partial<State> | null)?.moves;
  let state: State = { moves: [] };
  if (!Array.isArray(raw)) return state;
  for (const m of raw as unknown[]) {
    if (finished(state, board) || state.moves.length >= MAX_MOVES) break;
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
