/**
 * Pure rules for Purrhop (game id leap-tiles). No DOM here, so it is easy to test.
 *
 * The rules, as the player reads them:
 *   The number on the cat's tile says exactly how many squares it jumps next:
 *   up, down, left or right. Reach the fish. Use as few jumps as you can;
 *   every jump counts, even one you undo.
 *
 * The board is fully visible. Par is the fewest jumps (breadth-first search).
 * The player has par + SLACK scored jumps: the score follows the lengths real
 * routes have (`routeLengths`: no tile twice), so the shortest is Purrfect,
 * the next real length Great, the one after Good, longer ones Cleared. Undo
 * takes the cat back a tile but never gives a jump back: without that, trial
 * and error is free and the puzzle stops being about planning.
 *
 * Running out of scored jumps fixes the result at Knocked off, but the floor
 * stays live: the player can keep jumping, unscored, until the cat reaches
 * the fish. The result comes from the scored jumps alone (`scoredState`).
 */
import { grade, routeScore } from "@purrhaps/play/grade";
import { routeLengths } from "@purrhaps/play/routes";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";

export const MIN_SIZE = 5;
export const MAX_SIZE = 7;
/** Par range a payload must have (tuned by difficulty.test.ts). */
export const MIN_PAR = 5;
export const MAX_PAR = 12;
/** Spare jumps on top of par. The last spare jump is the slowest clear (Cleared). */
export const SLACK = 5;
/** The host's maxTries: no puzzle can need more jumps than this. */
export const MAX_JUMPS = MAX_PAR + SLACK;
/** A move in the log that undoes the last jump. */
export const UNDO = -1;
/** Most moves a saved game keeps (jumps and undos, scored or not). */
export const MAX_MOVES = 400;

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
  /** Scored jumps: par + SLACK. */
  cap: number;
  /** The jump counts real routes have, shortest first (up to three, up to `cap`): the score's rungs. */
  lengths: number[];
}

export interface State {
  /** Every move in order: a landing cell, or UNDO. */
  moves: number[];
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

/** The cat's route now (start first) and the jumps spent, derived from the move log. */
export function replay(state: State, board: Board): { route: number[]; used: number } {
  const route = [board.start];
  let used = 0;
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

/**
 * The moves that count: up to the one that reached the fish or spent the last
 * scored jump. Whatever the player does after that is unscored.
 */
export function scoredState(state: State, board: Board): State {
  const route = [board.start];
  let used = 0;
  for (let i = 0; i < state.moves.length; i++) {
    const m = state.moves[i]!;
    if (m === UNDO) {
      if (route.length > 1) route.pop();
      continue;
    }
    route.push(m);
    used++;
    if (m === board.fish || used >= board.cap) return { moves: state.moves.slice(0, i + 1) };
  }
  return { moves: [...state.moves] };
}

/** The scored result so far: won (fish within the scored jumps), lost (they ran out), or still playing. */
export function statusOf(state: State, board: Board): Status {
  const { route, used } = replay(scoredState(state, board), board);
  if (route.at(-1) === board.fish) return "won";
  return used >= board.cap ? "lost" : "playing";
}

/** The cat is on the fish, scored or not: the floor is done. */
export function finished(state: State, board: Board): boolean {
  return replay(state, board).route.at(-1) === board.fish;
}

/** Landings the cat can jump to now ([] once it's on the fish). Past the scored jumps the floor stays live. */
export function legalJumps(state: State, board: Board): number[] {
  if (finished(state, board) || state.moves.length >= MAX_MOVES) return [];
  const at = replay(state, board).route.at(-1)!;
  return landings(board.numbers, board.size, at);
}

export function canUndo(state: State, board: Board): boolean {
  return !finished(state, board) && state.moves.length < MAX_MOVES && replay(state, board).route.length > 1;
}

/** Real-route model: Purrfect, Great, Good on the three shortest real route lengths, then Cleared down to 40 on the last scored jump. */
export function scoreFor(used: number, board: Board): number {
  return routeScore(true, used, board.lengths, board.cap);
}

/** One square per jump: purple up to par, tangerine past it. Never the route. */
export function shareBody(used: number, board: Board, won: boolean): string {
  if (!won) return `${PAW} The fish got away\n${SHARE_EMOJI.miss.repeat(Math.min(used, 20))}`;
  const squares = SHARE_EMOJI.hit.repeat(Math.min(used, board.par)) + SHARE_EMOJI.near.repeat(Math.max(0, used - board.par));
  return `${PAW} ${used === board.par ? "Straight to the fish" : "Got the fish"}\n${squares}`;
}

/** The result of the scored jumps, the same whatever came after. A loss `continues`: the floor stays live. */
export function resultOf(state: State, board: Board): CompleteResult | null {
  const scored = scoredState(state, board);
  const status = statusOf(scored, board);
  if (status === "playing") return null;
  const { used } = replay(scored, board);
  const graded = grade({ score: status === "won" ? scoreFor(used, board) : 0 });
  const won = graded.outcome === "won";
  const scoreLabel = won ? parLabel(used, ["jump", "jumps"], board.par) : OUT_OF_TRIES;
  return { ...graded, tries: Math.max(1, Math.min(used, MAX_JUMPS)), scoreLabel, shareBody: shareBody(used, board, won), ...(won ? {} : { continues: true }) };
}

/** Sanitize state restored from the host: replay it, keeping only legal moves. */
export function restoreState(saved: unknown, board: Board): State {
  const moves = (saved as State | null)?.moves;
  const state: State = { moves: [] };
  if (!Array.isArray(moves)) return state;
  for (const m of moves as unknown[]) {
    if (finished(state, board) || state.moves.length >= MAX_MOVES) break;
    if (m === UNDO && canUndo(state, board)) state.moves.push(UNDO);
    else if (typeof m === "number" && legalJumps(state, board).includes(m)) state.moves.push(m);
  }
  return state;
}
