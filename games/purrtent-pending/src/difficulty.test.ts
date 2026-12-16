import { describe, expect, it } from "vitest";
import content from "../../../content/daily/purrtent-pending.json";
import pkg from "../package.json";
import { fileClaim, progressOf, type Puzzle, resultOf, type State } from "./logic";

const puzzle = content.puzzle as Puzzle;
const MAX = pkg.purrhaps.maxTries;

/**
 * Exhaust every possible rank of the supported claim in a non-repeating
 * search. Blind play has five candidates; the generous naive model rules out
 * two without examining the mechanism. Informed play identifies the supported
 * claim. These measure the guessing budget, not human reading difficulty.
 */
function outcomes(options: number, board = puzzle) {
  const scores: number[] = [];
  let wins = 0;
  function visit(ranks: number[]) {
    if (ranks.length < board.drawings.length) {
      for (let rank = 0; rank < options; rank++) visit([...ranks, rank]);
      return;
    }
    let state: State = { version: 2, picks: [], advanced: 0, selected: null };
    for (const [r, d] of board.drawings.entries()) {
      const wrong = d.claims.map((_, i) => i).filter((i) => i !== d.correct);
      for (const pick of [...wrong.slice(0, ranks[r]), d.correct]) {
        state = fileClaim(state, board, MAX, pick);
      }
      state = { ...state, advanced: progressOf(state, board, MAX).found };
      if (progressOf(state, board, MAX).status !== "playing") break;
    }
    const result = resultOf(state, board, MAX)!;
    if (result.outcome === "won") wins++;
    scores.push(result.score);
  }
  visit([]);
  scores.sort((a, b) => a - b);
  return { winRate: wins / scores.length, median: scores[Math.floor(scores.length / 2)]! };
}

describe("examination difficulty budget", () => {
  it("does not let recognition or blind elimination routinely clear five cases", () => {
    const random = outcomes(5);
    const naive = outcomes(3);
    const informed = outcomes(1);
    console.table({ random, naive, "ignores evidence": random, informed });
    expect(random.winRate).toBeLessThanOrEqual(0.05);
    expect(naive.winRate).toBeLessThanOrEqual(0.4);
    expect(naive.median).toBeLessThan(40);
    expect(informed).toEqual({ winRate: 1, median: 100 });
    expect(MAX - puzzle.drawings.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps the budget invariant under 50 case/claim orderings, not answer positions", () => {
    for (let seed = 0; seed < 50; seed++) {
      const drawings = puzzle.drawings.map((_, i) => {
        const d = puzzle.drawings[(i + seed) % 5]!;
        const shift = (seed + i) % 5;
        const claims = [...d.claims.slice(shift), ...d.claims.slice(0, shift)];
        return { ...d, claims, correct: (d.correct - shift + 5) % 5 };
      });
      expect(outcomes(1, { ...puzzle, drawings })).toEqual({ winRate: 1, median: 100 });
      expect(outcomes(3, { ...puzzle, drawings }).winRate).toBeLessThan(0.4);
    }
  });
});
