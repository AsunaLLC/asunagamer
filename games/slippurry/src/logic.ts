/**
 * Pure rules for Slippurry. No DOM here, so it is easy to test.
 *
 * A 7×7 room. The cat sits on one tile; food bowls sit on others; furniture
 * blocks tiles. With the zoomies the cat can only dash: it runs in a straight
 * line until the next tile is furniture, a cushion or the wall. It eats a
 * bowl only by stopping on it. Before a run the player places a few
 * cushions on empty floor to make new stopping points; once the first dash
 * of a run is made, they're fixed. Each run has a dash budget (Mewtex's par
 * plus a little slack). Eat every bowl within one run. Three runs.
 *
 * Every room is checked by the solver (`solve`): it must be possible, it must
 * be impossible without cushions (so placing them is the puzzle), and its par
 * must be long enough to need planning.
 */
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const SIZE = 7;
export const CELLS = SIZE * SIZE;
/** Dashes allowed per run beyond par (tuned by difficulty.test.ts). */
export const SLACK = 3;
export const MIN_PAR = 5;
export const MAX_PAR = 12;

export type Dir = "up" | "down" | "left" | "right";
export const DIRS: readonly Dir[] = ["up", "down", "left", "right"];
const STEP: Record<Dir, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

export type Cell = [number, number];

/** The payload. Cells are [row, col]. */
export interface Puzzle {
  cat: Cell;
  bowls: Cell[];
  furniture: Cell[];
  /** How many cushions the player may place (1–3). */
  cushions: number;
}

export interface Board {
  cat: number;
  bowls: readonly number[];
  furniture: ReadonlySet<number>;
  cushions: number;
  par: number;
  budget: number;
  /** One cushion placement and dash list that makes par. */
  solution: { cushions: number[]; dashes: Dir[] };
}

export interface Run {
  cushions: number[];
  dashes: Dir[];
  /** The player called the cat back before the run was over. */
  quit?: boolean;
}

export interface State {
  runs: Run[];
  /** Cushions placed for the next run, before its first dash. */
  draft: number[];
}

export type Status = "playing" | "won" | "lost";

export const cellOf = (r: number, c: number) => r * SIZE + c;
export const rowOf = (c: number) => Math.floor(c / SIZE);
export const colOf = (c: number) => c % SIZE;

/** Where a dash from `from` ends. `blocked` is furniture plus cushions. */
export function slide(from: number, dir: Dir, blocked: (c: number) => boolean): number {
  const [dr, dc] = STEP[dir];
  let r = rowOf(from);
  let c = colOf(from);
  for (;;) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nc < 0 || nr >= SIZE || nc >= SIZE || blocked(cellOf(nr, nc))) return cellOf(r, c);
    r = nr;
    c = nc;
  }
}

/** The tiles a dash passes over, start excluded, end included. */
export function slidePath(from: number, to: number): number[] {
  const out: number[] = [];
  const dr = Math.sign(rowOf(to) - rowOf(from));
  const dc = Math.sign(colOf(to) - colOf(from));
  let c = from;
  while (c !== to) {
    c = cellOf(rowOf(c) + dr, colOf(c) + dc);
    out.push(c);
  }
  return out;
}

interface Room {
  cat: number;
  bowls: readonly number[];
  furniture: ReadonlySet<number>;
}

/** Fewest dashes to eat every bowl with these cushions, and how. Null if impossible (or past `limit`). */
export function shortest(room: Room, cushions: readonly number[], limit = 40): Dir[] | null {
  const blockedSet = new Set([...room.furniture, ...cushions]);
  const blocked = (c: number) => blockedSet.has(c);
  const bowlIndex = new Map(room.bowls.map((b, i) => [b, i]));
  const full = (1 << room.bowls.length) - 1;
  const key = (pos: number, mask: number) => pos * 64 + mask;
  const prev = new Map<number, [number, Dir]>();
  const start = key(room.cat, 0);
  prev.set(start, [-1, "up"]);
  let frontier = [start];
  for (let depth = 0; depth < limit && frontier.length; depth++) {
    const next: number[] = [];
    for (const k of frontier) {
      const pos = Math.floor(k / 64);
      const mask = k % 64;
      for (const d of DIRS) {
        const to = slide(pos, d, blocked);
        if (to === pos) continue;
        const b = bowlIndex.get(to);
        const m = b === undefined ? mask : mask | (1 << b);
        const nk = key(to, m);
        if (prev.has(nk)) continue;
        prev.set(nk, [k, d]);
        if (m === full) {
          const dashes: Dir[] = [];
          let at = nk;
          while (at !== start) {
            const [p, dir] = prev.get(at)!;
            dashes.push(dir);
            at = p;
          }
          return dashes.reverse();
        }
        next.push(nk);
      }
    }
    frontier = next;
  }
  return null;
}

/** Floor tiles a cushion may go on: not furniture, a bowl or the cat's start. */
export function freeTiles(room: Room): number[] {
  const out: number[] = [];
  for (let c = 0; c < CELLS; c++) {
    if (!room.furniture.has(c) && c !== room.cat && !room.bowls.includes(c)) out.push(c);
  }
  return out;
}

