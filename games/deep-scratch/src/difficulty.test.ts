/**
 * Difficulty simulation (see .claude/skills/purrhaps-game-generation).
 *
 * Deep Scratch is a knowledge game, so the bots differ in what they know and
 * how they choose, and play the real rules from logic.ts. Each list (the
 * queued daily and every level) runs with 59 generated variants:
 * random subsets of it with pageviews shaken by up to ~2x. The core mechanic
 * is digging for the least-read answers; the "skipper" knows the whole list
 * but ignores how obscure each answer is.
 */
import { describe, expect, it } from "vitest";
import levelFile from "../../../content/levels/deep-scratch.json";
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

/**
 * How much of a list a typical player recalls, and how often they slip in a
 * wrong answer. These are stated assumptions, not measurements: they encode
 * why the levels are labelled approachable, typical and hard.
 */
interface Level {
  name: string;
  puzzle: Puzzle;
  typical: { recall: number; trapRate: number };
}

const LEVELS: Level[] = [
  { name: "daily: drive on the left", puzzle: puzzleJson as unknown as Puzzle, typical: { recall: 15, trapRate: 0.3 } },
  ...(levelFile.levels as unknown as { name: string; puzzle: Puzzle }[]).map((l, i) => ({
    ...l,
    typical: [
      { recall: 12, trapRate: 0.15 },
      { recall: 14, trapRate: 0.35 },
      { recall: 7, trapRate: 0.4 },
    ][i]!,
  })),
];

/** The list itself, then lists built like it: 60–100% of its answers with pageviews shaken by up to ~2x. */
function puzzles(base: Puzzle, count: number): Puzzle[] {
  const r = rng(1);
  const n = base.answers.length;
  const min = Math.max(base.picks * 2 + 2, Math.round(n * 0.6));
  const out = [base];
  while (out.length < count) {
    const size = min + Math.floor(r() * (n - min + 1));
    const answers = shuffle(base.answers, r)
      .slice(0, size)
      .map((a) => ({ ...a, views: Math.round(a.views * Math.exp(0.35 * gauss(r))) }));
    out.push({ ...base, answers, deepCuts: Math.max(base.picks, Math.round((size * base.deepCuts) / n)) });
  }
  return out;
}

/** A bot names one place per turn; the game decides what it costs. */
type Bot = (puzzle: Puzzle, r: Rand) => (state: State) => string;

interface Run {
  won: boolean;
  /** Named every answer asked for. */
  complete: boolean;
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
  return { won: s.status === "won", complete: s.found >= puzzle.picks, tries: state.pounces.length, score: s.score, perfect: s.perfect };
}

const tierOf = (x: Run) =>
  !x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared";

function simulate(base: Puzzle, bot: Bot, seed: number) {
  const r = rng(seed);
  const runs = puzzles(base, RUNS).map((p) => play(p, bot(p, r)));
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tierOf(x)] = (tiers[tierOf(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    completeRate: runs.filter((x) => x.complete).length / runs.length,
    /** Good or better. */
    goodRate: runs.filter((x) => x.won && x.score >= 60).length / runs.length,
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

/** Random: names anything the game recognizes as an answer or a wrong answer, never repeating. */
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
 * are wrong answers it believes fit.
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

/**
 * Typical: understands the scoring but only recalls part of the list (the
 * best-known answers, with noise), names those least-famous first, and slips
 * in a wrong answer at the level's trap rate. Out of ideas, it guesses wrong.
 */
const typicalBot =
  ({ recall, trapRate }: Level["typical"]): Bot =>
  (p, r) => {
    const known = [...p.answers]
      .map((a) => ({ name: a.name, k: Math.log(a.views) + 0.4 * gauss(r) }))
      .sort((x, y) => y.k - x.k)
      .slice(0, recall)
      .reverse()
      .map((x) => x.name);
    const wrong = shuffle(wrongs(p), r);
    const names: string[] = [];
    for (const g of known) {
      if (r() < trapRate && wrong.length) names.push(wrong.shift()!);
      names.push(g);
    }
    return sayInOrder([...names, ...wrong]);
  };

const results = LEVELS.map((level) => {
  const run = (bot: Bot, seed: number) => simulate(level.puzzle, bot, seed);
  return {
    level,
    bots: {
      random: run(randomBot, 11),
      naive: run(naiveBot, 12),
      obvious: run(obviousBot, 13),
      skipper: run(skipperBot, 14),
      typical: run(typicalBot(level.typical), 17),
      gambler: run(gamblerBot, 15),
      strong: run(strongBot, 16),
    },
  };
});

describe.each(results)("difficulty: $level.name", ({ level, bots }) => {
  const { random, naive, obvious, skipper, gambler, strong } = bots;
  console.log(level.name);
  console.table(bots);

  // Any answer named clears it (typing blind never names one: see ladder.test.ts),
  // so these bots, which only say names the game recognizes, mostly scrape a clear.
  it("naming recognized names at random rarely reaches Good", () => {
    expect(random.goodRate).toBeLessThanOrEqual(0.1);
  });
  it("half-knowing the rule never reaches Good", () => {
    expect(naive.goodRate).toBe(0);
  });
  it("obvious answers clear it, but only just", () => {
    expect(obvious.winRate).toBe(1);
    expect(obvious.medianScore).toBeLessThan(40);
  });
  it("digging deep is necessary: knowing the list without obscurity scores far lower", () => {
    expect(strong.medianScore - skipper.medianScore).toBeGreaterThanOrEqual(25);
  });
  it("a strong player wins with lives to spare and can be perfect", () => {
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.perfects).toBe(RUNS);
  });
  it("risky digging pays off more often than not, and beats playing it safe", () => {
    expect(gambler.winRate).toBeGreaterThan(0.5);
    expect(gambler.medianScore).toBeGreaterThan(skipper.medianScore);
  });
  it("results spread across at least four Score tiers", () => {
    const seen = new Set(Object.values(bots).flatMap((s) => Object.keys(JSON.parse(s.tiers))));
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe("levels get harder", () => {
  // Small lists score densely (each answer ranks high), so the hard level is
  // harder to clear and costs more paws, not harder to score.
  // Any answer clears it, so "harder" means finishing the whole list less often.
  it("a typical player finishes each level's list less often than the one before, and uses more tries on the hard one", () => {
    const typical = results.slice(1).map((x) => x.bots.typical);
    expect(typical[0]!.completeRate).toBeGreaterThan(typical[1]!.completeRate);
    expect(typical[1]!.completeRate).toBeGreaterThan(typical[2]!.completeRate);
    expect(typical[2]!.medianTries).toBeGreaterThan(typical[0]!.medianTries);
  });
});
