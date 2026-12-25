/**
 * Pure rules for Slippurry. No DOM here, so it is easy to test.
 *
 * A 7×7 room. The cat sits on one tile; food bowls sit on others; furniture
 * blocks tiles. With the zoomies the cat can only dash: it runs in a straight
 * line until the next tile is furniture, a cushion or the wall. It eats a
 * bowl only by stopping on it. Before a run the player places a few
 * cushions on empty floor to make new stopping points; once the first dash
 * of a run is made, they're fixed. Eat every bowl within one run.
 *
 * There is no limit on dashes or runs. A run ends when it eats every bowl or
 * the player calls the cat back, which puts the cat at its start with every
 * bowl full and lets the cushions move again. Every dash in every run counts
 * towards one total, and every solve earns points (`openSolveScore`). The
 * score follows the dash counts real runs have (`realLengths`: one run, any
 * cushion placement, never the same spot with the same bowls eaten twice):
 * the fewest is Purrfect, the next two real counts Great, and it eases down
 * from there.
 *
 * A stuck player can ask for the answer (`giveUp`): the only way to lose.
 * Until then a room with bowls left is simply unfinished.
 *
 * Every room is checked by the solver (`solve`): it must be possible, it must
 * be impossible without cushions (so placing them is the puzzle), and its par
 * must be long enough to need planning.
 */
import { grade, openSolveScore } from "@purrhaps/play/grade";
import { GAVE_UP, parLabel } from "@purrhaps/play/labels";
import { openTries } from "@purrhaps/play/open";
import { movesLeftTable, routeLengths } from "@purrhaps/play/routes";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const SIZE = 7;
export const CELLS = SIZE * SIZE;
/** How far past par the route search looks, and the bots' patience in one run. Never a limit on the player. */
export const SLACK = 3;
export const MIN_PAR = 5;
export const MAX_PAR = 12;
/** Most runs the saved log lists. Past it the oldest are dropped and counted in `State.dropped` and `State.spent`. */
export const MAX_RUNS = 40;
/** Most dashes one run lists. Past it they fold into the shortest way to the same spot, counted in `Run.folded`. */
export const MAX_DASHES = 100;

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
  /** How far the route search looks (par + SLACK), and the bots' patience in one run. Not a limit on dashes. */
  budget: number;
  /** The dash counts real runs have, fewest first (up to three, up to `budget`): the score's rungs. */
  lengths: number[];
  /** One cushion placement and dash list that makes par. */
  solution: { cushions: number[]; dashes: Dir[] };
}

export interface Run {
  cushions: number[];
  dashes: Dir[];
  /** Dashes made in this run that `dashes` no longer lists (see MAX_DASHES). */
  folded?: number;
  /** The player called the cat back before it had eaten every bowl. */
  quit?: boolean;
}

