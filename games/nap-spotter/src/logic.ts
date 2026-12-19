/**
 * Pure rules for Nap Spotter. No DOM here, so it is easy to test.
 *
 * Mewtex furnished a 6x6 room and put cushions about. Two cats are napping on
 * two of the cushions. The player drops the lookout on a floor tile and looks
 * (a try): it says how many cats it can see, and the game shades every tile
 * it saw. Sight is the straight line from tile centre to tile centre, blocked
 * by any furniture it touches, even at a corner (`sight.ts`). When ready, the
 * player puts both cats on cushions and checks (a try). There is one check:
 * right wins, wrong loses.
 *
 * Par is Mewtex's minimax: the fewest tries (looks plus the check) that always
 * find the cats, however they are hidden. The player has par + 1 tries, so a
 * careful player always wins; finishing within par is Purrfect, using the
 * spare try is the slowest solve (Cleared). A wrong check is Knocked off with
 * no partial credit: a random check has one cat right about 30% of the time.
 *
 * Design notes (difficulty.test.ts): with two checks or fewer cushions, a
 * player who looks from any tile that still tells hidings apart made par
 * 80-90% of the time. One check (a wrong one ends the game, the Tip the Scale
 * lesson), 12-14 cushions (66-91 hidings) and the quality gate in
 * `content.ts` make the choice of look matter. What a lookout would see is
 * never previewed before the look (the Cat Scan lesson): the player has to
 * picture the sightlines.
 */
import { grade, solveScore } from "@purrhaps/play/grade";
import { OUT_OF_TRIES, parLabel } from "@purrhaps/play/labels";
import type { CompleteResult } from "@purrhaps/sdk";
import { PAW, SHARE_EMOJI } from "@purrhaps/theme";
import { allDistinct, answerTable, CELLS, cellAt, colOf, hidings, minimaxTries, rowOf, sightTable, SIZE } from "./sight";

export { CELLS, cellAt, colOf, rowOf, SIZE };

export const KINDS = ["sofa", "bed", "shelf", "table", "plant", "box"] as const;
export type Kind = (typeof KINDS)[number];

export interface Piece {
  kind: Kind;
  /** [row, col] tiles, row 0 at the top. */
  cells: [number, number][];
}

/** The payload. */
export interface Puzzle {
  furniture: Piece[];
  /** Where cats can nap: [row, col] floor tiles. */
  cushions: [number, number][];
  /** The two cushions with cats on them. */
  cats: [number, number][];
}

export const CATS = 2;
export const MIN_CUSHIONS = 12;
export const MAX_CUSHIONS = 14;
export const MIN_FURNITURE = 7;
export const MAX_FURNITURE = 16;
export const MAX_PIECE = 6;
export const MIN_PAR = 6;
export const MAX_PAR = 8;
/** Checks per puzzle: one. A wrong check ends the game. */
export const CHECKS = 1;
/** Tries beyond par. */
export const SPARE = 1;

export interface Board {
  blocked: boolean[];
  /** Furniture piece index per tile, or -1. */
  pieceAt: number[];
  sight: boolean[][];
  /** Tiles the lookout may stand on. */
  floor: number[];
  /** Cushion tiles, sorted. */
  cushions: number[];
  /** Every pair of cushions the cats could be on (sorted tiles). */
  hidings: number[][];
  /** answers[floorIndex][hiding]: what a look from floor[floorIndex] reports. */
  answers: Uint8Array[];
  /** The real hiding: its index in `hidings`, and its tiles. */
  truth: number;
  cats: number[];
  par: number;
}

export type Move = { look: number } | { check: number[] };

export interface State {
  moves: Move[];
  /** Cushions the player marked "no cat". */
  marks?: number[];
  /** Where the lookout and the two cat markers sit before the next look or check. */
  lookout?: number | null;
  placed?: (number | null)[];
}

export type Status = "playing" | "won" | "lost";

const isPair = (x: unknown): x is [number, number] =>
  Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < SIZE);

function connected(cells: readonly number[]): boolean {
  const set = new Set(cells);
  const seen = new Set([cells[0]!]);
  const todo = [cells[0]!];
  while (todo.length) {
    const c = todo.pop()!;
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const r = rowOf(c) + dr;
      const k = colOf(c) + dc;
      if (r < 0 || r >= SIZE || k < 0 || k >= SIZE) continue;
      const n = cellAt(r, k);
      if (set.has(n) && !seen.has(n)) {
        seen.add(n);
        todo.push(n);
      }
    }
  }
  return seen.size === set.size;
}

