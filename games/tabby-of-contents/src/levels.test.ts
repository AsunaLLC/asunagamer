/**
 * Levels (content/levels/tabby-of-contents.json): the level library for the random spin, easiest first.
 * Each must be daily quality and promotable to a real day, so it passes the same checks as the queue,
 * repeats nothing in it, and is simulated with bots like the daily (numbers in LEVELS.md).
 */
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/tabby-of-contents.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle } from "./content";
import { ARTICLE_COUNT, isValidPuzzle, type Puzzle, titleOrder } from "./logic";
import { bestShelf, groupReading, play, type Reading, rng, summarize, type Summary } from "./sim";

const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 1000;

/**
 * Titles a careful reader could mix up within each level, judged from the headings alone.
 * Cards outside any group have contents that point at one title only.
 */
const LOOK_ALIKES: Record<string, string[][]> = {
  l1: [
    ["Great Molasses Flood", "London Beer Flood"],
    ["Toilet paper orientation", "Hawaiian pizza"],
  ],
  l2: [
    ["Republic of Molossia", "Principality of Sealand"],
    ["Paul the Octopus", "Punxsutawney Phil"],
    ["Birds Aren't Real", "Bielefeld conspiracy"],
  ],
  l3: [
    ["Laika", "Félicette", "Ham (chimpanzee)"],
    ["Unsinkable Sam", "Simon (cat)"],
  ],
};

const levels = library.levels as { id: string; name: string; puzzle: unknown }[];

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const scheduled = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "tabby-of-contents").map((p) => p.puzzle as Puzzle));

/** How a level plays for readers of different skill, through the real rules (one check). */
function simulateLevel(id: string, puzzle: Puzzle, seed: number) {
  const groups = (LOOK_ALIKES[id] ?? []).map((g) => g.map((t) => puzzle.articles.findIndex((a) => a.title === t)));
  const all = [Array.from({ length: ARTICLE_COUNT }, (_, i) => i)];
  const run = (read: (r: () => number) => Reading, s: number) => {
    const r = rng(s);
    const choose = (state: Parameters<typeof bestShelf>[0], reading: Reading) => bestShelf(state, reading, true);
    return summarize(Array.from({ length: RUNS }, () => play(choose, read(r), r, MAX_TRIES)), MAX_TRIES);
  };
  return {
    groups,
    // Never reads the contents: every card could be any title.
    skipper: run((r) => groupReading(all, 0, r), seed),
    // A typical player: spots which look-alike group each card belongs to, then guesses within it.
    typical: run((r) => groupReading(groups, 0, r), seed + 1),
    // Spots the groups and leans the right way within them from the headings.
    careful: run((r) => groupReading(groups, 1.5, r), seed + 2),
    // Reads the headings like the daily's strong bot (difficulty.test.ts).
    strong: run((r) => groupReading(groups, 3.5, r), seed + 3),
  };
}

describe("levels", () => {
  it("has three levels, l1 to l3, for this game", () => {
    expect(library.game).toBe("tabby-of-contents");
    expect(levels.map((l) => l.id)).toEqual(Object.keys(LOOK_ALIKES));
  });

  it.each(levels)("$id $name passes the game's own puzzle validation", ({ puzzle }) => {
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

  it.each(levels)("$id gives nothing away by position or by a heading naming its own article", ({ puzzle }) => {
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
      for (const t of (LOOK_ALIKES[l.id] ?? []).flat()) expect(titles).toContain(t);
    }
  });
});

describe("level difficulty", () => {
  const sims = levels.map((l, i) => simulateLevel(l.id, l.puzzle as Puzzle, 31 + 10 * i));
  const row = (s: Summary) => ({ win: s.winRate, perfect: s.perfectRate, medianScore: s.medianScore });
  console.table(
    Object.fromEntries(
      levels.flatMap((l, i) => {
        const s = sims[i]!;
        return [
          [`${l.id} ${l.name}: skipper`, row(s.skipper)],
          [`${l.id}: typical`, row(s.typical)],
          [`${l.id}: careful`, row(s.careful)],
          [`${l.id}: strong`, row(s.strong)],
        ];
      }),
    ),
  );
  const [l1, l2, l3] = sims as [ReturnType<typeof simulateLevel>, ReturnType<typeof simulateLevel>, ReturnType<typeof simulateLevel>];

  it("reading the contents is necessary on every level", () => {
    // Skipping the contents is no better than chance: Knocked off at least 90% of the time.
    for (const s of sims) expect(s.skipper.winRate).toBeLessThanOrEqual(0.1);
  });

  it("is fair: a strong reader nearly always passes every level, mostly perfectly", () => {
    for (const s of sims) {
      expect(s.strong.winRate).toBeGreaterThanOrEqual(0.95);
      expect(s.strong.perfectRate).toBeGreaterThanOrEqual(0.5);
      expect(s.careful.winRate).toBeGreaterThan(s.typical.winRate);
    }
  });

  it("ramps from approachable to hard for a typical player, and Purrfect stays rare", () => {
    // Three right clears it, so the ramp shows in reaching Good (four or more right).
    expect(l1.typical.goodRate).toBeGreaterThanOrEqual(0.7);
    expect(l2.typical.goodRate).toBeGreaterThanOrEqual(0.4);
    expect(l2.typical.goodRate).toBeLessThanOrEqual(0.7);
    expect(l3.typical.goodRate).toBeGreaterThanOrEqual(0.35);
    expect(l1.typical.goodRate).toBeGreaterThan(l2.typical.goodRate);
    expect(l2.typical.goodRate).toBeGreaterThan(l3.typical.goodRate);
    expect(l1.typical.perfectRate).toBeGreaterThan(l2.typical.perfectRate);
    expect(l2.typical.perfectRate).toBeGreaterThan(l3.typical.perfectRate);
    for (const s of sims) expect(s.typical.perfectRate).toBeLessThan(0.3);
  });
});