function* combos(items: readonly number[], k: number, from = 0): Generator<number[]> {
  if (k === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= items.length - k; i++) {
    for (const rest of combos(items, k - 1, i + 1)) yield [items[i]!, ...rest];
  }
}

/** The best run over every placement of up to `cushions` cushions. */
export function solve(room: Room, cushions: number): { cushions: number[]; dashes: Dir[] } | null {
  let best: { cushions: number[]; dashes: Dir[] } | null = null;
  const free = freeTiles(room);
  for (let k = 0; k <= cushions; k++) {
    for (const placed of combos(free, k)) {
      const limit = best ? best.dashes.length - 1 : 40;
      if (limit <= 0) break;
      const dashes = shortest(room, placed, limit);
      if (dashes && (!best || dashes.length < best.dashes.length)) best = { cushions: placed, dashes };
    }
  }
  return best;
}

const inside = (x: unknown): x is Cell =>
  Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < SIZE);

function shapeProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const q = p as Puzzle;
  if (!inside(q.cat)) return `cat must be a [row, col] inside the ${SIZE}×${SIZE} room`;
  if (!Array.isArray(q.bowls) || q.bowls.length < 2 || q.bowls.length > 5 || !q.bowls.every(inside)) return "bowls must be 2–5 [row, col] tiles";
  if (!Array.isArray(q.furniture) || q.furniture.length > 18 || !q.furniture.every(inside)) return "furniture must be up to 18 [row, col] tiles";
  if (!Number.isInteger(q.cushions) || q.cushions < 1 || q.cushions > 3) return "cushions must be 1–3";
  const all = [q.cat, ...q.bowls, ...q.furniture].map(([r, c]) => cellOf(r, c));
  if (new Set(all).size !== all.length) return "the cat, bowls and furniture must all be on different tiles";
  return null;
}

function roomOf(p: Puzzle): Room {
  return {
    cat: cellOf(...p.cat),
    bowls: p.bowls.map(([r, c]) => cellOf(r, c)),
    furniture: new Set(p.furniture.map(([r, c]) => cellOf(r, c))),
  };
}

