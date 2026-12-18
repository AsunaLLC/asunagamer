/**
 * Pure rules for Purrojection. No DOM here, so it is easy to test.
 *
 * Mewtex built a fort of boxes on a 4×4 rug: each square holds a stack of 0–4
 * boxes. The player gets three views for free: the shadow from the front (the
 * tallest stack in each column), the shadow from the side (the tallest in each
 * row), the footprint from above (which squares have any boxes) and the total
 * number of boxes. Many forts fit those. To pin it down the player can shine a
 * lamp along one row or column (a paw) and see every stack on it. Building the right fort wins; a wrong build costs a paw and
 * says nothing more. Builds that don't fit the views are refused for free.
 *
 * Design note (difficulty.test.ts): wrong builds once said how many stacks were
 * right. Guess-and-check then won 98% without a single peek (the Tip the Scale
 * lesson), so a wrong build now only says "wrong".
 *
 * Every fort is checked by `fortsFitting`: more than one fort must fit the free
 * views (so it needs thinking), and par is how many paws a careful player needs
 * (`parOf`, a minimax over peeks). The player gets exactly par to spend
 * (`pawsFor`), so lamps must be chosen, not lit at random.
 */
import { OUT_OF_PAWS, parLabel } from "@purrhaps/play/labels";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import type { CompleteResult } from "@purrhaps/sdk";

export const SIZE = 4;
export const CELLS = SIZE * SIZE;
export const MAX_HEIGHT = 4;
/** Forts with more candidates than this are too open for a daily puzzle. */
export const MAX_CANDIDATES = 3000;
/** Daily forts: enough forts fit to need thought, not so many it is a slog. */
export const MIN_FITS = 40;
export const MAX_FITS = 1500;
export const MIN_PAR = 2;
export const MAX_PAR = 3;
/** Lines a lamp can shine along: rows 0–3 (back to front), then columns 4–7 (left to right). */
export const LINES = 2 * SIZE;
export function lineCells(line: number): number[] {
  return line < SIZE ? Array.from({ length: SIZE }, (_, c) => line * SIZE + c) : Array.from({ length: SIZE }, (_, r) => r * SIZE + (line - SIZE));
}

/** The payload: the hidden fort, row by row from the back; row 4 faces the front. */
export interface Puzzle {
  fort: number[][];
}

export interface Board {
  heights: number[];
  front: number[];
  side: number[];
  footprint: boolean[];
  total: number;
  /** Every fort that fits the free views (cell heights). */
  candidates: number[][];
  par: number;
}

/** `peek` is a line (see `lineCells`). */
export type Move = { peek: number } | { build: number[] };

export interface State {
  moves: Move[];
  /** The fort being set up (0 = not set yet on a footprint square). Saved so a reload keeps it. */
  draft?: number[];
}

export type Status = "playing" | "won" | "lost";

export const rowOf = (c: number) => Math.floor(c / SIZE);
export const colOf = (c: number) => c % SIZE;

export function views(heights: readonly number[]) {
  const front = Array.from({ length: SIZE }, (_, c) => Math.max(...Array.from({ length: SIZE }, (_, r) => heights[r * SIZE + c]!)));
  const side = Array.from({ length: SIZE }, (_, r) => Math.max(...heights.slice(r * SIZE, r * SIZE + SIZE)));
  const footprint = heights.map((h) => h > 0);
  const total = heights.reduce((a, b) => a + b, 0);
  return { front, side, footprint, total };
}

/** Every fort with these shadows, footprint and total. Stops after `cap` (then returns null). */
export function fortsFitting(front: readonly number[], side: readonly number[], footprint: readonly boolean[], total: number, cap = MAX_CANDIDATES): number[][] | null {
  const out: number[][] = [];
  const h = Array<number>(CELLS).fill(0);
  const colMax = Array<number>(SIZE).fill(0);
  // Most boxes the cells from i on can still hold.
  const room = Array<number>(CELLS + 1).fill(0);
  for (let i = CELLS - 1; i >= 0; i--) room[i] = room[i + 1]! + (footprint[i] ? Math.min(side[rowOf(i)]!, front[colOf(i)]!) : 0);
  let overflow = false;
  function go(i: number, sum: number) {
    if (overflow) return;
    if (sum > total || sum + room[i]! < total) return;
    if (i === CELLS) {
      if (sum === total && colMax.every((m, c) => m === front[c])) {
        out.push([...h]);
        if (out.length > cap) overflow = true;
      }
      return;
    }
    const r = rowOf(i);
    const c = colOf(i);
    const top = footprint[i] ? Math.min(side[r]!, front[c]!) : 0;
    const bottom = footprint[i] ? 1 : 0;
    for (let v = bottom; v <= top; v++) {
      h[i] = v;
      const was = colMax[c]!;
      colMax[c] = Math.max(was, v);
      // A row is finished at its last cell: its tallest stack must match the side shadow.
      const rowDone = c === SIZE - 1;
      if (!rowDone || Math.max(...h.slice(r * SIZE, r * SIZE + SIZE)) === side[r]) go(i + 1, sum + v);
      colMax[c] = was;
    }
    h[i] = 0;
  }
  go(0, 0);
  return overflow ? null : out;
}

