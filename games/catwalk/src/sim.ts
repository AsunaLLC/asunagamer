/**
 * Bots for the difficulty simulations (difficulty.test.ts, levels.test.ts).
 * Not used by the game UI.
 *
 * Each bot draws a walk chosen at random from those that fit the clues it uses:
 *
 * - random: ignores every clue (any walk of the right length).
 * - rows: uses only the row counts and the paw prints.
 * - cols: uses only the column counts and the paw prints.
 * - strong: uses every clue, which leaves one walk.
 *
 * Bots never repeat a walk (the game refuses repeats). A wrong try only says
 * which clues it broke, which the clues on screen already tell a careful player.
 */
import { type Board, boardOf, brokenClues, giveUp, type Puzzle, resultOf, sameWalk, type State, statusOf, submitWalk, triesUsed } from "./logic";
import { routesMatching } from "./solver";

/** The bots' patience, not a limit on the player: the game has none. A bot that isn't done in three tries gives up, so the win rates keep their meaning. */
export const PATIENCE = 3;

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

/** Cap on enumerated walks per board: plenty to sample from. */
const CAP = 20_000;
const cache = new Map<string, number[][]>();
function cached(key: string, list: () => number[][]) {
  if (!cache.has(key)) cache.set(key, list());
  return cache.get(key)!;
}

const plain = (b: Board) => ({ start: b.start, end: b.end, length: b.length });
/** Walks of the board's length, ignoring every clue (capped). */
export const everyRoute = (b: Board) => cached(`any ${b.start} ${b.end} ${b.length}`, () => routesMatching(plain(b), CAP));
const rowWalks = (b: Board) => cached(`rows ${b.route}`, () => routesMatching({ ...plain(b), rowCounts: b.rowCounts, given: b.given }, CAP));
const colWalks = (b: Board) => cached(`cols ${b.route}`, () => routesMatching({ ...plain(b), colCounts: b.colCounts, given: b.given }, CAP));

export type Bot = (board: Board, state: State, r: Rand) => number[];

const fresh = (walks: number[][], s: State, r: Rand) => {
  const left = walks.filter((w) => !s.guesses.some((g) => sameWalk(g, w)));
  return pick(left.length ? left : walks, r);
};

export const randomBot: Bot = (b, s, r) => fresh(everyRoute(b), s, r);
export const rowsBot: Bot = (b, s, r) => fresh(rowWalks(b), s, r);
export const colsBot: Bot = (b, s, r) => fresh(colWalks(b), s, r);
export const strongBot: Bot = (b) => b.route;

/** How often a typical player overlooks an edge clue while planning a walk. */
export const TYPICAL_SLIP = 0.5;

/**
 * Typical: plans each walk from the edge clues it noticed, overlooking each
 * with probability TYPICAL_SLIP, but never a clue an earlier try was shown to
 * break (those turn red). Paw prints are always noticed.
 */
export const typicalBot: Bot = (b, s, r) => {
  const red = { rows: new Set<number>(), cols: new Set<number>() };
  for (const g of s.guesses) {
    const broke = brokenClues(g, b);
    broke.rows.forEach((i) => red.rows.add(i));
    broke.cols.forEach((i) => red.cols.add(i));
  }
  for (let look = 0; look < 20; look++) {
    const rowCounts = b.rowCounts.map((n, i) => (red.rows.has(i) || r() >= TYPICAL_SLIP ? n : Infinity));
    const colCounts = b.colCounts.map((n, i) => (red.cols.has(i) || r() >= TYPICAL_SLIP ? n : Infinity));
    const fits = routesMatching({ ...plain(b), rowCounts, colCounts, given: b.given }, 2000).filter(
      (w) => !s.guesses.some((g) => sameWalk(g, w)),
    );
    if (fits.length) return pick(fits, r);
  }
  return b.route;
};

/** How many walks fit only the row counts and only the column counts (with the paw prints): how much each half leaves open. */
export function openness(b: Board): { rows: number; cols: number } {
  return { rows: rowWalks(b).length, cols: colWalks(b).length };
}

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
    let state: State = { guesses: [] };
    while (statusOf(state, board) === "playing" && triesUsed(state) < PATIENCE) state = submitWalk(state, board, bot(board, state, r));
    const res = resultOf(giveUp(state, board), board)!;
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
