/** Purrcel's payload checks, uniqueness keys and quality gate. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { boardOf, canonicalKey, cellsOf, type Puzzle, puzzleProblem } from "./logic";
import { naiveBot, rng } from "./sim";
import { solve } from "./solver";
import { statusOf } from "./logic";

export type { Puzzle };

/** Throws on a malformed payload or one whose pieces can't fill the bed. */
export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  const puzzle = raw as Puzzle;
  if (solve(boardOf(puzzle), 1).length === 0) throw new Error("the pieces can't fill the bed");
  return { bed: [...puzzle.bed], pieces: puzzle.pieces.map((p) => [...p]) };
}

/** The bed's shape is the answer and the content: a bed never comes back, nor the same bed and pieces. */
export function contentKeys(p: Puzzle): ContentKeys {
  const bed = p.bed.join("/");
  const pieces = p.pieces.map((x) => canonicalKey(cellsOf(x))).sort();
  return { answer: bed, options: [`${bed} ${pieces.join(" | ")}`] };
}

/**
 * A fair, hard enough bed: exactly one way to fill it (so a careful player can
 * reason it out), and filling squares left to right with the first piece that
 * fits doesn't finish it within the moves.
 */
export function qualityProblems(p: Puzzle): string[] {
  const board = boardOf(p);
  const problems: string[] = [];
  const ways = solve(board, 2).length;
  if (ways !== 1) problems.push(`the bed should fill exactly one way, found ${ways === 2 ? "two or more" : ways}`);
  const greedy = naiveBot(board, rng(1));
  if (statusOf(board, greedy) === "won" && greedy.log.length <= board.par + 2) problems.push("greedy left-to-right placement fills it within two extra moves");
  return problems;
}
