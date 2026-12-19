/**
 * Levels (content/levels/quiet-paws.json): the floors the random spin plays,
 * easiest first. Every level must be a valid day, pass the quality gate,
 * share no floor with a daily or the demo, pass the same depth gates as a
 * daily, and get harder in order for a typical player.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/quiet-paws.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { DEMO, type Puzzle, puzzleProblem } from "./logic";
import { type Bot, carefulBot, randomBot, simulate, type Stats, straightBot, strongBot, typicalBot } from "./sim";

const RUNS = 200;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "quiet-paws")
  .map((p) => p.puzzle as Puzzle);

const levels = library.levels.map((level) => ({ ...level, puzzle: level.puzzle as Puzzle }));

function measure(puzzle: Puzzle): Record<"random" | "straight" | "typical" | "careful" | "strong", Stats> {
  const runs = Array<Puzzle>(RUNS).fill(puzzle);
  const bot = (b: Bot, seed: number) => simulate(runs, b, seed);
  return {
    random: bot(randomBot, 11),
    straight: bot(straightBot, 12),
    typical: bot(typicalBot, 13),
    careful: bot(carefulBot, 14),
    strong: bot(strongBot, 15),
  };
}

describe("levels", () => {
  it("are l1, l2 and l3 for this game, each named", () => {
    expect(library.game).toBe("quiet-paws");
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    for (const level of levels) expect(level.name.trim().length).toBeGreaterThan(0);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes puzzle validation and the quality gate", (_, puzzle) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(() => parsePuzzle(puzzle)).not.toThrow();
    expect(qualityProblems(puzzle)).toEqual([]);
  });

  it("are new: no daily, demo or other level floor reused", () => {
    const keyed = [...dailies, DEMO.puzzle, ...levels.map((l) => l.puzzle)].map((puzzle, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "quiet-paws",
      keys: contentKeys(puzzle),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });
});

describe("level difficulty", { timeout: 180_000 }, () => {
  const results = levels.map((l) => ({ name: l.name, ...measure(l.puzzle) }));
  for (const { name, ...bots } of results) {
    console.table({ [`== ${name} ==`]: {}, ...Object.fromEntries(Object.entries(bots).map(([k, s]) => [k, { ...s, tiers: JSON.stringify(s.tiers) }])) });
  }

  describe.each(results)("$name", ({ random, straight, typical, strong }) => {
    it("random routes are Knocked off at least 90% of the time", () => expect(random.winRate).toBeLessThanOrEqual(0.1));
    it("heading straight for the fridge is never the quietest", () => expect(straight.purrfectRate).toBe(0));
    it("a typical player clears it", () => expect(typical.winRate).toBeGreaterThanOrEqual(0.9));
    it("is fair: the quietest route is Purrfect", () => expect(strong.purrfectRate).toBe(1));
  });

  it("gets harder in order: approachable, typical, hard", () => {
    const [easy, mid, hard] = results;
    expect(easy!.typical.meanScore).toBeGreaterThan(mid!.typical.meanScore);
    expect(mid!.typical.meanScore).toBeGreaterThan(hard!.typical.meanScore);
    expect(easy!.careful.purrfectRate).toBeGreaterThanOrEqual(mid!.careful.purrfectRate);
    expect(mid!.careful.purrfectRate).toBeGreaterThan(hard!.careful.purrfectRate);
  });
});
