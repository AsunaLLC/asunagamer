/**
 * Bots for difficulty checks. They play the real rules from logic.ts; the
 * puzzle generator and difficulty.test.ts share them. No DOM.
 */
import { BOARD_SIZE, type Board, popcount } from "./logic";

const FULL = (1 << BOARD_SIZE) - 1;

/** Picks the scans a bot would choose between (uniformly) from a position. */
export type Bot = (mask: number, locked: number) => number[];

export function bots(board: Board): Record<"random" | "greedy" | "first" | "last" | "careful" | "strong", Bot> {
  const size = (mask: number, q: number) => Math.max(popcount(mask & board.yes[q]!), popcount(mask & ~board.yes[q]!));
  return {
    /** Any scan that can run. */
    random: (mask, locked) => board.options(mask, locked),
    /** Blind bisection: always the most even split, no lookahead. */
    greedy: (mask, locked) => {
      const qs = board.options(mask, locked);
      const best = Math.min(...qs.map((q) => size(mask, q)));
      return qs.filter((q) => size(mask, q) === best);
    },
    /** Skips the thinking: taps the first scan on the list. */
    first: (mask, locked) => board.options(mask, locked).slice(0, 1),
    /** Taps the last scan on the list. */
    last: (mask, locked) => board.options(mask, locked).slice(-1),
    /** Never risks a dead end, but doesn't optimize. */
    careful: (mask, locked) => board.options(mask, locked).filter((q) => Number.isFinite(board.worstAfter(mask, locked, q))),
    /** The solver: any minimax-optimal scan. */
    strong: (mask, locked) => {
      const d = board.depth(mask, locked);
      return board.options(mask, locked).filter((q) => board.worstAfter(mask, locked, q) === d);
    },
  };
}

/** Exact distribution of scans used to corner the hidden card ("X" = lost) for a bot. */
export function distribution(board: Board, bot: Bot, maxTries: number): Map<number | "X", number> {
  const out = new Map<number | "X", number>();
  const walk = (mask: number, locked: number, n: number, p: number) => {
    if (popcount(mask) === 1) return void out.set(n, (out.get(n) ?? 0) + p);
    const qs = bot(mask, locked);
    if (n >= maxTries || qs.length === 0) return void out.set("X", (out.get("X") ?? 0) + p);
    for (const q of qs) walk(board.after(mask, q), locked | board.groupBit[q]!, n + 1, p / qs.length);
  };
  walk(FULL, 0, 0, 1);
  return out;
}

/** Chance a bot corners the hidden card within `maxTries` scans. */
export function winRate(board: Board, bot: Bot, maxTries: number): number {
  let p = 0;
  for (const [n, q] of distribution(board, bot, maxTries)) if (n !== "X") p += q;
  return p;
}
