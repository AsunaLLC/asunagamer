/**
 * Levels (content/levels/catwalk.json): the walks the random spin plays,
 * easiest first. Every level must be a valid day, share no walk with a daily
 * or the demo, pass the same depth gates as a daily, and get harder in order
 * for a typical player. Numbers go in LEVELS.md.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/catwalk.json";
import { contentKeys, contentProblem, parsePuzzle } from "./content";
import { DEMO, type Puzzle } from "./logic";
import { type Bot, colsBot, randomBot, rowsBot, simulate, type Stats, typicalBot } from "./sim";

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

function measure(puzzle: Puzzle): Record<"random" | "rows" | "cols" | "typical", Stats> {
  const runs = Array<Puzzle>(RUNS).fill(puzzle);
  const bot = (b: Bot, seed: number) => simulate(runs, b, seed);
  return { random: bot(randomBot, 11), rows: bot(rowsBot, 12), cols: bot(colsBot, 13), typical: bot(typicalBot, 15) };
}

describe("levels", () => {
  it("are l1, l2 and l3 for this game, each named", () => {
    expect(library.game).toBe("catwalk");
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    for (const level of levels) expect(level.name.trim().length).toBeGreaterThan(0);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes puzzle validation, one walk fits", (_, puzzle) => {
    expect(contentProblem(puzzle)).toBeNull();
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
});

describe("level difficulty", { timeout: 180_000 }, () => {
  const results = levels.map((l) => ({ name: l.name, ...measure(l.puzzle) }));
  for (const { name, ...bots } of results) console.table({ [`== ${name} ==`]: {}, ...bots });

  describe.each(results)("$name", ({ random, rows, cols, typical }) => {
    it("random play never wins", () => expect(random.winRate).toBeLessThanOrEqual(0.02));
    it("both halves of the clues matter", () => {
      expect(rows.winRate).toBeLessThanOrEqual(0.5);
      expect(cols.winRate).toBeLessThanOrEqual(0.5);
    });
    it("a typical player wins", () => expect(typical.winRate).toBeGreaterThanOrEqual(0.9));
  });

  it("gets harder in order: approachable, typical, hard", () => {
    const [easy, mid, hard] = results;
    expect(easy!.typical.perfectRate - mid!.typical.perfectRate).toBeGreaterThanOrEqual(0.05);
    expect(mid!.typical.perfectRate - hard!.typical.perfectRate).toBeGreaterThanOrEqual(0.05);
  });
});
