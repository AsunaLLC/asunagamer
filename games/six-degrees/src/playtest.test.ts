import { describe, expect, it } from "vitest";
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import playtest from "../../../content/playtest/six-degrees.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle } from "./content";
import { gateProblems, simulateAll } from "./sim";

const days = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
    eager: true,
    import: "default",
  }),
);
/** The bot simulations take well under a second locally; leave room for a busy CI runner. */
const SIM_TIMEOUT = 60_000;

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

  const sims = playtest.levels.map((l) => ({ name: l.name, p: parsePuzzle(l.puzzle) })).map((l) => ({ ...l, sim: simulateAll(l.p) }));

  for (const { name, p, sim } of sims) {
    it(`${name} passes the difficulty gates`, { timeout: SIM_TIMEOUT }, () => {
      console.table(sim);
      expect(gateProblems(p, undefined, sim)).toEqual([]);
    });
  }

  it("make the hard level hardest for players who don't plan or read the distance", () => {
    const [easy, typical, hard] = sims.map((s) => s.sim);
    // With one spare pick (Dec 2026) blind play rarely wins anywhere, so only the skipper still separates the levels.
    expect(hard!.skipper!.winRate).toBeLessThan(Math.min(easy!.skipper!.winRate, typical!.skipper!.winRate));
  });
});

describe("queued dailies", () => {
  it.each(queued.map((p) => [`${p.start} to ${p.goal}`, p] as const))("%s passes the difficulty gates", { timeout: SIM_TIMEOUT }, (_, p) => {
    expect(gateProblems(p)).toEqual([]);
  });
});
