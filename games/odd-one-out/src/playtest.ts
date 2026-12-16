/**
 * Test-only access to Odd One Out's content: the playtest levels in
 * content/playtest/odd-one-out.json and the queued daily rounds, both run
 * through the game's own parsePuzzle.
 */
import playtest from "../../../content/playtest/odd-one-out.json";
import { parsePuzzle, type Puzzle } from "./content";

export interface Level {
  name: string;
  puzzle: Puzzle;
}

export const GAME_ID = "odd-one-out";

export function playtestLevels(): Level[] {
  if (playtest.game !== GAME_ID) throw new Error(`playtest file is for ${playtest.game}`);
  return playtest.levels.map((level) => ({ name: level.name, puzzle: parsePuzzle(level.puzzle) }));
}

const days = import.meta.glob<{ puzzles: { game: string; puzzle: unknown }[] }>("../../../content/daily/*.json", {
  eager: true,
  import: "default",
});

/** Every Odd One Out puzzle in the daily queue, in queue order. */
export function queuedPuzzles(): Puzzle[] {
  return Object.keys(days)
    .sort()
    .flatMap((file) => days[file]!.puzzles.filter((p) => p.game === GAME_ID).map((p) => parsePuzzle(p.puzzle)));
}
