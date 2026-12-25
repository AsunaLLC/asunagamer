/** Milk Measure's payload checks, uniqueness keys and quality gate. DOM-free: `pnpm assemble` imports it. */
import type { ContentKeys } from "@purrhaps/core";
import { seeded } from "@purrhaps/play/shuffle";
import { boardOf, movesUsed, type Puzzle, puzzleProblem } from "./logic";
import { greedyBot, loopBot, playOut, randomBot } from "./sim";

export type { Puzzle };

export function parsePuzzle(raw: unknown): Puzzle {
  const problem = puzzleProblem(raw);
  if (problem) throw new Error(problem);
  const p = raw as Puzzle;
  return { bowls: [...p.bowls], target: p.target };
}

/** Bowls plus target is the puzzle: the same set of bowls may come back only with a new target. */
export function contentKeys(p: Puzzle): ContentKeys {
  const bowls = [...p.bowls].sort((a, b) => a - b).join(" ");
  return { answer: `${bowls} to ${p.target}`, options: [`${bowls} to ${p.target}`] };
}

/** Quality bars (from the difficulty simulation). */
export const GATE = {
  /** Random pouring may measure the target within three times par (`Board.limit`, a bot's patience) at most this often. */
  randomWins: 0.05,
  /** The pour-toward-the-number hunch may match par at most this often. */
  greedyPar: 0.1,
  runs: 200,
};

/** What makes this puzzle too easy to ship; empty means it's good. */
export function qualityProblems(p: Puzzle): string[] {
  const board = boardOf(p);
  const problems: string[] = [];
  const rate = (bot: typeof randomBot, ok: (moves: number, won: boolean) => boolean, seed: number) => {
    let hits = 0;
    for (let i = 0; i < GATE.runs; i++) {
      const { state, result } = playOut(board, bot, seeded(seed + i));
      if (ok(movesUsed(state), result.outcome === "won")) hits++;
    }
    return hits / GATE.runs;
  };
  const random = rate(randomBot, (_, won) => won, 1000);
  if (random > GATE.randomWins) problems.push(`random pouring measures it within three times par ${(random * 100).toFixed(1)}% of the time (max ${GATE.randomWins * 100}%)`);
  // The two-bowl loop is deterministic per pair of bowls: no pair may make par.
  for (let a = 0; a < board.sizes.length; a++) {
    for (let b = 0; b < board.sizes.length; b++) {
      if (a === b) continue;
      const { state, result } = playOut(board, loopBot(a, b), () => 0);
      if (result.outcome === "won" && movesUsed(state) <= board.par) {
        problems.push(`the two-bowl loop (${board.sizes[a]} into ${board.sizes[b]}) makes par`);
      }
    }
  }
  const greedy = rate(greedyBot, (moves, won) => won && moves <= board.par, 5000);
  if (greedy > GATE.greedyPar) problems.push(`pouring toward the number makes par ${(greedy * 100).toFixed(0)}% (max ${GATE.greedyPar * 100}%)`);
  return problems;
}
