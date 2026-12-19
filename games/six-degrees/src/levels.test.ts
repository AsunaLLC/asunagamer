import { describe, expect, it } from "vitest";
import { findRepeats, type KeyedPuzzle } from "@purrhaps/core";
import library from "../../../content/levels/six-degrees.json";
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

describe("levels", () => {
  it("are three valid Reel Prowl puzzles with ids l1 to l3", () => {
    expect(library.game).toBe(pkg.purrhaps.id);
    expect(library.levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    expect(new Set(library.levels.map((l) => l.name)).size).toBe(3);
    for (const level of library.levels) expect(() => parsePuzzle(level.puzzle), level.name).not.toThrow();
  });

  it("never repeat a daily or each other's answer or cast list", () => {
    const keyed: KeyedPuzzle[] = [...queued, ...library.levels.map((l) => parsePuzzle(l.puzzle))].map((p, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: pkg.purrhaps.id,
      keys: contentKeys(p),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });

  const sims = library.levels.map((l) => ({ name: l.name, p: parsePuzzle(l.puzzle) })).map((l) => ({ ...l, sim: simulateAll(l.p) }));

  for (const { name, p, sim } of sims) {
    it(`${name} passes the difficulty gates`, { timeout: SIM_TIMEOUT }, () => {
      console.table(sim);
      expect(gateProblems(p, undefined, sim)).toEqual([]);
    });
  }

  it("run easiest first: a film fan and a goal-only player both win less often at each level", () => {
    const [l1, l2, l3] = sims.map((s) => s.sim);
    // With one spare pick, the fan's odds come from the first pick: l1 offers 3 start movies, l2 4, l3 5.
    for (const bot of ["fan", "skipper"] as const) {
      expect(l1![bot]!.winRate).toBeGreaterThan(l2![bot]!.winRate);
      expect(l2![bot]!.winRate).toBeGreaterThan(l3![bot]!.winRate);
    }
  });
});

describe("queued dailies", () => {
  it.each(queued.map((p) => [`${p.start} to ${p.goal}`, p] as const))("%s passes the difficulty gates", { timeout: SIM_TIMEOUT }, (_, p) => {
    expect(gateProblems(p)).toEqual([]);
  });
});
