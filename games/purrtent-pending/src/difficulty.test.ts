/**
 * Difficulty simulation (purrhaps-game-generation skill,
 * references/depth-and-difficulty.md), on every scheduled daily and every
 * level in content/levels/. Bots play the real rules; see sim.ts for what
 * each one models and the depth bar they must clear (the same bar
 * `qualityProblems` applies in `pnpm mewtex check`). Numbers go in LEVELS.md.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/purrtent-pending.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle, qualityProblems } from "./content";
import { MAX_MACHINES, PAWS_PER_MACHINE, type Puzzle, puzzleProblem } from "./logic";
import { type BotName, depthProblems, measure, type Stats } from "./sim";

const MAX_TRIES = pkg.purrhaps.maxTries;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === pkg.purrhaps.id)
  .map((p) => p.puzzle as Puzzle);
const levels = library.levels.map((l) => ({ id: l.id, name: `${l.id} ${l.name}`, puzzle: l.puzzle as Puzzle }));

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

describe("levels", () => {
  it("are three, easiest first, with unique ids and names", () => {
    expect(library.game).toBe(pkg.purrhaps.id);
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    expect(new Set(library.levels.map((l) => l.name)).size).toBe(levels.length);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes puzzle validation", (_, puzzle) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("are new: no daily machine or answer reused, so any could become a real day", () => {
    const keyed = [...dailies, ...levels.map((l) => l.puzzle)].map((puzzle, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: pkg.purrhaps.id,
      keys: contentKeys(puzzle),
    }));
    expect(findRepeats(keyed)).toEqual([]);
    const used = new Set(dailies.flatMap((p) => p.machines.map((m) => m.patent)));
    for (const l of levels) for (const m of l.puzzle.machines) expect(used.has(m.patent)).toBe(false);
  });
});

describe("difficulty", { timeout: 120_000 }, () => {
  const puzzles = [...dailies.map((p, i) => ({ name: `Daily ${i + 1}`, puzzle: p })), ...levels];
  const results = puzzles.map(({ name, puzzle }) => ({ name, puzzle, stats: measure(puzzle, MAX_TRIES, 400) }));
  for (const { name, stats } of results) {
    console.table(
      Object.fromEntries(
        (Object.entries(stats) as [BotName, Stats][]).map(([bot, s]) => [
          `${name}: ${bot}`,
          { win: pct(s.winRate), medianRuns: s.medianTries, medianScore: s.medianScore, purrfect: pct(s.perfectRate), tiers: JSON.stringify(s.tiers) },
        ]),
      ),
    );
  }

  it.each(results.map((r) => [r.name, r] as const))("%s clears the depth bar", (_, { puzzle, stats }) => {
    expect(depthProblems(stats, puzzle, MAX_TRIES)).toEqual([]);
  });

  it("levels ramp: the typical reader gets every machine working less often and scores lower from l1 to l3", () => {
    const typical = results.filter((r) => levels.some((l) => l.puzzle === r.puzzle)).map((r) => r.stats.typical);
    for (let i = 1; i < typical.length; i++) {
      expect(typical[i]!.allRate).toBeLessThan(typical[i - 1]!.allRate);
      expect(typical[i]!.medianScore).toBeLessThanOrEqual(typical[i - 1]!.medianScore);
    }
  });
});

describe("qualityProblems", () => {
  it("assumes the host's tries: three per machine", () => expect(PAWS_PER_MACHINE * MAX_MACHINES).toBe(MAX_TRIES));

  it("passes every daily and level", () => {
    for (const p of [...dailies, ...levels.map((l) => l.puzzle)]) expect(qualityProblems(p)).toEqual([]);
  });

  it("rejects a drawing where the chain just runs part to nearest part", () => {
    const base = levels[0]!.puzzle;
    const easy: Puzzle = {
      ...base,
      machines: base.machines.map((m) => {
        const order = [m.start, ...m.chain];
        return {
          ...m,
          parts: m.parts.map((p, i) => {
            const at = order.indexOf(p.id);
            return at >= 0 ? { ...p, x: 10 + 12 * at, y: 50 } : { ...p, x: 90, y: 10 + 20 * i };
          }),
        };
      }),
    };
    expect(qualityProblems(easy).join(" ")).toMatch(/nearest part gets every machine working/);
  });
});
