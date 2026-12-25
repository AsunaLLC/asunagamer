/**
 * Purrcel rules. DOM-free: tests, bots, `pnpm assemble` and the game all use it.
 *
 * The payload is a cat bed (an irregular shape on a small grid) and a set of
 * pieces (3 to 5 squares each) whose squares add up to the bed exactly. The
 * player drags pieces onto the bed and taps them in the tray to turn them a
 * quarter turn (no flipping). Every time a piece is put down on the bed it
 * costs a move; taking one back off is free. There is no move limit: filling
 * the bed always earns points (`openSolveScore`), and fewer moves earn more. One
 * move per piece is par (Purrfect).
 *
 * A stuck player can ask for the answer (`giveUp`): the only way to lose.
 */
import type { CompleteResult } from "@purrhaps/sdk";
import { grade, openSolveScore } from "@purrhaps/play/grade";
import { GAVE_UP, parLabel } from "@purrhaps/play/labels";
import { openTries, shareMarks } from "@purrhaps/play/open";
import { SHARE_EMOJI } from "@purrhaps/theme";

export interface Puzzle {
  /** Rows of the bed: "#" is a square of the bed, "." is outside it. */
  bed: string[];
  /** Each piece as rows of "#" and ".", in the way it first lies in the tray. */
  pieces: string[][];
}

/** A square as [row, column]. */
export type Cell = readonly [number, number];
/** Where a piece lies on the bed: the top-left of its (turned) bounding box. */
export interface Spot {
  r: number;
  c: number;
}

export interface State {
  /** Quarter turns clockwise per piece (0..3). */
  turns: number[];
  /** Where each piece lies on the bed, or null while it is in the tray. */
  spots: (Spot | null)[];
  /** The piece put down by each move, in order. `movesUsed` counts the moves. */
  log: number[];
  /** Older moves folded out of a very long log. */
  before?: number;
  /** The player asked to see the answer. */
  gaveUp?: true;
}

export interface Board {
  rows: number;
  cols: number;
  /** Bed squares as r * cols + c. */
  bed: ReadonlySet<number>;
  /** Each piece's squares as it lies with no turns. */
  pieces: Cell[][];
  /** One move per piece. */
  par: number;
}

/** Most moves the saved log lists. Past it the oldest half fold into `State.before`, so play never stops. */
export const MAX_LOG = 400;
export const MIN_PIECES = 4;
export const MAX_PIECES = 9;
export const MIN_SIZE = 3;
export const MAX_SIZE = 5;
export const MAX_ROWS = 8;
export const MAX_COLS = 7;

// ---------------------------------------------------------------- shapes

/** Shift squares so the smallest row and column are 0, sorted row-major. */
export function normalize(cells: readonly Cell[]): Cell[] {
  const r0 = Math.min(...cells.map(([r]) => r));
  const c0 = Math.min(...cells.map(([, c]) => c));
  return cells.map(([r, c]) => [r - r0, c - c0] as Cell).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** A shape turned a quarter turn clockwise `turns` times. */
export function turned(cells: readonly Cell[], turns: number): Cell[] {
  let out: Cell[] = [...cells];
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) out = out.map(([r, c]) => [c, -r] as Cell);
  return normalize(out);
}

export const shapeKey = (cells: readonly Cell[]) => cells.map(([r, c]) => `${r},${c}`).join(" ");

/** The same shape under any turn (not mirrored): the smallest key of its four turns. */
export function canonicalKey(cells: readonly Cell[]): string {
  return [0, 1, 2, 3].map((t) => shapeKey(turned(cells, t))).sort()[0]!;
}

export function cellsOf(rows: readonly string[]): Cell[] {
  const out: Cell[] = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => ch === "#" && out.push([r, c])));
  return out;
}

export function size(cells: readonly Cell[]): { rows: number; cols: number } {
  return { rows: Math.max(...cells.map(([r]) => r)) + 1, cols: Math.max(...cells.map(([, c]) => c)) + 1 };
}

/** Squares joined edge to edge into one piece. */
export function connected(cells: readonly Cell[]): boolean {
  if (cells.length === 0) return false;
  const keys = new Set(cells.map(([r, c]) => `${r},${c}`));
  const seen = new Set<string>([`${cells[0]![0]},${cells[0]![1]}`]);
  const stack: Cell[] = [cells[0]!];
  while (stack.length) {
    const [r, c] = stack.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const k = `${r + dr},${c + dc}`;
      if (keys.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([r + dr, c + dc]);
      }
    }
  }
  return seen.size === keys.size;
}

// ---------------------------------------------------------------- puzzle

