/**
 * Bot players for the difficulty simulations (difficulty.test.ts, playtest.test.ts). Test-only, never bundled.
 *
 * Bots can't read, so each gets a "reading" of the six contents cards: a score for how likely each
 * title is to belong to each card. They then play the real rules from logic.ts.
 */
import { ARTICLE_COUNT, emptyShelf, hits, place, pounce, resultOf, type State, statusOf } from "./logic";

/** Small seeded PRNG so runs are reproducible. */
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
export const gumbel = (r: Rand) => -Math.log(-Math.log(r() + 1e-12));

/** Every way to shelve six titles. Card i belongs to article i. */
export const SHELVES: number[][] = [];
(function gen(prefix: number[]) {
  if (prefix.length === ARTICLE_COUNT) SHELVES.push(prefix);
  else for (let a = 0; a < ARTICLE_COUNT; a++) if (!prefix.includes(a)) gen([...prefix, a]);
})([]);

/** reading[card][article]: how strongly the bot believes that title goes on that card. */
export type Reading = number[][];

/**
 * A reader who can tell which look-alike group each card belongs to (cards in a group could each be any
 * of the group's titles; a card alone in its group is certain), and within a group leans toward the truth
 * with `signal` (0 = a coin flip) plus noise.
 */
export function groupReading(groups: number[][], signal: number, r: Rand): Reading {
  const reading = Array.from({ length: ARTICLE_COUNT }, () => Array(ARTICLE_COUNT).fill(-50) as number[]);
  for (let card = 0; card < ARTICLE_COUNT; card++) {
    const group = groups.find((g) => g.includes(card)) ?? [card];
    for (const a of group) reading[card]![a] = (a === card ? signal : 0) + gumbel(r);
  }
  return reading;
}

const likelihood = (shelf: number[], reading: Reading) => shelf.reduce((sum, a, card) => sum + reading[card]![a]!, 0);
export const overlap = (a: number[], b: number[]) => a.filter((x, i) => x === b[i]).length;

/** Best-read shelf not yet tried; with `infer`, also consistent with every earlier count. */
export function bestShelf(state: State, reading: Reading, infer: boolean): number[] {
  let best: number[] | null = null;
  let bestScore = -Infinity;
  for (const s of SHELVES) {
    if (state.pounces.some((p) => overlap(p, s) === ARTICLE_COUNT)) continue;
    if (infer && !state.pounces.every((p) => overlap(p, s) === hits(p))) continue;
    const score = likelihood(s, reading);
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best ?? SHELVES[0]!;
}

export type Choose = (state: State, reading: Reading, r: Rand) => number[];

export interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

/** Drive one game through the real rules: place each title, then pounce. */
export function play(choose: Choose, reading: Reading, r: Rand, maxTries: number): Run {
  let state: State = { shelf: emptyShelf(), pounces: [] };
  while (statusOf(state, maxTries) === "playing") {
    const shelf = choose(state, reading, r);
    shelf.forEach((article, card) => (state = place(state, maxTries, article, card)));
    const next = pounce(state, maxTries);
    if (next === state) throw new Error(`${JSON.stringify(shelf)} could not be pounced on`);
    state = next;
  }
  const result = resultOf(state, maxTries);
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

export function summarize(runs: Run[], maxTries: number) {
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tier = (x: Run) => (!x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared");
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    /** Good or better: a score of 60 or more. */
    goodRate: runs.filter((x) => x.won && x.score >= 60).length / runs.length,
    // A loss counts as one more pounce than allowed.
    medianTries: median(runs.map((x) => (x.won ? x.tries : maxTries + 1))),
    medianScore: median(runs.map((x) => x.score)),
    perfectRate: runs.filter((x) => x.perfect).length / runs.length,
    tiers,
  };
}
export type Summary = ReturnType<typeof summarize>;
