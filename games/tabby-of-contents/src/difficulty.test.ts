/**
 * Difficulty simulation (Purrhaps game-generation skill, depth-and-difficulty).
 *
 * Bots (sim.ts) play the real rules from logic.ts. They can't read, so each bot gets a
 * "reading" of the six contents cards: a score for how likely each title is to
 * belong to each card. Strong readers' scores point at the truth; a bot that
 * skips the core mechanic (reading the contents) gets no signal at all and has
 * to solve the shelf from the pounce counts alone. Keep this committed so a
 * rules change can't quietly make the game trivial or impossible.
 */
import { describe, expect, it } from "vitest";
import { ARTICLE_COUNT, type State } from "./logic";
import { bestShelf, gumbel, overlap, play, type Rand, type Reading, rng, SHELVES, summarize } from "./sim";

const MAX_TRIES = 1; // keep in step with package.json purrhaps.maxTries
const RUNS = 240;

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

interface Bot {
  name: string;
  /** The next shelf to pounce on. */
  choose(state: State, reading: Reading, r: Rand): number[];
  reading(r: Rand): Reading;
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

function simulate(bot: Bot, seed: number) {
  const r = rng(seed);
  return summarize(Array.from({ length: RUNS }, () => play(bot.choose, bot.reading(r), r, MAX_TRIES)), MAX_TRIES);
}

describe("difficulty", () => {
  const [random, naive, skipper, strong] = BOTS.map((b, i) => simulate(b, 11 + i)) as [
    ReturnType<typeof simulate>,
    ReturnType<typeof simulate>,
    ReturnType<typeof simulate>,
    ReturnType<typeof simulate>,
  ];
  const r = rng(21);
  const strongBot = BOTS[3]!.choose;
  const pairsOnly = summarize(Array.from({ length: RUNS }, () => play(strongBot, pairReading(0.5, r), r, MAX_TRIES)), MAX_TRIES);
  const careful = summarize(Array.from({ length: RUNS }, () => play(strongBot, pairReading(0.75, r), r, MAX_TRIES)), MAX_TRIES);
  console.table({ random, naive, skipper, strong, "today: spots pairs, coin flip within": pairsOnly, "today: spots pairs, leans right": careful });

  it("random play sits at the chance line: Knocked off at least 9 times in 10", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.1);
  });

  it("skimming the contents is Good or better less often than not", () => {
    expect(naive.goodRate).toBeLessThanOrEqual(0.5);
  });

  it("reading the contents is necessary: ignoring them is clearly worse", () => {
    expect(skipper.winRate).toBeLessThanOrEqual(0.1);
    expect(strong.goodRate - skipper.goodRate).toBeGreaterThanOrEqual(0.6);
  });

  it("a strong reader usually passes, often perfectly", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.85);
    expect(strong.perfectRate).toBeGreaterThanOrEqual(0.5);
  });

  it("today's puzzle: spotting the pairs and coin-flipping within them is Good or better 40-70% of the time", () => {
    expect(pairsOnly.goodRate).toBeGreaterThanOrEqual(0.4);
    expect(pairsOnly.goodRate).toBeLessThanOrEqual(0.7);
    expect(pairsOnly.perfectRate).toBeLessThan(0.2);
    // Reading the headings closely enough to lean the right way within each pair is mostly Good or better.
    expect(careful.goodRate).toBeGreaterThanOrEqual(0.75);
  });

  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong, pairsOnly, careful].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