/** Shape checks only (cheap). */
export function shapeProblem(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return "puzzle must be an object";
  const { furniture, cushions, cats } = p as Partial<Puzzle>;
  if (!Array.isArray(furniture) || furniture.length < 1) return "furniture must be a list of pieces";
  const used = new Set<number>();
  for (const piece of furniture as unknown[]) {
    const { kind, cells } = (piece ?? {}) as Partial<Piece>;
    if (!KINDS.includes(kind as Kind)) return `furniture kind must be one of ${KINDS.join(", ")}`;
    if (!Array.isArray(cells) || cells.length < 1 || cells.length > MAX_PIECE || !cells.every(isPair)) {
      return `each piece needs 1-${MAX_PIECE} [row, col] tiles inside the ${SIZE}x${SIZE} room`;
    }
    const tiles = cells.map(([r, c]) => cellAt(r, c));
    for (const t of tiles) {
      if (used.has(t)) return "furniture tiles must not overlap";
      used.add(t);
    }
    if (!connected(tiles)) return "each piece's tiles must touch side to side";
  }
  if (used.size < MIN_FURNITURE || used.size > MAX_FURNITURE) return `the room needs ${MIN_FURNITURE}-${MAX_FURNITURE} furniture tiles (it has ${used.size})`;
  if (!Array.isArray(cushions) || cushions.length < MIN_CUSHIONS || cushions.length > MAX_CUSHIONS || !cushions.every(isPair)) {
    return `cushions must be ${MIN_CUSHIONS}-${MAX_CUSHIONS} [row, col] tiles`;
  }
  const soft = new Set(cushions.map(([r, c]) => cellAt(r, c)));
  if (soft.size !== cushions.length) return "cushions must be on different tiles";
  for (const t of soft) if (used.has(t)) return "a cushion can't be on furniture";
  if (!Array.isArray(cats) || cats.length !== CATS || !cats.every(isPair)) return `cats must be ${CATS} [row, col] tiles`;
  const catTiles = new Set(cats.map(([r, c]) => cellAt(r, c)));
  if (catTiles.size !== CATS) return "the cats must be on different cushions";
  for (const t of catTiles) if (!soft.has(t)) return "every cat must be on a cushion";
  return null;
}

function build(p: Puzzle): Board {
  const blocked = Array<boolean>(CELLS).fill(false);
  const pieceAt = Array<number>(CELLS).fill(-1);
  p.furniture.forEach((piece, i) => {
    for (const [r, c] of piece.cells) {
      blocked[cellAt(r, c)] = true;
      pieceAt[cellAt(r, c)] = i;
    }
  });
  const sight = sightTable(blocked);
  const floor = [...Array(CELLS).keys()].filter((c) => !blocked[c]);
  const cushions = p.cushions.map(([r, c]) => cellAt(r, c)).sort((a, b) => a - b);
  const sets = hidings(cushions, CATS);
  const answers = answerTable(sight, sets, floor);
  const cats = p.cats.map(([r, c]) => cellAt(r, c)).sort((a, b) => a - b);
  const truth = sets.findIndex((s) => s.every((t, i) => t === cats[i]));
  const par = allDistinct(answers, sets.length) ? minimaxTries(answers, sets.length, CATS, CHECKS, MAX_PAR + 1) : Infinity;
  return { blocked, pieceAt, sight, floor, cushions, hidings: sets, answers, truth, cats, par };
}

const boards = new WeakMap<Puzzle, Board>();

export function boardOf(p: Puzzle): Board {
  const hit = boards.get(p);
  if (hit) return hit;
  const b = build(p);
  boards.set(p, b);
  return b;
}

/** Why a payload is unusable, or null. Solves the room, so it takes a few milliseconds. */
export function puzzleProblem(p: unknown): string | null {
  const shape = shapeProblem(p);
  if (shape) return shape;
  const b = boardOf(p as Puzzle);
  if (!Number.isFinite(b.par)) return "two different hidings look the same from every tile; move a cushion or some furniture";
  if (b.par < MIN_PAR || b.par > MAX_PAR) return `par must be ${MIN_PAR}-${MAX_PAR} tries (it is ${b.par > MAX_PAR ? `over ${MAX_PAR}` : b.par})`;
  return null;
}

export function isValidPuzzle(p: unknown): p is Puzzle {
  return puzzleProblem(p) === null;
}

// ------------------------------------------------------------------ state

export const looks = (s: State) => s.moves.filter((m): m is { look: number } => "look" in m);
export const checks = (s: State) => s.moves.filter((m): m is { check: number[] } => "check" in m);
export const triesUsed = (s: State) => s.moves.length;

/** Tries for this room: Mewtex's par, never more than the game's maximum. */
export function triesFor(board: Board, maxTries: number): number {
  return Math.min(maxTries, board.par + SPARE);
}

const samePair = (a: readonly number[], b: readonly number[]) => {
  const x = [...a].sort((p, q) => p - q);
  const y = [...b].sort((p, q) => p - q);
  return x.length === y.length && x.every((t, i) => t === y[i]);
};

export const isRight = (board: Board, check: readonly number[]) => samePair(check, board.cats);

export function statusOf(state: State, board: Board, maxTries: number): Status {
  const cs = checks(state);
  if (cs.some((c) => isRight(board, c.check))) return "won";
  if (triesUsed(state) >= triesFor(board, maxTries) || cs.length >= CHECKS) return "lost";
  return "playing";
}

/** What a look from `at` reports. */
export const seenFrom = (board: Board, at: number) => board.cats.filter((c) => board.sight[at]![c]).length;

