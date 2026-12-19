/**
 * Bots for the difficulty simulations (difficulty.test.ts, levels.test.ts).
 * Not used by the game UI.
 *
 * Each bot draws a route chosen at random from those that fit the clues it uses:
 *
 * - random: ignores every clue.
 * - naive: keeps to the lit tiles, ignores dark ones.
 * - skipper: uses only the most recent try's clues (doesn't combine tries,
 *   which is the inference the game is about).
 * - strong: uses every clue.
 * - typical: the strong strategy with a person's attention slips (below).
 */
import { type Board, boardOf, type Puzzle, resultOf, sameWalk, type State, statusOf } from "./logic";
import { routesMatching } from "./solver";

export const MAX_TRIES = 4; // keep in step with package.json purrhaps.maxTries

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rand = () => number;
export const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;

const allRoutes = new Map<string, number[][]>();
/** Every walk from the flap to the bowl of the board's length (cached). */
export function everyRoute(board: Pick<Board, "start" | "end" | "length">): number[][] {
  const key = `${board.start}-${board.end}-${board.length}`;
  if (!allRoutes.has(key)) allRoutes.set(key, routesMatching(board));
  return allRoutes.get(key)!;
}

export type Bot = (board: Board, state: State, r: Rand) => number[];

const clues = (board: Board, guesses: number[][]) => {
  const known = new Map<number, boolean>();
  for (const g of guesses) for (const c of g) known.set(c, board.onRoute.has(c));
  return known;
};
const drawFrom = (board: Board, known: Map<number, boolean>, r: Rand) =>
  known.size ? pick(routesMatching({ ...board, known }), r) : pick(everyRoute(board), r);

export const randomBot: Bot = (board, _s, r) => pick(everyRoute(board), r);
export const naiveBot: Bot = (board, s, r) => drawFrom(board, new Map([...clues(board, s.guesses)].filter(([, on]) => on)), r);
export const skipperBot: Bot = (board, s, r) => drawFrom(board, clues(board, s.guesses.slice(-1)), r);
export const strongBot: Bot = (board, s, r) => drawFrom(board, clues(board, s.guesses), r);

/** How often a typical player overlooks a lit or dark tile while planning a walk. */
export const TYPICAL_SLIP = 0.2;

/**
 * Typical: plans each walk from the clues it noticed, overlooking each lit or
 * dark tile with probability TYPICAL_SLIP, and never draws a walk it already
 * tried (the game refuses repeats). If no walk fits what it noticed, it looks again.
 */
export const typicalBot: Bot = (board, s, r) => {
  const known = clues(board, s.guesses);
  if (!known.size) return pick(everyRoute(board), r);
  for (let look = 0; look < 20; look++) {
    const noticed = new Map([...known].filter(() => r() >= TYPICAL_SLIP));
    const fits = routesMatching({ ...board, known: noticed }).filter((x) => !s.guesses.some((g) => sameWalk(g, x)));
    if (fits.length) return pick(fits, r);
  }
  return drawFrom(board, known, r);
};

export interface Stats {
  winRate: number;
  medianTries: number;
  meanTries: number;
  perfectRate: number;
  tiers: Record<string, number>;
}

/** One game per puzzle, played by `bot` with a seeded RNG. */
export function simulate(puzzles: readonly Puzzle[], bot: Bot, seed: number): Stats {
  const r = rng(seed);
  const runs = puzzles.map((p) => {
    const board = boardOf(p);
    const state: State = { guesses: [] };
    while (statusOf(state, board, MAX_TRIES) === "playing") state.guesses.push(bot(board, state, r));
    const res = resultOf(state, board, MAX_TRIES)!;
    return { won: res.outcome === "won", tries: res.tries, score: res.score ?? 0 };
  });
  const wins = runs.filter((x) => x.won).map((x) => x.tries).sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of runs) {
    const t = !x.won ? "missed" : x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
    tiers[t] = (tiers[t] ?? 0) + 1;
  }
  return {
    winRate: wins.length / runs.length,
    medianTries: wins[Math.floor(wins.length / 2)] ?? Infinity,
    meanTries: wins.length ? wins.reduce((a, b) => a + b, 0) / wins.length : Infinity,
    perfectRate: (tiers.purrfect ?? 0) / runs.length,
    tiers,
  };
}
