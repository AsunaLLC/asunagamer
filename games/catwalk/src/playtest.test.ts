/**
 * Playtest levels (content/playtest/catwalk.json): fresh, unseen walks for the
 * local speedrun, spread approachable → typical → hard. Every level must be a
 * valid day, differ from the queued dailies, and pass the same depth gates as
 * a daily, measured per level. Numbers go in PLAYTEST.md.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import playtest from "../../../content/playtest/catwalk.json";
import { contentKeys, parsePuzzle } from "./content";
import { boardOf, DEMO, type Puzzle, puzzleProblem } from "./logic";
import { routesMatching } from "./solver";
import { type Bot, MAX_TRIES, naiveBot, randomBot, simulate, skipperBot, type Stats, strongBot } from "./sim";

const RUNS = 200;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "catwalk")
  .map((p) => p.puzzle as Puzzle);

const levels = playtest.levels.map((level) => ({ ...level, puzzle: level.puzzle as Puzzle }));

function measure(puzzle: Puzzle): Record<"random" | "naive" | "skipper" | "strong", Stats> {
  const runs = Array<Puzzle>(RUNS).fill(puzzle);
  const bot = (b: Bot, seed: number) => simulate(runs, b, seed);
  return { random: bot(randomBot, 11), naive: bot(naiveBot, 12), skipper: bot(skipperBot, 13), strong: bot(strongBot, 14) };
}

describe("playtest levels", () => {
  it("are three named levels for this game", () => {
    expect(playtest.game).toBe("catwalk");
    expect(levels).toHaveLength(3);
    for (const level of levels) expect(level.name.trim().length).toBeGreaterThan(0);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes puzzle validation", (_, puzzle) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("are new: promotable to real days, with no daily or demo walk reused", () => {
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

describe("playtest difficulty", { timeout: 120_000 }, () => {
  const results = levels.map((l) => ({ name: l.name, ...measure(l.puzzle) }));
  for (const { name, ...bots } of results) console.table({ [`== ${name} ==`]: {}, ...bots });

  describe.each(results)("$name", ({ random, naive, skipper, strong }) => {
    it("random play rarely wins", () => expect(random.winRate).toBeLessThanOrEqual(0.05));
    it("ignoring dark tiles often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.4));
    it("combining clues across tries is necessary", () => {
      expect(strong.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
    });
    it("is fair: a strong player wins with lives to spare and sometimes goes purrfect", () => {
      expect(strong.winRate).toBeGreaterThanOrEqual(0.9); // four tries: tight on purpose
      expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(1);
      expect(strong.perfectRate).toBeGreaterThan(0);
    });
    it("results spread across at least three Score tiers", () => {
      const seen = new Set([random, naive, skipper, strong].flatMap((s) => Object.keys(s.tiers)));
      expect(seen.size).toBeGreaterThanOrEqual(3);
    });
  });

  it("is spread approachable → typical → hard for a strong player", () => {
    const [easy, mid, hard] = results.map((r) => r.strong);
    expect(easy!.perfectRate).toBeGreaterThan(mid!.perfectRate);
    expect(mid!.perfectRate).toBeGreaterThan(hard!.perfectRate);
    expect(easy!.meanTries).toBeLessThan(mid!.meanTries);
    expect(mid!.meanTries).toBeLessThan(hard!.meanTries);
  });
});
