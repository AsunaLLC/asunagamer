/** Purrhop's daily payload checks, uniqueness keys and quality gate. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { boardOf, type Puzzle, puzzleProblem } from "./logic";
import { qualityOf } from "./sim";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  return raw as Puzzle;
}

/** The board (numbers, start, fish) is both the answer and the content: a board never comes back. */
export function contentKeys(p: Puzzle): ContentKeys {
  const board = `${p.grid.map((row) => row.join("")).join("/")} ${p.start.join(".")}>${p.fish.join(".")}`;
  return { answer: board, options: [p.grid.map((row) => row.join("")).join("/")] };
}

/** Limits a board must meet to be worth a day (see difficulty.test.ts for where they come from). */
export const QUALITY = {
  /** Random jumping (with undo out of dead ends) reaches the fish within the bots' patience (par + SLACK) at most this often. */
  maxRandomWin: 0.08,
  /** Hopping always to the landing nearest the fish makes par at most this often. */
  maxGreedyPar: 0.15,
  /** At most this many different shortest routes: par has to be found, not stumbled on. */
  maxShortestRoutes: 4,
  /** At most this many tiles jump straight onto the fish: work backwards from it. */
  maxFishEntrances: 2,
  /** A careful planner (three jumps ahead, two back) reaches the fish within the same jumps at least this often: fair. */
  minCarefulWin: 0.6,
  /** ...and makes par at most this often: par takes real thought. */
  maxCarefulPar: 0.6,
} as const;

export function qualityProblems(p: Puzzle): string[] {
  const q = qualityOf(boardOf(p));
  const out: string[] = [];
  if (q.randomWin > QUALITY.maxRandomWin) out.push(`random jumping wins ${(q.randomWin * 100).toFixed(0)}% (max ${QUALITY.maxRandomWin * 100}%)`);
  if (q.greedyPar > QUALITY.maxGreedyPar) out.push(`hopping toward the fish makes par ${(q.greedyPar * 100).toFixed(0)}% (max ${QUALITY.maxGreedyPar * 100}%)`);
  if (q.shortestRoutes > QUALITY.maxShortestRoutes) out.push(`${q.shortestRoutes} shortest routes (max ${QUALITY.maxShortestRoutes})`);
  if (q.fishEntrances > QUALITY.maxFishEntrances) out.push(`${q.fishEntrances} tiles jump onto the fish (max ${QUALITY.maxFishEntrances})`);
  if (q.carefulWin < QUALITY.minCarefulWin) out.push(`a careful planner reaches the fish ${(q.carefulWin * 100).toFixed(0)}% (min ${QUALITY.minCarefulWin * 100}%)`);
  if (q.carefulPar > QUALITY.maxCarefulPar) out.push(`a careful planner makes par ${(q.carefulPar * 100).toFixed(0)}% (max ${QUALITY.maxCarefulPar * 100}%)`);
  return out;
}
