/**
 * Difficulty simulation (references/depth-and-difficulty.md). Bots play the
 * real rules on the shipped stories plus generated ones that pass the content
 * quality gate, as Mewtex's would. Keep it committed so a rules change can't
 * quietly make the game trivial or hopeless.
 */
import { describe, expect, it } from "vitest";
import { seeded } from "@purrhaps/play/testing";
import levelsFile from "../../../content/levels/sell-the-mews.json";
import { parsePuzzle, qualityProblems } from "./content";
import { type Bot, gauss, naiveBot, planner, play, type Rand, randomBot, skipperBot, typicalBot } from "./bots";
import { analyse, finalMoney, percentOf, type Puzzle, randomPlans, type Tone } from "./logic";
const RUNS_PER_STORY = 40;
const GENERATED = 60;

// ------------------------------------------------------------------ stories


/**
 * A made-up 21-month story: two to four trends with noise, four headlines a
 * chapter, tones that mostly match what the price did next (as the quality
 * gate asks of real stories).
 */
function generated(r: Rand): Puzzle {
  const N = 21;
  const months = Array.from({ length: N }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
  const cuts = [0, ...Array.from({ length: 2 + Math.floor(r() * 2) }, () => 2 + Math.floor(r() * 17)).sort((a, b) => a - b), N];
  const close = [100];
  for (let s = 0; s + 1 < cuts.length; s++) {
    const drift = (r() < 0.5 ? -1 : 1) * (0.04 + r() * 0.1);
    for (let m = Math.max(1, cuts[s]!); m < cuts[s + 1]!; m++) close.push(Math.max(1, close[m - 1]! * Math.exp(drift + 0.06 * gauss(r))));
  }
  const L = N / 3;
  const chapters = [0, 1, 2].map((c) => {
    const pool = Array.from({ length: L }, (_, i) => c * L + i).filter((m) => m > 0 && m < N - 1);
    const picked: number[] = [];
    while (picked.length < 4) picked.push(pool.splice(Math.floor(r() * pool.length), 1)[0]!);
    return picked.sort((a, b) => a - b).map((m, i) => {
      const later = close[Math.min(N - 1, m + 2)]! / close[m]! - 1;
      const fits: Tone = later > 0.03 ? "good" : later < -0.03 ? "bad" : r() < 0.5 ? "good" : "bad";
      const tone: Tone = r() < 0.92 ? fits : r() < 0.5 ? "neutral" : fits === "good" ? "bad" : "good";
      return { month: months[m]!, text: `Story ${c}-${i} at ${m}`, tone, source: "https://en.wikipedia.org/wiki/Example" };
    });
  });
  return { company: "Example", months, close: close.map((x) => Math.round(x * 100) / 100), chapters, priceSource: "Made up", rules: 2 };
}

const shipped: Puzzle[] = levelsFile.levels.map((l) => parsePuzzle(l.puzzle)).filter((p) => p.rules === 2);

function stories(): Puzzle[] {
  const r = seeded(7);
  const out = [...shipped];
  let tries = 0;
  while (out.length < shipped.length + GENERATED && tries++ < 5000) {
    const p = generated(r);
    if (qualityProblems(p).length === 0) out.push(p);
  }
  return out;
}

// ------------------------------------------------------------------ the run

type Tier = "missed" | "cleared" | "good" | "great" | "purrfect";
function tierOf(x: { outcome: string; score?: number; perfect?: boolean }): Tier {
  if (x.outcome === "lost") return "missed";
  if (x.perfect || x.score === 100) return "purrfect";
  return (x.score ?? 0) >= 80 ? "great" : (x.score ?? 0) >= 60 ? "good" : "cleared";
}

function simulate(bot: Bot, seed: number, list: Puzzle[], runs = RUNS_PER_STORY) {
  const r = seeded(seed);
  const tiers: Record<Tier, number> = { missed: 0, cleared: 0, good: 0, great: 0, purrfect: 0 };
  let n = 0;
  const scores: number[] = [];
  for (const p of list) {
    for (let i = 0; i < runs; i++) {
      const res = play(p, bot, r);
      tiers[tierOf(res)]++;
      scores.push(res.score ?? 0);
      n++;
    }
  }
  scores.sort((a, b) => a - b);
  const share = (t: Tier[]) => t.reduce((s, k) => s + tiers[k], 0) / n;
  return {
    win: share(["cleared", "good", "great", "purrfect"]),
    goodPlus: share(["good", "great", "purrfect"]),
    purrfect: share(["purrfect"]),
    median: scores[Math.floor(n / 2)]!,
  };
}

describe("difficulty", () => {
  const list = stories();
  it("has the shipped stories and enough generated ones that pass the gate", () => {
    expect(list.length).toBe(shipped.length + GENERATED);
  });
  const random = simulate(randomBot, 11, list);
  const naive = simulate(naiveBot, 12, list, 1);
  const skipper = simulate(skipperBot, 13, list, 1);
  const typical = simulate(typicalBot, 15, list);
  const strong = simulate(planner(0), 14, list, 1);
  console.table({ random, naive, skipper, typical, strong });

  it("random moves are Knocked off at least 90% of the time", () => expect(random.win).toBeLessThanOrEqual(0.1));
  // Headlines are meant to be read now: following every one clears, but timing still matters for the top tiers.
  it("following every headline clears", () => expect(naive.win).toBeGreaterThanOrEqual(0.95));
  it("ignoring the headlines is clearly worse than reading them", () => expect(typical.win - skipper.win).toBeGreaterThanOrEqual(0.25));
  it("a perfect reader always wins, Purrfect", () => {
    expect(strong.win).toBeGreaterThanOrEqual(0.95);
    expect(strong.purrfect).toBeGreaterThanOrEqual(0.95);
  });
  // The owner's target (2026-12-29): a typical player who follows the news usually clears it.
  it("a typical player is Knocked off at most 20% of the time (the story gate asks 80%)", () => expect(typical.win).toBeGreaterThanOrEqual(0.8));
  it("a typical player reaches Good or better 40-70% of the time", () => {
    expect(typical.goodPlus).toBeGreaterThanOrEqual(0.4);
    expect(typical.goodPlus).toBeLessThanOrEqual(0.7);
  });
  it("Purrfect is rare for a typical player", () => expect(typical.purrfect).toBeLessThan(0.25));

  // Each shipped story on its own, so one bad story can't hide in the average.
  it.each(shipped.map((p, i) => [i + 1, p] as const))("shipped story %i: random moves (exactly) Knocked off 90%+, typical clears 80%+", (_, p) => {
    const a = analyse(p);
    const randomWin = randomPlans(p)
      .filter((x) => percentOf(finalMoney(p, x.plan), a.best) > a.chancePercent)
      .reduce((n, x) => n + x.weight, 0);
    expect(randomWin).toBeLessThanOrEqual(0.1);
    expect(simulate(typicalBot, 22, [p], 2000).win).toBeGreaterThanOrEqual(0.8);
  });
});