export interface State {
  /** The latest runs, oldest first. Only the last one can be in progress or won. */
  runs: Run[];
  /** Cushions placed for the next run, before its first dash. */
  draft: number[];
  /** How many older runs the log no longer lists, and the dashes they took. */
  dropped?: number;
  spent?: number;
  /** The player asked to see the answer. */
  gaveUp?: true;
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

/** Fewest dashes to a cat position and set of eaten bowls that is `there`, and how. Null if impossible (or past `limit`). */
function shortestTo(room: Room, cushions: readonly number[], limit: number, there: (pos: number, mask: number) => boolean): Dir[] | null {
  if (there(room.cat, 0)) return [];
  const blockedSet = new Set([...room.furniture, ...cushions]);
  const blocked = (c: number) => blockedSet.has(c);
  const bowlIndex = new Map(room.bowls.map((b, i) => [b, i]));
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
        if (there(to, m)) {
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

/** Fewest dashes to eat every bowl with these cushions, and how. Null if impossible (or past `limit`). */
export function shortest(room: Room, cushions: readonly number[], limit = 40): Dir[] | null {
  const full = (1 << room.bowls.length) - 1;
  return shortestTo(room, cushions, limit, (_, mask) => mask === full);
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

/**
 * One run with these cushions as a route graph. A position is the cat's tile
 * and the bowls it has eaten: `tile * 64 + mask`.
 */
function runGraph(room: Room, cushions: readonly number[]) {
  const blockedSet = new Set([...room.furniture, ...cushions]);
  const blocked = (c: number) => blockedSet.has(c);
  const bowlIndex = new Map(room.bowls.map((b, i) => [b, i]));
  const full = (1 << room.bowls.length) - 1;
  const moves = new Map<number, number[]>();
  return {
    start: room.cat * 64,
    key: String,
    next(k: number): number[] {
      let out = moves.get(k);
      if (out) return out;
      out = [];
      const pos = Math.floor(k / 64);
      const mask = k % 64;
      for (const d of DIRS) {
        const to = slide(pos, d, blocked);
        if (to === pos) continue;
        const b = bowlIndex.get(to);
        out.push(to * 64 + (b === undefined ? mask : mask | (1 << b)));
      }
      moves.set(k, out);
      return out;
    },
    solved: (k: number) => k % 64 === full,
  };
}

/**
 * The dash counts real runs have, fewest first: up to three, up to `budget`.
 * A real run is one run, with any placement of up to `cushions` cushions,
 * whose dashes never bring the cat back to a tile with the same bowls eaten
 * and end on the last bowl. `best` is par's run (from `solve`): its placement
 * goes first, so the search can stop as soon as par, par + 1 and par + 2 are in.
 */
export function realLengths(room: Room, cushions: number, budget: number, best: { cushions: number[]; dashes: Dir[] }): number[] {
  const par = best.dashes.length;
  const found = new Set<number>();
  const free = freeTiles(room);
  const first = best.cushions.join();
  function* placements() {
    yield best.cushions;
    for (let k = 0; k <= cushions; k++) for (const placed of combos(free, k)) if (placed.join() !== first) yield placed;
  }
  for (const placed of placements()) {
    const top = [...found].sort((a, b) => a - b).slice(0, 3);
    if (top.length === 3 && top[2] === par + 2) break;
    // Only a count under the third one found can still make the top three.
    const max = top.length === 3 ? top[2]! - 1 : budget;
    if (!shortest(room, placed, max)) continue;
    const graph = runGraph(room, placed);
    for (const n of routeLengths({ ...graph, movesLeft: movesLeftTable(graph) }, max)) found.add(n);
  }
  return [...found].sort((a, b) => a - b).slice(0, 3);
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

/** The puzzle as the game uses it, with par and the real dash counts from the solver. Assumes a valid puzzle. */
export function boardOf(p: Puzzle): Board {
  const cached = boards.get(p);
  if (cached) return cached;
  const room = roomOf(p);
  const solution = solve(room, p.cushions)!;
  const par = solution.dashes.length;
  const budget = par + SLACK;
  const board = { ...room, cushions: p.cushions, par, budget, lengths: realLengths(room, p.cushions, budget, solution), solution };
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
  return !!run.quit || runWon(board, run);
}

/** Dashes made in a run, folded ones included. */
export function runDashes(run: Run): number {
  return (run.folded ?? 0) + run.dashes.length;
}

/** Every dash made, in every run. */
export function totalDashes(state: State): number {
  return state.runs.reduce((n, r) => n + runDashes(r), state.spent ?? 0);
}

/** The run in progress, if any. */
export function activeRun(state: State, board: Board): Run | null {
  const last = state.runs.at(-1);
  return last && !state.gaveUp && !runOver(board, last) ? last : null;
}

/** Won once a run ate every bowl, lost only if the player gave up, else still playing. */
export function statusOf(state: State, board: Board): Status {
  if (state.gaveUp) return "lost";
  const last = state.runs.at(-1);
  return last && runWon(board, last) ? "won" : "playing";
}

/** May the player start a new run (and move cushions for it)? */
export function canStartRun(state: State, board: Board): boolean {
  return statusOf(state, board) === "playing" && !activeRun(state, board);
}

export type DashProblem = "over" | "bump" | null;

/** Can the cat dash this way right now? A dash into a wall is refused for free. */
export function dashProblem(state: State, board: Board, dir: Dir): DashProblem {
  const run = activeRun(state, board);
  if (!run && statusOf(state, board) !== "playing") return "over";
  const cushions = run ? run.cushions : state.draft;
  const pos = run ? replay(board, run.cushions, run.dashes).pos : board.cat;
  const blockedSet = new Set([...board.furniture, ...cushions]);
  return slide(pos, dir, (c) => blockedSet.has(c)) === pos ? "bump" : null;
}

/** Keep a very long run short: list the shortest way to the same tile with the same bowls eaten, and count the rest. */
function foldRun(board: Board, run: Run): Run {
  if (run.dashes.length <= MAX_DASHES || runWon(board, run)) return run;
  const { pos, eaten } = replay(board, run.cushions, run.dashes);
  const mask = board.bowls.reduce((m, b, i) => (eaten.has(b) ? m | (1 << i) : m), 0);
  const dashes = shortestTo(board, run.cushions, run.dashes.length, (p, m) => p === pos && m === mask) ?? run.dashes;
  return { ...run, dashes, folded: runDashes(run) - dashes.length };
}

/** Add a run to the log, dropping the oldest past MAX_RUNS. Every dash stays counted. */
function addRun(state: State, run: Run): State {
  const runs = [...state.runs, run];
  const old = runs.splice(0, Math.max(0, runs.length - MAX_RUNS));
  if (!old.length) return { ...state, runs };
  return {
    ...state,
    runs,
    dropped: (state.dropped ?? 0) + old.length,
    spent: old.reduce((n, r) => n + runDashes(r), state.spent ?? 0),
  };
}

const withLast = (state: State, run: Run): State => ({ ...state, runs: [...state.runs.slice(0, -1), run] });

/** Apply a dash: the first dash of a run starts it with the draft cushions. Returns a new state. */
export function dash(state: State, board: Board, dir: Dir): State {
  if (dashProblem(state, board, dir)) return state;
  const run = activeRun(state, board);
  if (!run) return addRun(state, { cushions: [...state.draft], dashes: [dir] });
  return withLast(state, foldRun(board, { ...run, dashes: [...run.dashes, dir] }));
}

/** Call the cat back: end the run in progress. */
export function quit(state: State, board: Board): State {
  const run = activeRun(state, board);
  return run ? withLast(state, { ...run, quit: true }) : state;
}

/** Ask for the answer: the puzzle ends unsolved. */
export function giveUp(state: State, board: Board): State {
  return statusOf(state, board) === "playing" ? { ...state, gaveUp: true } : state;
}

/** May a cushion go on this tile? */
export function canCushion(board: Board, c: number): boolean {
  return Number.isInteger(c) && c >= 0 && c < CELLS && !board.furniture.has(c) && c !== board.cat && !board.bowls.includes(c);
}

/** The shared open-ended curve on this room's real dash counts. */
export function scoreFor(dashes: number, board: Pick<Board, "lengths">): number {
  return openSolveScore(true, dashes, board.lengths);
}

/** Most runs a share card draws, and most dashes in each, so it always fits. */
const SHARE_RUNS = 5;
const SHARE_DASHES = 15;

/** Spoiler-free card: the last few runs, one mark per dash, purple where the cat ate a bowl. */
export function shareBody(state: State, board: Board): string {
  const shown = state.runs.slice(-SHARE_RUNS);
  const earlier = (state.dropped ?? 0) + state.runs.length - shown.length;
  const rows = shown.map((run) => {
    const { ate } = replay(board, run.cushions, run.dashes);
    const marks = ate.slice(-SHARE_DASHES).map((a) => (a ? SHARE_EMOJI.hit : SHARE_EMOJI.near)).join("");
    const cut = runDashes(run) > SHARE_DASHES ? "…" : "";
    return `${cut}${marks}${runWon(board, run) ? ` ${PAW}` : SHARE_EMOJI.miss}`;
  });
  if (earlier > 0) rows.unshift(`${earlier} earlier ${earlier === 1 ? "run" : "runs"}, then`);
  return [state.gaveUp ? "The cat is still zooming around the room" : `Purrfect in ${board.par}`, ...rows].join("\n");
}

/** The result once a run ate every bowl or the player gave up; null while they play. */
export function resultOf(state: State, board: Board): CompleteResult | null {
  const status = statusOf(state, board);
  if (status === "playing") return null;
  const dashes = totalDashes(state);
  return {
    ...grade({ score: status === "won" ? scoreFor(dashes, board) : 0 }),
    tries: openTries(dashes),
    scoreLabel: status === "won" ? parLabel(dashes, ["dash", "dashes"], board.par) : GAVE_UP,
    shareBody: shareBody(state, board),
  };
}

const isDir = (d: unknown): d is Dir => typeof d === "string" && (DIRS as readonly string[]).includes(d);
const isCount = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) > 0;

function cushionsOk(xs: unknown, board: Board): xs is number[] {
  return Array.isArray(xs) && xs.length <= board.cushions && new Set(xs).size === xs.length && xs.every((c) => canCushion(board, c as number));
}

/** One saved run, replayed: its dashes up to the first that bumps or the one that eats the last bowl. */
function restoreRun(raw: unknown, board: Board): Run | null {
  const r = raw as Partial<Run> | null;
  if (!r || !cushionsOk(r.cushions, board) || !Array.isArray(r.dashes) || !r.dashes.every(isDir)) return null;
  const { stops, eaten, ate } = replay(board, r.cushions, r.dashes);
  let end = stops.findIndex((c, i) => i > 0 && c === stops[i - 1]) - 1;
  if (end < 0) end = r.dashes.length;
  if (eaten.size === board.bowls.length) end = Math.min(end, ate.lastIndexOf(true) + 1);
  const run: Run = { cushions: [...r.cushions], dashes: r.dashes.slice(0, end), ...(isCount(r.folded) ? { folded: r.folded } : {}) };
  if (!runDashes(run)) return null;
  return r.quit === true && !runWon(board, run) ? { ...run, quit: true } : run;
}

/**
 * Sanitize state restored from the host. Replays every run, so only legal ones
 * survive. Boards from before runs were open-ended carry on: a run then could
 * end at its dash limit unmarked, so one with a run after it was called back,
 * and the last one just goes on.
 */
export function restoreState(saved: unknown, board: Board): State {
  const s = saved as Partial<State> | null;
  let state: State = { runs: [], draft: cushionsOk(s?.draft, board) ? [...s.draft] : [] };
  if (isCount(s?.dropped) && isCount(s.spent)) state = { ...state, dropped: s.dropped, spent: s.spent };
  for (const raw of Array.isArray(s?.runs) ? (s.runs as unknown[]) : []) {
    const run = restoreRun(raw, board);
    if (!run || statusOf(state, board) !== "playing") break; // none follow a win
    state = addRun(quit(state, board), foldRun(board, run));
  }
  return s?.gaveUp === true ? giveUp(state, board) : state;
}

/** The how-to-play demo room (not a real puzzle): two bowls, one cushion, par 4. */
export const DEMO: Puzzle = {
  cat: [0, 1],
  bowls: [[4, 0], [4, 3]],
  furniture: [[5, 2], [0, 5], [3, 0]],
  cushions: 1,
};
