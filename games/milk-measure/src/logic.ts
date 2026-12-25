/**
 * Pure rules for Milk Measure. No DOM here, so it is easy to test.
 *
 * Three bowls of different sizes and a jug that never runs dry. A move fills
 * a bowl from the jug, empties a bowl into the sink, or pours one bowl into
 * another until the first is empty or the second is full. Get exactly the
 * target amount into one bowl.
 *
 * There is no limit on moves: the player goes on until a bowl holds the target,
 * and every solve earns points (`openSolveScore`). The score follows the lengths
 * real routes have (`routeLengths`: no bowl levels twice, stopping the first time
 * a bowl holds the target): the fewest is Purrfect, the next two real lengths
 * Great, and it eases down from there. Every move counts, emptying a bowl included.
 *
 * A stuck player can ask for the answer (`giveUp`): the only way to lose. Until
 * then an unmeasured target is simply unfinished, however long it is left.
 */
import { grade, openSolveScore } from "@purrhaps/play/grade";
import { GAVE_UP, parLabel } from "@purrhaps/play/labels";
import { openTries, shareMarks } from "@purrhaps/play/open";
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
/** Longer than this is too much to plan for a daily puzzle. */
export const MAX_PAR = 14;
/** `Board.limit` is this many times par. */
export const LIMIT_FACTOR = 3;
/** Most moves the saved log lists. Past it the oldest half fold into `State.from`, so play never stops. */
export const MAX_LOG = 400;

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
  /** How far the route search looks, and the bots' patience: three times par. Never a limit on the player. */
  limit: number;
  /** The move counts real routes have, shortest first (up to three, up to `limit`): the score's rungs. */
  lengths: number[];
  /** One shortest solution (for the review). */
  solution: Move[];
}

export interface State {
  /** The moves made, in order. */
  moves: Move[];
  /** Where the log starts once older moves are folded away: the bowls then, and the moves it took. */
  from?: { levels: number[]; used: number };
  /** The player asked to see the answer. */
  gaveUp?: true;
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

/** The bowls where the log starts: empty, or as the folded moves left them. */
export const firstLevels = (state: State, board: Board): number[] => [...(state.from?.levels ?? empty(board))];

/** The bowls after `moves` from `levels` (illegal moves are skipped; restoreState removes them). */
export function levelsAfter(board: Board, levels: Levels, moves: readonly Move[]): number[] {
  return moves.reduce<number[]>((now, m) => pour(board.sizes, now, m) ?? now, [...levels]);
}

/** The bowls as they are now. */
export function levelsOf(state: State, board: Board): number[] {
  return levelsAfter(board, firstLevels(state, board), state.moves);
}

/** Every move made, folded ones included. */
export function movesUsed(state: State): number {
  return (state.from?.used ?? 0) + state.moves.length;
}

/** Won once a bowl holds the target, lost only if the player gave up, else still playing. */
export function statusOf(state: State, board: Board): Status {
  if (state.gaveUp) return "lost";
  return hasTarget(levelsOf(state, board), board.target) ? "won" : "playing";
}

/** The levels after `move`, or null when it can't be made now (it changes nothing, or the puzzle is over). */
export function tryMove(state: State, board: Board, move: Move): number[] | null {
  if (state.gaveUp) return null;
  const levels = levelsOf(state, board);
  return hasTarget(levels, board.target) ? null : pour(board.sizes, levels, move);
}

/** A new state with `move` made, or the same state when it can't be. */
export function play(state: State, board: Board, move: Move): State {
  if (!tryMove(state, board, move)) return state;
  const moves = [...state.moves, { from: move.from, to: move.to }];
  if (moves.length <= MAX_LOG) return { ...state, moves };
  const old = moves.slice(0, MAX_LOG / 2);
  return {
    moves: moves.slice(old.length),
    from: { levels: levelsAfter(board, firstLevels(state, board), old), used: (state.from?.used ?? 0) + old.length },
  };
}

/** Ask for the answer: the puzzle ends unsolved. */
export function giveUp(state: State, board: Board): State {
  return statusOf(state, board) === "playing" ? { ...state, gaveUp: true } : state;
}

/** The shared open-ended curve on this puzzle's real route lengths. */
export function scoreFor(used: number, board: Board): number {
  return openSolveScore(true, used, board.lengths);
}

/** One square per move, purple up to par and orange past it: how long, never which pours. */
export function shareBody(state: State, board: Board): string {
  const n = movesUsed(state);
  const won = statusOf(state, board) === "won";
  const marks = shareMarks(Array.from({ length: n }, (_, i) => (!won ? SHARE_EMOJI.miss : i < board.par ? SHARE_EMOJI.hit : SHARE_EMOJI.near)));
  const head = won
    ? n === board.par
      ? `${PAW} Measured to the drop in ${n} moves, the fewest there are.`
      : `${PAW} Measured in ${n} moves. Mewtex did it in ${board.par}.`
    : `${PAW} Milk everywhere, and still not the right amount.`;
  return `${head}\n${marks}`.trimEnd();
}

/** The result once the target is measured or the player gave up; null while they play. */
export function resultOf(state: State, board: Board): CompleteResult | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const used = movesUsed(state);
  return {
    ...grade({ score: status === "won" ? scoreFor(used, board) : 0 }),
    tries: openTries(used),
    scoreLabel: status === "won" ? parLabel(used, ["move", "moves"], board.par) : GAVE_UP,
    shareBody: shareBody(state, board),
  };
}

function isMove(x: unknown, n: number): x is Move {
  if (typeof x !== "object" || x === null) return false;
  const { from, to } = x as Partial<Move>;
  const bowl = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < n;
  return (from === "jug" || bowl(from)) && (to === "sink" || bowl(to));
}

function restoreFrom(raw: unknown, board: Board): State["from"] {
  const { levels, used } = (raw ?? {}) as { levels?: unknown; used?: unknown };
  if (!Number.isSafeInteger(used) || (used as number) < 1) return undefined;
  if (!Array.isArray(levels) || levels.length !== board.sizes.length) return undefined;
  if (!board.sizes.every((size, i) => Number.isInteger(levels[i]) && levels[i] >= 0 && levels[i] <= size)) return undefined;
  if (hasTarget(levels as number[], board.target)) return undefined;
  return { levels: [...(levels as number[])], used: used as number };
}

/** Sanitize state restored from the host: replay it, keeping only moves that work, and stop once measured. */
export function restoreState(saved: unknown, board: Board): State {
  if (typeof saved !== "object" || saved === null) return { moves: [] };
  const { moves, from, gaveUp } = saved as { moves?: unknown; from?: unknown; gaveUp?: unknown };
  if (!Array.isArray(moves)) return { moves: [] };
  const base = restoreFrom(from, board);
  let state: State = { moves: [], ...(base ? { from: base } : {}) };
  for (const m of moves as unknown[]) if (isMove(m, board.sizes.length)) state = play(state, board, m);
  return gaveUp === true ? giveUp(state, board) : state;
}

/** Plain words for a move, for the log and screen readers. */
export function describeMove(move: Move, sizes: Levels): string {
  const name = (i: number) => `the ${sizes[i]} bowl`;
  if (move.from === "jug") return `Fill ${name(move.to as number)}`;
  if (move.to === "sink") return `Empty ${name(move.from)}`;
  return `Pour ${name(move.from)} into ${name(move.to)}`;
}
