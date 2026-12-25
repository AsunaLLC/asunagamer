/**
 * Pure rules for Purrhop (game id leap-tiles). No DOM here, so it is easy to test.
 *
 * The rules, as the player reads them:
 *   The number on the cat's tile says exactly how many squares it jumps next:
 *   up, down, left or right. Reach the fish. Take as many jumps as you need:
 *   every solve scores points, and fewer jumps score more. A jump you undo
 *   still counts.
 *
 * The board is fully visible. Par is the fewest jumps (breadth-first search).
 * There is no limit on jumps: the player goes on until the cat reaches the
 * fish, and every solve earns points (`openSolveScore`). The score follows the
 * lengths real routes have (`routeLengths`: no tile twice): the shortest is
 * Purrfect, the next two real lengths Great, and it eases down from there. Undo
 * takes the cat back a tile but never gives a jump back: without that, trial
 * and error is free and the puzzle stops being about planning.
 *
 * A stuck player can ask for the answer (`giveUp`): the only way to lose. Until
 * then a cat short of the fish is simply unfinished, however long it is left.
 */
import { grade, openSolveScore } from "@purrhaps/play/grade";
import { GAVE_UP, parLabel } from "@purrhaps/play/labels";
import { openTries, shareMarks } from "@purrhaps/play/open";
import { routeLengths } from "@purrhaps/play/routes";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const MIN_SIZE = 5;
export const MAX_SIZE = 7;
/** Par range a payload must have (tuned by difficulty.test.ts). */
export const MIN_PAR = 5;
export const MAX_PAR = 12;
/** How far past par the route search looks, and the bots' patience. Never a limit on the player. */
export const SLACK = 5;
/** A move in the log that undoes the last jump. */
export const UNDO = -1;
/** Most moves (jumps and undos) the saved log lists. Past it the oldest half fold into `State.from`, so play never stops. */
export const MAX_LOG = 400;
/**
 * How many of the route's last tiles a fold keeps as they were; the tiles before them lose their loops.
 * More than the moves left in the log, so undoing any of those still lands on the right tile.
 */
const FOLD_TAIL = MAX_LOG / 2 + 100;

export type Status = "playing" | "won" | "lost";

/** The payload: numbers row by row (0 only on the fish), the cat's start and the fish, as [row, col]. */
export interface Puzzle {
  grid: number[][];
  start: [number, number];
  fish: [number, number];
}

/** The puzzle in cell indexes (row * size + col), as the game uses it. */
export interface Board {
  size: number;
  cells: number;
  numbers: number[];
  start: number;
  fish: number;
  /** Fewest jumps from start to fish. */
  par: number;
  /** How far the route search looks and the bots' patience: par + SLACK. Not a limit on jumps. */
  cap: number;
  /** The jump counts real routes have, shortest first (up to three, up to `cap`): the score's rungs. */
  lengths: number[];
}

export interface State {
  /** Every move in order: a landing cell, or UNDO. */
  moves: number[];
  /** Where the log starts once older moves are folded away: the cat's route then (start first), and the jumps it took. */
  from?: { route: number[]; used: number };
  /** The player asked to see the answer. */
  gaveUp?: true;
}

const DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** Where a cat on `c` can land: the number on `c` squares away, up, down, left or right, inside the board. */
export function landings(numbers: readonly number[], size: number, c: number): number[] {
  const n = numbers[c] ?? 0;
  if (n <= 0) return [];
  const r = Math.floor(c / size);
  const k = c % size;
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const rr = r + dr * n;
    const kk = k + dc * n;
    if (rr >= 0 && kk >= 0 && rr < size && kk < size) out.push(rr * size + kk);
  }
  return out;
}

/** Distance in jumps from every cell to `target` (-1 when it can't get there). */
export function distancesTo(numbers: readonly number[], size: number, target: number): number[] {
  const cells = size * size;
  const back: number[][] = Array.from({ length: cells }, () => []);
  for (let c = 0; c < cells; c++) for (const to of landings(numbers, size, c)) back[to]!.push(c);
  const dist = Array<number>(cells).fill(-1);
  dist[target] = 0;
  const queue = [target];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    for (const from of back[c]!) {
      if (dist[from] === -1) {
        dist[from] = dist[c]! + 1;
        queue.push(from);
      }
    }
  }
  return dist;
}

