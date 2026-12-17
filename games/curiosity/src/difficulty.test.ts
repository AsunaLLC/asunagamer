/**
 * Difficulty simulation: the bots in sim.ts play today's fact file and
 * generated files about other well-known musicians, and the test asserts the
 * depth targets from the purrhaps-game-generation skill.
 */
import { describe, expect, it } from "vitest";
import { isValidPuzzle, type Puzzle } from "./logic";
import {
  fileFromPuzzle,
  generatedFiles,
  MAX_TRIES,
  naiveBot,
  PEOPLE,
  randomBot,
  simulate,
  skipperBot,
  strongBot,
  typicalBot,
} from "./sim";

// The first day Mewtex scheduled this game on (content/daily/ holds days of three puzzles).
const today = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
).flatMap((d) => d.puzzles).find((p) => p.game === "curiosity")!;

const GENERATED = 59;

// ------------------------------------------------------------- the targets

describe("difficulty", () => {
  const all = [fileFromPuzzle(today.puzzle), ...generatedFiles(GENERATED, [Number(today.puzzle.source.item.slice(1))])];
  const random = simulate(all, randomBot);
  const naive = simulate(all, naiveBot);
  const skipper = simulate(all, skipperBot, 1);
  const strong = simulate(all, strongBot, 1);
  const typicalPlayer = simulate(all, typicalBot);
  const day = [all[0]!];
  console.log(`${all.length} files (today + ${all.length - 1} generated), ${PEOPLE.length} people in the pool`);
  console.table({ random, naive, skipper, strong, typical: typicalPlayer });
  console.table({
    "today: naive": simulate(day, naiveBot, 20),
    "today: skipper": simulate(day, skipperBot, 1),
    "today: strong": simulate(day, strongBot, 1),
    "today: typical": simulate(day, typicalBot, 20),
  });

  it("uses a valid fact file for today and enough generated ones", () => {
    expect(isValidPuzzle(today.puzzle)).toBe(true);
    expect(all.length).toBeGreaterThanOrEqual(GENERATED + 1);
  });
  it("random play rarely wins", () => {
    expect(random.winRate).toBeLessThanOrEqual(0.05);
  });
  it("the naive heuristic often fails", () => {
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
  });
  it("peeking is necessary (pouncing blind is clearly worse)", () => {
    const muchLessWins = strong.winRate - skipper.winRate >= 0.25;
    const muchSlower = skipper.medianTries - strong.medianTries >= 2;
    expect(muchLessWins || muchSlower).toBe(true);
  });
  it("a strong player wins with lives to spare", () => {
    expect(strong.winRate).toBeGreaterThanOrEqual(0.99);
    expect(MAX_TRIES - strong.medianTries).toBeGreaterThanOrEqual(2);
    expect(strong.perfects).toBeGreaterThan(0);
  });
  it("results spread across at least three Score tiers", () => {
    const seen = new Set([random, naive, skipper, strong, typicalPlayer].flatMap((s) => Object.keys(s.tiers)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
