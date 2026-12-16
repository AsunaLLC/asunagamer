/**
 * Pure rules for Catwalk. No DOM here, so it is easy to test.
 *
 * Mewtex hid the exact route a cat walked across a 6×6 garden, from the cat
 * flap (left edge) to the food bowl (right edge), and says how many steps it
 * took. Each try, the player draws a whole route of exactly that many steps.
 * Every tile on their route lights up if the cat stepped there, or goes dark
 * if it didn't. Find the walk in five tries.
 *
 * Design notes (from the difficulty simulation, see difficulty.test.ts):
 * - Guesses must be exactly the route's length. Without that, one snake
 *   covering the whole garden reveals every tile and wins on try 2.
 * - Feedback is on/off per tile. A third "next to the route" mark added
 *   nothing a strong player used, so it was cut. A bare count of lit tiles
 *   (no positions) made it too hard: a strong bot won only 38%.
 */
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const SIZE = 6;
export const CELLS = SIZE * SIZE;
/** Route lengths, in tiles including the flap and bowl tiles (tuned by difficulty.test.ts). */
export const MIN_LENGTH = 15;
export const MAX_LENGTH = 21;
export const MIN_TURNS = 4;

export type Status = "playing" | "won" | "lost";

/** The payload: the hidden route as [row, col] pairs, cat flap first. */
export interface Puzzle {
  route: [number, number][];
}

/** The puzzle in cell indexes (row * SIZE + col), as the game uses it. */
export interface Board {
  start: number;
  end: number;
  length: number;
  route: number[];
  onRoute: ReadonlySet<number>;
}

export interface State {
  /** Each try: the drawn route as cell indexes, cat flap first. */
  guesses: number[][];
}

export const cell = (row: number, col: number) => row * SIZE + col;
export const rowOf = (c: number) => Math.floor(c / SIZE);
export const colOf = (c: number) => c % SIZE;

export function adjacent(a: number, b: number): boolean {
  return Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b)) === 1;
}

/** Orthogonal neighbours of a cell, inside the garden. */
export function neighbours(c: number): number[] {
  const r = rowOf(c);
  const k = colOf(c);
  const out: number[] = [];
  if (r > 0) out.push(c - SIZE);
  if (r < SIZE - 1) out.push(c + SIZE);
  if (k > 0) out.push(c - 1);
  if (k < SIZE - 1) out.push(c + 1);
  return out;
}

export function turns(route: readonly number[]): number {
  let t = 0;
  for (let i = 2; i < route.length; i++) {
    if (route[i]! - route[i - 1]! !== route[i - 1]! - route[i - 2]!) t++;
  }
  return t;
}

/** Contiguous, self-avoiding, inside the garden. */
function isWalk(cells: readonly number[]): boolean {
  if (cells.some((c) => !Number.isInteger(c) || c < 0 || c >= CELLS)) return false;
  if (new Set(cells).size !== cells.length) return false;
  return cells.every((c, i) => i === 0 || adjacent(cells[i - 1]!, c));
}

/** Why a payload is unusable, or null if it's fine. */
export function puzzleProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const route = (p as Puzzle).route;
  if (!Array.isArray(route)) return "route must be a list of [row, col] pairs";
  const pairs = route as unknown[];
  if (!pairs.every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < SIZE))) {
    return `route must be [row, col] pairs inside a ${SIZE}×${SIZE} garden`;
  }
  const cells = (pairs as [number, number][]).map(([r, c]) => cell(r, c));
  if (cells.length < MIN_LENGTH || cells.length > MAX_LENGTH) return `route must be ${MIN_LENGTH}–${MAX_LENGTH} steps`;
  if (!isWalk(cells)) return "route must be a connected walk that never revisits a tile";
  if (colOf(cells[0]!) !== 0) return "route must start on the left edge (the cat flap)";
  if (colOf(cells.at(-1)!) !== SIZE - 1) return "route must end on the right edge (the bowl)";
  if (turns(cells) < MIN_TURNS) return `route needs at least ${MIN_TURNS} turns`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

export function boardOf(puzzle: Puzzle): Board {
  const route = puzzle.route.map(([r, c]) => cell(r, c));
  return { start: route[0]!, end: route.at(-1)!, length: route.length, route, onRoute: new Set(route) };
}

/** A finished guess: flap to bowl, exactly the right length, a proper walk. */
export function isCompleteGuess(cells: readonly number[], board: Board): boolean {
  return (
    cells.length === board.length && cells[0] === board.start && cells.at(-1) === board.end && isWalk(cells) && canEnd(cells, board)
  );
}

