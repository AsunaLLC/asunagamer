/**
 * Difficulty simulation (Purrhaps game-generation skill, depth-and-difficulty).
 *
 * Bots play the real rules from logic.ts. They can't read, so each bot gets a
 * "reading" of the six contents cards: a score for how likely each title is to
 * belong to each card. Strong readers' scores point at the truth; a bot that
 * skips the core mechanic (reading the contents) gets no signal at all and has
 * to solve the shelf from the pounce counts alone. Keep this committed so a
 * rules change can't quietly make the game trivial or impossible.
 */
import { describe, expect, it } from "vitest";
import { ARTICLE_COUNT, emptyShelf, hits, place, pounce, resultOf, type State, statusOf } from "./logic";

const MAX_TRIES = 4; // keep in step with package.json purrhaps.maxTries
const RUNS = 240;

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
const gumbel = (r: Rand) => -Math.log(-Math.log(r() + 1e-12));

/** Every way to shelve six titles. Card i belongs to article i. */
const SHELVES: number[][] = [];
(function gen(prefix: number[]) {
  if (prefix.length === ARTICLE_COUNT) SHELVES.push(prefix);
  else for (let a = 0; a < ARTICLE_COUNT; a++) if (!prefix.includes(a)) gen([...prefix, a]);
})([]);

/** reading[card][article]: how strongly the bot believes that title goes on that card. */
type Reading = number[][];

/** A reader whose hunches point at the truth with `signal` (0 = no idea), plus noise. */
function noisyReading(signal: number, r: Rand): Reading {
  return Array.from({ length: ARTICLE_COUNT }, (_, card) =>
    Array.from({ length: ARTICLE_COUNT }, (_, a) => (a === card ? signal : 0) + gumbel(r)),
  );
}

/**
 * Today's puzzle, read carefully: its six articles come in three look-alike pairs (two wars, two cats,
 * two outbreaks). This reader always spots the pair but leans the right way only with probability `lean`.
 */
function pairReading(lean: number, r: Rand): Reading {
  const reading = Array.from({ length: ARTICLE_COUNT }, () => Array(ARTICLE_COUNT).fill(-50) as number[]);
  for (const [x, y] of [[0, 4], [1, 3], [2, 5]] as const) {
    const right = r() < lean;
    const w = 1 + r();
    reading[x]![x] = reading[y]![y] = right ? w : 0;
    reading[x]![y] = reading[y]![x] = right ? 0 : w;
  }
  return reading;
}

const likelihood = (shelf: number[], reading: Reading) => shelf.reduce((sum, a, card) => sum + reading[card]![a]!, 0);
const overlap = (a: number[], b: number[]) => a.filter((x, i) => x === b[i]).length;

interface Bot {
  name: string;
  /** The next shelf to pounce on. */
  choose(state: State, reading: Reading, r: Rand): number[];
  reading(r: Rand): Reading;
}

/** Best-read shelf not yet tried; with `infer`, also consistent with every earlier count. */
function bestShelf(state: State, reading: Reading, infer: boolean): number[] {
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

const BOTS: Bot[] = [
  {
    name: "random",
    reading: () => noisyReading(0, () => 0.5),
    choose: (state, _reading, r) => {
      for (;;) {
        const s = SHELVES[Math.floor(r() * SHELVES.length)]!;
        if (!state.pounces.some((p) => overlap(p, s) === ARTICLE_COUNT)) return s;
      }
    },
  },
  // Skims the contents and keeps pouncing on its next-best hunch, never reasoning from the counts.
  { name: "naive", reading: (r) => noisyReading(1.5, r), choose: (state, reading) => bestShelf(state, reading, false) },
  // Never reads the contents; solves the shelf from the counts alone.
  { name: "skipper", reading: (r) => noisyReading(0, r), choose: (state, reading) => bestShelf(state, reading, true) },
  // Reads carefully and reasons from the counts.
  { name: "strong", reading: (r) => noisyReading(3.5, r), choose: (state, reading) => bestShelf(state, reading, true) },
];

interface Run {
  won: boolean;
  tries: number;
  score: number;
  perfect: boolean;
}

/** Drive one game through the real rules: place each title, then pounce. */
function play(bot: Pick<Bot, "choose">, reading: Reading, r: Rand): Run {
  let state: State = { shelf: emptyShelf(), pounces: [] };
  while (statusOf(state, MAX_TRIES) === "playing") {
    const shelf = bot.choose(state, reading, r);
    shelf.forEach((article, card) => (state = place(state, MAX_TRIES, article, card)));
    const next = pounce(state, MAX_TRIES);
    if (next === state) throw new Error(`${JSON.stringify(shelf)} could not be pounced on`);
    state = next;
  }
  const result = resultOf(state, MAX_TRIES);
  return { won: result.outcome === "won", tries: result.tries, score: result.score ?? 0, perfect: !!result.perfect };
}

function summarize(runs: Run[]) {
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  const tier = (x: Run) => (!x.won ? "missed" : x.perfect ? "purrfect" : x.score >= 80 ? "great" : x.score >= 60 ? "good" : "cleared");
  const tiers: Record<string, number> = {};
  for (const x of runs) tiers[tier(x)] = (tiers[tier(x)] ?? 0) + 1;
  return {
    winRate: runs.filter((x) => x.won).length / runs.length,
    // A loss counts as one more pounce than allowed.
    medianTries: median(runs.map((x) => (x.won ? x.tries : MAX_TRIES + 1))),
    medianScore: median(runs.map((x) => x.score)),
    perfectRate: runs.filter((x) => x.perfect).length / runs.length,
    tiers,
  };
}

function simulate(bot: Bot, seed: number) {
  const r = rng(seed);
  return summarize(Array.from({ length: RUNS }, () => play(bot, bot.reading(r), r)));
}

describe("difficulty", () => {
  const [random, naive, skipper, strong] = BOTS.map((b, i) => simulate(b, 11 + i)) as [
    ReturnType<typeof simulate>,
    ReturnType<typeof simulate>,
    ReturnType<typeof simulate>,
    ReturnType<typeof simulate>,
  ];
  const r = rng(21);
  const pairsOnly = summarize(Array.from({ length: RUNS }, () => play(BOTS[3]!, pairReading(0.5, r), r)));
  const careful = summarize(Array.from({ length: RUNS }, () => play(BOTS[3]!, pairReading(0.75, r), r)));
  console.table({ random, naive, skipper, strong, "today: spots pairs, coin flip within": pairsOnly, "today: spots pairs, leans right": careful });

  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });

  it("skimming without reasoning from the counts often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
  });

  it("reading the contents is necessary: ignoring them is clearly worse", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });

  it("a strong reader wins with paws to spare, sometimes perfectly", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.perfectRate).toBeGreaterThan(0);
  });

  it("today's puzzle: spotting the three look-alike pairs always clears, but a Purrfect takes more", () => {
    expect(pairsOnly.winRate).toBe(1);
    expect(pairsOnly.perfectRate).toBeLessThan(0.25);
    // Reading the headings closely enough to lean the right way within each pair leaves paws to spare.
    expect(careful.winRate).toBe(1);
    expect(MAX_TRIES - careful.medianTries).toBeGreaterThanOrEqual(2);
  });

  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong, pairsOnly, careful].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
