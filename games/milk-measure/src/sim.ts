/**
 * Bots that play Milk Measure through the real rules, for the difficulty
 * simulation, the ladder test and the content quality gate. DOM-free.
 */
import { type Board, giveUp, levelsOf, movesUsed, play, resultOf, type State, statusOf } from "./logic";
import { legalMoves, type Levels, type Move, pour, solve } from "./solver";
import type { CompleteResult } from "@purrhaps/sdk";

export type Rand = () => number;
export type Bot = (board: Board, r: Rand) => (state: State, levels: Levels) => Move;

export const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

/**
 * Play one bot until it measures the target, or gives up after `patience` moves.
 * Each move folds into `State.from`, so a long run never replays its log: count
 * the moves with `movesUsed`.
 */
export function playOut(board: Board, bot: Bot, r: Rand, patience = board.limit): { state: State; result: CompleteResult } {
  const next = bot(board, r);
  let state: State = { moves: [] };
  while (statusOf(state, board) === "playing" && movesUsed(state) < patience) {
    const levels = levelsOf(state, board);
    const before: State = { moves: [], from: { levels, used: movesUsed(state) } };
    state = play(before, board, next(state, levels));
    if (state === before) throw new Error("bot made an illegal move");
  }
  state = giveUp(state, board);
  return { state, result: resultOf(state, board)! };
}

/** Random: any move that changes something. */
export const randomBot: Bot = (board, r) => (_s, levels) => pick(legalMoves(board.sizes, levels), r);

/** Skipper: fills and empties but never pours one bowl into another (the core mechanic). */
export const skipperBot: Bot = (board, r) => (_s, levels) => {
  const moves = legalMoves(board.sizes, levels).filter((m) => m.from === "jug" || m.to === "sink");
  return pick(moves, r);
};

/**
 * Naive: the textbook two-bowl loop on a random pair of bowls. Fill A, pour A
 * into B, empty B when it's full, fill A when it's empty; repeat. It always
 * gets somewhere eventually, but rarely the short way.
 */
export const naiveBot: Bot = (board, r) => {
  const n = board.sizes.length;
  const a = Math.floor(r() * n);
  const b = (a + 1 + Math.floor(r() * (n - 1))) % n;
  return loopBot(a, b)(board, r);
};

/** The two-bowl loop on bowls `a` and `b`. */
export const loopBot = (a: number, b: number): Bot => (board) => (_s, levels) => {
  if (levels[b]! >= board.sizes[b]!) return { from: b, to: "sink" };
  if (levels[a]! === 0) return { from: "jug", to: a };
  return { from: a, to: b };
};

/**
 * Greedy: pick the move that brings some bowl closest to the target, avoiding
 * levels it has already seen. The "pour toward the number" hunch.
 */
export const greedyBot: Bot = (board, r) => {
  const seen = new Set<string>(["0,0,0"]);
  return (_s, levels) => {
    const moves = legalMoves(board.sizes, levels);
    let best: Move[] = [];
    let bestGap = Infinity;
    for (const m of moves) {
      const t = pour(board.sizes, levels, m)!;
      const fresh = !seen.has(t.join(","));
      const gap = Math.min(...t.map((x) => Math.abs(x - board.target))) + (fresh ? 0 : 100);
      if (gap < bestGap) [best, bestGap] = [[m], gap];
      else if (gap === bestGap) best.push(m);
    }
    const m = pick(best, r);
    seen.add(pour(board.sizes, levels, m)!.join(","));
    return m;
  };
};

/**
 * Typical: a decent player who can see a few pours ahead. If the target is
 * within `sight` moves, they find that line; otherwise they pour toward
 * levels they haven't had yet, picking among those at random.
 */
export const typicalBot = (sight = 4): Bot => (board, r) => {
  const seen = new Set<string>(["0,0,0"]);
  return (_s, levels) => {
    const moves = legalMoves(board.sizes, levels);
    const near = solve(board.sizes, board.target, levels);
    let m: Move;
    if (near && near.length <= sight) m = near[0]!;
    else {
      const fresh = moves.filter((x) => !seen.has(pour(board.sizes, levels, x)!.join(",")));
      m = pick(fresh.length ? fresh : moves, r);
    }
    seen.add(pour(board.sizes, levels, m)!.join(","));
    return m;
  };
};

/** Strong: the solver, every move. */
export const strongBot: Bot = (board) => (_s, levels) => solve(board.sizes, board.target, levels)![0]!;
