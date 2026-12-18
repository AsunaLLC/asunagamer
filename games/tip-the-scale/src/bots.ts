/**
 * Simulated players for the difficulty tests (difficulty.test.ts, levels.test.ts).
 * They play the real rules in logic.ts. Not imported by the game, so not bundled.
 */
import type { CompleteResult } from "@purrhaps/sdk";
import { type Action, allAssignments, candidates, isValidWeighing, outcomeOf, type Puzzle, resultOf, SHAPE_COUNT, type State } from "./logic";

export const MAX_TRIES = 7; // keep in step with package.json purrhaps.maxTries

const ALL = allAssignments();

/** Every distinct weighing (mirror images tell you the same thing, so only one of each). */
const WEIGHINGS: Action[] = [];
for (let code = 0; code < 3 ** SHAPE_COUNT; code++) {
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0, c = code; i < SHAPE_COUNT; i++, c = Math.floor(c / 3)) {
    if (c % 3 === 1) left.push(i);
    if (c % 3 === 2) right.push(i);
  }
  if (isValidWeighing(left, right) && Math.min(...left) < Math.min(...right)) WEIGHINGS.push({ kind: "weigh", left, right });
}
const PAIRS = WEIGHINGS.filter((a) => a.kind === "weigh" && a.left.length === 1 && a.right.length === 1);

export type Rand = () => number;

/** Small seeded PRNG so runs are reproducible. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a move would split the assignments still possible. */
function split(a: Action, cands: number[][]): number[] {
  const counts = new Map<string, number>();
  for (const c of cands) counts.set(outcomeOf(a, c), (counts.get(outcomeOf(a, c)) ?? 0) + 1);
  return [...counts.values()];
}

const worstCase = (sizes: number[]) => Math.max(...sizes) * 1e6 + sizes.reduce((s, n) => s + n * n, 0);
const onAverage = (sizes: number[]) => sizes.reduce((s, n) => s + n * n, 0);

function best(pool: Action[], cands: number[][], cost: (sizes: number[]) => number): Action {
  let pick = pool[0]!;
  let pickCost = Infinity;
  for (const a of pool) {
    const c = cost(split(a, cands));
    if (c < pickCost) [pick, pickCost] = [a, c];
  }
  return pick;
}

const answer = (cands: number[][], r: Rand): Action => ({ kind: "answer", weights: cands[Math.floor(r() * cands.length)]! });

/** A player: picks the next move from what is still possible. */
export type Bot = (cands: number[][], r: Rand, state: State) => Action;

export const BOTS = {
  /** Any legal move. */
  random: (_c, r) => (r() < 0.5 ? WEIGHINGS[Math.floor(r() * WEIGHINGS.length)]! : answer(ALL, r)),
  /** Weighs four fixed pairs, then answers with anything that fits. */
  naive: (cands, r, state) => {
    const pairs = [[0, 1], [2, 3], [1, 4], [0, 2]] as const;
    const pair = state.actions.some((a) => a.kind === "answer") ? undefined : pairs[state.actions.length];
    return pair ? { kind: "weigh", left: [pair[0]], right: [pair[1]] } : answer(cands, r);
  },
  /** Never weighs: answers with anything that fits what earlier answers said. */
  skipper: (cands, r) => answer(cands, r),
  /** The weighing with the best worst case, until only one assignment is left. */
  strong: (cands, r) => (cands.length === 1 ? answer(cands, r) : best(WEIGHINGS, cands, worstCase)),
  /** A careful person: the weighing that splits best on average, answering only when sure. */
  careful: (cands, r) => (cands.length === 1 ? answer(cands, r) : best(WEIGHINGS, cands, onAverage)),
  /** Like careful, but takes a 50/50 guess when two assignments are left. */
  gambler: (cands, r) => (cands.length <= 2 ? answer(cands, r) : best(WEIGHINGS, cands, onAverage)),
  /**
   * A typical player: weighs something useful but rarely the best thing (any of
   * the top quarter of weighings that still tell them something), and takes a
   * 50/50 guess once two assignments are left.
   */
  typical: (cands, r) => {
    if (cands.length <= 2) return answer(cands, r);
    const useful = WEIGHINGS.map((a) => ({ a, sizes: split(a, cands) }))
      .filter((x) => x.sizes.length > 1)
      .sort((x, y) => onAverage(x.sizes) - onAverage(y.sizes));
    return useful[Math.floor(r() * Math.max(1, Math.ceil(useful.length / 4)))]!.a;
  },
  /** A person who only ever weighs one shape against one other (sorting by comparisons). */
  pairwise: (cands, r) => {
    if (cands.length === 1) return answer(cands, r);
    const pick = best(PAIRS, cands, onAverage);
    return split(pick, cands).length > 1 ? pick : best(WEIGHINGS, cands, onAverage);
  },
} satisfies Record<string, Bot>;

/** One game with the real rules. */
export function play(puzzle: Puzzle, bot: Bot, seed: number): CompleteResult {
  const r = rng(seed);
  const state: State = { actions: [] };
  // Free clues are already on screen.
  let cands = candidates(state, puzzle);
  for (;;) {
    const action = bot(cands, r, state);
    state.actions.push(action);
    const result = resultOf(state, puzzle, MAX_TRIES);
    if (result) return result;
    const seen = outcomeOf(action, puzzle.weights);
    cands = cands.filter((c) => outcomeOf(action, c) === seen);
  }
}

export function tierOf(r: CompleteResult): string {
  if (r.outcome === "lost") return "missed";
  const score = r.score ?? 0;
  return r.perfect || score === 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : "cleared";
}

export interface Summary {
  winRate: number;
  medianTries: number;
  meanTries: number;
  /** Tries used in the slowest win. */
  worstWin: number;
  tiers: Record<string, number>;
}

export function simulate(puzzles: Puzzle[], bot: Bot, runsPerPuzzle: number): Summary {
  const results = puzzles.flatMap((p, i) => Array.from({ length: runsPerPuzzle }, (_, s) => play(p, bot, i * 1009 + s * 7919 + 1)));
  const tries = results.map((x) => x.tries).sort((a, b) => a - b);
  const tiers: Record<string, number> = {};
  for (const x of results) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  return {
    winRate: results.filter((x) => x.outcome === "won").length / results.length,
    medianTries: tries[Math.floor(tries.length / 2)]!,
    meanTries: tries.reduce((s, t) => s + t, 0) / tries.length,
    worstWin: Math.max(0, ...results.filter((x) => x.outcome === "won").map((x) => x.tries)),
    tiers,
  };
}

export const EVERY_PUZZLE: Puzzle[] = ALL.map((weights) => ({ weights }));