/** One shortest route, start first, fish last. */
export function shortestRoute(board: Board): number[] {
  const dist = distancesTo(board.numbers, board.size, board.fish);
  const route = [board.start];
  let at = board.start;
  while (at !== board.fish) {
    at = landings(board.numbers, board.size, at).find((n) => dist[n] === dist[at]! - 1)!;
    route.push(at);
  }
  return route;
}

/** How many different shortest routes there are. */
export function shortestRouteCount(board: Board): number {
  const dist = distancesTo(board.numbers, board.size, board.fish);
  const memo = new Map<number, number>();
  const count = (c: number): number => {
    if (c === board.fish) return 1;
    const hit = memo.get(c);
    if (hit !== undefined) return hit;
    const n = landings(board.numbers, board.size, c)
      .filter((x) => dist[x] === dist[c]! - 1)
      .reduce((s, x) => s + count(x), 0);
    memo.set(c, n);
    return n;
  };
  return count(board.start);
}

const isPair = (x: unknown, size: number): x is [number, number] =>
  Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < size);

/** Why a payload is unusable, or null if it's fine. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const { grid, start, fish } = p as Puzzle;
  if (!Array.isArray(grid)) return "grid must be a list of rows";
  const size = grid.length;
  if (size < MIN_SIZE || size > MAX_SIZE) return `grid must be ${MIN_SIZE}x${MIN_SIZE} to ${MAX_SIZE}x${MAX_SIZE}`;
  for (const row of grid as unknown[]) {
    if (!Array.isArray(row) || row.length !== size) return "grid must be square";
    if (!row.every((n) => Number.isInteger(n) && n >= 0 && n < size)) return `numbers must be whole numbers 0 to ${size - 1}`;
  }
  if (!isPair(start, size)) return "start must be [row, col] on the grid";
  if (!isPair(fish, size)) return "fish must be [row, col] on the grid";
  if (start[0] === fish[0] && start[1] === fish[1]) return "start and fish must differ";
  const numbers = grid.flat();
  const fishCell = fish[0] * size + fish[1];
  const zeros = numbers.flatMap((n, c) => (n === 0 ? [c] : []));
  if (zeros.length !== 1 || zeros[0] !== fishCell) return "the fish tile, and only it, has no number (0)";
  const par = distancesTo(numbers, size, fishCell)[start[0] * size + start[1]]!;
  if (par < 0) return "the fish can't be reached from the start";
  if (par < MIN_PAR || par > MAX_PAR) return `par must be ${MIN_PAR}-${MAX_PAR} jumps (it is ${par})`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export function boardOf(puzzle: Puzzle): Board {
  const size = puzzle.grid.length;
  const numbers = puzzle.grid.flat();
  const start = puzzle.start[0] * size + puzzle.start[1];
  const fish = puzzle.fish[0] * size + puzzle.fish[1];
  const dist = distancesTo(numbers, size, fish);
  const par = dist[start]!;
  const cap = par + SLACK;
  const lengths = routeLengths(
    {
      start,
      key: String,
      next: (c) => landings(numbers, size, c),
      solved: (c) => c === fish,
      movesLeft: (c) => (dist[c]! < 0 ? Number.POSITIVE_INFINITY : dist[c]!),
    },
    cap,
  );
  return { size, cells: size * size, numbers, start, fish, par, cap, lengths };
}

/** The cat's route now (start first) and every jump made, folded and undone ones included. */
export function replay(state: State, board: Board): { route: number[]; used: number } {
  const route = [...(state.from?.route ?? [board.start])];
  let used = state.from?.used ?? 0;
  for (const m of state.moves) {
    if (m === UNDO) {
      if (route.length > 1) route.pop();
    } else {
      route.push(m);
      used++;
    }
  }
  return { route, used };
}

/** Won once the cat is on the fish, lost only if the player gave up, else still playing. */
export function statusOf(state: State, board: Board): Status {
  if (state.gaveUp) return "lost";
  return replay(state, board).route.at(-1) === board.fish ? "won" : "playing";
}

/** Landings the cat can jump to now ([] once the puzzle is over). */
export function legalJumps(state: State, board: Board): number[] {
  if (statusOf(state, board) !== "playing") return [];
  return landings(board.numbers, board.size, replay(state, board).route.at(-1)!);
}

