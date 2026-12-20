/**
 * Bots for the difficulty simulations (difficulty.test.ts, levels.test.ts,
 * ladder.test.ts, content.ts quality gate). Not used by the game UI.
 *
 * - random: puts a random piece, turned at random, anywhere it fits.
 * - naive (greedy): fills the first empty square, reading left to right, with
 *   the first piece in the tray that fits there; when stuck, takes the last
 *   piece back off and tries the next one. Never looks ahead.
 * - skipper: plays like typical but never turns a piece (skips the turning).
 * - typical: works on the tightest empty spot, avoids leaving holes too small
 *   for any piece, and sometimes (insight) sees a dead end before committing.
 * - strong: solves the bed in its head, then puts each piece down once.
 */
import { seeded } from "@purrhaps/play/shuffle";
import { type Board, boardOf, coverAt, MIN_SIZE, newState, occupancy, place, type Puzzle, type Spot, type State, statusOf, lift, botResult, hopeless } from "./logic";
import { kindsOf, solve, turnFor } from "./solver";
import type { CompleteResult } from "@purrhaps/sdk";
import { ladderTier, type LadderTier } from "@purrhaps/play/grade";

export type Rand = () => number;
export const rng = seeded;
export const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
function shuffle<T>(xs: T[], r: Rand): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
}

export interface Candidate {
  piece: number;
  turn: number;
  spot: Spot;
}

/** Turn a piece (free) and put it down (a move). */
function put(board: Board, state: State, c: Candidate): State | null {
  const turned = { ...state, turns: state.turns.map((t, i) => (i === c.piece ? c.turn : t)) };
  return place(board, turned, c.piece, c.spot);
}

/** Every distinct way a tray piece can cover bed square `target` without overlapping. */
export function candidatesAt(board: Board, state: State, target: number, turns = true): Candidate[] {
  const taken = occupancy(board, state);
  const out: Candidate[] = [];
  const tr = Math.floor(target / board.cols);
  const tc = target % board.cols;
  const seenShape = new Set<string>();
  for (const kind of kindsOf(board)) {
    const piece = kind.pieces.find((p) => state.spots[p] === null);
    if (piece === undefined) continue;
    for (const o of kind.orientations) {
      const turn = turnFor(board, piece, o.cells);
      if (!turns && turn !== state.turns[piece]) continue;
      for (const [r, c] of o.cells) {
        const spot = { r: tr - r, c: tc - c };
        const key = `${piece}:${turn}:${spot.r},${spot.c}`;
        if (seenShape.has(key)) continue;
        seenShape.add(key);
        const cover = coverAt(board, piece, turn, spot);
        if (cover && cover.every((s) => !taken.has(s))) out.push({ piece, turn, spot });
      }
    }
  }
  return out;
}

const empties = (board: Board, state: State) => {
  const taken = occupancy(board, state);
  return [...board.bed].filter((s) => !taken.has(s)).sort((a, b) => a - b);
};

/** Empty regions of the bed, as lists of squares. */
export function holes(board: Board, state: State): number[][] {
  const empty = new Set(empties(board, state));
  const out: number[][] = [];
  for (const start of empty) {
    const region = [start];
    empty.delete(start);
    for (let i = 0; i < region.length; i++) {
      const s = region[i]!;
      const r = Math.floor(s / board.cols);
      const c = s % board.cols;
      for (const [rr, cc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]] as const) {
        const n = rr * board.cols + cc;
        if (rr >= 0 && cc >= 0 && rr < board.rows && cc < board.cols && empty.has(n)) {
          empty.delete(n);
          region.push(n);
        }
      }
    }
    out.push(region);
  }
  return out;
}

/** The obvious check a person makes: no empty pocket smaller than the smallest piece left. */
export function leavesSmallHole(board: Board, state: State): boolean {
  const left = state.spots.flatMap((s, i) => (s ? [] : [board.pieces[i]!.length]));
  if (left.length === 0) return false;
  const smallest = Math.max(MIN_SIZE, Math.min(...left));
  return holes(board, state).some((h) => h.length < smallest);
}

/** Can the bed still be filled from here (an exact check: the "insight")? */
export function stillSolvable(board: Board, state: State): boolean {
  const taken = new Set(occupancy(board, state).keys());
  const free = new Set(state.spots.flatMap((s, i) => (s ? [] : [i])));
  return free.size === 0 || solve(board, 1, taken, free).length > 0;
}

export interface SearchStyle {
  /** Which empty square to work on next. */
  target(board: Board, state: State, r: Rand): number;
  /** Candidates to try there, in order. */
  order(board: Board, state: State, cands: Candidate[], r: Rand): Candidate[];
  /** Pieces may be turned. */
  turns: boolean;
}

/**
 * Depth-first search played on the real board: each try is a put-down (a
 * move), each dead end takes the last piece back off (free).
 */
