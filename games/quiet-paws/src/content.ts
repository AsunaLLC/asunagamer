/** Purrquet's daily payload checks, uniqueness keys and quality gate. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { boardOf, type Puzzle, puzzleProblem } from "./logic";
import { detours, quietestStraight } from "./solver";

export type { Puzzle };

/** The quietest route must beat the best route that only heads for the fridge by at least this much. */
export const MIN_DETOUR_SAVING = 1.25;

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The floor is both the answer and the content: a floor may never come back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const floor = `${p.creaks.map((row) => row.join("")).join("/")} cat ${p.cat.join(".")} fridge ${p.fridge.join(".")}`;
  return { answer: floor, options: [floor] };
}

/**
 * A floor is worth playing when the obvious route is a trap: the quietest
 * route has to step away from the fridge at least once, and it must be
 * clearly quieter than any route that only heads straight for it.
 */
export function qualityProblems(p: Puzzle): string[] {
  const board = boardOf(p);
  const problems: string[] = [];
  const straight = quietestStraight(board.creak, board.rows, board.cols, board.start, board.end).total;
  if (straight < MIN_DETOUR_SAVING * board.par) {
    problems.push(`a straight route makes ${straight} creaks, too close to the quietest ${board.par}; it needs ${Math.ceil(MIN_DETOUR_SAVING * board.par)} or more`);
  }
  if (detours(board.best, board.end, board.cols) < 1) problems.push("the quietest route never steps away from the fridge");
  return problems;
}