/** Why a payload is unusable, or null if it's fine. Runs the solver. */
export function puzzleProblem(p: unknown): string | null {
  const shape = shapeProblem(p);
  if (shape) return shape;
  const room = roomOf(p as Puzzle);
  if (shortest(room, [])) return "the room must be impossible without cushions";
  const best = solve(room, (p as Puzzle).cushions);
  if (!best) return "the room has no solution";
  if (best.dashes.length < MIN_PAR || best.dashes.length > MAX_PAR) return `par must be ${MIN_PAR}–${MAX_PAR} dashes (it is ${best.dashes.length})`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

const boards = new WeakMap<Puzzle, Board>();

/** The puzzle as the game uses it, with par from the solver. Assumes a valid puzzle. */
export function boardOf(p: Puzzle): Board {
  const cached = boards.get(p);
  if (cached) return cached;
  const room = roomOf(p);
  const solution = solve(room, p.cushions)!;
  const board = { ...room, cushions: p.cushions, par: solution.dashes.length, budget: solution.dashes.length + SLACK, solution };
  boards.set(p, board);
  return board;
}

/** Replay a run: every stop, and which bowls were eaten after each dash. */
export function replay(board: Board, cushions: readonly number[], dashes: readonly Dir[]) {
  const blockedSet = new Set([...board.furniture, ...cushions]);
  const stops = [board.cat];
  const eaten = new Set<number>();
  const ate: boolean[] = [];
  for (const d of dashes) {
    const to = slide(stops.at(-1)!, d, (c) => blockedSet.has(c));
    stops.push(to);
    const isBowl = board.bowls.includes(to) && !eaten.has(to);
    if (isBowl) eaten.add(to);
    ate.push(isBowl);
  }
  return { stops, eaten, ate, pos: stops.at(-1)! };
}

export function runWon(board: Board, run: Run): boolean {
  return replay(board, run.cushions, run.dashes).eaten.size === board.bowls.length;
}

export function runOver(board: Board, run: Run): boolean {
  return !!run.quit || run.dashes.length >= board.budget || runWon(board, run);
}

/** The run in progress, if any. */
export function activeRun(state: State, board: Board): Run | null {
  const last = state.runs.at(-1);
  return last && !runOver(board, last) ? last : null;
}

export function statusOf(state: State, board: Board, maxTries: number): Status {
  if (state.runs.some((r) => runWon(board, r))) return "won";
  if (state.runs.length >= maxTries && !activeRun(state, board)) return "lost";
  return "playing";
}

export type DashProblem = "over" | "bump" | null;

/** Can the cat dash this way right now? A dash into a wall is refused for free. */
export function dashProblem(state: State, board: Board, maxTries: number, dir: Dir): DashProblem {
  if (statusOf(state, board, maxTries) !== "playing") return "over";
  const run = activeRun(state, board);
  const cushions = run ? run.cushions : state.draft;
  const pos = run ? replay(board, run.cushions, run.dashes).pos : board.cat;
  const blockedSet = new Set([...board.furniture, ...cushions]);
  return slide(pos, dir, (c) => blockedSet.has(c)) === pos ? "bump" : null;
}

/** Apply a dash: the first dash of a run starts it with the draft cushions. Returns a new state. */
export function dash(state: State, board: Board, maxTries: number, dir: Dir): State {
  if (dashProblem(state, board, maxTries, dir)) return state;
  const runs = state.runs.map((r) => ({ ...r, cushions: [...r.cushions], dashes: [...r.dashes] }));
  const run = activeRun({ ...state, runs }, board);
  if (run) run.dashes.push(dir);
  else runs.push({ cushions: [...state.draft], dashes: [dir] });
  return { runs, draft: [...state.draft] };
}

/** Call the cat back: end the run in progress. */
export function quit(state: State, board: Board): State {
  const runs = state.runs.map((r) => ({ ...r, cushions: [...r.cushions], dashes: [...r.dashes] }));
  const run = activeRun({ ...state, runs }, board);
  if (run) run.quit = true;
  return { runs, draft: [...state.draft] };
}

/** May a cushion go on this tile? */
export function canCushion(board: Board, c: number): boolean {
  return Number.isInteger(c) && c >= 0 && c < CELLS && !board.furniture.has(c) && c !== board.cat && !board.bowls.includes(c);
}

/** Attempts model: par in the first run is purrfect; each extra dash or run costs. */
export function scoreFor(run: number, dashes: number, par: number): number {
  return Math.max(40, 100 - 10 * Math.max(0, dashes - par) - 20 * (run - 1));
}

export function shareBody(state: State, board: Board): string {
  const rows = state.runs.map((run) => {
    const { ate } = replay(board, run.cushions, run.dashes);
    const marks = ate.map((a) => (a ? SHARE_EMOJI.hit : SHARE_EMOJI.near)).join("");
    return runWon(board, run) ? `${marks} ${PAW}` : `${marks}${SHARE_EMOJI.miss}`;
  });
  return [`Par ${board.par}`, ...rows].join("\n");
}

export function resultOf(state: State, board: Board, maxTries: number): CompleteResult | null {
  const outcome = statusOf(state, board, maxTries);
  if (outcome === "playing") return null;
  const tries = Math.min(maxTries, Math.max(1, state.runs.length));
  const share = shareBody(state, board);
  if (outcome === "lost") {
    const most = Math.max(0, ...state.runs.map((r) => replay(board, r.cushions, r.dashes).eaten.size));
    return { outcome, tries, shareBody: share, scoreLabel: `Out of runs · ${most}/${board.bowls.length} bowls`, score: 0, perfect: false };
  }
  const index = state.runs.findIndex((r) => runWon(board, r));
  const dashes = state.runs[index]!.dashes.length;
  const score = scoreFor(index + 1, dashes, board.par);
  const perfect = score === 100;
  const scoreLabel = `${dashes} dashes (par ${board.par}) · run ${index + 1}${perfect ? " · Purrfect!" : ""}`;
  return { outcome, tries: index + 1, shareBody: share, scoreLabel, score, perfect };
}

const isDir = (d: unknown): d is Dir => typeof d === "string" && (DIRS as readonly string[]).includes(d);

/** Sanitize state restored from the host. Replays every run so only legal ones survive. */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const s = saved as Partial<State> | null;
  const cushionsOk = (xs: unknown): xs is number[] =>
    Array.isArray(xs) && xs.length <= board.cushions && new Set(xs).size === xs.length && xs.every((c) => canCushion(board, c as number));
  let state: State = { runs: [], draft: cushionsOk(s?.draft) ? [...s.draft] : [] };
  const runs = Array.isArray(s?.runs) ? (s.runs as unknown[]) : [];
  for (const raw of runs.slice(0, maxTries)) {
    const r = raw as Partial<Run> | null;
    if (!r || !cushionsOk(r.cushions) || !Array.isArray(r.dashes) || !r.dashes.length || !r.dashes.every(isDir)) break;
    if (activeRun(state, board)) break; // runs only follow finished runs
    if (statusOf(state, board, maxTries) !== "playing") break;
    let next: State = { runs: state.runs, draft: [...r.cushions] };
    for (const d of r.dashes) {
      const after = dash(next, board, maxTries, d);
      if (after === next) break;
      next = after;
      if (!activeRun(next, board)) break;
    }
    if (next.runs.length !== state.runs.length + 1) break;
    if (r.quit) next = quit(next, board);
    state = { runs: next.runs, draft: state.draft };
  }
  return state;
}

/** The how-to-play demo room (not a real puzzle): two bowls, one cushion, par 4. */
export const DEMO: Puzzle = {
  cat: [0, 1],
  bowls: [[4, 0], [4, 3]],
  furniture: [[5, 2], [0, 5], [3, 0]],
  cushions: 1,
};
