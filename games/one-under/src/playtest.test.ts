/**
 * The speedrun playtest holes in content/playtest/one-under.json: each must be
 * a valid, fresh payload that passes the quality gate and a fast seeded sample
 * of the depth gate. Full sweeps (and the strong bot) are in PLAYTEST.md.
 */
import { describe, expect, it } from "vitest";
import { contentKeys, layoutOf, parsePuzzle, qualityProblems } from "./content";
import { naiveBot, randomBot, simulate, skipperBot } from "./sim";

type Playtest = { game: string; levels: { name: string; puzzle: unknown }[] };
const [playtest] = Object.values(
  import.meta.glob<Playtest>("../../../content/playtest/one-under.json", { eager: true, import: "default" }),
);
const days = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
);
const queued = days.flatMap((d) => d.puzzles).filter((p) => p.game === "one-under").map((p) => parsePuzzle(p.puzzle));

it("has three named levels", () => {
  expect(playtest?.game).toBe("one-under");
  expect(playtest?.levels).toHaveLength(3);
  expect(new Set(playtest?.levels.map((l) => l.name)).size).toBe(3);
});

describe.each(playtest?.levels ?? [])("$name", ({ puzzle: raw }) => {
  const puzzle = parsePuzzle(raw);

  it("is fresh: not a hole already in the daily queue", () => {
    const keys = queued.map((q) => contentKeys(q));
    expect(keys.map((k) => k.answer)).not.toContain(contentKeys(puzzle).answer);
    expect(keys.map((k) => k.options.join())).not.toContain(contentKeys(puzzle).options.join());
  });

  it("keeps every yarn ball on the green", () => {
    const { width, height } = layoutOf(puzzle);
    for (const y of puzzle.yarn) {
      expect(Math.min(y.x, y.y, width - y.x, height - y.y)).toBeGreaterThanOrEqual(y.radius - 8);
    }
  });

  it("passes the quality gate", { timeout: 60_000 }, () => {
    expect(qualityProblems(puzzle)).toEqual([]);
  });

  it("passes a fast sample of the depth gate", { timeout: 60_000 }, () => {
    expect(simulate(puzzle, () => randomBot, 400, 7).winRate).toBeLessThanOrEqual(0.08);
    const naive = simulate(puzzle, () => naiveBot, 300, 8);
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.medianScore).toBeLessThan(60);
    // Straight putts with perfect power can't carry it: the strong bot wins 99%+.
    expect(simulate(puzzle, () => skipperBot, 40, 9).winRate).toBeLessThanOrEqual(0.74);
  });
});
