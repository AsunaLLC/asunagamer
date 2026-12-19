/**
 * Bot players for the difficulty simulations (difficulty.test.ts), the quality gate in content.ts and the
 * generator script. Never bundled into the game (main.ts doesn't import it).
 *
 * Every bot files each new word by deciding, for each dictionary word, whether the new word comes before
 * or after it (or not knowing), then choosing the gap that breaks the fewest of those beliefs.
 */
import { answerOf, directPairs, emptyState, fileWord, firstDiff, type Puzzle, relation, resultOf, rightCount, submit } from "./logic";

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

type Belief = "before" | "after" | null;

/** The gap that breaks the fewest beliefs (ties broken at random). */
function bestGap(beliefs: Belief[], r: Rand): number {
  const n = beliefs.length;
  let best: number[] = [];
  let fewest = Infinity;
  for (let g = 0; g <= n; g++) {
    let broken = 0;
    beliefs.forEach((b, k) => {
      if (b === "before" && k < g) broken++; // the word should sit above row k
      if (b === "after" && k >= g) broken++; // the word should sit below row k
    });
    if (broken < fewest) {
      fewest = broken;
      best = [g];
    } else if (broken === fewest) best.push(g);
  }
  return best[Math.floor(r() * best.length)]!;
}

export type Bot = (puzzle: Puzzle, r: Rand) => number[];

/** Files every word in a random gap. */
export const randomBot: Bot = (p, r) => p.newWords.map(() => Math.floor(r() * (p.dictionary.length + 1)));

/** Skips the core mechanic: assumes the normal A to Z alphabet and files by it. */
export const abcBot: Bot = (p, r) =>
  p.newWords.map((w) => bestGap(p.dictionary.map((d) => (w < d ? "before" : "after")), r));

/**
 * Reads each letter pair off neighbouring rows, and follows a chain of L pairs (r before t, t before m, so
 * r before m) with probability `follow` ** (L - 1). A letter comparison it can't make is a shrug, consistent
 * across the whole puzzle. `follow` 0 is the naive reader (no chains), 1 the strong solver.
 */
export function chainBot(follow: number): Bot {
  return (p, r) => {
    const pairs = directPairs(p.dictionary);
    const decided = new Map<string, boolean>();
    const knows = (a: string, b: string, chain: number) => {
      if (chain <= 1) return true;
      const key = a < b ? a + b : b + a;
      if (!decided.has(key)) decided.set(key, r() < follow ** (chain - 1));
      return decided.get(key)!;
    };
    return p.newWords.map((w) =>
      bestGap(
        p.dictionary.map((d) => {
          const { rel, chain } = relation(pairs, w, d);
          if (rel === "unknown") return null;
          const i = firstDiff(w, d);
          if (i !== -1 && !knows(w[i]!, d[i]!, chain)) return null;
          return rel;
        }),
        r,
      ),
    );
  };
}

export const naiveBot = chainBot(0);
/** A decent player: reads every neighbouring pair, follows a two-step chain 70% of the time, longer ones less. */
export const TYPICAL_FOLLOW = 0.7;
export const typicalBot = chainBot(TYPICAL_FOLLOW);
export const strongBot = chainBot(1);

export interface Tally {
  runs: number;
  wins: number;
  perfect: number;
  /** How many runs got 0..5 right. */
  byRight: number[];
}

/** File the words in these gaps through the real rules, submit, and read the result and how many were right. */
export function playFiling(puzzle: Puzzle, gaps: readonly number[]) {
  let state = emptyState();
  gaps.forEach((gap, i) => (state = fileWord(state, puzzle, i, gap)));
  state = submit(state);
  return { result: resultOf(state, puzzle)!, right: rightCount(state.submitted ?? [], answerOf(puzzle)) };
}

/** One bot run through the real rules: file every word where the bot says, submit, read the result. */
export function playBot(bot: Bot, puzzle: Puzzle, r: Rand) {
  return playFiling(puzzle, bot(puzzle, r));
}

/** Play `bot` `runs` times on each puzzle. */
export function tally(bot: Bot, puzzles: readonly Puzzle[], runs: number, seed = 1): Tally {
  const r = rng(seed);
  const t: Tally = { runs: 0, wins: 0, perfect: 0, byRight: [0, 0, 0, 0, 0, 0] };
  for (const p of puzzles) {
    for (let i = 0; i < runs; i++) {
      const { result, right } = playBot(bot, p, r);
      t.runs++;
      t.byRight[right]!++;
      if (result.outcome === "won") t.wins++;
      if (result.perfect) t.perfect++;
    }
  }
  return t;
}

export const rate = (n: number, of: number) => (of ? n / of : 0);

/** Share of runs that filed at least `k` words right. */
export const atLeast = (t: Tally, k: number) => rate(t.byRight.slice(k).reduce((s, n) => s + n, 0), t.runs);

/** Mean words filed right. */
export const meanRight = (t: Tally) => rate(t.byRight.reduce((s, n, i) => s + n * i, 0), t.runs);
