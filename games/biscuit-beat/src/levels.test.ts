/**
 * Level library (content/levels/biscuit-beat.json): puzzles outside the daily
 * queue for the random spin, easiest first (approachable → typical → hard). Every level must
 * be a valid day, differ from the queued dailies, and pass the same depth
 * gates as a daily, measured per level. Numbers go in LEVELS.md.
 */
import { findRepeats } from "@purrhaps/core";
import { describe, expect, it } from "vitest";
import library from "../../../content/levels/biscuit-beat.json";
import { contentKeys, parsePuzzle } from "./content";
import { type Puzzle, puzzleProblem } from "./logic";
import { type Bot, masherBot, naiveBot, play, player, randomBot, rng, type Stats, summarizeRuns } from "./sim";

const RUNS = 200;

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});
const dailies = Object.values(days)
  .flatMap((d) => d.puzzles)
  .filter((p) => p.game === "biscuit-beat")
  .map((p) => p.puzzle as Puzzle);

/** Human-like players: timing spread (ms) and swap slips, under the load model. */
const LADDER = {
  "sigma 20, 2%": { sigma: 20, flipErr: 0.02 },
  "sigma 30, 4%": { sigma: 30, flipErr: 0.04 },
  "sigma 45, 7%": { sigma: 45, flipErr: 0.07 },
  "sigma 60, 10%": { sigma: 60, flipErr: 0.1 },
  "sigma 80, 15%": { sigma: 80, flipErr: 0.15 },
} as const;
type Rung = keyof typeof LADDER;

function simulate(puzzle: Puzzle, bot: Bot, seed: number): Stats {
  const r = rng(seed);
  return summarizeRuns(Array.from({ length: RUNS }, () => play(puzzle, bot, r)));
}

function measure(puzzle: Puzzle) {
  const bots: Record<string, Stats> = {
    random: simulate(puzzle, randomBot, 11),
    naive: simulate(puzzle, naiveBot, 12),
    masher: simulate(puzzle, masherBot, 13),
    flipSkipper: simulate(puzzle, player({ sigma: 20, flipErr: 0, ignoresFlip: true, load: true }), 14),
    strong: simulate(puzzle, player({ sigma: 12, flipErr: 0 }), 15),
  };
  const ladder = Object.fromEntries(
    Object.entries(LADDER).map(([name, p], i) => [name, simulate(puzzle, player({ ...p, load: true }), 21 + i)]),
  ) as Record<Rung, Stats>;
  return { bots, ladder };
}

const levels = library.levels.map((level) => ({ ...level, puzzle: level.puzzle as Puzzle }));

describe("levels", () => {
  it("are three named levels for this game, with stable ids l1-l3", () => {
    expect(library.game).toBe("biscuit-beat");
    expect(levels).toHaveLength(3);
    expect(levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
    for (const level of levels) expect(level.name.trim().length).toBeGreaterThan(0);
    expect(new Set(levels.map((l) => l.name)).size).toBe(3);
  });

  it.each(levels.map((l) => [l.name, l.puzzle] as const))("%s passes puzzle validation", (_, puzzle) => {
    expect(puzzleProblem(puzzle)).toBeNull();
    expect(() => parsePuzzle(puzzle)).not.toThrow();
  });

  it("are new: promotable to real days, with no daily ring or tempo reused", () => {
    // The queue's own repeat rule, as if the levels were appended after every queued daily.
    const keyed = [...dailies, ...levels.map((l) => l.puzzle)].map((puzzle, i) => ({
      puzzleNumber: i + 1,
      slot: 1,
      game: "biscuit-beat",
      keys: contentKeys(puzzle),
    }));
    expect(findRepeats(keyed)).toEqual([]);
    const dailyRings = new Set(dailies.flatMap((d) => d.sections.map((s) => s.ring)));
    for (const level of levels) {
      for (const s of level.puzzle.sections) expect(dailyRings.has(s.ring), `${level.name}: ${s.ring}`).toBe(false);
      expect(dailies.map((d) => d.tempo)).not.toContain(level.puzzle.tempo);
    }
  });
});

describe("level difficulty", () => {
  const results = levels.map((l) => ({ name: l.name, ...measure(l.puzzle) }));
  const reference = dailies[0] ? measure(dailies[0]) : null;
  for (const r of results) console.table({ [`== ${r.name} ==`]: {}, ...r.bots, ...r.ladder });
  if (reference) console.table({ "== queued daily (reference) ==": {}, ...reference.ladder });

  describe.each(results)("$name", ({ bots, ladder }) => {
    it("random, every-beat and mashing bots don't clear", () => {
      expect(bots.random!.winRate).toBeLessThanOrEqual(0.1);
      expect(bots.naive!.winRate).toBeLessThanOrEqual(0.1);
      expect(bots.naive!.medianScore).toBeLessThan(60);
      expect(bots.masher!.winRate).toBeLessThanOrEqual(0.05);
    });
    it("FLIP is necessary", () => {
      expect(bots.strong!.goodRate - bots.flipSkipper!.goodRate).toBeGreaterThanOrEqual(0.25);
      expect(bots.strong!.medianScore - bots.flipSkipper!.medianScore).toBeGreaterThanOrEqual(25);
    });
    it("is fair: a strong player always clears and sometimes goes purrfect", () => {
      expect(bots.strong!.winRate).toBeGreaterThanOrEqual(0.99);
      expect(bots.strong!.medianScore).toBeGreaterThanOrEqual(95);
      expect(bots.strong!.perfectRate).toBeGreaterThan(0);
    });
    it("ranks players: scores fall as timing loosens, and purrfect stays rare", () => {
      const medians = Object.values(ladder).map((x) => x.medianScore);
      for (let i = 1; i < medians.length; i++) expect(medians[i]!).toBeLessThan(medians[i - 1]!);
      expect(ladder["sigma 30, 4%"].perfectRate).toBe(0);
      const seen = new Set(Object.values(ladder).flatMap((x) => Object.keys(JSON.parse(x.tiers) as object)));
      expect(seen.size).toBeGreaterThanOrEqual(3);
    });
  });

  it("never punishes a cold start: a typical player (sigma 45) clears every level at least 20% of the time", () => {
    for (const r of results) expect(r.ladder["sigma 45, 7%"].winRate, r.name).toBeGreaterThanOrEqual(0.2);
  });

  it("is spread approachable → typical → hard for the same players", () => {
    for (const rung of ["sigma 30, 4%", "sigma 45, 7%", "sigma 60, 10%"] as const) {
      const [easy, mid, hard] = results.map((r) => r.ladder[rung].medianScore);
      expect(easy!, rung).toBeGreaterThan(mid!);
      expect(mid!, rung).toBeGreaterThan(hard!);
    }
  });
});