/** Indices of the hidings that fit every look and wrong check so far. */
export function remaining(board: Board, state: State): number[] {
  const ls = looks(state).map((m) => ({ row: board.answers[board.floor.indexOf(m.look)]!, n: seenFrom(board, m.look) }));
  const wrong = checks(state).map((c) => c.check);
  const out: number[] = [];
  for (let h = 0; h < board.hidings.length; h++) {
    if (ls.every((l) => l.row[h] === l.n) && !wrong.some((w) => samePair(w, board.hidings[h]!))) out.push(h);
  }
  return out;
}

export type LookProblem = "over" | "furniture" | "again" | "last" | null;

export function lookProblem(state: State, board: Board, maxTries: number, at: number): LookProblem {
  if (statusOf(state, board, maxTries) !== "playing") return "over";
  if (!Number.isInteger(at) || at < 0 || at >= CELLS || board.blocked[at]) return "furniture";
  if (looks(state).some((m) => m.look === at)) return "again";
  // A look on the last try could never be followed by a check.
  if (triesUsed(state) >= triesFor(board, maxTries) - 1) return "last";
  return null;
}

export type CheckProblem = "over" | "cushions" | "again" | null;

export function checkProblem(state: State, board: Board, maxTries: number, pair: readonly number[]): CheckProblem {
  if (statusOf(state, board, maxTries) !== "playing") return "over";
  if (pair.length !== CATS || new Set(pair).size !== CATS || !pair.every((t) => board.cushions.includes(t))) return "cushions";
  if (checks(state).some((c) => samePair(c.check, pair))) return "again";
  return null;
}

/** Apply a move; returns the same state object when the move is refused. */
export function apply(state: State, board: Board, maxTries: number, move: Move): State {
  if ("look" in move) {
    if (lookProblem(state, board, maxTries, move.look)) return state;
  } else if (checkProblem(state, board, maxTries, move.check)) return state;
  const copy: Move = "look" in move ? { look: move.look } : { check: [...move.check].sort((a, b) => a - b) };
  return { ...state, moves: [...state.moves.map((m) => ("look" in m ? { ...m } : { check: [...m.check] })), copy] };
}

// ---------------------------------------------------------------- scoring

/** Attempts model with par: within par is Purrfect, the spare try is the slowest solve (Cleared). */
export function scoreFor(used: number, par: number): number {
  return solveScore(true, used, par, par + SPARE);
}

const SHARE_LOOK_MARKS = [SHARE_EMOJI.miss, SHARE_EMOJI.near, SHARE_EMOJI.hit];

/** One square per look (how many cats it saw: none, one, both) and a mark for the check. No tiles, no answer. */
export function shareBody(state: State, board: Board): string {
  const marks = state.moves.map((m) => ("look" in m ? SHARE_LOOK_MARKS[seenFrom(board, m.look)]! : isRight(board, m.check) ? "✅" : "❌"));
  const won = state.moves.some((m) => "check" in m && isRight(board, m.check));
  return `${PAW} ${won ? "Spotted both nappers" : "The nappers slept on"} · par ${board.par}\n${marks.join("")}`;
}

export function resultOf(state: State, board: Board, maxTries: number): CompleteResult | null {
  const status = statusOf(state, board, maxTries);
  if (status === "playing") return null;
  const used = triesUsed(state);
  const graded = grade({ score: status === "won" ? scoreFor(used, board.par) : 0 });
  return {
    ...graded,
    tries: Math.max(1, Math.min(maxTries, used)),
    shareBody: shareBody(state, board),
    scoreLabel: graded.outcome === "won" ? parLabel(used, ["try", "tries"], board.par) : OUT_OF_TRIES,
  };
}

/** Sanitize saved state: replay its moves through the rules and keep only valid extras. */
export function restoreState(saved: unknown, board: Board, maxTries: number): State {
  const s = (typeof saved === "object" && saved !== null ? saved : {}) as Partial<Record<keyof State, unknown>>;
  let state: State = { moves: [] };
  if (Array.isArray(s.moves)) {
    for (const m of s.moves as unknown[]) {
      const move = (m ?? {}) as { look?: unknown; check?: unknown };
      let next = state;
      if (typeof move.look === "number") next = apply(state, board, maxTries, { look: move.look });
      else if (Array.isArray(move.check) && move.check.every((t) => typeof t === "number")) next = apply(state, board, maxTries, { check: move.check as number[] });
      if (next === state) break;
      state = next;
    }
  }
  if (Array.isArray(s.marks)) {
    const marks = [...new Set((s.marks as unknown[]).filter((t): t is number => typeof t === "number" && board.cushions.includes(t)))];
    if (marks.length) state.marks = marks;
  }
  if (typeof s.lookout === "number" && !board.blocked[s.lookout] && s.lookout >= 0 && s.lookout < CELLS) state.lookout = s.lookout;
  if (Array.isArray(s.placed) && s.placed.length === CATS) {
    const placed = (s.placed as unknown[]).map((t) => (typeof t === "number" && board.cushions.includes(t) ? t : null));
    if (placed[0] === null || placed[0] !== placed[1]) state.placed = placed;
  }
  return state;
}
