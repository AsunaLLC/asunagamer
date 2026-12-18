/**
 * Difficulty simulation (purrhaps-game-generation skill,
 * references/depth-and-difficulty.md), on the scheduled daily and every
 * playtest level. Bots play the real rules; see sim.ts for what each one
 * models. Keep this committed so a rules change can't quietly make the game
 * trivial or impossible. Numbers go in PLAYTEST.md.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import playtest from "../../../content/levels/purrtent-pending.json";
import pkg from "../package.json";
import { contentKeys, parsePuzzle } from "./content";
import { pawsOf, type Puzzle, puzzleProblem } from "./logic";
import { type BotMaker, naiveBot, randomBot, sharpBot, simulate, skipperBot, solverBot, type Stats, typicalBot } from "./sim";

const MAX_TRIES = pkg.purrhaps.maxTries;
const RUNS = 400;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === pkg.purrhaps.id)
  .map((p) => p.puzzle as Puzzle);
const levels = playtest.levels.map((l) => ({ name: l.name, puzzle: l.puzzle as Puzzle }));

type BotName = "random" | "naive" | "skipper" | "typical" | "sharp" | "solver";
const BOTS: Record<BotName, BotMaker> = {
  random: randomBot,
  naive: naiveBot,
  skipper: skipperBot,
  typical: typicalBot,
  sharp: sharpBot,
  solver: solverBot,
};

function measure(puzzle: Puzzle): Record<BotName, Stats> {
  const runs = Array<Puzzle>(RUNS).fill(puzzle);
  const names = Object.keys(BOTS) as BotName[];
  return Object.fromEntries(names.map((name, i) => [name, simulate(runs, BOTS[name], 11 + i, MAX_TRIES)])) as Record<BotName, Stats>;
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

describe("playtest levels", () => {
  it("are three named levels for this game", () => {
    expect(playtest.game).toBe(pkg.purrhaps.id);
    expect(levels).toHaveLength(3);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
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
  const results = puzzles.map(({ name, puzzle }) => ({ name, paws: pawsOf(puzzle, MAX_TRIES), ...measure(puzzle) }));
  for (const { name, paws: _paws, ...bots } of results) {
    console.table(
      Object.fromEntries(
        (Object.entries(bots) as [BotName, Stats][]).map(([bot, s]) => [
          `${name}: ${bot}`,
          { win: pct(s.winRate), medianRuns: s.medianTries, medianScore: s.medianScore, purrfect: pct(s.perfectRate), tiers: JSON.stringify(s.tiers) },
        ]),
      ),
    );
  }

  describe.each(results)(
    "$name",
    ({ random, naive, skipper, typical, sharp, solver, paws }) => {
      it("random play is Knocked off at least 90% of the time", () => expect(random.winRate).toBeLessThanOrEqual(0.1));
      // More than half the machines working clears it, so proximity scrapes a clear more often than it used to.
      it("following the drawing by proximity often fails", () => expect(naive.winRate).toBeLessThanOrEqual(0.5));
      it("reading the drawing is necessary: brute force from the jams is far worse", () => {
        expect(solver.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
        expect(sharp.winRate - skipper.winRate).toBeGreaterThanOrEqual(0.25);
      });
      it("is fair: the solver wins with paws to spare and goes Purrfect", () => {
        expect(solver.winRate).toBeGreaterThanOrEqual(0.99);
        expect(paws - solver.medianTries).toBeGreaterThanOrEqual(2);
        expect(solver.perfectRate).toBe(1);
      });
      it("a sharp reader nearly always wins", () => expect(sharp.winRate).toBeGreaterThanOrEqual(0.9));
      it("results spread across at least three Score tiers", () => {
        const seen = new Set([naive, skipper, typical, sharp].flatMap((s) => Object.keys(s.tiers)));
        expect(seen.size).toBeGreaterThanOrEqual(3);
      });
    },
  );
});
