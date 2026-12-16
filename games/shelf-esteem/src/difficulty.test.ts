/**
 * Difficulty simulation (from the purrhaps-game-generation skill template):
 * the bots in sim.ts play the real rules on the scheduled daily shelf plus
 * generated ones, and the skill's gates must pass.
 */
import { describe, expect, it } from "vitest";
import { boardOf, type Puzzle, puzzleProblem } from "./logic";
import { gateFailures, generated, profile, rows } from "./sim";

// The first day Mewtex scheduled this game on (content/daily/ holds days of three puzzles).
const scheduled = Object.values(
  import.meta.glob<{ puzzles: { game: string; puzzle: Puzzle }[] }>("../../../content/daily/*.json", { eager: true, import: "default" }),
)
  .flatMap((d) => d.puzzles)
  .find((p) => p.game === "shelf-esteem")!;

const PUZZLES = 60;
const RUNS_PER_PUZZLE = 5;

const shelves = [scheduled.puzzle, ...generated(PUZZLES - 1)];
const boards = shelves.map(boardOf);

describe("difficulty", () => {
  const result = profile(boards, RUNS_PER_PUZZLE);
  console.table(rows(result));

  it("every generated shelf is a valid puzzle like today's", () => {
    expect(shelves.map(puzzleProblem)).toEqual(shelves.map(() => null));
    expect(boards.every((b) => b.things === 8 && b.floor.length === 12)).toBe(true);
  });
  it("passes every difficulty gate", () => {
    expect(gateFailures(result)).toEqual([]);
  });
});
