/**
 * Levels (content/levels/tip-the-scale.json, played by the random spin): each
 * must be a valid, unused puzzle, and bots must find them fair and increasingly
 * hard. Numbers are recorded in LEVELS.md; this keeps them honest.
 */
import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import { BOTS, MAX_TRIES, simulate } from "./bots";
import { DEMO_WEIGHTS } from "./demo";

type Level = { id: string; name: string; puzzle: unknown };
const file = Object.values(
  import.meta.glob<{ game: string; levels: Level[] }>("../../../content/levels/tip-the-scale.json", { eager: true, import: "default" }),
)[0]!;
const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", { eager: true, import: "default" });
const queued = Object.values(days).flatMap((d) => d.puzzles.filter((p) => p.game === "tip-the-scale").map((p) => contentKeys(parsePuzzle(p.puzzle)).answer));

describe("levels", () => {
  it("are three Tip the Scale levels", () => {
    expect(file.game).toBe("tip-the-scale");
    expect(file.levels.map((l) => l.id)).toEqual(["l1", "l2", "l3"]);
  });

  it.each(file.levels.map((l) => [l.name, l] as const))("%s passes puzzle validation", (_, level) => {
    expect(() => parsePuzzle(level.puzzle)).not.toThrow();
  });

  it("never reuse a queued answer, the demo or each other", () => {
    const answers = file.levels.map((l) => contentKeys(parsePuzzle(l.puzzle)).answer);
    expect(new Set(answers).size).toBe(answers.length);
    for (const a of answers) {
      expect(queued).not.toContain(a);
      expect(a).not.toBe(DEMO_WEIGHTS.join(","));
    }
  });
});

describe("level difficulty", () => {
  const levels = file.levels.map((l) => {
    const puzzle = [parsePuzzle(l.puzzle)];
    return {
      name: l.name,
      strong: simulate(puzzle, BOTS.strong, 1),
      careful: simulate(puzzle, BOTS.careful, 1),
      pairwise: simulate(puzzle, BOTS.pairwise, 1),
      gambler: simulate(puzzle, BOTS.gambler, 40),
    };
  });

  it.each(levels.map((l) => [l.name, l] as const))("%s: careful weighers always win", (_, l) => {
    // 7 tries (Dec 2026): the best weighings need up to 6. Weighing one shape
    // against one shape is too slow on most puzzles (7% win across all 120).
    for (const s of [l.strong, l.careful]) {
      expect(s.winRate).toBe(1);
      expect(MAX_TRIES - s.worstWin).toBeGreaterThanOrEqual(1);
    }
  });

  it("get harder in order: more weighings needed, then a forced 50/50", () => {
    // l1: the best route needs 5 and even one-against-one weighing wins.
    expect(levels.map((l) => l.strong.meanTries)).toEqual([5, 6, 6]);
    expect(levels.map((l) => l.pairwise.winRate)).toEqual([1, 0, 0]);
    // l2 never leaves a 50/50 for a player who guesses early; l3 does.
    expect(levels[1]!.gambler.winRate).toBe(1);
    expect(levels[2]!.gambler.winRate).toBeLessThan(0.75);
  });
});