const isRows = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.every((row) => typeof row === "string" && /^[#.]+$/.test(row));

/** Why a payload is unusable, or null. Checks shape only; `parsePuzzle` also checks it can be filled. */
export function puzzleProblem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return "puzzle must be an object";
  const p = raw as Record<string, unknown>;
  if (!isRows(p.bed)) return "bed must be rows of # and .";
  const bed = p.bed;
  if (bed.length > MAX_ROWS) return `bed has more than ${MAX_ROWS} rows`;
  if (bed.some((row) => row.length !== bed[0]!.length)) return "bed rows must all be the same length";
  if (bed[0]!.length > MAX_COLS) return `bed is wider than ${MAX_COLS} squares`;
  const bedCells = cellsOf(bed);
  if (!connected(bedCells)) return "bed must be one connected shape";
  if (!bed[0]!.includes("#") || !bed.at(-1)!.includes("#") || !bed.some((row) => row.startsWith("#")) || !bed.some((row) => row.endsWith("#")))
    return "bed has an empty border row or column";
  if (!Array.isArray(p.pieces)) return "pieces must be a list";
  if (p.pieces.length < MIN_PIECES || p.pieces.length > MAX_PIECES) return `there must be ${MIN_PIECES} to ${MAX_PIECES} pieces`;
  let area = 0;
  for (const [i, piece] of p.pieces.entries()) {
    if (!isRows(piece)) return `piece ${i + 1} must be rows of # and .`;
    if (piece.some((row) => row.length !== piece[0]!.length)) return `piece ${i + 1} rows must all be the same length`;
    const cells = cellsOf(piece);
    if (cells.length < MIN_SIZE || cells.length > MAX_SIZE) return `piece ${i + 1} must have ${MIN_SIZE} to ${MAX_SIZE} squares`;
    if (!connected(cells)) return `piece ${i + 1} must be one connected shape`;
    const { rows, cols } = size(cells);
    if (rows !== piece.length || cols !== piece[0]!.length) return `piece ${i + 1} has an empty border row or column`;
    area += cells.length;
  }
  if (area !== bedCells.length) return `pieces cover ${area} squares but the bed has ${bedCells.length}`;
  return null;
}

export function boardOf(p: Puzzle): Board {
  const rows = p.bed.length;
  const cols = p.bed[0]!.length;
  return {
    rows,
    cols,
    bed: new Set(cellsOf(p.bed).map(([r, c]) => r * cols + c)),
    pieces: p.pieces.map((rowsOf) => normalize(cellsOf(rowsOf))),
    par: p.pieces.length,
  };
}

// ---------------------------------------------------------------- placing

/** Bed squares a piece covers at `spot` with `turn`, or null if any square falls outside the bed. */
export function coverAt(board: Board, piece: number, turn: number, spot: Spot): number[] | null {
  const out: number[] = [];
  for (const [r, c] of turned(board.pieces[piece]!, turn)) {
    const rr = r + spot.r;
    const cc = c + spot.c;
    if (rr < 0 || cc < 0 || rr >= board.rows || cc >= board.cols) return null;
    const i = rr * board.cols + cc;
    if (!board.bed.has(i)) return null;
    out.push(i);
  }
  return out;
}

/** Which piece covers each bed square (pieces in the tray cover nothing). */
export function occupancy(board: Board, state: State, except = -1): Map<number, number> {
  const out = new Map<number, number>();
  state.spots.forEach((spot, i) => {
    if (!spot || i === except) return;
    for (const sq of coverAt(board, i, state.turns[i] ?? 0, spot) ?? []) out.set(sq, i);
  });
  return out;
}

/** Can `piece` (turned as it is now) lie at `spot` without leaving the bed or covering another piece? */
export function fits(board: Board, state: State, piece: number, spot: Spot, turn = state.turns[piece] ?? 0): boolean {
  const cover = coverAt(board, piece, turn, spot);
  if (!cover) return false;
  const taken = occupancy(board, state, piece);
  return cover.every((sq) => !taken.has(sq));
}

export type Status = "playing" | "won" | "lost";

/** Won once the bed is full, lost only if the player gave up, else still playing. */
export function statusOf(_board: Board, state: State): Status {
  if (state.gaveUp) return "lost";
  if (state.spots.every((s) => s !== null)) return "won";
  return "playing";
}

/** Every put-down so far, folded ones included. */
export const movesUsed = (state: State): number => (state.before ?? 0) + state.log.length;

export const newState = (board: Board): State => ({
  turns: board.pieces.map(() => 0),
  spots: board.pieces.map(() => null),
  log: [],
});

const clone = (s: State): State => ({ ...s, turns: [...s.turns], spots: s.spots.map((x) => (x ? { ...x } : null)), log: [...s.log] });

/** Fold the oldest moves of a very long log into `before`, keeping the ones whose piece still lies where they put it. */
function fold(state: State): State {
  if (state.log.length <= MAX_LOG) return state;
  const kept = keptMoves(state);
  const recent = state.log.length - MAX_LOG / 2;
  const log = state.log.filter((_, i) => i >= recent || kept[i]);
  return { ...state, log, before: movesUsed(state) - log.length };
}

/**
 * Put `piece` down at `spot`: one move. Returns the new state, or null when it
 * can't go there, the game is over, or the piece is already there (no cost).
 */
export function place(board: Board, state: State, piece: number, spot: Spot): State | null {
  if (statusOf(board, state) !== "playing") return null;
  const was = state.spots[piece];
  if (was && was.r === spot.r && was.c === spot.c) return null;
  if (!fits(board, state, piece, spot)) return null;
  const next = clone(state);
  next.spots[piece] = { r: spot.r, c: spot.c };
  next.log.push(piece);
  return fold(next);
}

/** Take a piece off the bed, back to the tray: free. */
export function lift(board: Board, state: State, piece: number): State | null {
  if (statusOf(board, state) !== "playing" || !state.spots[piece]) return null;
  const next = clone(state);
  next.spots[piece] = null;
  return next;
}

/** Turn a piece in the tray a quarter turn clockwise: free. Pieces on the bed don't turn. */
export function turn(board: Board, state: State, piece: number): State | null {
  if (statusOf(board, state) !== "playing" || state.spots[piece] || piece < 0 || piece >= board.pieces.length) return null;
  const next = clone(state);
  next.turns[piece] = ((next.turns[piece] ?? 0) + 1) % 4;
  return next;
}

/** Ask for the answer: the puzzle ends unsolved. */
export function giveUp(board: Board, state: State): State {
  return statusOf(board, state) === "playing" ? { ...state, gaveUp: true } : state;
}

/** Saved state from the host, checked square by square. Anything wrong falls back to a fresh board. */
export function restoreState(saved: unknown, board: Board): State {
  const fresh = newState(board);
  if (typeof saved !== "object" || saved === null) return fresh;
  const s = saved as Record<string, unknown>;
  const n = board.pieces.length;
  if (!Array.isArray(s.turns) || !Array.isArray(s.spots) || !Array.isArray(s.log)) return fresh;
  if (s.turns.length !== n || s.spots.length !== n) return fresh;
  const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  if (!s.turns.every((t) => int(t, 0, 3))) return fresh;
  if (!s.log.every((p) => int(p, 0, n - 1))) return fresh;
  const state: State = { turns: [...(s.turns as number[])], spots: board.pieces.map(() => null), log: [...(s.log as number[])] };
  if (int(s.before, 1, Number.MAX_SAFE_INTEGER)) state.before = s.before;
  for (const [i, spot] of s.spots.entries()) {
    if (spot === null) continue;
    if (typeof spot !== "object" || !int((spot as Spot).r, -MAX_ROWS, MAX_ROWS) || !int((spot as Spot).c, -MAX_COLS, MAX_COLS)) return fresh;
    const at = { r: (spot as Spot).r, c: (spot as Spot).c };
    if (!fits(board, state, i, at)) return fresh;
    state.spots[i] = at;
  }
  const folded = fold(state);
  return s.gaveUp === true ? giveUp(board, folded) : folded;
}

// ---------------------------------------------------------------- result

/** For each move in the log: did that put-down stay (the piece's last move, and it's still on the bed)? */
export function keptMoves(state: State): boolean[] {
  const last = new Map(state.log.map((piece, i) => [piece, i]));
  return state.log.map((piece, i) => state.spots[piece] !== null && last.get(piece) === i);
}

/** Spoiler-free card: one mark per move, showing which put-downs stayed (none do once the player gives up). */
export function shareBody(board: Board, state: State): string {
  const won = statusOf(board, state) === "won";
  const folded = Array<boolean>(state.before ?? 0).fill(false);
  const marks = shareMarks([...folded, ...keptMoves(state)].map((kept) => (won && kept ? SHARE_EMOJI.hit : SHARE_EMOJI.miss)));
  const wasted = movesUsed(state) - board.par;
  if (!won) return `${marks}\nThe cat bed still has gaps in it.`.trimStart();
  const line = wasted <= 0 ? "Every piece went straight in. Snug as a sleeping cat." : `Tucked in with ${wasted} extra move${wasted === 1 ? "" : "s"}.`;
  return `${marks}\n${line}`;
}

/** The shared open-ended curve: one move per piece is the fewest, and one or two extra are both really possible. */
export function scoreFor(board: Board, used: number): number {
  return openSolveScore(true, used, [board.par, board.par + 1, board.par + 2]);
}

/** The result once the bed is full or the player gave up; null while they play. */
export function resultOf(board: Board, state: State): CompleteResult | null {
  const status = statusOf(board, state);
  if (status === "playing") return null;
  const used = movesUsed(state);
  return {
    ...grade({ score: status === "won" ? scoreFor(board, used) : 0 }),
    tries: openTries(used),
    scoreLabel: status === "won" ? parLabel(used, ["move", "moves"], board.par) : GAVE_UP,
    shareBody: shareBody(board, state),
  };
}