export function canUndo(state: State, board: Board): boolean {
  return statusOf(state, board) === "playing" && replay(state, board).route.length > 1;
}

/** A shorter way along the same jumps: every loop back to a tile is cut out. */
function withoutLoops(route: readonly number[]): number[] {
  const out: number[] = [];
  for (const c of route) {
    const seen = out.indexOf(c);
    if (seen >= 0) out.length = seen;
    out.push(c);
  }
  return out;
}

/** The route to keep when moves are folded: still legal jumps from the start, so Undo can always go all the way back. */
function foldedRoute(route: readonly number[]): number[] {
  const cut = Math.max(0, route.length - FOLD_TAIL);
  return [...withoutLoops(route.slice(0, cut + 1)), ...route.slice(cut + 1)];
}

/** Make one move: a jump to a landing cell, or UNDO. Ignored when it isn't legal. */
export function step(state: State, board: Board, move: number): State {
  if (!(move === UNDO ? canUndo(state, board) : legalJumps(state, board).includes(move))) return state;
  const moves = [...state.moves, move];
  if (moves.length <= MAX_LOG) return { ...state, moves };
  const { route, used } = replay({ ...state, moves: moves.slice(0, MAX_LOG / 2) }, board);
  return { moves: moves.slice(MAX_LOG / 2), from: { route: foldedRoute(route), used } };
}

/** Ask for the answer: the puzzle ends unsolved. */
export function giveUp(state: State, board: Board): State {
  return statusOf(state, board) === "playing" ? { ...state, gaveUp: true } : state;
}

/** The shared open-ended curve on this board's real route lengths. */
export function scoreFor(used: number, board: Board): number {
  return openSolveScore(true, used, board.lengths);
}

/** One square per jump: purple up to par, tangerine past it. Never the route. */
export function shareBody(used: number, board: Board, won: boolean): string {
  const marks = shareMarks(Array.from({ length: used }, (_, i) => (won ? (i < board.par ? SHARE_EMOJI.hit : SHARE_EMOJI.near) : SHARE_EMOJI.miss)));
  if (!won) return `${PAW} The fish got away\n${marks}`.trimEnd();
  return `${PAW} ${used === board.par ? "Straight to the fish" : "Got the fish"}\n${marks}`;
}

/** The result once the cat reaches the fish or the player gives up; null while they play. */
export function resultOf(state: State, board: Board): CompleteResult | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const { used } = replay(state, board);
  const won = status === "won";
  return {
    ...grade({ score: won ? scoreFor(used, board) : 0 }),
    tries: openTries(used),
    scoreLabel: won ? parLabel(used, ["jump", "jumps"], board.par) : GAVE_UP,
    shareBody: shareBody(used, board, won),
  };
}

/** The folded start of a saved log, or null when it isn't one `step` could have written. */
function restoreFrom(raw: unknown, board: Board): State["from"] | null {
  const { route, used } = (raw ?? {}) as { route?: unknown; used?: unknown };
  if (!Array.isArray(route) || route[0] !== board.start || route.length > board.cells + FOLD_TAIL) return null;
  if (!Number.isSafeInteger(used) || (used as number) < Math.max(1, route.length - 1)) return null;
  const cells = route as number[];
  if (cells.includes(board.fish)) return null;
  if (!cells.every((c, i) => i === 0 || landings(board.numbers, board.size, cells[i - 1]!).includes(c))) return null;
  return { route: [...cells], used: used as number };
}

/** Sanitize state restored from the host: replay it, keeping only legal moves. */
export function restoreState(saved: unknown, board: Board): State {
  const { moves, from, gaveUp } = (saved ?? {}) as { moves?: unknown; from?: unknown; gaveUp?: unknown };
  let state: State = { moves: [] };
  const base = from === undefined ? undefined : restoreFrom(from, board);
  // Moves only make sense from where they started: without that, the board starts over.
  if (Array.isArray(moves) && base !== null) {
    if (base) state.from = base;
    for (const m of moves as unknown[]) if (typeof m === "number") state = step(state, board, m);
  }
  return gaveUp === true ? giveUp(state, board) : state;
}