/** How many stacks a build gets right. Empty squares don't count: the footprint gives them away. */
export function rightStacks(build: readonly number[], heights: readonly number[]): number {
  return heights.filter((h, i) => h > 0 && build[i] === h).length;
}

/** The candidates still possible after these moves. */
export function remaining(candidates: readonly number[][], moves: readonly Move[], heights: readonly number[]): number[][] {
  const same = (a: readonly number[], b: readonly number[]) => a.every((h, i) => h === b[i]);
  return candidates.filter((f) =>
    moves.every((m) => ("peek" in m ? lineCells(m.peek).every((c) => f[c] === heights[c]) : same(m.build, f) === same(m.build, heights))),
  );
}

/**
 * Paws a careful player needs in the worst case: exact minimax over lamp peeks
 * and builds (a build that is right is free; a wrong one costs a paw and rules
 * out only itself). Iterative deepening, up to `limit`.
 */
export function parOf(candidates: readonly number[][], limit = 5): number {
  const index = new Map(candidates.map((f, i) => [f, i]));
  const memo = new Map<string, boolean>();
  function within(set: readonly number[][], d: number): boolean {
    // Guessing builds one by one wins when there are at most d + 1 forts.
    if (set.length <= d + 1) return true;
    if (d <= 0) return false;
    const key = `${d}:${set.map((f) => index.get(f)).join(",")}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const splits = Array.from({ length: LINES }, (_, line) => {
      const cells = lineCells(line);
      const groups = new Map<string, number[][]>();
      for (const f of set) {
        const k = cells.map((c) => f[c]).join("");
        const g = groups.get(k);
        if (g) g.push(f);
        else groups.set(k, [f]);
      }
      return [...groups.values()];
    })
      .filter((g) => g.length > 1)
      .sort((x, y) => Math.max(...x.map((g) => g.length)) - Math.max(...y.map((g) => g.length)));
    const ok = splits.some((groups) => groups.every((g) => within(g, d - 1)));
    memo.set(key, ok);
    return ok;
  }
  for (let d = 0; d < limit; d++) if (within(candidates, d)) return d;
  return limit;
}

function shapeProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const fort = (p as Puzzle).fort;
  if (!Array.isArray(fort) || fort.length !== SIZE) return `fort must be ${SIZE} rows`;
  for (const row of fort as unknown[]) {
    if (!Array.isArray(row) || row.length !== SIZE || !row.every((h) => Number.isInteger(h) && h >= 0 && h <= MAX_HEIGHT)) {
      return `each row must be ${SIZE} stacks of 0–${MAX_HEIGHT} boxes`;
    }
  }
  return null;
}

/** Why a payload is unusable, or null. Enumerates the forts that fit, so it is a little slow. */
export function puzzleProblem(p: unknown): string | null {
  const shape = shapeProblem(p);
  if (shape) return shape;
  const heights = (p as Puzzle).fort.flat();
  const stacks = heights.filter((h) => h > 0).length;
  if (stacks < 7 || stacks > 13) return "the fort must have 7–13 stacks";
  const v = views(heights);
  const fits = fortsFitting(v.front, v.side, v.footprint, v.total);
  if (!fits) return "too many forts fit the views; add or move boxes";
  if (fits.length < MIN_FITS || fits.length > MAX_FITS) return `${MIN_FITS}–${MAX_FITS} forts must fit the free views (${fits.length} do)`;
  const par = parOf(fits);
  if (par < MIN_PAR || par > MAX_PAR) return `par must be ${MIN_PAR}–${MAX_PAR} paws (it is ${par})`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

const boards = new WeakMap<Puzzle, Board>();

export function boardOf(p: Puzzle): Board {
  const hit = boards.get(p);
  if (hit) return hit;
  const heights = p.fort.flat();
  const v = views(heights);
  const candidates = fortsFitting(v.front, v.side, v.footprint, v.total) ?? [heights];
  const board = { heights, ...v, candidates, par: parOf(candidates) };
  boards.set(p, board);
  return board;
}

/** Lines lit so far, and the stacks they showed. */
export function litLines(state: State): Set<number> {
  return new Set(state.moves.filter((m): m is { peek: number } => "peek" in m).map((m) => m.peek));
}

export function seenCells(state: State): Set<number> {
  return new Set([...litLines(state)].flatMap(lineCells));
}

export const solvedBy = (state: State, board: Board) =>
  state.moves.some((m) => "build" in m && m.build.every((h, i) => h === board.heights[i]));

/** Paws spent: every peek, and every wrong build. */
export function pawsSpent(state: State, board: Board): number {
  return state.moves.filter((m) => "peek" in m || !m.build.every((h, i) => h === board.heights[i])).length;
}

/**
 * Paws for this fort: Mewtex's par, plus the one the winning build stands on
 * (a right build is free, so spending par + 1 is the loss). No slack: lamps lit
 * at random run out. Never more than the game's maximum.
 */
export function pawsFor(board: Board, maxTries: number): number {
  return Math.min(maxTries, board.par + 1);
}

export function statusOf(state: State, board: Board, maxTries: number): Status {
  if (solvedBy(state, board)) return "won";
  return pawsSpent(state, board) >= pawsFor(board, maxTries) ? "lost" : "playing";
}

export type BuildProblem = "over" | "size" | "footprint" | "front" | "side" | "total" | "peek" | "again" | null;

/** Why a build is refused (for free), or null. */
export function buildProblem(state: State, board: Board, maxTries: number, build: readonly number[]): BuildProblem {
  if (statusOf(state, board, maxTries) !== "playing") return "over";
  if (build.length !== CELLS || !build.every((h) => Number.isInteger(h) && h >= 0 && h <= MAX_HEIGHT)) return "size";
  if (build.some((h, i) => h > 0 !== board.footprint[i])) return "footprint";
  const v = views(build);
  if (v.front.some((h, c) => h !== board.front[c])) return "front";
  if (v.side.some((h, r) => h !== board.side[r])) return "side";
  if (v.total !== board.total) return "total";
  for (const c of seenCells(state)) if (build[c] !== board.heights[c]) return "peek";
  if (state.moves.some((m) => "build" in m && m.build.every((h, i) => h === build[i]))) return "again";
  return null;
}

export type PeekProblem = "over" | "line" | "lit" | "known" | null;

export function peekProblem(state: State, board: Board, maxTries: number, line: number): PeekProblem {
  if (statusOf(state, board, maxTries) !== "playing") return "over";
  if (!Number.isInteger(line) || line < 0 || line >= LINES) return "line";
  if (litLines(state).has(line)) return "lit";
  const seen = seenCells(state);
  if (lineCells(line).every((c) => seen.has(c) || !board.footprint[c])) return "known";
  return null;
}

export function apply(state: State, board: Board, maxTries: number, move: Move): State {
  const bad = "peek" in move ? peekProblem(state, board, maxTries, move.peek) : buildProblem(state, board, maxTries, move.build);
  if (bad) return state;
  const copy = "peek" in move ? { peek: move.peek } : { build: [...move.build] };
  return { moves: [...state.moves.map((m) => ("peek" in m ? { ...m } : { build: [...m.build] })), copy] };
}

/** Attempts model: par paws or fewer is Purrfect; the spare paw drops it to Good. */
export function scoreFor(spent: number, par: number): number {
  return Math.max(40, 100 - 35 * Math.max(0, spent - par));
}

export function shareBody(state: State, board: Board): string {
  const stacks = board.heights.filter((h) => h > 0).length;
  const marks = state.moves.map((m) => {
    if ("peek" in m) return SHARE_EMOJI.near;
    const right = rightStacks(m.build, board.heights);
    return right === stacks ? SHARE_EMOJI.hit : SHARE_EMOJI.miss;
  });
  return `${PAW} ${board.total} boxes, par ${board.par}\n${marks.join("")}`;
}

export function resultOf(state: State, board: Board, maxTries: number): CompleteResult | null {
  const outcome = statusOf(state, board, maxTries);
  if (outcome === "playing") return null;
  const spent = pawsSpent(state, board);
  const shareText = shareBody(state, board);
  if (outcome === "lost") {
    const stacks = board.heights.filter((h) => h > 0).length;
    const best = Math.max(0, ...state.moves.map((m) => ("build" in m ? rightStacks(m.build, board.heights) : 0)));
    return { outcome, tries: Math.min(maxTries, spent), shareBody: shareText, scoreLabel: OUT_OF_PAWS, score: 0, perfect: false };
  }
  const score = scoreFor(spent, board.par);
  const perfect = score === 100;
  const scoreLabel = parLabel(spent, ["paw", "paws"], board.par);
  return { outcome, tries: Math.min(maxTries, spent + 1), shareBody: shareText, scoreLabel, score, perfect };
}

export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const s = saved as Partial<State> | null;
  const raw = s?.moves;
  let state: State = { moves: [] };
  const d = s?.draft;
  const draft =
    Array.isArray(d) && d.length === CELLS && d.every((h, i) => Number.isInteger(h) && h >= 0 && h <= MAX_HEIGHT && (board.footprint[i] || h === 0))
      ? [...(d as number[])]
      : undefined;
  if (!Array.isArray(raw)) return draft ? { moves: [], draft } : state;
  for (const m of raw as unknown[]) {
    const move = m as Partial<{ peek: unknown; build: unknown }> | null;
    let next = state;
    if (move && typeof move.peek === "number") next = apply(state, board, maxTries, { peek: move.peek });
    else if (move && Array.isArray(move.build)) next = apply(state, board, maxTries, { build: move.build as number[] });
    if (next === state) break;
    state = next;
  }
  return draft ? { ...state, draft } : state;
}

/** The how-to-play demo fort (not a real puzzle). */
export const DEMO: Puzzle = {
  fort: [
    [0, 2, 1, 0],
    [1, 3, 0, 2],
    [2, 0, 1, 1],
    [0, 1, 2, 0],
  ],
};
