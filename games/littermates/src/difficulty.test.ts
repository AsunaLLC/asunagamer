/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots play the real rules from logic.ts on today's payload and on generated
 * puzzles of the same shape, and the test asserts the depth targets. Keep it
 * committed so a rules change can't silently make the game trivial or
 * impossible.
 *
 * Knowledge is modelled per round: a bot either knows the littermates (and
 * pounces on them first) or it doesn't, and then plays by its strategy. The
 * A miss rules out only the attempted pair, so knowledge of the species
 * matters more than it did with count-based feedback.
 */
import { describe, expect, it } from "vitest";
import {
  candidates,
  kinOf,
  markOf,
  type Pick,
  progressOf,
  type Puzzle,
  resultOf,
  type Round,
  type State,
  toPick,
} from "./logic";

const MAX_PAWS = 12; // keep in step with package.json purrhaps.maxTries
const PUZZLES = 61; // today's payload + 60 generated
const RUNS_PER_PUZZLE = 20;

const days = import.meta.glob<{ game: string; puzzle: Puzzle }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const TODAY = Object.values(days).find((d) => d.game === "littermates")!.puzzle;

/**
 * The tempting wrong pair in each of today's rounds: one littermate and the
 * lookalike. Gorilla + chimp, hyena + wolf, hippo + pig, red panda + giant
 * panda, falcon + eagle, flamingo + spoonbill.
 */
const TODAY_LURES: Pick[] = [[0, 3], [0, 1], [0, 1], [0, 1], [0, 3], [0, 2]];

// ---------------------------------------------------------------- helpers

/** Small seeded PRNG so runs are reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const choose = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
const ALL_PAIRS: Pick[] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
const same = (a: Pick, b: Pick) => a[0] === b[0] && a[1] === b[1];

interface Case {
  puzzle: Puzzle;
  /** Per round: the lookalike pair a naive player reaches for first. */
  lures: Pick[];
}

function cases(count: number): Case[] {
  const r = rng(1);
  const out: Case[] = [{ puzzle: TODAY, lures: TODAY_LURES }];
  while (out.length < count) {
    const rounds: Round[] = TODAY.rounds.map((base, i) => {
      const tree = [0, 1, 2, 3];
      for (let k = 3; k > 0; k--) {
        const j = Math.floor(r() * (k + 1));
        [tree[k], tree[j]] = [tree[j]!, tree[k]!];
      }
      return { ...base, species: base.species.map((s) => ({ ...s, name: `${s.name} ${out.length}.${i}` })), tree };
    });
    // The lure pairs a littermate with the "next" species, the classic lookalike.
    const lures = rounds.map((rd) => toPick(rd.tree[r() < 0.5 ? 0 : 1]!, rd.tree[2]!));
    out.push({ puzzle: { ...TODAY, rounds }, lures });
  }
  return out;
}

/** How a bot chooses its next pounce in a round it doesn't know. */
type Strategy = (round: Round, tried: Pick[], marks: ReturnType<typeof markOf>[], lure: Pick, r: Rand) => Pick;

interface Bot {
  /** Rounds (by index) whose littermates the bot knows. */
  knows: (round: number) => boolean;
  strategy: Strategy;
}

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

/** Drive one bot through one puzzle using the real rules. */
function play(c: Case, bot: Bot, r: Rand): Run {
  const state: State = { picks: [], advanced: 0 };
  for (;;) {
    const prog = progressOf(state, c.puzzle, MAX_PAWS);
    if (prog.finished) break;
    const i = prog.current;
    const round = c.puzzle.rounds[i]!;
    const { picks, marks } = prog.rounds[i]!;
    const pick = bot.knows(i) ? kinOf(round) : bot.strategy(round, picks, marks, c.lures[i]!, r);
    if (picks.some((p) => same(p, pick))) throw new Error("bot repeated a pair");
    state.picks.push(pick);
    state.advanced = progressOf(state, c.puzzle, MAX_PAWS).resolved;
  }
  const result = resultOf(state, c.puzzle, MAX_PAWS);
  return { won: result.outcome === "won", tries: result.tries, score: result.score, perfect: result.perfect };
}

function tierOf(x: Run) {
  return !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";
}

