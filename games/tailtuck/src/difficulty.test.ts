/**
 * Difficulty simulation (references/depth-and-difficulty.md). Bots play the real rules on every level;
 * the hunt is hand-written, so the spread comes from many seeded runs per story rather than a generator.
 *
 * Every bot recognizes a run of letters that crosses a gap when it spells a common English word
 * (SCOWL sizes 10 and 20) or a member of a theme it knows (sim/categories.ts plus the day's list):
 * - random:  uniformly random legal runs.
 * - naive:   swipes any word it recognizes, with no thought for the theme.
 * - skipper: ignores the core mechanic (inferring the theme): tries theme-shaped words of any category first.
 * - typical: spots some words on each read, rereads only twice, guesses a theme, sometimes swipes a plain word.
 * - strong:  notices everything and reasons about the theme from the start.
 *
 * The bots overstate people in one way: they see every theme word the moment they look for it. That is
 * why the stories carry other themes' words across their gaps (a gate, go pale, so slowly) as decoys.
 */
import { describe, expect, it } from "vitest";
import levels from "../../../content/levels/tailtuck.json";
import { parsePuzzle } from "./content";
import { naiveBot, randomBot, rng, type Run, skipperBot, strongBot, type Summary, summarize, typicalBot } from "./sim/bots";

const RUNS = 1000;
const LEVELS = levels.levels.map((l) => ({ id: l.id, puzzle: parsePuzzle(l.puzzle) }));
const BOTS = { random: randomBot, naive: naiveBot, skipper: skipperBot, typical: typicalBot, strong: strongBot };

const table = new Map<string, Record<keyof typeof BOTS, Summary>>();
for (const { id, puzzle } of LEVELS) {
  const row = {} as Record<keyof typeof BOTS, Summary>;
  for (const [name, bot] of Object.entries(BOTS) as [keyof typeof BOTS, (p: typeof puzzle, r: () => number) => Run][]) {
    const r = rng(11);
    row[name] = summarize(Array.from({ length: RUNS }, () => bot(puzzle, r)));
  }
  table.set(id, row);
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`.padStart(6);
console.log(
  [...table]
    .flatMap(([id, row]) =>
      Object.entries(row).map(
        ([bot, s]) => `${id} ${bot.padEnd(8)} win ${pct(s.winRate)}  good+ ${pct(s.goodRate)}  purrfect ${pct(s.purrfectRate)}  median found ${s.medianFound}  ${JSON.stringify(s.tiers)}`,
      ),
    )
    .join("\n"),
);

// Stated on the score ladder (docs/creating-a-game.md, "The score ladder"): any find clears it, so
// "win" is Cleared or better and "good+" is 4 or more finds, the old pass mark.
describe.each(LEVELS)("level $id", ({ id }) => {
  const row = table.get(id)!;
  it("random play is Knocked off at least 90% of the time", () => expect(row.random.winRate).toBeLessThanOrEqual(0.1));
  it("random play never reaches Good", () => expect(row.random.goodRate).toBe(0));
  it("swiping every word you see rarely reaches Good", () => {
    expect(row.naive.goodRate).toBeLessThanOrEqual(0.4);
    expect(row.naive.medianFound).toBeLessThan(4);
  });
  it("ignoring the theme is clearly worse", () => expect(row.strong.goodRate - row.skipper.goodRate).toBeGreaterThanOrEqual(0.25));
  it("a typical player reaches Good 40-70% of the time and rarely gets every word", () => {
    expect(row.typical.goodRate).toBeGreaterThanOrEqual(0.4);
    expect(row.typical.goodRate).toBeLessThanOrEqual(0.7);
    expect(row.typical.purrfectRate).toBeLessThan(0.4);
    expect(row.typical.purrfectRate).toBeLessThan(row.typical.goodRate / 2);
  });
  // Above the 10% target: the typical bot spends lives on other themes' decoys and plain words before
  // its first find. A fifth life only brings it to 8-11% and lifts Good past 70%, so the hunt keeps 4.
  it("a typical player is rarely Knocked off", () => expect(1 - row.typical.winRate).toBeLessThanOrEqual(0.2));
  it("a strong player nearly always reaches Good", () => expect(row.strong.goodRate).toBeGreaterThanOrEqual(0.95));
  it("results spread across at least three tiers", () => {
    const tiers = new Set(Object.values(row).flatMap((s) => Object.keys(s.tiers)));
    expect(tiers.size).toBeGreaterThanOrEqual(3);
  });
});

describe("levels", () => {
  it("the last is no easier than the first for a typical player", () => {
    const first = table.get(LEVELS[0]!.id)!.typical.goodRate;
    const last = table.get(LEVELS[LEVELS.length - 1]!.id)!.typical.goodRate;
    expect(last).toBeLessThanOrEqual(first);
  });
});
