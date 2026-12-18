/**
 * Levels (content/levels/tip-the-scale.json, played by the random spin): each
 * must be a valid, unused puzzle, and bots must find them fair and increasingly
 * hard. Numbers are recorded in LEVELS.md; this keeps them honest.
 */
import { describe, expect, it } from "vitest";
import { contentKeys, parsePuzzle } from "./content";
import { BOTS, simulate } from "./bots";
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
      typical: simulate(puzzle, BOTS.typical, 300),
    };
  });

  it.each(levels.map((l) => [l.name, l] as const))("%s: careful weighers always win", (_, l) => {
    // 7 tries (Dec 2026), 5 on Heavyweight: the best weighings always fit.
    for (const s of [l.strong, l.careful]) expect(s.winRate).toBe(1);
  });

  it("step up for a typical player: about 88%, 73%, then 50%", () => {
    const wins = levels.map((l) => l.typical.winRate);
    expect(wins[0]).toBeGreaterThanOrEqual(0.82);
    expect(wins[1]).toBeGreaterThanOrEqual(0.65);
    expect(wins[1]).toBeLessThanOrEqual(0.8);
    expect(wins[2]).toBeGreaterThanOrEqual(0.42);
    expect(wins[2]).toBeLessThanOrEqual(0.58);
  });
});
