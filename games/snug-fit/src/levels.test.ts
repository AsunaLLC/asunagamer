/**
 * Levels (content/levels/snug-fit.json): the beds the random spin plays,
 * easiest first. Every level must be a valid day, share no bed with a daily
 * or the demo, pass the quality gate, and get harder in order for a typical
 * player.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/snug-fit.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { DEMO } from "./demo-data";
import type { Puzzle } from "./logic";
import { randomBot, simulate, typicalBot } from "./sim";

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "snug-fit")
  .map((p) => p.puzzle as Puzzle);
const levels = library.levels.map((l) => ({ ...l, puzzle: l.puzzle as Puzzle }));

describe("levels", { timeout: 300_000 }, () => {
  it("has at least three, with stable ids l1, l2, l3", () => {
    expect(levels.map((l) => l.id).slice(0, 3)).toEqual(["l1", "l2", "l3"]);
  });

  it("every level parses and passes the quality gate", () => {
    for (const l of levels) {
      expect(() => parsePuzzle(l.puzzle)).not.toThrow();
      expect(qualityProblems(l.puzzle), l.id).toEqual([]);
    }
  });

  it("no level repeats a daily, the demo or another level", () => {
    const entries = [...dailies, DEMO, ...levels.map((l) => l.puzzle)].map((p, i) => ({ game: "snug-fit", puzzleNumber: i + 1, slot: 1, keys: contentKeys(p) }));
    expect(findRepeats(entries)).toEqual([]);
  });

  it("random play rarely fills a level and the levels get harder for a typical player", () => {
    const stats = levels.map((l) => ({
      id: l.id,
      random: simulate(Array<Puzzle>(50).fill(l.puzzle), randomBot, 3).winRate,
      typical: simulate(Array<Puzzle>(100).fill(l.puzzle), typicalBot, 5),
    }));
    console.table(stats.map((s) => ({ id: s.id, random: s.random, typicalWin: s.typical.winRate, typicalGood: s.typical.goodRate, typicalMean: Math.round(s.typical.meanScore), typicalPurrfect: s.typical.perfectRate })));
    for (const s of stats) expect(s.random).toBeLessThanOrEqual(0.1);
    // The score is the move count, so harder levels mean more wasted moves for a typical player.
    for (let i = 1; i < stats.length; i++) expect(stats[i]!.typical.meanScore).toBeLessThanOrEqual(stats[i - 1]!.typical.meanScore);
    expect(stats.at(-1)!.typical.goodRate).toBeLessThan(0.9);
  });
});