function summarize(runs: Run[]) {
  const median = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  return {
    winRate: Math.round((1000 * runs.filter((x) => x.won).length) / runs.length) / 1000,
    medianTries: median(runs.map((x) => x.tries)),
    medianScore: median(runs.map((x) => x.score)),
    tiers,
    spread: ["purrfect", "great", "good", "cleared", "missed"].map((t) => `${t[0]}${tiers[t] ?? 0}`).join(" "),
  };
}

function simulate(bot: Bot, seed: number) {
  const r = rng(seed);
  const runs: Run[] = [];
  for (const c of cases(PUZZLES)) for (let k = 0; k < RUNS_PER_PUZZLE; k++) runs.push(play(c, bot, r));
  return summarize(runs);
}

// ------------------------------------------------------------- strategies

const untried = (tried: Pick[]) => ALL_PAIRS.filter((p) => !tried.some((t) => same(t, p)));

/** Any pair it hasn't tried, ignoring what the misses said. */
const blind: Strategy = (_round, tried, _marks, _lure, r) => choose(untried(tried), r);
/** The lookalike first, then blind. */
const lureThenBlind: Strategy = (round, tried, marks, lure, r) =>
  tried.length === 0 ? lure : blind(round, tried, marks, lure, r);
/** Only pairs that fit every mark so far. */
const reason: Strategy = (round, tried, marks, _lure, r) => choose(candidates(round, tried, marks), r);
/** The lookalike first, then reason from the marks. */
const lureThenReason: Strategy = (round, tried, marks, lure, r) =>
  tried.length === 0 ? lure : reason(round, tried, marks, lure, r);

const nobody = () => false;
const warmUps = (i: number) => i < 3;

// ------------------------------------------------------------------- bots

const bots = {
  /** Random: a legal pair, uniformly, every time. */
  random: { knows: nobody, strategy: blind },
  /** Naive: reaches for the lookalike, then guesses; no inference. */
  naive: { knows: nobody, strategy: lureThenBlind },
  /** Mechanic-skipper: knows the three warm-ups, but ignores what misses say. */
  skipper: { knows: warmUps, strategy: lureThenBlind },
  /** Typical: the same knowledge as the skipper, and tracks the marks. */
  typical: { knows: warmUps, strategy: lureThenReason },
  /** Keen: knows all but the brutal last round, and reasons from the marks. */
  keen: { knows: (i: number) => i < 5, strategy: lureThenReason },
  /** Logician: knows no biology at all, and tracks the marks. */
  logician: { knows: nobody, strategy: reason },
  /** Strong: knows every tree. */
  strong: { knows: () => true, strategy: reason },
} satisfies Record<string, Bot>;

// ------------------------------------------------------------- the targets

describe("difficulty", () => {
  const random = simulate(bots.random, 11);
  const naive = simulate(bots.naive, 12);
  const skipper = simulate(bots.skipper, 13);
  const typical = simulate(bots.typical, 14);
  const keen = simulate(bots.keen, 17);
  const logician = simulate(bots.logician, 15);
  const strong = simulate(bots.strong, 16);
  const row = ({ tiers: _t, ...rest }: ReturnType<typeof summarize>) => rest;
  console.table(Object.fromEntries(Object.entries({ random, naive, skipper, typical, keen, logician, strong }).map(([k, v]) => [k, row(v)])));

  it("models today's lures as misses despite including one littermate", () => {
    TODAY.rounds.forEach((round, i) => {
      expect(TODAY_LURES[i]!.filter((n) => kinOf(round).includes(n))).toHaveLength(1);
      expect(markOf(round, TODAY_LURES[i]!)).toBe("miss");
    });
  });
  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it("the naive heuristic often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
  });
  it("knowing the species is more useful than guessing", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
    // Both strategies only exclude previously tried pairs.
    expect(Math.abs(typical.winRate - skipper.winRate)).toBeLessThan(0.05);
  });
  it("tracking misses alone isn't enough: knowing biology matters", () => {
    expect(logician.winRate).toBeLessThan(typical.winRate - 0.1);
  });
  it("a strong player wins with lives to spare, and Purrfect is reachable", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_PAWS - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.tiers.purrfect ?? 0).toBeGreaterThan(0);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, typical, keen, logician, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(Object.keys(typical.tiers).length).toBeGreaterThanOrEqual(3);
  });
});
