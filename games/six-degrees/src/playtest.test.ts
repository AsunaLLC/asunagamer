import { describe, expect, it } from "vitest";
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import playtest from "../../../content/playtest/six-degrees.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle } from "./content";
import { shortest } from "./logic";
import { gateProblems, simulateAll } from "./sim";

const days = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  }),
);
const queued = days.flatMap((day) => day.puzzles.filter((p) => p.game === pkg.purrhaps.id).map((p) => parsePuzzle(p.puzzle)));

describe("playtest levels", () => {
  it("are three valid Reel Prowl puzzles", () => {
    expect(playtest.game).toBe(pkg.purrhaps.id);
    expect(playtest.levels).toHaveLength(3);
    expect(new Set(playtest.levels.map((l) => l.name)).size).toBe(3);
    for (const level of playtest.levels) expect(() => parsePuzzle(level.puzzle), level.name).not.toThrow();
  });

  it("never repeat a queued answer or cast list, so they can be promoted to real days", () => {
    const keyed: KeyedPuzzle[] = [...queued, ...playtest.levels.map((l) => parsePuzzle(l.puzzle))].map((p, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: pkg.purrhaps.id,
      keys: contentKeys(p),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });

  for (const level of playtest.levels) {
    it(`${level.name} passes the difficulty gates`, () => {
      const puzzle = parsePuzzle(level.puzzle);
      console.table(simulateAll(puzzle));
      expect(gateProblems(puzzle)).toEqual([]);
    });
  }

  it("rise in difficulty: shorter odds for blind and myopic play, and the hard trail is four links", () => {
    const [easy, typical, hard] = playtest.levels.map((l) => parsePuzzle(l.puzzle)).map((p) => ({ p, sim: simulateAll(p) }));
    expect(easy!.sim.naive!.winRate).toBeGreaterThan(typical!.sim.naive!.winRate);
    expect(typical!.sim.random!.winRate).toBeGreaterThan(hard!.sim.random!.winRate);
    expect(typical!.sim.skipper!.winRate).toBeGreaterThan(hard!.sim.skipper!.winRate);
    expect(shortest(hard!.p)).toHaveLength(4);
    expect(hard!.sim.planner!.winRate).toBeLessThan(50);
  });
});
