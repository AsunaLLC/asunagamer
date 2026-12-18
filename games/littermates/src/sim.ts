/**
 * Bot players for the difficulty simulations (difficulty.test.ts and
 * playtest.test.ts). DOM-free, and only tests import it.
 *
 * A miss says only "not the pair", so a round is won by knowing species, not
 * by decoding feedback. Knowledge is modelled per round, decided before the
 * first guess: the bot knows the pair, is sure of one littermate (a hunch),
 * or knows nothing. Without the pair it guesses pairs it hasn't tried, and a
 * lured bot reaches for the lookalike pair first.
 */
import { kinOf, type Pick, progressOf, type Puzzle, resultOf, type Round, type State } from "./logic";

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

export const ALL_PAIRS: readonly Pick[] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
const same = (a: Pick, b: Pick) => a[0] === b[0] && a[1] === b[1];

export type Knowledge = "pair" | "one" | "none";

export interface Bot {
  knows(round: Round, index: number, r: Rand): Knowledge;
  /** Reaches for the lookalike pair first when it doesn't know the answer. */
  lured: boolean;
}

/**
 * How often a typical player knows a round, by its difficulty label:
 * [knows the pair, sure of one littermate]. A judgement call, stated so the
 * numbers can be argued with.
 */
export const FAMILIARITY: Readonly<Record<string, readonly [number, number]>> = {
  "Warm-up": [0.9, 0.1],
  Easy: [0.7, 0.2],
  Tricky: [0.4, 0.35],
  Hard: [0.25, 0.35],
  "Deep cut": [0.1, 0.35],
  Brutal: [0.05, 0.3],
};

function familiar(round: Round, _i: number, r: Rand): Knowledge {
  const [pair, one] = FAMILIARITY[round.level] ?? [0, 0];
  const u = r();
  return u < pair ? "pair" : u < pair + one ? "one" : "none";
}

export const BOTS = {
  /** Random: any pair it hasn't tried, every time. */
  random: { knows: () => "none", lured: false },
  /** Naive: no biology; reaches for the lookalike, then guesses. */
  naive: { knows: () => "none", lured: true },
  /** Hunches: sure of one littermate in every round, never the pair. */
  hunches: { knows: () => "one", lured: true },
  /** Typical: knowledge by difficulty label (FAMILIARITY). */
  typical: { knows: familiar, lured: true },
  /** Keen: knows every pair but the last round's, where it has a hunch. */
  keen: { knows: (_r, i) => (i < 5 ? "pair" : "one"), lured: true },
  /** Strong: knows every tree. */
  strong: { knows: () => "pair", lured: false },
} satisfies Record<string, Bot>;

export interface Case {
  puzzle: Puzzle;
  /** Per round: the lookalike pair (one littermate + the lookalike). */
  lures: readonly Pick[];
}

export interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

/** Drive one bot through one puzzle using the real rules. */
export function play(c: Case, bot: Bot, r: Rand): Run {
  const state: State = { picks: [], advanced: 0 };
  const known = c.puzzle.rounds.map((round, i) => bot.knows(round, i, r));
  const hunch = c.puzzle.rounds.map((round) => kinOf(round)[r() < 0.5 ? 0 : 1]!);
  for (;;) {
    const prog = progressOf(state, c.puzzle);
    if (prog.finished) break;
    const i = prog.current;
    const round = c.puzzle.rounds[i]!;
    const tried = prog.rounds[i]!.picks;
    let pool = ALL_PAIRS.filter((p) => !tried.some((t) => same(t, p)));
    if (known[i] === "pair") pool = [kinOf(round)];
    else if (known[i] === "one") pool = pool.filter((p) => p.includes(hunch[i]!));
    const lure = c.lures[i];
    const pick = bot.lured && lure && pool.some((p) => same(p, lure)) ? lure : pool[Math.floor(r() * pool.length)]!;
    state.picks.push([pick[0], pick[1]]);
    state.advanced = progressOf(state, c.puzzle).resolved;
  }
  const result = resultOf(state, c.puzzle);
  return { won: result.outcome === "won", tries: result.tries, score: result.score, perfect: result.perfect };
}

const TIERS = ["purrfect", "great", "good", "cleared", "missed"] as const;
function tierOf(x: Run): (typeof TIERS)[number] {
  return !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
}

export interface Summary {
  winRate: number;
  medianTries: number;
  medianScore: number;
  meanScore: number;
  tiers: Partial<Record<(typeof TIERS)[number], number>>;
  /** Share of runs per tier, Purrfect / Great / Good / Cleared / Knocked off, in percent. */
  spread: string;
}

export function summarize(runs: Run[]): Summary {
  const median = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Summary["tiers"] = {};
  for (const x of runs) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  const pct = (n = 0) => Math.round((100 * n) / runs.length);
  return {
    winRate: Math.round((1000 * runs.filter((x) => x.won).length) / runs.length) / 1000,
    medianTries: median(runs.map((x) => x.tries)),
    medianScore: median(runs.map((x) => x.score)),
    meanScore: Math.round(runs.reduce((sum, x) => sum + x.score, 0) / runs.length),
    tiers,
    spread: TIERS.map((t) => pct(tiers[t])).join(" / "),
  };
}

export function simulate(cases: readonly Case[], bot: Bot, seed: number, runsPerCase: number): Summary {
  const r = rng(seed);
  const runs: Run[] = [];
  for (const c of cases) for (let k = 0; k < runsPerCase; k++) runs.push(play(c, bot, r));
  return summarize(runs);
}

/** Every bot on the same cases, for a printed table. */
export function simulateAll(cases: readonly Case[], runsPerCase: number) {
  const out = {} as Record<keyof typeof BOTS, Summary>;
  Object.entries(BOTS).forEach(([name, bot], k) => {
    out[name as keyof typeof BOTS] = simulate(cases, bot, 11 + k, runsPerCase);
  });
  return out;
}

export function table(results: Record<string, Summary>) {
  return Object.fromEntries(Object.entries(results).map(([k, { tiers: _t, ...rest }]) => [k, rest]));
}
