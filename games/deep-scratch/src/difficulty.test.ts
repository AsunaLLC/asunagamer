/**
 * Difficulty simulation (see .claude/skills/purrhaps-game-generation).
 *
 * Deep Scratch is a knowledge game, so the bots differ in what they know and
 * how they choose, and play the real rules from logic.ts on today's payload
 * plus generated puzzles (random subsets of today's list with perturbed
 * pageviews). The core mechanic is digging for the least-read answers; the
 * "skipper" knows the whole list but ignores how obscure each answer is.
 */
import { describe, expect, it } from "vitest";
import puzzleJson from "../data/puzzle.json";
import { judge, buildLookup, pounceFor, type Puzzle, type State, statusOf, summarize } from "./logic";

const MAX_TRIES = 8; // keep in step with package.json purrhaps.maxTries
const RUNS = 60;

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
const gauss = (r: Rand) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
function shuffle<T>(xs: T[], r: Rand): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const today = puzzleJson as unknown as Puzzle;

/** Today's list, then lists built like it: 30–54 of its answers with pageviews shaken by up to ~2x. */
function puzzles(count: number): Puzzle[] {
  const r = rng(1);
  const out = [today];
  while (out.length < count) {
    const size = 30 + Math.floor(r() * 25);
    const answers = shuffle(today.answers, r)
      .slice(0, size)
      .map((a) => ({ ...a, views: Math.round(a.views * Math.exp(0.35 * gauss(r))) }));
    out.push({ ...today, answers, deepCuts: Math.max(today.picks, Math.round(size * 0.18)) });
  }
  return out;
}

/** A bot names one place per turn; the game decides what it costs. */
type Bot = (puzzle: Puzzle, r: Rand) => (state: State) => string;

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

function play(puzzle: Puzzle, next: (state: State) => string): Run {
  const table = buildLookup(puzzle);
  const state: State = { pounces: [] };
  for (let turn = 0; turn < 300 && statusOf(state, puzzle, MAX_TRIES) === "playing"; turn++) {
    const p = pounceFor(judge(state, puzzle, table, next(state)));
    if (p) state.pounces.push(p);
  }
  const s = summarize(state, puzzle, MAX_TRIES);
  return { won: s.status === "won", tries: state.pounces.length, score: s.score, perfect: s.perfect };
}

const tierOf = (x: Run) =>
  !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

function simulate(bot: Bot, seed: number) {
  const r = rng(seed);
  const runs = puzzles(RUNS).map((p) => play(p, bot(p, r)));
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    medianTries: median(runs.map((x) => x.tries)),
    medianScore: median(runs.map((x) => x.score)),
    perfects: runs.filter((x) => x.perfect).length,
    tiers: JSON.stringify(tiers),
  };
}

const wrongs = (p: Puzzle) => p.others.filter((o) => o.costly).map((o) => o.name);
const byViews = (p: Puzzle, dir: 1 | -1) => [...p.answers].sort((a, b) => dir * (a.views - b.views)).map((a) => a.name);

/** Names in order, skipping ones already said. */
const sayInOrder = (names: string[]) => {
  let i = 0;
  return () => names[i++ % names.length]!;
};

/** Random: names UN members uniformly, never repeating. */
const randomBot: Bot = (p, r) => sayInOrder(shuffle([...p.answers.map((a) => a.name), ...wrongs(p)], r));

/** Naive: half-remembers the rule (a coin flip per guess), and reaches for famous names first. */
const naiveBot: Bot = (p, r) => {
  const valid = byViews(p, -1);
  const wrong = shuffle(wrongs(p), r);
  const names: string[] = [];
  while (valid.length || wrong.length) names.push((r() < 0.5 ? valid.shift() : wrong.shift()) ?? valid.shift() ?? wrong.shift()!);
  return sayInOrder(names);
};

/** Obvious: knows the rule, names the most famous answers, with a little noise in what comes to mind. */
const obviousBot: Bot = (p, r) =>
  sayInOrder(
    [...p.answers]
      .map((a) => ({ a, k: Math.log(a.views) + 0.25 * gauss(r) }))
      .sort((x, y) => y.k - x.k)
      .map((x) => x.a.name),
  );

/** Skipper: knows every answer but ignores the core mechanic (obscurity): any valid answer will do. */
const skipperBot: Bot = (p, r) => sayInOrder(shuffle(p.answers.map((a) => a.name), r));

/**
 * Gambler: knows most of the list and digs for obscure answers, but its sense of
 * obscurity is fuzzy (≈1.6x pageview error) and a third of its deep guesses
 * are countries it wrongly believes drive on the left.
 */
const gamblerBot: Bot = (p, r) => {
  const known = p.answers.filter(() => r() < 0.8);
  const guesses = known
    .map((a) => ({ name: a.name, k: Math.log(a.views) + 0.5 * gauss(r) }))
    .sort((x, y) => x.k - y.k)
    .map((x) => x.name);
  const wrong = shuffle(wrongs(p), r);
  const names: string[] = [];
  for (const g of guesses) {
    if (r() < 1 / 3 && wrong.length) names.push(wrong.shift()!);
    names.push(g);
  }
  return sayInOrder(names.length ? names : byViews(p, 1));
};

/** Strong: knows the list and the pageviews; names the least-read answers. */
const strongBot: Bot = (p) => sayInOrder(byViews(p, 1));

describe("difficulty", () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const obvious = simulate(obviousBot, 13);
  const skipper = simulate(skipperBot, 14);
  const gambler = simulate(gamblerBot, 15);
  const strong = simulate(strongBot, 16);
  console.table({ random, naive, obvious, skipper, gambler, strong });

  it("random play rarely clears it", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.1);
  });
  it("half-knowing the rule often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
  });
  it("obvious answers clear it, but only just", () => {
    expect(obvious.winRate).toBe(1);
    expect(obvious.medianScore).toBeLessThan(30);
  });
  it("digging deep is necessary: knowing the list without obscurity scores far lower", () => {
    expect(strong.medianScore - skipper.medianScore).toBeGreaterThanOrEqual(25);
  });
  it("a strong player wins with lives to spare and can be perfect", () => {
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.perfects).toBe(RUNS);
  });
  it("risky digging pays off sometimes and costs paws other times", () => {
    expect(gambler.winRate).toBeGreaterThan(0.5);
    expect(gambler.winRate).toBeLessThan(1);
    expect(gambler.medianScore).toBeGreaterThan(skipper.medianScore);
  });
  it("results spread across at least four Score tiers", () => {
    const seen = new Set([random, naive, obvious, skipper, gambler, strong].flatMap((s) => Object.keys(JSON.parse(s.tiers))));
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});