/** The bowl ends the walk: it can only be the last step. */
function canEnd(cells: readonly number[], board: Board): boolean {
  return cells.indexOf(board.end) === cells.length - 1 || !cells.includes(board.end);
}

export type ExtendProblem = "not-next" | "visited" | "too-long" | "bowl-early" | "bowl-last" | null;

/** Can the drawn path step onto `next`? */
export function extendProblem(path: readonly number[], next: number, board: Board): ExtendProblem {
  const head = path.at(-1);
  if (head === undefined || !adjacent(head, next)) return "not-next";
  if (path.includes(next)) return "visited";
  if (path.length >= board.length) return "too-long";
  if (next === board.end && path.length + 1 !== board.length) return "bowl-early";
  if (next !== board.end && path.length + 1 === board.length) return "bowl-last";
  return null;
}

export function sameWalk(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((c, i) => c === b[i]);
}

/** On/off-route for each tile of a guess. */
export function marks(guess: readonly number[], board: Board): boolean[] {
  return guess.map((c) => board.onRoute.has(c));
}

/** Everything the player has learned: tile → on the route? */
export function knowledge(state: State, board: Board): Map<number, boolean> {
  const known = new Map<number, boolean>();
  for (const g of state.guesses) for (const c of g) known.set(c, board.onRoute.has(c));
  return known;
}

function solves(guess: readonly number[], board: Board): boolean {
  return guess.length === board.length && guess.every((c) => board.onRoute.has(c));
}

export function statusOf(state: State, board: Board, maxTries: number): Status {
  if (state.guesses.some((g) => solves(g, board))) return "won";
  return state.guesses.length >= maxTries ? "lost" : "playing";
}

/** Attempts model: two tries is purrfect (the first is a shot in the dark). */
export function scoreFor(tries: number): number {
  return tries <= 2 ? 100 : tries === 3 ? 85 : tries === 4 ? 70 : 55;
}

export function hitsOf(guess: readonly number[], board: Board): number {
  return guess.filter((c) => board.onRoute.has(c)).length;
}

/** One 10-square bar per try, filled by the share of tiles lit: progress, never positions. */
export function shareBody(state: State, board: Board): string {
  const rows = state.guesses.map((g) => {
    const hits = hitsOf(g, board);
    // Floor, so only a perfect walk shows a full bar.
    const filled = hits === g.length ? 10 : Math.min(9, Math.floor((hits / g.length) * 10));
    return `${SHARE_EMOJI.hit.repeat(filled)}${SHARE_EMOJI.miss.repeat(10 - filled)} ${hits}/${g.length}`;
  });
  return [`${PAW} ${board.length}-step walk`, ...rows].join("\n");
}

export function resultOf(state: State, board: Board, maxTries: number): CompleteResult | null {
  const outcome = statusOf(state, board, maxTries);
  if (outcome === "playing") return null;
  const tries = state.guesses.length;
  const share = shareBody(state, board);
  if (outcome === "lost") {
    const best = Math.max(0, ...state.guesses.map((g) => hitsOf(g, board)));
    return { outcome, tries, shareBody: share, scoreLabel: `X/${maxTries} · best ${best}/${board.length} tiles`, score: 0, perfect: false };
  }
  const score = scoreFor(tries);
  const perfect = score === 100;
  const scoreLabel = `${tries}/${maxTries} tries${perfect ? " · Purrfect!" : ""}`;
  return { outcome, tries, shareBody: share, scoreLabel, score, perfect };
}

/** Sanitize state restored from the host (it round-trips through storage). */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const guesses = (saved as State | null)?.guesses;
  if (!Array.isArray(guesses)) return { guesses: [] };
  const clean = (guesses as unknown[]).filter(
    (g): g is number[] => Array.isArray(g) && g.every((c) => typeof c === "number") && isCompleteGuess(g, board),
  );
  return { guesses: clean.slice(0, maxTries).map((g) => [...g]) };
}

/** The how-to-play demo (not today's puzzle): a 15-tile walk and a first try. */
export const DEMO = {
  puzzle: {
    route: [[2, 0], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 2], [4, 2], [5, 2], [5, 3], [5, 4], [4, 4], [3, 4], [3, 5]],
  } as Puzzle,
  firstTry: [[2, 0], [2, 1], [2, 2], [2, 3], [1, 3], [0, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [5, 5], [4, 5], [3, 5]].map(
    ([r, c]) => cell(r!, c!),
  ),
};
