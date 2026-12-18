/**
 * Difficulty simulation for the levels (content/levels/tallywhisker.json), any
 * queued daily and 60 generated puzzles that pass the content quality gate.
 * Bots from sim.ts play the real rules; the targets are the
 * purrhaps-game-generation skill's (references/depth-and-difficulty.md).
 */
import { describe, expect, it } from "vitest";
import levelFile from "../../../content/levels/tallywhisker.json";
import pkg from "../package.json";
import { parsePuzzle, qualityProblems } from "./content";
import { generate } from "./generate";
import type { Puzzle } from "./logic";
import { type BotName, rng, simulate, type Summary } from "./sim";

const MAX_TRIES = pkg.purrhaps.maxTries;
const BOT_NAMES: BotName[] = ["random", "naive", "skipper", "typical", "strong"];

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const queued = Object.entries(days).flatMap(([file, d]) =>
  d.puzzles.filter((p) => p.game === "tallywhisker").map((p) => ({ name: `daily ${file.split("/").pop()}`, puzzle: p.puzzle })),
);

type Run = Record<BotName, Summary> & { name: string; puzzle: Puzzle };
const play = (name: string, puzzle: Puzzle, runs: number, seed: number): Run =>
  Object.assign(
    { name, puzzle },
    Object.fromEntries(BOT_NAMES.map((b, k) => [b, simulate(puzzle, b, runs, seed * 10 + k, MAX_TRIES)])) as Record<BotName, Summary>,
  );

const fixed = [...levelFile.levels, ...queued].map((l, i) => play(l.name, parsePuzzle(l.puzzle), 400, i + 1));
const levels = fixed.slice(0, levelFile.levels.length);

// Generated puzzles, kept only when they pass the same gate as real content.
const r = rng(2026);
const generated: Run[] = [];
while (generated.length < 60) {
  const p = generate(r);
  if (qualityProblems(p).length === 0) generated.push(play(`generated ${generated.length + 1}`, p, 60, 100 + generated.length));
}

/** Pool the generated runs into one summary per bot. */
function pooled(bot: BotName) {
  const n = generated.length;
  const mean = (f: (s: Summary) => number) => generated.reduce((a, g) => a + f(g[bot]), 0) / n;
  const tiers: Record<string, number> = {};
  for (const g of generated) for (const [k, v] of Object.entries(g[bot].tiers)) tiers[k] = (tiers[k] ?? 0) + v;
  const sorted = generated.map((g) => g[bot].medianTries).sort((a, b) => a - b);
  const scores = generated.map((g) => g[bot].medianScore).sort((a, b) => a - b);
  return { winRate: mean((s) => s.winRate), perfectRate: mean((s) => s.perfectRate), medianTries: sorted[n >> 1]!, medianScore: scores[n >> 1]!, tiers };
}
const pool = Object.fromEntries(BOT_NAMES.map((b) => [b, pooled(b)])) as Record<BotName, ReturnType<typeof pooled>>;

describe("difficulty", { timeout: 300_000 }, () => {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  console.table(
    Object.fromEntries([
      ...fixed.flatMap((l) =>
        BOT_NAMES.map((b) => [`${l.name} · ${b}`, { win: pct(l[b].winRate), tries: l[b].medianTries, score: l[b].medianScore, "perfect%": pct(l[b].perfectRate) }]),
      ),
      ...BOT_NAMES.map((b) => [
        `generated x${generated.length} · ${b}`,
        { win: pct(pool[b].winRate), tries: pool[b].medianTries, score: pool[b].medianScore, "perfect%": pct(pool[b].perfectRate), ...pool[b].tiers },
      ]),
    ]),
  );

  it.each(fixed)("$name passes the content quality gate", ({ puzzle }) => {
    expect(qualityProblems(puzzle)).toEqual([]);
  });
  it.each(fixed)("$name: random stacks rarely win", ({ random }) => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it.each(fixed)("$name: a careful measurer nearly always wins", ({ strong }) => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.95);
  });
  it.each(fixed)("$name: the totals matter (ignoring them wins far less)", ({ naive, strong }) => {
    expect(strong.winRate - naive.winRate).toBeGreaterThanOrEqual(0.4);
  });

  it("generated: random play rarely wins", () => expect(pool.random.winRate).toBeLessThanOrEqual(0.05));
  it("generated: trusting your guesses and ignoring the totals usually fails", () => {
    expect(pool.naive.winRate).toBeLessThanOrEqual(0.4);
    expect(pool.naive.medianScore).toBeLessThan(60);
  });
  it("generated: using only the latest total is clearly worse than using them all", () => {
    expect(pool.strong.winRate - pool.skipper.winRate).toBeGreaterThanOrEqual(0.25);
  });
  it("generated: a typical player wins 40-70%, and Purrfect is well under half of the wins", () => {
    expect(pool.typical.winRate).toBeGreaterThanOrEqual(0.4);
    expect(pool.typical.winRate).toBeLessThanOrEqual(0.7);
    expect(pool.typical.perfectRate / pool.typical.winRate).toBeLessThan(0.5);
  });
  it("generated: a careful measurer wins at least 95%, with par + 3 tries the budget", () => {
    expect(pool.strong.winRate).toBeGreaterThanOrEqual(0.95);
    expect(MAX_TRIES - pool.strong.medianTries).toBeGreaterThanOrEqual(1);
  });
  it("generated: results spread across at least three Score tiers", () => {
    const seen = new Set(BOT_NAMES.flatMap((b) => Object.keys(pool[b].tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect(Object.keys(pool.typical.tiers).length).toBeGreaterThanOrEqual(4);
  });
  it("the levels run from approachable to hard", () => {
    const [easy, typical, hard] = levels.map((l) => l.typical);
    expect(easy!.winRate).toBeGreaterThan(typical!.winRate);
    expect(typical!.winRate).toBeGreaterThan(hard!.winRate);
  });
});
