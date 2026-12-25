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
 *
 * The game has no move limit; a bot with an unfilled bed after BOT_PATIENCE x
 * par moves gives up.
 */
import { seeded } from "@purrhaps/play/shuffle";
import { type Board, boardOf, coverAt, MIN_SIZE, newState, occupancy, place, type Puzzle, type Spot, type State, statusOf, lift, giveUp, movesUsed, resultOf } from "./logic";
import { type Kind, kindsOf, solve, turnFor } from "./solver";
import type { CompleteResult } from "@purrhaps/sdk";
import { ladderTier, type LadderTier } from "@purrhaps/play/grade";

/** Moves a bot spends, times par, before it gives up. Not a limit on the player: they can go on for ever. */
export const BOT_PATIENCE = 4;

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

type Way = Candidate & { cover: number[] };

/** What the bots look up again and again, worked out once per board. */
interface Lookup {
  kinds: Kind[];
  /** Every way each piece can lie inside the empty bed. */
  ways: Way[][];
  /** The distinct ways a piece can cover a bed square, by `piece:square`. */
  covering: Map<string, Way[]>;
}
const lookups = new WeakMap<Board, Lookup>();

function lookupOf(board: Board): Lookup {
  let found = lookups.get(board);
  if (!found) {
    const ways = board.pieces.map((_, piece) => {
      const of: Way[] = [];
      for (let turn = 0; turn < 4; turn++) {
        for (let r = 0; r < board.rows; r++) {
          for (let c = 0; c < board.cols; c++) {
            const cover = coverAt(board, piece, turn, { r, c });
            if (cover) of.push({ piece, turn, spot: { r, c }, cover });
          }
        }
      }
      return of;
    });
    found = { kinds: kindsOf(board), ways, covering: new Map() };
    lookups.set(board, found);
  }
  return found;
}

function waysCovering(board: Board, kind: Kind, piece: number, target: number): Way[] {
  const { covering } = lookupOf(board);
  const key = `${piece}:${target}`;
  let ways = covering.get(key);
  if (!ways) {
    ways = kind.orientations.flatMap((o) => {
      const turn = turnFor(board, piece, o.cells);
      return o.cells.flatMap(([r, c]) => {
        const spot = { r: Math.floor(target / board.cols) - r, c: (target % board.cols) - c };
        const cover = coverAt(board, piece, turn, spot);
        return cover ? [{ piece, turn, spot, cover }] : [];
      });
    });
    covering.set(key, ways);
  }
  return ways;
}

/** Every distinct way a tray piece can cover bed square `target` without overlapping. */
export function candidatesAt(board: Board, state: State, target: number, turns = true, taken = occupancy(board, state)): Candidate[] {
  return lookupOf(board).kinds.flatMap((kind) => {
    const piece = kind.pieces.find((p) => state.spots[p] === null);
    if (piece === undefined) return [];
    return waysCovering(board, kind, piece, target).filter((w) => (turns || w.turn === state.turns[piece]) && w.cover.every((s) => !taken.has(s)));
  });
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
    // Out of ideas: shuffle pieces around until the bed fills or patience runs out.
    return !done(board, state) ? randomBot(board, r, state) : state;
  };
}

const firstEmpty = (board: Board, state: State) => empties(board, state)[0]!;

/** The empty square with the fewest ways to cover it (the tightest spot). */
function tightest(board: Board, state: State, turns: boolean): number {
  let best = -1;
  let fewest = Infinity;
  const taken = occupancy(board, state);
  for (const s of empties(board, state)) {
    const n = candidatesAt(board, state, s, turns, taken).length;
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

export function randomBot(board: Board, r: Rand, from: State = newState(board), patience = BOT_PATIENCE): State {
  const { ways } = lookupOf(board);
  let state = from;
  while (!done(board, state, patience)) {
    const taken = occupancy(board, state);
    const options = ways.flatMap((of, piece) => (state.spots[piece] ? [] : of.filter((c) => c.cover.every((s) => !taken.has(s)))));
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

/** A bot stops when the bed is full or its patience runs out. */
const done = (board: Board, state: State, patience = BOT_PATIENCE) => statusOf(board, state) !== "playing" || movesUsed(state) >= patience * board.par;

/** The result a bot's run ends in: a win, or giving up on an unfilled bed. */
export const botResult = (board: Board, state: State): CompleteResult => resultOf(board, giveUp(board, state))!;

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
