/**
 * Difficulty simulation (see .claude/skills/purrhaps-game-generation).
 *
 * Bots tap against the real judging in logic.ts. A rhythm game's skill is
 * timing, so players are modelled by timing spread (sigma, ms) plus how often
 * they forget to swap paws on FLIP laps. The checks keep a rules change from
 * quietly making the game trivial, unfair, or FLIP-optional.
 */
import { describe, expect, it } from "vitest";
import { isValidPuzzle, MAX_TEMPO, type Puzzle, SLOTS } from "./logic";
import { masherBot, naiveBot, play, player, type Bot, type Rand, randomBot, rng, summarizeRuns } from "./sim";

const RUNS = 80;

/** A plausible day from the same constraints the validator enforces. */
function generate(r: Rand): Puzzle {
  for (;;) {
    const sections = Array.from({ length: 6 }, (_, i) => {
      let ring = "";
      const prints = 3 + Math.floor(r() * 4); // 3..6
      const slots = Array.from({ length: SLOTS }, (_, k) => k).sort(() => r() - 0.5).slice(0, prints);
      for (let k = 0; k < SLOTS; k++) ring += slots.includes(k) ? (r() < 0.5 ? "L" : "R") : ".";
      const cards = Array.from({ length: 4 }, (_, j) => (i === 0 && j === 0 ? "C" : r() < 0.5 ? "F" : "C")).join("");
      return { ring, cards };
    });
    const p = { tempo: 88 + Math.floor(r() * (MAX_TEMPO - 88 + 1)), key: Math.floor(r() * 12), mode: "major", sections };
    if (isValidPuzzle(p)) return p;
  }
}

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});

function puzzles(count: number): Puzzle[] {
  const r = rng(1);
  const today = Object.values(days).flatMap((d) => d.puzzles).find((p) => p.game === "biscuit-beat")!.puzzle as Puzzle;
  return [today, ...Array.from({ length: count - 1 }, () => generate(r))];
}

function simulate(bot: Bot, seed: number) {
  const r = rng(seed);
  return summarizeRuns(puzzles(RUNS).map((p) => play(p, bot, r)));
}

describe("difficulty", () => {
  const random = simulate(randomBot, 11);
  const naive = simulate(naiveBot, 12);
  const masher = simulate(masherBot, 13);
  const flipSkipper = simulate(player({ sigma: 20, flipErr: 0, ignoresFlip: true }), 14);
  const strong = simulate(player({ sigma: 12, flipErr: 0 }), 15);
  const uncalibrated = simulate(player({ sigma: 30, flipErr: 0.04, bias: 80 }), 16);
  // A skill ladder of human-like players: looser timing, more forgotten swaps.
  const ladder = {
    "sigma 20, 2% flips missed": simulate(player({ sigma: 20, flipErr: 0.02 }), 21),
    "sigma 30, 4%": simulate(player({ sigma: 30, flipErr: 0.04 }), 22),
    "sigma 45, 7%": simulate(player({ sigma: 45, flipErr: 0.07 }), 23),
    "sigma 60, 10%": simulate(player({ sigma: 60, flipErr: 0.1 }), 24),
    "sigma 80, 15%": simulate(player({ sigma: 80, flipErr: 0.15 }), 25),
    "sigma 100, 20%": simulate(player({ sigma: 100, flipErr: 0.2 }), 26),
  };
  console.table({ random, naive, masher, flipSkipper, strong, uncalibrated, ...ladder });

  it("random tapping never clears", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.1);
  });
  it("kneading every beat without reading the prints fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.1);
    expect(naive.medianScore).toBeLessThan(60);
  });
  it("mashing both paws is punished", () => {
    expect(masher.winRate).toBeLessThanOrEqual(0.05);
  });
  it("FLIP is necessary: ignoring it is far worse than playing it", () => {
    expect(strong.goodRate - flipSkipper.goodRate).toBeGreaterThanOrEqual(0.25);
    expect(strong.medianScore - flipSkipper.medianScore).toBeGreaterThanOrEqual(25);
  });
  it("a strong player always clears and sometimes goes purrfect", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(strong.medianScore).toBeGreaterThanOrEqual(95);
    expect(strong.perfectRate).toBeGreaterThan(0);
  });
  it("calibration matters: 80 ms of uncorrected latency costs a good player 20+ points", () => {
    expect(ladder["sigma 30, 4%"].medianScore - uncalibrated.medianScore).toBeGreaterThanOrEqual(20);
  });
  it("purrfect is rare for anyone short of machine-tight timing", () => {
    expect(ladder["sigma 30, 4%"].perfectRate).toBe(0);
  });
  it("timing skill ranks players: scores fall as timing loosens", () => {
    const medians = Object.values(ladder).map((x) => x.medianScore);
    for (let i = 1; i < medians.length; i++) expect(medians[i]!).toBeLessThan(medians[i - 1]!);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set(Object.values(ladder).flatMap((x) => Object.keys(JSON.parse(x.tiers) as object)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