export function searchBot(style: SearchStyle) {
  return (board: Board, r: Rand): State => {
    let state = newState(board);
    const stack: { cands: Candidate[]; next: number; piece: number | null }[] = [];
    const open = () => {
      const target = style.target(board, state, r);
      stack.push({ cands: style.order(board, state, candidatesAt(board, state, target, style.turns), r), next: 0, piece: null });
    };
    open();
    while (!done(board, state) && stack.length) {
      const top = stack.at(-1)!;
      if (top.piece !== null) {
        state = lift(board, state, top.piece) ?? state;
        top.piece = null;
      }
      const cand = top.cands[top.next++];
      if (!cand) {
        stack.pop();
        continue;
      }
      const next = put(board, state, cand);
      if (!next) continue;
      state = next;
      top.piece = cand.piece;
      if (!done(board, state)) open();
    }
    // Out of ideas: shuffle pieces around until the bed fills or the score hits 0.
    return !done(board, state) ? randomBot(board, r, state) : state;
  };
}

const firstEmpty = (board: Board, state: State) => empties(board, state)[0]!;

/** The empty square with the fewest ways to cover it (the tightest spot). */
function tightest(board: Board, state: State, turns: boolean): number {
  let best = -1;
  let fewest = Infinity;
  for (const s of empties(board, state)) {
    const n = candidatesAt(board, state, s, turns).length;
    if (n < fewest) {
      fewest = n;
      best = s;
    }
  }
  return best;
}

export const naiveBot = searchBot({ target: firstEmpty, order: (_b, _s, c) => c, turns: true });

/** How often the typical player sees, before putting a piece down, that it leads nowhere. */
export const INSIGHT = 0.55;

function typicalStyle(turns: boolean, insight: number): SearchStyle {
  return {
    turns,
    target: (b, s) => tightest(b, s, turns),
    order(board, state, cands, r) {
      const sensible = shuffle([...cands], r).filter((c) => {
        const after = put(board, state, c);
        if (!after || leavesSmallHole(board, after)) return false;
        return r() >= insight || stillSolvable(board, after);
      });
      return sensible;
    },
  };
}

export const typicalBot = (board: Board, r: Rand) => searchBot(typicalStyle(true, INSIGHT))(board, r);
export const skipperBot = (board: Board, r: Rand) => searchBot(typicalStyle(false, INSIGHT))(board, r);

export function strongBot(board: Board): State {
  let state = newState(board);
  for (const p of solve(board, 1)[0] ?? []) state = put(board, state, p) ?? state;
  return state;
}

export function randomBot(board: Board, r: Rand, from: State = newState(board)): State {
  let state = from;
  for (let guard = 0; guard < 400 && !done(board, state); guard++) {
    const unplaced = state.spots.flatMap((s, i) => (s ? [] : [i]));
    const options: Candidate[] = [];
    for (const piece of unplaced) {
      for (let turn = 0; turn < 4; turn++) {
        for (let sr = -4; sr < board.rows; sr++) {
          for (let sc = -4; sc < board.cols; sc++) {
            const spot = { r: sr, c: sc };
            const tryState = { ...state, turns: state.turns.map((t, i) => (i === piece ? turn : t)) };
            const cover = coverAt(board, piece, turn, spot);
            if (cover && cover.every((s) => !occupancy(board, tryState).has(s))) options.push({ piece, turn, spot });
          }
        }
      }
    }
    if (options.length === 0) {
      // Stuck: take a random piece back off and carry on.
      const placed = state.spots.flatMap((s, i) => (s ? [i] : []));
      state = lift(board, state, pick(placed, r)) ?? state;
      continue;
    }
    state = put(board, state, pick(options, r)) ?? state;
  }
  return state;
}

/** A bot stops when the bed is full or more moves can no longer score. */
const done = (board: Board, state: State) => statusOf(board, state) === "won" || hopeless(board, state);

export type Bot = (board: Board, r: Rand) => State;

export interface Stats {
  winRate: number;
  perfectRate: number;
  medianMoves: number;
  /** Share of runs at Good (60) or better. */
  goodRate: number;
  meanScore: number;
  tiers: Partial<Record<LadderTier, number>>;
}

export function simulate(puzzles: readonly Puzzle[], bot: Bot, seed: number): Stats & { results: CompleteResult[] } {
  const r = rng(seed);
  const results = puzzles.map((p) => {
    const board = boardOf(p);
    return botResult(board, bot(board, r));
  });
  const tiers: Partial<Record<LadderTier, number>> = {};
  for (const res of results) {
    const t = ladderTier({ outcome: res.outcome, score: res.score ?? 0, perfect: res.perfect === true });
    tiers[t] = (tiers[t] ?? 0) + 1;
  }
  const moves = results.map((x) => x.tries).sort((a, b) => a - b);
  return {
    winRate: results.filter((x) => x.outcome === "won").length / results.length,
    perfectRate: results.filter((x) => x.perfect).length / results.length,
    medianMoves: moves[Math.floor(moves.length / 2)] ?? 0,
    goodRate: results.filter((x) => (x.score ?? 0) >= 60).length / results.length,
    meanScore: results.reduce((n, x) => n + (x.score ?? 0), 0) / results.length,
    tiers,
    results,
  };
}
