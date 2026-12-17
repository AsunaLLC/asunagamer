/**
 * Playtest levels (content/playtest/littermates.json): fresh, unseen puzzles
 * for the local speedrun, spread approachable, typical, hard. Every level must
 * be a valid day, differ from the queued dailies, and pass the same depth gates
 * as a daily, measured per level. Numbers go in PLAYTEST.md.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import playtest from "../../../content/playtest/littermates.json";
import { contentKeys, parsePuzzle } from "./content";
import { DEMO_ROUND } from "./demo-round";
import { isValidPuzzle, kinOf, markOf, type Pick, type Puzzle, toPick } from "./logic";
import { type Case, simulateAll, table } from "./sim";

const MAX_PAWS = 13; // keep in step with package.json purrhaps.maxTries
const RUNS = 2000;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "littermates")
  .map((p) => p.puzzle as Puzzle);

const levels = playtest.levels.map((level) => ({ name: level.name, puzzle: level.puzzle as Puzzle }));

/**
 * Per level and round, the lookalike a naive player reaches for first: one
 * littermate plus the decoy that looks or sounds closest.
 */
const LURES: Record<string, [string, string][]> = {
  "Zoo day": [
    ["Brown bear", "American black bear"],
    ["Donkey", "Llama"],
    ["American pika", "House mouse"],
    ["Common wombat", "Tasmanian devil"],
    ["West Indian manatee", "Walrus"],
    ["Chinese pangolin", "Nine-banded armadillo"],
  ],
  "Field trip": [
    ["Sea otter", "Harbor seal"],
    ["Common swift", "Barn swallow"],
    ["Nile crocodile", "Komodo dragon"],
    ["Philippine tarsier", "Ring-tailed lemur"],
    ["Atlantic horseshoe crab", "Atlantic blue crab"],
    ["Purple sea urchin", "Moon jellyfish"],
  ],
  "Deep dig": [
    ["European mole", "Cape golden mole"],
    ["Emu", "Common ostrich"],
    ["Large flying fox", "Southern flying squirrel"],
    ["Emperor penguin", "Atlantic puffin"],
    ["Sacred lotus", "White water lily"],
    ["Button mushroom", "English oak"],
  ],
};

function luresOf(name: string, puzzle: Puzzle): Pick[] {
  return puzzle.rounds.map((round, i) => {
    const [a, b] = LURES[name]![i]!.map((n) => round.species.findIndex((s) => s.name === n)) as [number, number];
    return toPick(a, b);
  });
}

const sims: Record<string, ReturnType<typeof simulateAll>> = {};
for (const { name, puzzle } of levels) {
  const c: Case = { puzzle, lures: luresOf(name, puzzle) };
  sims[name] = simulateAll([c], MAX_PAWS, RUNS);
  console.log(name);
  console.table(table(sims[name]!));
}

describe("playtest levels", () => {
  it("are three named levels for this game", () => {
    expect(playtest.game).toBe("littermates");
    expect(levels.map((l) => l.name)).toEqual(["Zoo day", "Field trip", "Deep dig"]);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes puzzle validation", (_, puzzle) => {
    expect(isValidPuzzle(puzzle)).toBe(true);
    expect(() => parsePuzzle(puzzle)).not.toThrow();
    expect(puzzle.rounds).toHaveLength(6);
  });

  it("are new: promotable to real days, with no answer or line-up reused", () => {
    // The queue's own repeat rule, as if the levels were appended after every queued daily.
    const keyed = [...dailies, ...levels.map((l) => l.puzzle)].map((puzzle, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "littermates",
      keys: contentKeys(puzzle),
    }));
    expect(findRepeats(keyed)).toEqual([]);
  });

  it("use no species from the dailies, the demo or each other", () => {
    const names = (p: Puzzle) => p.rounds.flatMap((r) => r.species.map((s) => s.name.toLowerCase()));
    const seen = new Set([...dailies.flatMap(names), ...DEMO_ROUND.species.map((s) => s.name.toLowerCase())]);
    for (const { puzzle } of levels) {
      for (const n of names(puzzle)) {
        expect(seen.has(n), n).toBe(false);
        seen.add(n);
      }
    }
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s moves the answer around the grid", (_, puzzle) => {
    expect(new Set(puzzle.rounds.map((r) => kinOf(r).join())).size).toBeGreaterThan(3);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s lures are one littermate plus a decoy", (name, puzzle) => {
    luresOf(name, puzzle).forEach((lure, i) => {
      const round = puzzle.rounds[i]!;
      expect(lure.filter((n) => kinOf(round).includes(n))).toHaveLength(1);
      expect(markOf(round, lure)).toBe("miss");
    });
  });

  it.each(levels.map((l) => [l.name] as const))("%s passes the daily depth gates", (name) => {
    const { random, naive, hunches, strong } = sims[name]!;
    expect(random.winRate).toBeLessThanOrEqual(0.05);
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
    expect(strong.winRate - random.winRate).toBeGreaterThanOrEqual(0.25);
    expect(hunches.winRate - naive.winRate).toBeGreaterThanOrEqual(0.25);
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_PAWS - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.tiers.purrfect ?? 0).toBeGreaterThan(0);
    expect(new Set(Object.values(sims[name]!).flatMap((s) => Object.keys(s.tiers))).size).toBeGreaterThanOrEqual(3);
  });

  it("get harder in order for a typical player", () => {
    const typical = levels.map((l) => sims[l.name]!.typical.winRate);
    expect(typical[0]!).toBeGreaterThan(typical[1]! + 0.15);
    expect(typical[1]!).toBeGreaterThan(typical[2]! + 0.15);
  });
});
