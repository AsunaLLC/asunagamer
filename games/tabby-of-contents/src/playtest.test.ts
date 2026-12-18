/**
 * Playtest levels (content/levels/tabby-of-contents.json): fresh puzzles for the level library (random spin).
 * Each must be daily quality and promotable to a real day, so it passes the same checks as the queue,
 * repeats nothing in it, and is simulated with bots like the daily (numbers in PLAYTEST.md).
 */
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import playtest from "../../../content/levels/tabby-of-contents.json";
import { contentKeys, parsePuzzle } from "./content";
import { isValidPuzzle, type Puzzle, titleOrder } from "./logic";
import { bestShelf, groupReading, play, rng, summarize, type Summary } from "./sim";

const MAX_TRIES = 4; // keep in step with package.json purrhaps.maxTries
const RUNS = 240;

/**
 * Titles a careful reader could mix up within each level, judged from the headings alone.
 * Cards outside any group have contents that point at one title only.
 */
const LOOK_ALIKES: Record<string, string[][]> = {
  "Liquid lunch": [["Great Molasses Flood", "London Beer Flood"]],
  "Small claims": [
    ["Republic of Molossia", "Principality of Sealand"],
    ["Paul the Octopus", "Punxsutawney Phil"],
    ["Birds Aren't Real", "Bielefeld conspiracy"],
  ],
  "Animal crew": [
    ["Laika", "Félicette", "Ham (chimpanzee)"],
    ["Unsinkable Sam", "Mrs Chippy", "Simon (cat)"],
  ],
};

const levels = playtest.levels as { name: string; puzzle: unknown }[];

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const scheduled = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "tabby-of-contents").map((p) => p.puzzle as Puzzle));

/** How a level plays for readers who spot its look-alike groups. */
function simulateLevel(name: string, puzzle: Puzzle, seed: number) {
  const groups = (LOOK_ALIKES[name] ?? []).map((g) => g.map((t) => puzzle.articles.findIndex((a) => a.title === t)));
  const run = (signal: number, infer: boolean, s: number) => {
    const r = rng(s);
    const choose = (state: Parameters<typeof bestShelf>[0], reading: Parameters<typeof bestShelf>[1]) => bestShelf(state, reading, infer);
    return summarize(Array.from({ length: RUNS }, () => play(choose, groupReading(groups, signal, r), r, MAX_TRIES)), MAX_TRIES);
  };
  return {
    groups,
    // Spots the groups, coin flip within them, keeps pouncing on its next hunch without reasoning from the counts.
    skimmer: run(0, false, seed),
    // Spots the groups, coin flip within them, reasons from the counts.
    reasoner: run(0, true, seed + 1),
    // Spots the groups and leans the right way within them from the headings.
    careful: run(1.5, true, seed + 2),
    // Reads the headings like the daily's strong bot (difficulty.test.ts) and reasons from the counts.
    strong: run(3.5, true, seed + 3),
  };
}

describe("playtest levels", () => {
  it("has three named levels for this game", () => {
    expect(playtest.game).toBe("tabby-of-contents");
    expect(levels.map((l) => l.name)).toEqual(Object.keys(LOOK_ALIKES));
  });

  it.each(levels)("$name passes the game's own puzzle validation", ({ puzzle }) => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("repeats nothing in the queue or in each other, so any level could become a real day", () => {
    const keyed: KeyedPuzzle[] = [...scheduled, ...levels.map((l) => l.puzzle as Puzzle)].map((p, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "tabby-of-contents",
      keys: contentKeys(p),
    }));
    expect(findRepeats(keyed)).toEqual([]);
    // Stricter than the queue rule: every article is new, so nothing is half-familiar.
    const titles = [...scheduled, ...levels.map((l) => l.puzzle as Puzzle)].flatMap((p) => p.articles.map((a) => a.title));
    expect(new Set(titles).size).toBe(titles.length);
  });

  it.each(levels)("$name gives nothing away by position or by a heading naming its own article", ({ puzzle }) => {
    const p = puzzle as Puzzle;
    titleOrder(p).forEach((article, slot) => expect(article).not.toBe(slot));
    for (const a of p.articles) {
      const name = a.title.replace(/\s*\(.*\)$/, "").toLowerCase();
      for (const s of a.sections) expect(s.text.toLowerCase()).not.toContain(name);
    }
  });

  it("every look-alike title is in its level", () => {
    for (const l of levels) {
      const titles = (l.puzzle as Puzzle).articles.map((a) => a.title);
      for (const t of (LOOK_ALIKES[l.name] ?? []).flat()) expect(titles).toContain(t);
    }
  });
});

describe("playtest difficulty", () => {
  const sims = Object.fromEntries(levels.map((l, i) => [l.name, simulateLevel(l.name, l.puzzle as Puzzle, 31 + 10 * i)]));
  const row = (s: Summary) => ({ win: s.winRate, medianPounces: s.medianTries, medianScore: s.medianScore, perfect: s.perfectRate });
  console.table(
    Object.fromEntries(
      Object.entries(sims).flatMap(([name, s]) => [
        [`${name}: skimmer`, row(s.skimmer)],
        [`${name}: reasoner`, row(s.reasoner)],
        [`${name}: careful`, row(s.careful)],
        [`${name}: strong`, row(s.strong)],
      ]),
    ),
  );
  const [approachable, typical, hard] = levels.map((l) => sims[l.name]!);

  it("is fair: a strong reader clears every level with paws to spare, and a careful one nearly always", () => {
    for (const s of [approachable!, typical!, hard!]) {
      expect(s.strong.winRate).toBeGreaterThanOrEqual(0.99);
      expect(MAX_TRIES - s.strong.medianTries).toBeGreaterThanOrEqual(2);
      expect(s.careful.winRate).toBeGreaterThanOrEqual(0.95);
    }
  });

  it("gets harder level by level: fewer Purrfects for a reader who spots the groups", () => {
    expect(approachable!.reasoner.perfectRate).toBeGreaterThan(typical!.reasoner.perfectRate);
    expect(typical!.reasoner.perfectRate).toBeGreaterThan(hard!.reasoner.perfectRate);
    expect(approachable!.reasoner.winRate).toBe(1);
    expect(typical!.reasoner.winRate).toBe(1);
  });

  it("rewards reasoning from the counts on the hard level", () => {
    expect(hard!.reasoner.winRate - hard!.skimmer.winRate).toBeGreaterThanOrEqual(0.1);
    expect(hard!.careful.medianScore).toBeLessThan(100);
  });
});
