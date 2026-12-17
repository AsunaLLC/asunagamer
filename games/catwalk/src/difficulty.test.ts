/**
 * Difficulty simulation (from the purrhaps-game-generation skill template).
 *
 * Bots (src/sim.ts) play the real rules on today's route plus generated ones:
 * random, naive (ignores dark tiles), skipper (only the latest try's clues)
 * and strong (every clue).
 */
import { describe, expect, it } from "vitest";
import { cell, MAX_LENGTH, MIN_LENGTH, MIN_TURNS, type Puzzle, SIZE, turns } from "./logic";
import { everyRoute, MAX_TRIES, naiveBot, pick, randomBot, rng, simulate as play, skipperBot, strongBot, type Bot } from "./sim";

const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "catwalk")!;

const RUNS = 60;

/** Today's payload plus generated routes, as a generator would make them. */
function puzzles(count: number): Puzzle[] {
  const r = rng(1);
  const out: Puzzle[] = [scheduled.puzzle as Puzzle];
  while (out.length < count) {
    const start = cell(Math.floor(r() * SIZE), 0);
    const end = cell(Math.floor(r() * SIZE), SIZE - 1);
    const steps = Math.abs(Math.floor(start / SIZE) - Math.floor(end / SIZE)) + SIZE - 1;
    const lengths = [];
    for (let l = MIN_LENGTH; l <= MAX_LENGTH; l++) if ((l - 1 - steps) % 2 === 0) lengths.push(l);
    const length = pick(lengths, r);
    const options = everyRoute({ start, end, length }).filter((x) => turns(x) >= MIN_TURNS);
    if (!options.length) continue;
    out.push({ route: pick(options, r).map((c) => [Math.floor(c / SIZE), c % SIZE]) });
  }
  return out;
}

const simulate = (bot: Bot, seed: number) => play(puzzles(RUNS), bot, seed);

describe("difficulty", { timeout: 120_000 }, () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const skipper = simulate(skipperBot, 13);
  const strong = simulate(strongBot, 14);
  console.table({ random, naive, skipper, strong });

  it("random play rarely wins", () => expect(random.winRate).toBeLessThanOrEqual(0.05));
  it("ignoring dark tiles often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.4));
  it("combining clues across tries is necessary", () => {
    const muchLessWins = strong.winRate - skipper.winRate >= 0.2;
    const muchSlower = skipper.medianTries - strong.medianTries >= 2;
    expect(muchLessWins || muchSlower).toBe(true);
  });
  it("a strong player wins with lives to spare", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.9); // four tries: tight on purpose
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(1);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
