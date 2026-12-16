/**
 * Difficulty simulation for today's Cat Scan board (targets from
 * .claude/skills/purrhaps-game-generation/references/depth-and-difficulty.md).
 * Distributions are exact: each bot picks uniformly among its choices and
 * every branch is followed, so there is no sampling noise.
 */
import { describe, expect, it } from "vitest";
// The first day Mewtex scheduled this game on (content/daily/ holds days of three puzzles).
const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "cat-scan")!;
import pkg from "../package.json";
import { Board, type Puzzle, scoreFor } from "./logic";
import { bots, distribution, winRate } from "./sim";

const MAX_TRIES = pkg.purrhaps.maxTries;
const board = new Board(scheduled.puzzle as unknown as Puzzle);
const bot = bots(board);
const par = board.par;

function tiers(name: keyof typeof bot): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [n, p] of distribution(board, bot[name], MAX_TRIES)) {
    const score = n === "X" ? -1 : scoreFor(n, par, MAX_TRIES, "won");
    const tier = score < 0 ? "missed" : score === 100 ? "purrfect" : score >= 80 ? "great" : score >= 60 ? "good" : "cleared";
    out[tier] = (out[tier] ?? 0) + p;
  }
  return out;
}

describe("difficulty of the scheduled board", () => {
  it("random scans rarely win (<= 5%)", () => {
    expect(winRate(board, bot.random, MAX_TRIES)).toBeLessThanOrEqual(0.05);
  });

  it("blind bisection (always the most even split) wins at most 40% and mostly misses", () => {
    expect(winRate(board, bot.greedy, MAX_TRIES)).toBeLessThanOrEqual(0.4);
    expect(tiers("greedy").missed).toBeGreaterThan(0.5);
  });

  it("tapping down or up the list without thinking never wins", () => {
    expect(winRate(board, bot.first, MAX_TRIES)).toBe(0);
    expect(winRate(board, bot.last, MAX_TRIES)).toBe(0);
  });

  it("the solver always corners it at par with two lives to spare", () => {
    expect(par).toBe(4);
    expect(MAX_TRIES - par).toBeGreaterThanOrEqual(2);
    expect(distribution(board, bot.strong, MAX_TRIES).get(par)).toBeCloseTo(1, 10);
  });

  it("a careful but unplanned player spreads across three tiers", () => {
    const t = tiers("careful");
    expect(t.missed ?? 0).toBe(0);
    for (const tier of ["purrfect", "great", "cleared"]) expect(t[tier] ?? 0).toBeGreaterThan(0.15);
  });
});
