/**
 * Bot players for the difficulty simulations (difficulty.test.ts, levels.test.ts).
 * DOM-free; plays the real rules from logic.ts.
 *
 * A bot's knowledge is a belief about each person's birth and death years:
 * the truth plus an error, larger for some people than others (nobody knows
 * every date equally well). From that belief it rates every full placement by
 * how likely the web's lines and gaps are, and checks the likeliest one.
 * Bots that use the count keep only placements that would have scored exactly
 * what every earlier check scored, if they were the answer.
 */
import {
  check,
  isValidPuzzle,
  linesOf,
  overlapMatrix,
  pairsRight,
  type Person,
  type Puzzle,
  resultOf,
  type State,
  statusOf,
  emptyBoard,
  dotPairs,
  PEOPLE,
} from "./logic";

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

export function gauss(r: Rand): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

const permCache = new Map<number, number[][]>();
/** Every ordering of 0..n-1. */
export function permutations(n: number): number[][] {
  const hit = permCache.get(n);
  if (hit) return hit;
  const out: number[][] = [];
  const walk = (rest: number[], acc: number[]) => {
    if (!rest.length) out.push(acc);
    rest.forEach((x, i) => walk([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, x]));
  };
  walk(Array.from({ length: n }, (_, i) => i), []);
  permCache.set(n, out);
  return out;
}

// ------------------------------------------------------------------ knowledge

export interface Belief {
  born: number;
  died: number;
  /** How unsure the bot is about this person, in years. */
  sd: number;
}

export interface Knowledge {
  /** Typical error in years for a person the bot knows only roughly. */
  sd: number;
  /** Assume every lifespan is this long (the naive "sort by era" reader), instead of believing a length. */
  fixedSpan?: number;
}

/**
 * What a bot believes about each person. Per person, the error scale is 0.5x,
 * 1x or 2x `sd` (a well-known, a roughly known and a hazy name); the error
 * moves the whole life (era) and, less, its length.
 */
export function believe(people: readonly Person[], k: Knowledge, r: Rand): Belief[] {
  return people.map((p) => {
    const sd = k.sd * [0.5, 1, 2][Math.floor(r() * 3)]!;
    const shift = gauss(r) * sd;
    if (k.fixedSpan !== undefined) {
      const mid = (p.born + p.died) / 2 + shift;
      return { born: mid - k.fixedSpan / 2, died: mid + k.fixedSpan / 2, sd: Math.max(1, sd) };
    }
    const stretch = gauss(r) * sd * 0.5;
    return { born: p.born + shift - stretch / 2, died: p.died + shift + stretch / 2, sd: Math.max(1, sd) };
  });
}

/** Standard normal CDF (Abramowitz-Stegun). */
function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

/** log P(overlap) and log P(no overlap) for every two people, from the beliefs. */
function pairOdds(beliefs: readonly Belief[]): { yes: number[][]; no: number[][] } {
  const yes = beliefs.map(() => beliefs.map(() => 0));
  const no = beliefs.map(() => beliefs.map(() => 0));
  beliefs.forEach((a, i) =>
    beliefs.forEach((b, j) => {
      if (i === j) return;
      const m = Math.min(a.died, b.died) - Math.max(a.born, b.born);
      const p = Math.min(0.995, Math.max(0.005, phi(m / Math.hypot(a.sd, b.sd))));
      yes[i]![j] = Math.log(p);
      no[i]![j] = Math.log(1 - p);
    }),
  );
  return { yes, no };
}

// ------------------------------------------------------------------ bots

export interface Bot {
  /** The next full board to check, given the checks so far and their counts. */
  next(checks: readonly number[][], counts: readonly number[]): number[];
}

export interface BotSpec {
  knowledge: Knowledge | null;
  /** Keep only placements consistent with every earlier count. */
  useCounts: boolean;
  /** Only remember the last check's count (a person who doesn't cross-check every clue). */
  lastCountOnly?: boolean;
}

const key = (b: readonly number[]) => b.join(",");

/** Builds a bot for one puzzle. Knowledge null = random placements. */
export function makeBot(puzzle: Puzzle, spec: BotSpec, r: Rand): Bot {
  const n = puzzle.dots.length;
  const lines = linesOf(puzzle);
  const perms = permutations(n);
  const pairs = dotPairs(n);
  let ranked: number[][];
  if (spec.knowledge) {
    const { yes, no } = pairOdds(believe(puzzle.people, spec.knowledge, r));
    const score = (b: number[]) => {
      let s = 0;
      for (const [a, c] of pairs) s += lines[a]![c] ? yes[b[a]!]![b[c]!]! : no[b[a]!]![b[c]!]!;
      return s;
    };
    // Ties broken at random, so bots don't share a fixed bias.
    ranked = perms
      .map((b) => ({ b, s: score(b) + r() * 1e-6 }))
      .sort((x, y) => y.s - x.s)
      .map((x) => x.b);
  } else {
    ranked = [...perms];
    for (let i = ranked.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [ranked[i], ranked[j]] = [ranked[j]!, ranked[i]!];
    }
  }

  /** If `h` (people per dot) were the answer, would `c` have scored `count`? */
  const consistent = (h: number[], c: readonly number[], count: number) => {
    const pos: number[] = [];
    h.forEach((person, dot) => (pos[person] = dot));
    let right = 0;
    for (const [a, b] of pairs) if (lines[a]![b] === lines[pos[c[a]!]!]![pos[c[b]!]!]) right++;
    return right === count;
  };

  return {
    next(checks, counts) {
      const tried = new Set(checks.map(key));
      const from = spec.lastCountOnly ? Math.max(0, checks.length - 1) : 0;
      for (const b of ranked) {
        if (tried.has(key(b))) continue;
        if (spec.useCounts && !checks.every((c, i) => i < from || consistent(b, c, counts[i]!))) continue;
        return b;
      }
      return ranked.find((b) => !tried.has(key(b)))!;
    },
  };
}

export interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

export function play(puzzle: Puzzle, bot: Bot, maxTries: number): Run {
  let state: State = { board: emptyBoard(puzzle.dots.length), checks: [] };
  const lines = linesOf(puzzle);
  const overlap = overlapMatrix(puzzle.people);
  const counts: number[] = [];
  while (statusOf(puzzle, state, maxTries) === "playing") {
    const board = bot.next(state.checks, counts);
    state = check(puzzle, { board: [...board], checks: state.checks }, maxTries);
    counts.push(pairsRight(lines, overlap, board));
  }
  const result = resultOf(puzzle, state, maxTries)!;
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

export interface Summary {
  winRate: number;
  medianTries: number;
  medianScore: number;
  tiers: Record<string, number>;
}

export function summarize(runs: Run[]): Summary {
  const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tier = (x: Run) =>
    !x.won ? "missed" : x.perfect || x.score === 100 ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    medianTries: mid(runs.filter((x) => x.won).map((x) => x.tries).concat(runs.filter((x) => !x.won).map(() => 99))),
    medianScore: mid(runs.map((x) => x.score)),
    tiers,
  };
}

// ------------------------------------------------------------------ the players

/** The bots the gates use. Year errors are per-person scales (0.5x / 1x / 2x). */
export const BOTS = {
  /** Any placement. */
  random: { knowledge: null, useCounts: false },
  /** Sorts by remembered era and assumes everyone lived about 60 years; never reads the count. */
  naive: { knowledge: { sd: 15, fixedSpan: 60 }, useCounts: false },
  /** Knows the dates as well as the strong player but never reasons from the count: it just checks its next best guess. */
  skipper: { knowledge: { sd: 8 }, useCounts: false },
  /** A casual player: rough dates (about 15 years off) and only the last count in mind. */
  casual: { knowledge: { sd: 15 }, useCounts: true, lastCountOnly: true },
  /** A decent player: hazy dates (about 20 years off, 10 for the famous, 40 for the obscure) and reasons from every count. */
  typical: { knowledge: { sd: 20 }, useCounts: true },
  /** Good dates (about 8 years off) and cross-checks every count. */
  strong: { knowledge: { sd: 8 }, useCounts: true },
} satisfies Record<string, BotSpec>;

/** Keep in step with package.json purrhaps.maxTries (logic.test.ts checks). */
export const MAX_TRIES = 4;

// ------------------------------------------------------------------ puzzles for the sims

/**
 * A puzzle the way Mewtex writes them: six near-contemporaries whose lives
 * fall within about a century and a half, a connected web with gaps.
 */
export function generatePuzzle(r: Rand, n = PEOPLE, filter: (p: Puzzle) => boolean = () => true): Puzzle {
  for (;;) {
    const centre = 1300 + Math.floor(r() * 600);
    const people: Person[] = Array.from({ length: n }, (_, i) => {
      const born = centre + Math.floor((r() - 0.5) * 150);
      const died = born + 30 + Math.floor(r() * 60);
      return { id: `p${i}`, name: `Person ${i}`, born, died, wikidata: `Q${i + 1}` };
    });
    // Dots on a circle: the sims only read the lines, and a circle keeps every line clear of other dots.
    const dots = Array.from({ length: n }, (_, i) => ({
      x: 50 + 42 * Math.cos((2 * Math.PI * i) / n),
      y: 50 + 42 * Math.sin((2 * Math.PI * i) / n),
    }));
    const puzzle: Puzzle = { people, dots, answer: people.map((p) => p.id) };
    if (isValidPuzzle(puzzle) && filter(puzzle)) return puzzle;
  }
}

/** Play one bot `runs` times on one puzzle, seeded, so the numbers are the same every time. */
export function simulate(puzzle: Puzzle, bot: keyof typeof BOTS, runs: number, seed = 7, maxTries = MAX_TRIES): Summary {
  const r = rng(seed);
  return summarize(Array.from({ length: runs }, () => play(puzzle, makeBot(puzzle, BOTS[bot]!, r), maxTries)));
}
