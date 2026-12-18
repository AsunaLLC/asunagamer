/**
 * Difficulty simulation (references/depth-and-difficulty.md in the game-generation skill).
 *
 * Bots play the real rules (file five words, submit once) on the three levels plus 60 puzzles from
 * scripts/generate.ts (fixtures/generated.json). Each decides, for every dictionary word, whether a new word
 * comes before or after it, and files it in the gap that breaks the fewest of those beliefs:
 *
 * - random: any gap.
 * - naive: reads every pair of neighbouring rows but never chains two clues (r before t, t before m).
 * - skipper: ignores the page and files by the normal A to Z alphabet.
 * - typical: reads every pair and follows a two-step chain 70% of the time (49% for three steps).
 * - strong: follows every chain (the full letter-order graph).
 *
 * The typical bot is a model of a careful person, so its numbers are an estimate: it remembers every pair it
 * read, which overstates people, and guesses blind on a missed chain, which understates them.
 */
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/mewphabet.json";
import { parsePuzzle, qualityProblems } from "./content";
import generated from "./fixtures/generated.json";
import { contentKeys } from "./content";
import type { Puzzle } from "./logic";
import { abcBot, atLeast, meanRight, naiveBot, randomBot, rate, strongBot, type Tally, tally, typicalBot } from "./sim";

const levels = library.levels.map((l) => ({ id: l.id, puzzle: parsePuzzle(l.puzzle) }));
const puzzles: Puzzle[] = [...levels.map((l) => l.puzzle), ...(generated as Puzzle[]).map(parsePuzzle)];
const RUNS = 100;

const tiers = (t: Tally) => {
  // 0-1 right Knocked off, 2 (25) and 3 (50) Cleared, 4 (75) Good, 5 Purrfect. No filing lands on Great.
  const [k0 = 0, k1 = 0, c2 = 0, c3 = 0, good = 0, purrfect = 0] = t.byRight;
  return { knockedOff: rate(k0 + k1, t.runs), cleared: rate(c2 + c3, t.runs), good: rate(good, t.runs), purrfect: rate(purrfect, t.runs) };
};

const results = {
  random: tally(randomBot, puzzles, RUNS, 1),
  naive: tally(naiveBot, puzzles, RUNS, 2),
  skipper: tally(abcBot, puzzles, RUNS, 3),
  typical: tally(typicalBot, puzzles, RUNS, 4),
  strong: tally(strongBot, puzzles, RUNS, 5),
};

describe("difficulty", () => {
  it("prints the table", () => {
    const rows = Object.entries(results).map(([bot, t]) => ({
      bot,
      win: rate(t.wins, t.runs).toFixed(3),
      purrfect: rate(t.perfect, t.runs).toFixed(3),
      meanRight: meanRight(t).toFixed(2),
      ...Object.fromEntries(Object.entries(tiers(t)).map(([k, v]) => [k, v.toFixed(2)])),
    }));
    console.table(rows);
    expect(puzzles.length).toBeGreaterThanOrEqual(63);
  });

  it("random play is Knocked off at least 90% of the time", () =>
    expect(rate(results.random.wins, results.random.runs)).toBeLessThanOrEqual(0.1));

  it("reading the page without chaining clues rarely reaches Good", () => expect(atLeast(results.naive, 4)).toBeLessThanOrEqual(0.15));

  it("the normal alphabet is far worse than reading the page", () => {
    const skip = rate(results.skipper.wins, results.skipper.runs);
    const strong = rate(results.strong.wins, results.strong.runs);
    expect(strong - skip).toBeGreaterThanOrEqual(0.25);
    expect(skip).toBeLessThanOrEqual(0.1);
  });

  it("a typical player is rarely Knocked off, reaches Good 30-60% of the time and is rarely Purrfect", () => {
    const t = results.typical;
    expect(1 - rate(t.wins, t.runs)).toBeLessThanOrEqual(0.15);
    const good = atLeast(t, 4);
    expect(good).toBeGreaterThanOrEqual(0.3);
    expect(good).toBeLessThanOrEqual(0.6);
    expect(rate(t.perfect, t.runs)).toBeLessThan(0.25);
  });

  it("a perfect reasoner always files all five", () => {
    expect(rate(results.strong.wins, results.strong.runs)).toBe(1);
    expect(rate(results.strong.perfect, results.strong.runs)).toBe(1);
  });

  it("results spread over at least three tiers between naive and strong", () => {
    const seen = new Set<string>();
    for (const t of [results.naive, results.typical, results.strong])
      for (const [tier, share] of Object.entries(tiers(t))) if (share >= 0.05) seen.add(tier);
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});

describe("levels", () => {
  it("has at least three, none repeating each other", () => {
    expect(levels.length).toBeGreaterThanOrEqual(3);
    const keys = levels.map((l) => contentKeys(l.puzzle));
    expect(new Set(keys.map((k) => k.answer)).size).toBe(levels.length);
    const words = keys.flatMap((k) => k.options);
    expect(new Set(words).size).toBe(words.length);
  });

  it.each(levels)("$id passes the quality gate", ({ puzzle }) => expect(qualityProblems(puzzle)).toEqual([]));

  it("gets harder in order for a typical player", () => {
    const means = levels.map((l, i) => meanRight(tally(typicalBot, [l.puzzle], 2000, 40 + i)));
    console.log("typical words right by level", means.map((m) => m.toFixed(2)).join(" "));
    for (let i = 1; i < means.length; i++) expect(means[i]!).toBeLessThanOrEqual(means[i - 1]! + 0.05);
  });
});
