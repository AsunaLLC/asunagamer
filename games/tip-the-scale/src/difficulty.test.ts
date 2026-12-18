/**
 * Difficulty gates from the purrhaps-game-generation skill, on every possible
 * puzzle. Keeps a rules change from quietly making weighing optional again.
 */
import { describe, expect, it } from "vitest";
import { BOTS, EVERY_PUZZLE, MAX_TRIES, simulate } from "./bots";

describe("difficulty (all 120 puzzles)", () => {
  const random = simulate(EVERY_PUZZLE, BOTS.random, 5);
  const naive = simulate(EVERY_PUZZLE, BOTS.naive, 5);
  const skipper = simulate(EVERY_PUZZLE, BOTS.skipper, 5);
  const strong = simulate(EVERY_PUZZLE, BOTS.strong, 1);
  const pairwise = simulate(EVERY_PUZZLE, BOTS.pairwise, 1);
  const gambler = simulate(EVERY_PUZZLE, BOTS.gambler, 3);

  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it("weighing four fixed pairs and guessing often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
  });
  it("weighing is necessary: answering without it almost never wins", () => {
    expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("a strong weigher always wins, and can be Purrfect", () => {
    // 7 tries (Dec 2026): the best weighings need up to 6, so there is one to spare.
    expect(strong.winRate).toBe(1);
    expect(MAX_TRIES - strong.worstWin).toBeGreaterThanOrEqual(1);
    expect(strong.tiers.purrfect).toBeGreaterThan(0);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong, pairwise, gambler].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
