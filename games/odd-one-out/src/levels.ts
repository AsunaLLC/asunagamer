/**
 * Test-only access to Odd One Out's content: the level library in
 * content/levels/odd-one-out.json and the queued daily rounds, both run
 * through the game's own parsePuzzle.
 */
import file from "../../../content/levels/odd-one-out.json";
import { parsePuzzle, type Puzzle } from "./content";

export interface Level {
  /** Stable slug (`l1`); the full id is `odd-one-out/l1`. */
  id: string;
  name: string;
  puzzle: Puzzle;
}

export const GAME_ID = "odd-one-out";

export function levels(): Level[] {
  if (file.game !== GAME_ID) throw new Error(`level file is for ${file.game}`);
  return file.levels.map(({ id, name, puzzle }) => ({ id, name, puzzle: parsePuzzle(puzzle) }));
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
