/**
 * Levels (content/levels/catwalk.json): the walks the random spin plays,
 * easiest first. Every level must be a valid day, share no walk with a daily
 * or the demo, pass the same depth gates as a daily, and get harder in order
 * for a typical player. Numbers go in LEVELS.md.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/catwalk.json";
import { contentKeys, parsePuzzle } from "./content";
import { boardOf, DEMO, type Puzzle, puzzleProblem } from "./logic";
import { routesMatching } from "./solver";
import { type Bot, MAX_TRIES, naiveBot, randomBot, simulate, skipperBot, type Stats, strongBot, typicalBot } from "./sim";

const RUNS = 200;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "catwalk")
  .map((p) => p.puzzle as Puzzle);

const levels = library.levels.map((level) => ({ ...level, puzzle: level.puzzle as Puzzle }));

function measure(puzzle: Puzzle): Record<"random" | "naive" | "skipper" | "strong" | "typical", Stats> {
  const runs = Array<Puzzle>(RUNS).fill(puzzle);
  const bot = (b: Bot, seed: number) => simulate(runs, b, seed);
  return {
    random: bot(randomBot, 11),
    naive: bot(naiveBot, 12),
    skipper: bot(skipperBot, 13),
    strong: bot(strongBot, 14),
    typical: bot(typicalBot, 15),
  };
}

describe("levels", () => {
  it("are l1, l2 and l3 for this game, each named", () => {
    expect(library.game).toBe("catwalk");
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    for (const level of levels) expect(level.name.trim().length).toBeGreaterThan(0);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes puzzle validation", (_, puzzle) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("are new: no daily, demo or other level walk reused", () => {
    // The queue's own repeat rule, as if the levels were appended after every queued daily.
    const keyed = [...dailies, DEMO.puzzle, ...levels.map((l) => l.puzzle)].map((puzzle, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "catwalk",
      keys: contentKeys(puzzle),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s has plenty of routes that look like it", (_, puzzle) => {
    expect(routesMatching(boardOf(puzzle), 2000).length).toBe(2000);
  });
});

describe("level difficulty", { timeout: 180_000 }, () => {
  const results = levels.map((l) => ({ name: l.name, ...measure(l.puzzle) }));
  for (const { name, ...bots } of results) console.table({ [`== ${name} ==`]: {}, ...bots });

  // The same gates as difficulty.test.ts, per level.
  describe.each(results)("$name", ({ random, naive, skipper, strong, typical }) => {
    it("random play rarely wins", () => expect(random.winRate).toBeLessThanOrEqual(0.05));
    it("ignoring dark tiles often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.4));
    it("combining clues across tries is necessary", () => {
      expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.2);
    });
    it("is fair: a strong player wins with a try to spare and sometimes goes purrfect", () => {
      expect(strong.winRate).toBeGreaterThanOrEqual(0.9); // four tries: tight on purpose
      expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(1);
      expect(strong.perfectRate).toBeGreaterThan(0);
    });
    it("a typical player wins more often than not", () => expect(typical.winRate).toBeGreaterThanOrEqual(0.5));
    it("results spread across at least three Score tiers", () => {
      const seen = new Set([random, naive, skipper, strong, typical].flatMap((s) => Object.keys(s.tiers)));
      expect(seen.size).toBeGreaterThanOrEqual(3);
    });
  });

  it("gets harder in order: approachable, typical, hard", () => {
    const [easy, mid, hard] = results;
    expect(easy!.typical.winRate - mid!.typical.winRate).toBeGreaterThanOrEqual(0.05);
    expect(mid!.typical.winRate - hard!.typical.winRate).toBeGreaterThanOrEqual(0.05);
    expect(easy!.strong.perfectRate).toBeGreaterThan(mid!.strong.perfectRate);
    expect(mid!.strong.perfectRate).toBeGreaterThan(hard!.strong.perfectRate);
    expect(easy!.strong.meanTries).toBeLessThan(mid!.strong.meanTries);
    expect(mid!.strong.meanTries).toBeLessThan(hard!.strong.meanTries);
  });
});
